const { ChatOpenAI } = require("@langchain/openai");

/** Creates a provider for the models exposed through the OpenAI client. */
function createOpenAIProvider({ maxTokens }) {
    return {
        async createModel({ modelName, apiKey }) {
            return new ChatOpenAI({
                apiKey,
                model: modelName,
                temperature: 0,
                maxTokens,
                maxRetries: 5
            });
        }
    };
}

module.exports = { createOpenAIProvider };
