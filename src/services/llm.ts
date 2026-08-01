import Anthropic from '@anthropic-ai/sdk';
import { LLM_CONFIG } from '../config';

export interface RetrievedMemory {
    content: string;
    createdAt: number;
}

export interface LLMService {
    generateAnswer(question: string, memories: RetrievedMemory[]): Promise<string>;
}

// No-network fallback: presents the retrieved memories directly. Keeps the
// whole pipeline usable (and fully private) without any API key.
class LocalTemplateLLM implements LLMService {
    async generateAnswer(question: string, memories: RetrievedMemory[]): Promise<string> {
        if (memories.length === 0) {
            return 'No encontré recuerdos relacionados con tu pregunta.';
        }
        const lines = memories.map(m => {
            const date = new Date(m.createdAt).toLocaleDateString();
            return `• (${date}) ${m.content}`;
        });
        return `Esto es lo que recuerdo relacionado con tu pregunta:\n\n${lines.join('\n\n')}`;
    }
}

class AnthropicLLM implements LLMService {
    private client = new Anthropic({
        apiKey: LLM_CONFIG.anthropicApiKey,
        dangerouslyAllowBrowser: true,
    });

    async generateAnswer(question: string, memories: RetrievedMemory[]): Promise<string> {
        const context = memories
            .map(m => `[${new Date(m.createdAt).toISOString()}] ${m.content}`)
            .join('\n');

        const response = await this.client.beta.messages.create({
            model: LLM_CONFIG.model,
            max_tokens: LLM_CONFIG.maxTokens,
            betas: ['server-side-fallback-2026-07-01'],
            // `fallbacks` postdates this SDK version's typings; the API accepts
            // it with the beta header above. It reruns classifier-declined
            // requests on Anthropic's recommended fallback model server-side.
            ...({ fallbacks: 'default' } as object),
            system:
                'You are the voice of a personal memory assistant. Answer the question using only ' +
                'the provided memories, in the same language as the question. If the memories do ' +
                'not contain the answer, say so briefly. Keep answers short and conversational.',
            messages: [
                {
                    role: 'user',
                    content: `Memories:\n${context}\n\nQuestion: ${question}`,
                },
            ],
        });

        if (response.stop_reason === 'refusal') {
            return 'No pude generar una respuesta para esa pregunta.';
        }
        const text = response.content
            .filter(block => block.type === 'text')
            .map(block => block.text)
            .join('');
        return text || 'No pude generar una respuesta.';
    }
}

export const getLLMService = (): LLMService =>
    LLM_CONFIG.anthropicApiKey ? new AnthropicLLM() : new LocalTemplateLLM();
