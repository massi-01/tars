const { OllamaEmbeddings } = require("@langchain/ollama");
const { Embeddings } = require("@langchain/core/embeddings");
const { StubEmbeddings } = require("../stubs/stubEmbeddings.js");
const { EMBEDDING_MODEL } = require("../config/constants.js");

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
            : new OllamaEmbeddings({ model: EMBEDDING_MODEL, baseUrl: this.getBaseUrl() });
    }

    embedDocuments(documents) {
        return this.current().embedDocuments(documents);
    }

    embedQuery(query) {
        return this.current().embedQuery(query);
    }
}

module.exports = { ConfigurableEmbeddings };
