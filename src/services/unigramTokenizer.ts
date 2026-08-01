// Unigram (SentencePiece) tokenizer for XLM-R-based sentence-transformer
// models, driven by a HuggingFace `tokenizer.json` (model.type === "Unigram").
// Implements Metaspace pre-tokenization + Viterbi segmentation.

export interface UnigramVocab {
    pieces: Map<string, { id: number; score: number }>;
    unkId: number;
    bosId: number; // <s>
    eosId: number; // </s>
    minScore: number;
    maxPieceLength: number;
}

interface TokenizerJson {
    model: {
        type: string;
        unk_id: number;
        vocab: [string, number][];
    };
}

export const parseUnigramVocab = (tokenizerJsonText: string): UnigramVocab => {
    const parsed = JSON.parse(tokenizerJsonText) as TokenizerJson;
    if (parsed.model?.type !== 'Unigram') {
        throw new Error(`Expected Unigram tokenizer, got ${parsed.model?.type}`);
    }
    const pieces = new Map<string, { id: number; score: number }>();
    let minScore = 0;
    let bosId = -1;
    let eosId = -1;
    let maxPieceLength = 1;
    parsed.model.vocab.forEach(([token, score], id) => {
        pieces.set(token, { id, score });
        if (score < minScore) minScore = score;
        if (Array.from(token).length > maxPieceLength) maxPieceLength = Array.from(token).length;
        if (token === '<s>') bosId = id;
        if (token === '</s>') eosId = id;
    });
    if (bosId < 0 || eosId < 0) throw new Error('Vocab is missing <s>/</s>');
    return { pieces, unkId: parsed.model.unk_id, bosId, eosId, minScore, maxPieceLength };
};

const METASPACE = '▁';
// Matches HF tokenizers' Unigram unknown-character penalty.
const UNK_PENALTY = 10;

// Viterbi segmentation of one pre-token into vocab pieces. Characters with no
// vocab entry fall back to <unk> with a penalty; consecutive <unk> merge.
const viterbi = (pretoken: string, vocab: UnigramVocab): number[] => {
    const chars = Array.from(pretoken);
    const n = chars.length;
    // Cumulative code-unit offsets so we can slice the original string.
    const offsets = new Array<number>(n + 1);
    offsets[0] = 0;
    for (let i = 0; i < n; i++) offsets[i + 1] = offsets[i] + chars[i].length;

    const bestScore = new Array<number>(n + 1).fill(-Infinity);
    const bestPrev = new Array<number>(n + 1).fill(-1);
    const bestId = new Array<number>(n + 1).fill(-1);
    bestScore[0] = 0;

    const unkCharScore = vocab.minScore - UNK_PENALTY;
    for (let end = 1; end <= n; end++) {
        for (let start = Math.max(0, end - vocab.maxPieceLength); start < end; start++) {
            if (bestScore[start] === -Infinity) continue;
            const piece = pretoken.slice(offsets[start], offsets[end]);
            const entry = vocab.pieces.get(piece);
            let score: number;
            let id: number;
            if (entry) {
                score = entry.score;
                id = entry.id;
            } else if (end - start === 1) {
                score = unkCharScore;
                id = vocab.unkId;
            } else {
                continue;
            }
            const total = bestScore[start] + score;
            if (total > bestScore[end]) {
                bestScore[end] = total;
                bestPrev[end] = start;
                bestId[end] = id;
            }
        }
    }

    const reversed: number[] = [];
    let pos = n;
    while (pos > 0) {
        reversed.push(bestId[pos]);
        pos = bestPrev[pos];
    }
    reversed.reverse();
    // Merge consecutive <unk> ids, as HF tokenizers does.
    const ids: number[] = [];
    for (const id of reversed) {
        if (id === vocab.unkId && ids[ids.length - 1] === vocab.unkId) continue;
        ids.push(id);
    }
    return ids;
};

export const encodeUnigram = (
    text: string,
    vocab: UnigramVocab,
    maxTokens: number,
): number[] => {
    // The reference normalizer is a precompiled SentencePiece charsmap; NFKC
    // is a close approximation for natural-language input.
    const normalized = text.normalize('NFKC').trim();
    const ids: number[] = [vocab.bosId];
    if (normalized.length > 0) {
        // WhitespaceSplit + Metaspace(add_prefix_space): each word gets a
        // leading METASPACE marker and is segmented independently.
        for (const word of normalized.split(/\s+/)) {
            ids.push(...viterbi(METASPACE + word, vocab));
            if (ids.length >= maxTokens - 1) break;
        }
    }
    ids.length = Math.min(ids.length, maxTokens - 1);
    ids.push(vocab.eosId);
    return ids;
};
