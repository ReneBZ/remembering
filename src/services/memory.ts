import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import {
    clearIndexes,
    getMemoriesMissingIndex,
    getMetaValue,
    indexMemory,
    insertMemory,
    searchMemories,
    setMetaValue,
    Memory,
} from '../db';
import { embeddingService } from './embeddings';
import { MemoryEnrichment, resolveLLMService } from './llm';

// Orchestrates the core flows so screens stay thin.

export interface MemoryMetadata {
    type: string;
    audioUri?: string;
    summary?: string;
    entities?: string[];
    topics?: string[];
}

const parseMetadata = (raw: string): MemoryMetadata => {
    try {
        return JSON.parse(raw) as MemoryMetadata;
    } catch {
        return { type: 'voice_memory' };
    }
};

// FTS document: transcript plus LLM-extracted summary/entities/topics, so
// lexical search also hits normalized names and topics.
const buildFtsText = (content: string, meta: MemoryMetadata): string =>
    [content, meta.summary, ...(meta.entities ?? []), ...(meta.topics ?? [])]
        .filter(Boolean)
        .join('\n');

const persistAudio = async (tempUri: string, id: string): Promise<string | undefined> => {
    try {
        const dir = `${FileSystem.documentDirectory}recordings/`;
        await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
        const extMatch = /\.[A-Za-z0-9]+$/.exec(tempUri);
        const target = `${dir}${id}${extMatch ? extMatch[0] : '.caf'}`;
        await FileSystem.moveAsync({ from: tempUri, to: target });
        return target;
    } catch (err) {
        console.warn('Could not persist recording audio:', err);
        return undefined;
    }
};

export const storeMemory = async (transcript: string, audioUri?: string): Promise<void> => {
    const text = transcript.trim();
    if (!text) throw new Error('Empty transcript');

    const id = Crypto.randomUUID();
    const metadata: MemoryMetadata = { type: 'voice_memory' };

    if (audioUri) {
        metadata.audioUri = await persistAudio(audioUri, id);
    }

    // Best-effort enrichment: only generative backends produce it, and a
    // failure must never block saving the memory itself.
    let enrichment: MemoryEnrichment | null = null;
    try {
        const llm = await resolveLLMService();
        enrichment = await llm.extractMetadata(text);
    } catch (err) {
        console.warn('Metadata enrichment failed:', err);
    }
    if (enrichment) {
        if (enrichment.summary) metadata.summary = enrichment.summary;
        if (enrichment.entities.length) metadata.entities = enrichment.entities;
        if (enrichment.topics.length) metadata.topics = enrichment.topics;
    }

    const vector = await embeddingService.embed(text);
    await insertMemory(id, text, vector, metadata, buildFtsText(text, metadata));
};

export interface MemoryAnswer {
    answer: string;
    sources: Memory[];
}

export const askMemories = async (question: string): Promise<MemoryAnswer> => {
    const text = question.trim();
    if (!text) throw new Error('Empty question');
    const vector = await embeddingService.embed(text);
    const sources = await searchMemories(text, vector);
    const llm = await resolveLLMService();
    const answer = await llm.generateAnswer(
        text,
        sources.map(m => ({ content: m.content, createdAt: m.createdAt })),
    );
    return { answer, sources };
};

const EMBEDDING_MODEL_KEY = 'embedding_model';

// Keeps the derived indexes consistent with the configured embedding model:
// clears and re-embeds everything when the model changes (also covers rows
// migrated from the v1 schema, whose mock vectors were dropped). Runs in the
// background at app start; embedding the backlog downloads the model on
// first use.
export const ensureIndexUpToDate = async (): Promise<void> => {
    const storedModel = await getMetaValue(EMBEDDING_MODEL_KEY);
    if (storedModel !== embeddingService.modelId) {
        await clearIndexes();
    }
    const missing = await getMemoriesMissingIndex();
    for (const memory of missing) {
        const meta = parseMetadata(memory.metadata);
        const vector = await embeddingService.embed(memory.content);
        await indexMemory(memory.rowid, vector, buildFtsText(memory.content, meta));
    }
    await setMetaValue(EMBEDDING_MODEL_KEY, embeddingService.modelId);
};
