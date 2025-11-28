import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

export interface Memory {
    id: string;
    content: string;
    createdAt: number;
    metadata: string; // JSON string
}

export interface Vector {
    memoryId: string;
    vector: number[];
}

export const initDb = async () => {
    if (!db) {
        db = await SQLite.openDatabaseAsync('remembering.db');
    }
    await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      metadata TEXT
    );
    CREATE TABLE IF NOT EXISTS vectors (
      memory_id TEXT NOT NULL,
      vector TEXT NOT NULL,
      FOREIGN KEY (memory_id) REFERENCES memories (id)
    );
  `);
};

export const insertMemory = async (id: string, content: string, metadata: object = {}) => {
    if (!db) await initDb();
    await db!.runAsync(
        'INSERT INTO memories (id, content, created_at, metadata) VALUES (?, ?, ?, ?)',
        id, content, Date.now(), JSON.stringify(metadata)
    );
};

export const insertVector = async (memoryId: string, vector: number[]) => {
    if (!db) await initDb();
    await db!.runAsync(
        'INSERT INTO vectors (memory_id, vector) VALUES (?, ?)',
        memoryId, JSON.stringify(vector)
    );
};

export const getAllMemories = async (): Promise<Memory[]> => {
    if (!db) await initDb();
    const allRows = await db!.getAllAsync('SELECT * FROM memories ORDER BY created_at DESC');
    // Map rows to match Memory interface if needed, but column names match
    return allRows as Memory[];
};

export const getAllVectors = async (): Promise<{ memoryId: string; vector: number[] }[]> => {
    if (!db) await initDb();
    const allRows = await db!.getAllAsync('SELECT * FROM vectors');
    return allRows.map((row: any) => ({
        memoryId: row.memory_id,
        vector: JSON.parse(row.vector)
    }));
};
