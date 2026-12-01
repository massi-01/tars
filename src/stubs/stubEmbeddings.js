const { Embeddings } = require("@langchain/core/embeddings");
const crypto = require("crypto");

const DIMENSIONS = 256;

/**
 * Deterministic embeddings that do not need Ollama: each token is hashed into
 * one of DIMENSIONS buckets (bag of words), then the vector is L2-normalized.
 * Texts sharing words get a higher cosine similarity, so retrieval returns
 * meaningful chunks for the demo.
 */
class StubEmbeddings extends Embeddings {
    constructor() {
        super({});
    }

    embedText(text) {
        const vector = new Array(DIMENSIONS).fill(0);
        const tokens = (text || "").toLowerCase().split(/[^a-z0-9_]+/).filter(Boolean);
        for (const token of tokens) {
            const bucket = crypto.createHash("md5").update(token).digest().readUInt32BE(0) % DIMENSIONS;
            vector[bucket] += 1;
        }
        const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)) || 1;
        return vector.map(v => v / norm);
    }

    async embedDocuments(documents) {
        return documents.map(doc => this.embedText(doc));
    }

    async embedQuery(query) {
        return this.embedText(query);
    }
}

module.exports = { StubEmbeddings };
