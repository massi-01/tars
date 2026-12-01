const { OllamaEmbeddings } = require("@langchain/ollama");
const { Embeddings } = require("@langchain/core/embeddings");
const { StubEmbeddings } = require("../stubs/stubEmbeddings.js");
const { isStubMode } = require("../config/extensionConfig.js");

const ollamaEmbeddings = new OllamaEmbeddings({
    model: "mxbai-embed-large:335m-v1-fp16",
    baseUrl: "http://localhost:11434",
});

const stubEmbeddings = new StubEmbeddings();

/**
 * Delegates to the stub or to Ollama depending on `tars.stubMode`,
 * evaluated at every call so the setting can be changed without reloading.
 */
class ConfigurableEmbeddings extends Embeddings {
    constructor() {
        super({});
    }

    current() {
        return isStubMode() ? stubEmbeddings : ollamaEmbeddings;
    }

    embedDocuments(documents) {
        return this.current().embedDocuments(documents);
    }

    embedQuery(query) {
        return this.current().embedQuery(query);
    }
}

const embeddings = new ConfigurableEmbeddings();

module.exports = {
    embeddings
}
