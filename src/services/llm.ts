import Anthropic from '@anthropic-ai/sdk';
import { LLM_CONFIG } from '../config';
import { generateOnDevice, isOnDeviceLlmAvailable } from '../../modules/on-device-llm';

export interface RetrievedMemory {
    content: string;
    createdAt: number;
}

export interface MemoryEnrichment {
    summary: string;
    entities: string[];
    topics: string[];
}

export interface LLMService {
    readonly name: string;
    generateAnswer(question: string, memories: RetrievedMemory[]): Promise<string>;
    // Ingest-time enrichment; null when this backend cannot generate.
    extractMetadata(text: string): Promise<MemoryEnrichment | null>;
}

const ANSWER_INSTRUCTIONS =
    'You are the voice of a personal memory assistant. Answer the question using only ' +
    'the provided memories, in the same language as the question. If the memories do ' +
    'not contain the answer, say so briefly. Keep answers short and conversational.';

const EXTRACT_INSTRUCTIONS =
    'You extract structured metadata from a personal voice memory. Reply with ONLY a JSON ' +
    'object, no prose, with keys: "summary" (one short sentence, same language as the ' +
    'memory), "entities" (array of proper nouns: people, places, organizations), and ' +
    '"topics" (array of 1-3 short topic tags).';

const formatMemories = (memories: RetrievedMemory[]): string =>
    memories.map(m => `[${new Date(m.createdAt).toISOString()}] ${m.content}`).join('\n');

const parseEnrichment = (raw: string): MemoryEnrichment | null => {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
        const parsed = JSON.parse(raw.slice(start, end + 1));
        return {
            summary: typeof parsed.summary === 'string' ? parsed.summary : '',
            entities: Array.isArray(parsed.entities) ? parsed.entities.map(String) : [],
            topics: Array.isArray(parsed.topics) ? parsed.topics.map(String) : [],
        };
    } catch {
        return null;
    }
};

// No-network fallback: presents the retrieved memories directly. Keeps the
// whole pipeline usable (and fully private) without any generative backend.
class LocalTemplateLLM implements LLMService {
    readonly name = 'local-template';

    async generateAnswer(_question: string, memories: RetrievedMemory[]): Promise<string> {
        if (memories.length === 0) {
            return 'No encontré recuerdos relacionados con tu pregunta.';
        }
        const lines = memories.map(m => {
            const date = new Date(m.createdAt).toLocaleDateString();
            return `• (${date}) ${m.content}`;
        });
        return `Esto es lo que recuerdo relacionado con tu pregunta:\n\n${lines.join('\n\n')}`;
    }

    async extractMetadata(): Promise<MemoryEnrichment | null> {
        return null;
    }
}

// System model on the device: Apple Foundation Models (iOS 26+) or Gemini
// Nano via ML Kit's Prompt API (supported Android devices). Free, offline,
// fully private.
class OnDeviceLLM implements LLMService {
    readonly name = 'on-device';

    generateAnswer(question: string, memories: RetrievedMemory[]): Promise<string> {
        return generateOnDevice(
            ANSWER_INSTRUCTIONS,
            `Memories:\n${formatMemories(memories)}\n\nQuestion: ${question}`,
        );
    }

    async extractMetadata(text: string): Promise<MemoryEnrichment | null> {
        const raw = await generateOnDevice(EXTRACT_INSTRUCTIONS, `Memory:\n${text}`);
        return parseEnrichment(raw);
    }
}

class AnthropicLLM implements LLMService {
    readonly name = 'anthropic';

    private client = new Anthropic({
        apiKey: LLM_CONFIG.anthropicApiKey,
        dangerouslyAllowBrowser: true,
    });

    private async complete(system: string, user: string): Promise<string | null> {
        const response = await this.client.beta.messages.create({
            model: LLM_CONFIG.model,
            max_tokens: LLM_CONFIG.maxTokens,
            betas: ['server-side-fallback-2026-07-01'],
            // `fallbacks` postdates this SDK version's typings; the API accepts
            // it with the beta header above. It reruns classifier-declined
            // requests on Anthropic's recommended fallback model server-side.
            ...({ fallbacks: 'default' } as object),
            system,
            messages: [{ role: 'user', content: user }],
        });
        if (response.stop_reason === 'refusal') return null;
        const text = response.content
            .filter(block => block.type === 'text')
            .map(block => block.text)
            .join('');
        return text || null;
    }

    async generateAnswer(question: string, memories: RetrievedMemory[]): Promise<string> {
        const text = await this.complete(
            ANSWER_INSTRUCTIONS,
            `Memories:\n${formatMemories(memories)}\n\nQuestion: ${question}`,
        );
        return text ?? 'No pude generar una respuesta para esa pregunta.';
    }

    async extractMetadata(text: string): Promise<MemoryEnrichment | null> {
        const raw = await this.complete(EXTRACT_INSTRUCTIONS, `Memory:\n${text}`);
        return raw ? parseEnrichment(raw) : null;
    }
}

let resolved: LLMService | null = null;

// Backend order: on-device system model → Anthropic API (if key configured)
// → local no-network formatter. Resolved once per app session.
export const resolveLLMService = async (): Promise<LLMService> => {
    if (resolved) return resolved;
    if (await isOnDeviceLlmAvailable()) {
        resolved = new OnDeviceLLM();
    } else if (LLM_CONFIG.anthropicApiKey) {
        resolved = new AnthropicLLM();
    } else {
        resolved = new LocalTemplateLLM();
    }
    console.log(`LLM backend: ${resolved.name}`);
    return resolved;
};
