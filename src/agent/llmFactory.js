const { ChatOllama } = require("@langchain/ollama");
const { ChatOpenAI } = require("@langchain/openai");
const { LLMType } = require("./agentState");
const vscode = require('vscode');
const fetch = require('node-fetch');

const LLMFactory = {
    createLLM: async function (llmType, modelName, apiKey, options = {}) {
        switch (llmType) {
            case LLMType.OLLAMA:
                return await initializeOllamaModel(modelName, options);

            case LLMType.OPENAI:
                return new ChatOpenAI({
                    apiKey: apiKey,
                    model: modelName,
                    temperature: 0,
                    maxTokens: 10000,
                    maxRetries: 5
                });

            case LLMType.DEEPSEEK:
                return new ChatOpenAI({
                    apiKey: apiKey,
                    model: modelName,
                    temperature: 0,
                    maxTokens: 1000,
                    maxRetries: 5
                });

            default:
                throw new Error("No valid LLM type provided.");
        }
    }
};

async function initializeOllamaModel(modelName, options = {}) {
    const baseUrl = options.baseUrl || "http://localhost:11434";
    const numCtx = typeof options.numCtx === "number" ? options.numCtx : 4096;

    try {
        const pingResponse = await fetch(baseUrl);
        if (!pingResponse.ok) {
            vscode.window.showErrorMessage(`Ollama is not running on ${baseUrl}`);
            return null;
        }

        const tagsRes = await fetch(`${baseUrl}/api/tags`);
        const tagsJson = await tagsRes.json();
        const availableModels = (tagsJson.models || []).map((m) => m.name);

        if (!availableModels.includes(modelName)) {
            vscode.window.showInformationMessage(`Pulling Ollama model: ${modelName}\n It may require some time.`);
            const pullRes = await fetch(`${baseUrl}/api/pull`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: modelName })
            });

            if (!pullRes.ok) {
                throw new Error("Error downloading Ollama model.");
            }

            vscode.window.showInformationMessage(`Model "${modelName}" successfully downloaded.`);
        }

        return new ChatOllama({
            baseUrl,
            model: modelName,
            numCtx,
            temperature: 0
        });
    } catch (err) {
        vscode.window.showErrorMessage("Errore con Ollama: " + err.message);
        return null;
    }
}

module.exports = { LLMFactory };