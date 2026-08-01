// Central configuration for the AI stack. Every service reads from here so
// models can be swapped without touching screens or the DB layer.

export type TokenizerKind = 'wordpiece' | 'unigram';

export interface EmbeddingModelConfig {
    id: string; // stored in the DB; changing models triggers a re-index
    modelUrl: string;
    tokenizer: TokenizerKind;
    // vocab.txt for wordpiece, tokenizer.json for unigram
    tokenizerUrl: string;
    dimension: number;
    maxTokens: number;
    lowercase: boolean; // wordpiece only
}

// Multilingual (Spanish included) sentence embeddings. ~118 MB quantized ONNX,
// downloaded once and cached. The Unigram tokenizer implementation is verified
// token-exact against HuggingFace `tokenizers` for this tokenizer.json.
export const EMBEDDING_CONFIG: EmbeddingModelConfig = {
    id: 'paraphrase-multilingual-MiniLM-L12-v2-q8',
    modelUrl: 'https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/main/onnx/model_quantized.onnx',
    tokenizer: 'unigram',
    tokenizerUrl: 'https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/main/tokenizer.json',
    dimension: 384,
    maxTokens: 256,
    lowercase: false,
};

// Lighter English-leaning alternative (~23 MB): swap into EMBEDDING_CONFIG if
// download size matters more than Spanish recall.
export const EMBEDDING_CONFIG_MINILM_EN: EmbeddingModelConfig = {
    id: 'all-MiniLM-L6-v2-q8',
    modelUrl: 'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/onnx/model_quantized.onnx',
    tokenizer: 'wordpiece',
    tokenizerUrl: 'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/vocab.txt',
    dimension: 384,
    maxTokens: 256,
    lowercase: true,
};

export const STT_CONFIG = {
    // BCP-47 tag passed to the OS speech recognizer.
    language: 'es-MX',
    interimResults: true,
    // Keep the original audio of each memory (iOS and Android 13+).
    persistAudio: true,
};

export const LLM_CONFIG = {
    // Backend order: on-device system model (Apple Foundation Models /
    // Gemini Nano) when available → Anthropic API when a key is set → local
    // no-network formatter.
    //
    // NOTE: shipping an API key inside a mobile binary is only acceptable for
    // personal/dev builds. For distribution, proxy the call through a backend.
    anthropicApiKey: '',
    model: 'claude-opus-5',
    maxTokens: 1024,
};

export const SEARCH_CONFIG = {
    topK: 3,
    // Reciprocal Rank Fusion constant for merging vector + lexical rankings.
    rrfK: 60,
};
