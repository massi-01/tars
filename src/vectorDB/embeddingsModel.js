const { OllamaEmbeddings } = require("@langchain/ollama");
const { Embeddings } = require("@langchain/core/embeddings");
const { StubEmbeddings } = require("../stubs/stubEmbeddings.js");
const { EMBEDDING_MODEL } = require("../config/constants.js");
const { configureOllamaNodeFetch } = require("../agent/providers/ollamaTransport");
const { logger } = require("../utils/logger");
const { performance } = require("perf_hooks");

const EMBEDDING_BATCH_SIZE = 8;

class TarsOllamaEmbeddings extends OllamaEmbeddings {
    constructor(options) {
        super(options);
        configureOllamaNodeFetch(this.client, { subsystem: "retriever", timeout: 300000 });
    }

    async embeddingWithRetry(texts) {
        const startedAt = performance.now();
        logger.info("retriever", `Requesting embeddings for ${texts.length} text chunk(s) with ${this.model}.`);
        const embeddings = [];
        const batchCount = Math.ceil(texts.length / EMBEDDING_BATCH_SIZE);
        let currentBatch = 0;
        try {
            for (let start = 0; start < texts.length; start += EMBEDDING_BATCH_SIZE) {
                currentBatch += 1;
                const batch = texts.slice(start, start + EMBEDDING_BATCH_SIZE);
                logger.info(
                    "retriever",
                    `Submitting embedding batch ${currentBatch}/${batchCount} (${batch.length} chunk(s)).`
                );
                const batchEmbeddings = await super.embeddingWithRetry(batch);
                embeddings.push(...batchEmbeddings);
                logger.info("retriever", `Embedding batch ${currentBatch}/${batchCount} completed.`);
            }
            logger.info(
                "retriever",
                `Received ${embeddings.length} embeddings in ${Math.round(performance.now() - startedAt)} ms.`
            );
            return embeddings;
        } catch (error) {
            logger.error(
                "retriever",
                `Embedding batch ${currentBatch}/${batchCount} failed after ${Math.round(performance.now() - startedAt)} ms: ${error.message}`
            );
            throw error;
        }
    }
}

/**
 * Delegates to the stub or to Ollama. The settings are read at every call,
 * so they can be changed without reloading the extension.
 */
class ConfigurableEmbeddings extends Embeddings {
    /**
     * @param {object} deps
     * @param {() => boolean} deps.isStubMode
     * @param {() => string} deps.getBaseUrl - address of the Ollama server
     */
    constructor({ isStubMode, getBaseUrl }) {
        super({});
        this.isStubMode = isStubMode;
        this.getBaseUrl = getBaseUrl;
    }

    current() {
        return this.isStubMode()
            ? new StubEmbeddings()
            : new TarsOllamaEmbeddings({
                model: EMBEDDING_MODEL,
                baseUrl: this.getBaseUrl(),
                truncate: true
            });
    }

    embedDocuments(documents) {
        return this.current().embedDocuments(documents);
    }

    embedQuery(query) {
        return this.current().embedQuery(query);
    }
}

module.exports = { ConfigurableEmbeddings };
