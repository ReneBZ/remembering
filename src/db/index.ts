import * as SQLite from 'expo-sqlite';
import { EMBEDDING_CONFIG, SEARCH_CONFIG } from '../config';

export interface Memory {
    rowid: number;
    id: string;
    content: string;
    createdAt: number;
    metadata: string; // JSON string
}

let db: SQLite.SQLiteDatabase | null = null;
let vecAvailable = false;

const vectorToBlob = (vector: Float32Array): Uint8Array =>
    new Uint8Array(vector.buffer, vector.byteOffset, vector.byteLength);

const blobToVector = (blob: Uint8Array): Float32Array =>
    new Float32Array(blob.buffer, blob.byteOffset, blob.byteLength / 4);

export const initDb = async (): Promise<void> => {
    if (db) return;
    const database = await SQLite.openDatabaseAsync('remembering.db');

    // sqlite-vec ships bundled with expo-sqlite (SDK 54+) but only when the
    // config plugin enables it and the app runs in a dev/production build.
    // If loading fails (e.g. Expo Go) we fall back to a JS vector scan.
    try {
        const extension = SQLite.bundledExtensions['sqlite-vec'];
        if (!extension) throw new Error('sqlite-vec is not in bundledExtensions');
        await database.loadExtensionAsync(extension.libPath, extension.entryPoint);
        vecAvailable = true;
    } catch (err) {
        console.warn('sqlite-vec unavailable, falling back to JS vector scan:', err);
        vecAvailable = false;
    }

    await database.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS memories (
      id TEXT UNIQUE NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      metadata TEXT
    );
    CREATE TABLE IF NOT EXISTS embeddings (
      memory_rowid INTEGER PRIMARY KEY,
      embedding BLOB NOT NULL
    );
    CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
      content,
      tokenize = 'unicode61 remove_diacritics 2'
    );
  `);

    if (vecAvailable) {
        await database.execAsync(`
      CREATE VIRTUAL TABLE IF NOT EXISTS vec_memories USING vec0(
        embedding float[${EMBEDDING_CONFIG.dimension}]
      );
    `);
    }

    db = database;
};

const getDb = async (): Promise<SQLite.SQLiteDatabase> => {
    if (!db) await initDb();
    return db!;
};

export const insertMemory = async (
    id: string,
    content: string,
    vector: Float32Array,
    metadata: object = {},
): Promise<void> => {
    const database = await getDb();
    await database.withExclusiveTransactionAsync(async tx => {
        const result = await tx.runAsync(
            'INSERT INTO memories (id, content, created_at, metadata) VALUES (?, ?, ?, ?)',
            id, content, Date.now(), JSON.stringify(metadata),
        );
        const rowid = result.lastInsertRowId;
        await tx.runAsync(
            'INSERT INTO embeddings (memory_rowid, embedding) VALUES (?, ?)',
            rowid, vectorToBlob(vector),
        );
        await tx.runAsync(
            'INSERT INTO memories_fts (rowid, content) VALUES (?, ?)',
            rowid, content,
        );
        if (vecAvailable) {
            await tx.runAsync(
                'INSERT INTO vec_memories (rowid, embedding) VALUES (?, ?)',
                rowid, vectorToBlob(vector),
            );
        }
    });
};

export const getAllMemories = async (): Promise<Memory[]> => {
    const database = await getDb();
    const rows = await database.getAllAsync<{
        rowid: number; id: string; content: string; created_at: number; metadata: string;
    }>('SELECT rowid, id, content, created_at, metadata FROM memories ORDER BY created_at DESC');
    return rows.map(row => ({
        rowid: row.rowid,
        id: row.id,
        content: row.content,
        createdAt: row.created_at,
        metadata: row.metadata,
    }));
};

interface RankedRow {
    rowid: number;
    rank: number; // 0 = best
}

const vectorSearch = async (queryVector: Float32Array, limit: number): Promise<RankedRow[]> => {
    const database = await getDb();
    if (vecAvailable) {
        const rows = await database.getAllAsync<{ rowid: number }>(
            'SELECT rowid FROM vec_memories WHERE embedding MATCH ? ORDER BY distance LIMIT ?',
            vectorToBlob(queryVector), limit,
        );
        return rows.map((row, i) => ({ rowid: row.rowid, rank: i }));
    }
    // Fallback: brute-force scan in JS. Vectors are L2-normalized, so the dot
    // product equals cosine similarity. Fine for thousands of memories.
    const rows = await database.getAllAsync<{ memory_rowid: number; embedding: Uint8Array }>(
        'SELECT memory_rowid, embedding FROM embeddings',
    );
    const scored = rows.map(row => {
        const vector = blobToVector(row.embedding);
        let dot = 0;
        for (let i = 0; i < vector.length; i++) dot += vector[i] * queryVector[i];
        return { rowid: row.memory_rowid, score: dot };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((row, i) => ({ rowid: row.rowid, rank: i }));
};

const lexicalSearch = async (queryText: string, limit: number): Promise<RankedRow[]> => {
    const database = await getDb();
    // Quote each term so user punctuation can't break FTS5 MATCH syntax.
    const terms = queryText
        .split(/\s+/)
        .map(t => t.replace(/["]/g, ''))
        .filter(t => t.length > 1);
    if (terms.length === 0) return [];
    const match = terms.map(t => `"${t}"`).join(' OR ');
    try {
        const rows = await database.getAllAsync<{ rowid: number }>(
            'SELECT rowid FROM memories_fts WHERE memories_fts MATCH ? ORDER BY rank LIMIT ?',
            match, limit,
        );
        return rows.map((row, i) => ({ rowid: row.rowid, rank: i }));
    } catch {
        return [];
    }
};

// Hybrid retrieval: semantic (vector KNN) + lexical (FTS5 BM25), merged with
// Reciprocal Rank Fusion. Lexical search carries exact names/dates that pure
// vector search misses — especially with a non-multilingual embedding model.
export const searchMemories = async (
    queryText: string,
    queryVector: Float32Array,
    topK: number = SEARCH_CONFIG.topK,
): Promise<Memory[]> => {
    const poolSize = topK * 4;
    const [vecRows, ftsRows] = await Promise.all([
        vectorSearch(queryVector, poolSize),
        lexicalSearch(queryText, poolSize),
    ]);

    const scores = new Map<number, number>();
    for (const { rowid, rank } of [...vecRows, ...ftsRows]) {
        scores.set(rowid, (scores.get(rowid) ?? 0) + 1 / (SEARCH_CONFIG.rrfK + rank + 1));
    }
    const topRowids = [...scores.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, topK)
        .map(([rowid]) => rowid);
    if (topRowids.length === 0) return [];

    const database = await getDb();
    const placeholders = topRowids.map(() => '?').join(',');
    const rows = await database.getAllAsync<{
        rowid: number; id: string; content: string; created_at: number; metadata: string;
    }>(
        `SELECT rowid, id, content, created_at, metadata FROM memories WHERE rowid IN (${placeholders})`,
        ...topRowids,
    );
    const byRowid = new Map(rows.map(row => [row.rowid, row]));
    return topRowids
        .map(rowid => byRowid.get(rowid))
        .filter((row): row is NonNullable<typeof row> => row !== undefined)
        .map(row => ({
            rowid: row.rowid,
            id: row.id,
            content: row.content,
            createdAt: row.created_at,
            metadata: row.metadata,
        }));
};
