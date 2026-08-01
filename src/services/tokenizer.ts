// Minimal BERT-style WordPiece tokenizer, enough to feed sentence-transformer
// ONNX models (all-MiniLM-L6-v2 and other BERT-vocab models).

export interface WordPieceVocab {
    tokenToId: Map<string, number>;
    clsId: number;
    sepId: number;
    unkId: number;
    padId: number;
}

export const parseVocab = (vocabText: string): WordPieceVocab => {
    const tokenToId = new Map<string, number>();
    const lines = vocabText.split('\n');
    for (let i = 0; i < lines.length; i++) {
        const token = lines[i].trim();
        if (token.length > 0) tokenToId.set(token, i);
    }
    const require = (token: string): number => {
        const id = tokenToId.get(token);
        if (id === undefined) throw new Error(`Vocab is missing special token ${token}`);
        return id;
    };
    return {
        tokenToId,
        clsId: require('[CLS]'),
        sepId: require('[SEP]'),
        unkId: require('[UNK]'),
        padId: require('[PAD]'),
    };
};

const isPunctuation = (ch: string): boolean => {
    const code = ch.charCodeAt(0);
    if (
        (code >= 33 && code <= 47) ||
        (code >= 58 && code <= 64) ||
        (code >= 91 && code <= 96) ||
        (code >= 123 && code <= 126)
    ) {
        return true;
    }
    return /[\p{P}\p{S}]/u.test(ch);
};

// Basic tokenization: whitespace split + punctuation isolation, mirroring
// BertTokenizer's BasicTokenizer (accent stripping for uncased models).
const basicTokenize = (text: string, lowercase: boolean): string[] => {
    let normalized = text.trim();
    if (lowercase) {
        normalized = normalized
            .toLowerCase()
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '');
    }
    const tokens: string[] = [];
    let current = '';
    for (const ch of normalized) {
        if (/\s/.test(ch)) {
            if (current) tokens.push(current);
            current = '';
        } else if (isPunctuation(ch)) {
            if (current) tokens.push(current);
            current = '';
            tokens.push(ch);
        } else {
            current += ch;
        }
    }
    if (current) tokens.push(current);
    return tokens;
};

// Greedy longest-match-first subword split.
const wordPieceSplit = (word: string, vocab: WordPieceVocab): number[] => {
    const MAX_CHARS = 100;
    if (word.length > MAX_CHARS) return [vocab.unkId];

    const ids: number[] = [];
    let start = 0;
    while (start < word.length) {
        let end = word.length;
        let found: number | undefined;
        while (start < end) {
            const piece = (start > 0 ? '##' : '') + word.slice(start, end);
            const id = vocab.tokenToId.get(piece);
            if (id !== undefined) {
                found = id;
                break;
            }
            end -= 1;
        }
        if (found === undefined) return [vocab.unkId];
        ids.push(found);
        start = end;
    }
    return ids;
};

export const encode = (
    text: string,
    vocab: WordPieceVocab,
    maxTokens: number,
    lowercase: boolean,
): number[] => {
    const ids: number[] = [vocab.clsId];
    for (const word of basicTokenize(text, lowercase)) {
        ids.push(...wordPieceSplit(word, vocab));
        if (ids.length >= maxTokens - 1) break;
    }
    ids.length = Math.min(ids.length, maxTokens - 1);
    ids.push(vocab.sepId);
    return ids;
};
