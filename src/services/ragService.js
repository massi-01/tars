const { MemoryVectorStore } = require('langchain/vectorstores/memory');
const { logger } = require('../utils/logger');

const DEFAULT_RESULTS = 3;

/** Indexing and retrieval of the project documentation. */
class RagService {
    /**
     * @param {object} deps
     * @param {import('@langchain/core/embeddings').Embeddings} deps.embeddings
     * @param {number} [deps.maxResults] - chunks returned for each query
     */
    constructor({ embeddings, maxResults = DEFAULT_RESULTS }) {
        this.maxResults = maxResults;
        this.vectorStore = new MemoryVectorStore(embeddings);
    }

    async addDocuments(documents) {
        await this.vectorStore.addDocuments(documents);
    }

    /**
     * @param {string} query
     * @returns {Promise<string[]>} the text of the most similar chunks, or an empty list
     * when the embedding service is not available (explanations work without RAG)
     */
    async retrieve(query) {
        if (this.vectorStore.memoryVectors.length === 0) {
            logger.info('retriever', 'No indexed documents; skipping RAG retrieval.');
            return [];
        }
        try {
            const results = await this.vectorStore.similaritySearchWithScore(query, this.maxResults);
            return results.map(([document]) => document.pageContent);
        } catch (error) {
            logger.warn('retriever', `Failed to retrieve documents: ${error.message}`);
            return [];
        }
    }

    flush() {
        this.vectorStore.memoryVectors = [];
    }
}

module.exports = { RagService };
