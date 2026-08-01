import * as FileSystem from 'expo-file-system/legacy';
import { InferenceSession, Tensor } from 'onnxruntime-react-native';
import { EMBEDDING_CONFIG } from '../config';
import { encode as encodeWordPiece, parseVocab, WordPieceVocab } from './tokenizer';
import { encodeUnigram, parseUnigramVocab, UnigramVocab } from './unigramTokenizer';

export interface EmbeddingService {
    embed(text: string): Promise<Float32Array>;
    readonly dimension: number;
    readonly modelId: string;
}

const stripScheme = (uri: string): string => uri.replace(/^file:\/\//, '');

const ensureDownloaded = async (url: string, filename: string): Promise<string> => {
    const dir = `${FileSystem.documentDirectory}models/`;
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
    const target = dir + filename;
    const info = await FileSystem.getInfoAsync(target);
    if (!info.exists) {
        const result = await FileSystem.downloadAsync(url, target);
        if (result.status !== 200) {
            await FileSystem.deleteAsync(target, { idempotent: true });
            throw new Error(`Failed to download ${url} (HTTP ${result.status})`);
        }
    }
    return target;
};

const l2Normalize = (vector: Float32Array): Float32Array => {
    let norm = 0;
    for (let i = 0; i < vector.length; i++) norm += vector[i] * vector[i];
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < vector.length; i++) vector[i] /= norm;
    return vector;
};

type Tokenizer = (text: string) => number[];

// Sentence embeddings via a local ONNX transformer: tokenize → forward pass →
// attention-masked mean pooling → L2 normalize. Model and tokenizer data are
// downloaded once and cached in the app's document directory.
class OnnxEmbeddingService implements EmbeddingService {
    readonly dimension = EMBEDDING_CONFIG.dimension;
    readonly modelId = EMBEDDING_CONFIG.id;
    private session: InferenceSession | null = null;
    private tokenize: Tokenizer | null = null;
    private initPromise: Promise<void> | null = null;

    private init(): Promise<void> {
        if (!this.initPromise) {
            this.initPromise = (async () => {
                const tokenizerFile =
                    EMBEDDING_CONFIG.tokenizer === 'unigram' ? 'tokenizer.json' : 'vocab.txt';
                const [modelPath, tokenizerPath] = await Promise.all([
                    ensureDownloaded(EMBEDDING_CONFIG.modelUrl, `${EMBEDDING_CONFIG.id}.onnx`),
                    ensureDownloaded(EMBEDDING_CONFIG.tokenizerUrl, `${EMBEDDING_CONFIG.id}-${tokenizerFile}`),
                ]);
                const tokenizerText = await FileSystem.readAsStringAsync(tokenizerPath);
                if (EMBEDDING_CONFIG.tokenizer === 'unigram') {
                    const vocab: UnigramVocab = parseUnigramVocab(tokenizerText);
                    this.tokenize = text => encodeUnigram(text, vocab, EMBEDDING_CONFIG.maxTokens);
                } else {
                    const vocab: WordPieceVocab = parseVocab(tokenizerText);
                    this.tokenize = text =>
                        encodeWordPiece(text, vocab, EMBEDDING_CONFIG.maxTokens, EMBEDDING_CONFIG.lowercase);
                }
                this.session = await InferenceSession.create(stripScheme(modelPath));
            })().catch(err => {
                this.initPromise = null;
                throw err;
            });
        }
        return this.initPromise;
    }

    async embed(text: string): Promise<Float32Array> {
        await this.init();
        const session = this.session!;
        const ids = this.tokenize!(text);
        const len = ids.length;
        const shape = [1, len];
        const inputIds = new Tensor('int64', BigInt64Array.from(ids.map(id => BigInt(id))), shape);
        const attentionMask = new Tensor('int64', BigInt64Array.from(ids.map(() => 1n)), shape);

        // Feeds are built from the session's declared inputs, so models with
        // or without token_type_ids (BERT vs XLM-R) both work.
        const feeds: Record<string, Tensor> = {};
        for (const name of session.inputNames) {
            if (name === 'input_ids') feeds[name] = inputIds;
            else if (name === 'attention_mask') feeds[name] = attentionMask;
            else if (name === 'token_type_ids') {
                feeds[name] = new Tensor('int64', BigInt64Array.from(ids.map(() => 0n)), shape);
            }
        }

        const results = await session.run(feeds);
        const output = results[session.outputNames[0]];
        const hidden = output.data as Float32Array;
        const hiddenSize = this.dimension;

        // Mean pooling over the sequence axis (all tokens have mask 1 here).
        const pooled = new Float32Array(hiddenSize);
        for (let t = 0; t < len; t++) {
            for (let h = 0; h < hiddenSize; h++) {
                pooled[h] += hidden[t * hiddenSize + h];
            }
        }
        for (let h = 0; h < hiddenSize; h++) pooled[h] /= len;

        return l2Normalize(pooled);
    }
}

export const embeddingService: EmbeddingService = new OnnxEmbeddingService();
