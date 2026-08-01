// Central configuration for the AI stack. Every service reads from here so
// models can be swapped without touching screens or the DB layer.

export const EMBEDDING_CONFIG = {
    // all-MiniLM-L6-v2 (quantized ONNX + WordPiece vocab). English-leaning but
    // small (~23 MB) and works with the on-device WordPiece tokenizer. Spanish
    // recall is covered primarily by the FTS5 half of hybrid search; swap this
    // for a multilingual WordPiece model once one is validated.
    modelUrl: 'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/onnx/model_quantized.onnx',
    vocabUrl: 'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/vocab.txt',
    dimension: 384,
    maxTokens: 256,
    lowercase: true,
};

export const STT_CONFIG = {
    // BCP-47 tag passed to the OS speech recognizer.
    language: 'es-MX',
    interimResults: true,
};

export const LLM_CONFIG = {
    // Leave apiKey empty to use the local (no-network) fallback that formats
    // retrieved memories without generation. Setting a key enables answer
    // generation through the Anthropic API.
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
