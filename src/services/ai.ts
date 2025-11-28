// Interfaces for AI services to allow easy swapping of implementations

export interface STTService {
    transcribe(audioUri: string): Promise<string>;
}

export interface EmbeddingService {
    embed(text: string): Promise<number[]>;
}

export interface LLMService {
    generateAnswer(prompt: string): Promise<string>;
}

// --- Mock / Placeholder Implementations ---

export const MockSTT: STTService = {
    transcribe: async (audioUri: string) => {
        console.log('Transcribing audio from:', audioUri);
        // Simulate network/processing delay
        await new Promise(resolve => setTimeout(resolve, 1000));
        return "This is a simulated transcription of the recorded memory. In a real app, this would be the output of Whisper.";
    }
};

export const MockEmbeddings: EmbeddingService = {
    embed: async (text: string) => {
        console.log('Embedding text:', text);
        // Return a random vector of dimension 384 (e.g., MiniLM)
        return Array.from({ length: 384 }, () => Math.random());
    }
};

export const MockLLM: LLMService = {
    generateAnswer: async (prompt: string) => {
        console.log('Generating answer for prompt:', prompt);
        await new Promise(resolve => setTimeout(resolve, 1000));
        return "This is a simulated answer based on the retrieved memories. The system found relevant context and is answering your question.";
    }
};

// --- Vector Search Logic ---

export const cosineSimilarity = (vecA: number[], vecB: number[]) => {
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        normA += vecA[i] * vecA[i];
        normB += vecB[i] * vecB[i];
    }
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};
