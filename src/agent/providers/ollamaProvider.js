const { ChatOllama } = require("@langchain/ollama");
const fetch = require('node-fetch');
const { DEFAULT_OLLAMA_URL, DEFAULT_NUM_CTX } = require("../../config/constants");
const { logger } = require("../../utils/logger");
const { configureOllamaNodeFetch } = require("./ollamaTransport");

const OLLAMA_PULL_TIMEOUT = 30 * 60 * 1000;

class TarsChatOllama extends ChatOllama {
    constructor(options) {
        super(options);
        configureOllamaNodeFetch(this.client, { subsystem: "agent", timeout: 120000 });
    }

    invocationParams(options) {
        return { ...super.invocationParams(options), think: false };
    }

    async *_streamResponseChunks(messages, options, runManager) {
        logger.info("agent", "Ollama client is opening the chat request.");
        try {
            yield* super._streamResponseChunks(messages, options, runManager);
            logger.info("agent", "Ollama chat stream completed.");
        } catch (error) {
            logger.error("agent", `Ollama chat request failed: ${error.message}`);
            throw error;
        }
    }
}

function normalizeBaseUrl(baseUrl = DEFAULT_OLLAMA_URL) {
    let url;
    try {
        url = new URL(baseUrl);
    } catch {
        throw new Error("Ollama host must be a valid HTTP or HTTPS URL.");
    }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        throw new Error("Ollama host must be a valid HTTP or HTTPS URL without credentials.");
    }
    return url.toString().replace(/\/+$/, "");
}

async function request(url, options = {}) {
    let response;
    try {
        response = await fetch(url, { timeout: 10000, ...options });
    } catch (error) {
        throw new Error(`Ollama is not reachable on ${url}: ${error.message}`);
    }
    if (!response.ok) {
        throw new Error(`Ollama request failed: ${url} (status ${response.status})`);
    }
    return response;
}

async function listModels({ baseUrl = DEFAULT_OLLAMA_URL } = {}) {
    const host = normalizeBaseUrl(baseUrl);
    const response = await request(`${host}/api/tags`);
    let data;
    try {
        data = await response.json();
    } catch (error) {
        throw new Error(`Ollama returned invalid model data: ${error.message}`);
    }
    if (!Array.isArray(data?.models)) {
        throw new Error("Ollama returned an invalid model list.");
    }
    return data.models
        .map(model => model?.name)
        .filter(name => typeof name === "string" && name.length > 0);
}

const ollamaProvider = {
    async createModel({ modelName, baseUrl = DEFAULT_OLLAMA_URL, numCtx = DEFAULT_NUM_CTX, notify = () => { } }) {
        const host = normalizeBaseUrl(baseUrl);
        const models = await listModels({ baseUrl: host });

        if (!models.includes(modelName)) {
            notify(`Pulling Ollama model: ${modelName}\n It may require some time.`);
            const response = await request(`${host}/api/pull`, {
                timeout: OLLAMA_PULL_TIMEOUT,
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: modelName, stream: false })
            });
            let result;
            try {
                result = await response.json();
            } catch (error) {
                throw new Error(`Ollama returned an invalid download response: ${error.message}`);
            }
            if (result?.error) {
                throw new Error(`Ollama could not download "${modelName}": ${result.error}`);
            }
            notify(`Model "${modelName}" successfully downloaded.`);
        }

        return new TarsChatOllama({ baseUrl: host, model: modelName, numCtx, temperature: 0 });
    }
};

module.exports = { ollamaProvider, listModels, normalizeBaseUrl };
