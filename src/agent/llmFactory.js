const { LLMType } = require("../config/constants");
const { createOpenAIProvider } = require("./providers/openaiProvider");
const { ollamaProvider, listModels: listOllamaModels } = require("./providers/ollamaProvider");

/**
 * A provider is an object with a single method:
 * createModel({ modelName, apiKey, baseUrl, numCtx, notify }) => Promise<chat model>
 * To support a new one, implement it in ./providers and register it here.
 */
const PROVIDERS = {
    [LLMType.OPENAI]: createOpenAIProvider({ maxTokens: 10000 }),
    [LLMType.DEEPSEEK]: createOpenAIProvider({ maxTokens: 1000 }),
    [LLMType.OLLAMA]: ollamaProvider
};

const LLMFactory = {
    /**
     * @param {string} llmType - one of LLMType
     * @param {object} options
     * @param {string} options.modelName
     * @param {string} [options.apiKey]
     * @param {string} [options.baseUrl]
     * @param {number} [options.numCtx]
     * @param {(message: string) => void} [options.notify] - reports the progress of slow operations
     */
    async createLLM(llmType, options) {
        const provider = PROVIDERS[llmType];
        if (!provider) {
            throw new Error("No valid LLM type provided.");
        }
        return provider.createModel(options);
    },

    async listModels(llmType, options) {
        if (llmType !== LLMType.OLLAMA) {
            throw new Error("Model discovery is only supported for Ollama.");
        }
        return listOllamaModels(options);
    }
};

module.exports = { LLMFactory };
