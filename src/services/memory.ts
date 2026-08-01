import * as Crypto from 'expo-crypto';
import { insertMemory, searchMemories, Memory } from '../db';
import { embeddingService } from './embeddings';
import { getLLMService } from './llm';

// Orchestrates the two core flows so screens stay thin.

export const storeMemory = async (transcript: string): Promise<void> => {
    const text = transcript.trim();
    if (!text) throw new Error('Empty transcript');
    const vector = await embeddingService.embed(text);
    const id = Crypto.randomUUID();
    // TODO(phase 2): enrich metadata (entities, topic, one-line summary) with
    // the LLM at ingest time for sharper retrieval.
    await insertMemory(id, text, vector, { type: 'voice_memory' });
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
    const llm = getLLMService();
    const answer = await llm.generateAnswer(
        text,
        sources.map(m => ({ content: m.content, createdAt: m.createdAt })),
    );
    return { answer, sources };
};
