const { ChatOllama } = require("@langchain/ollama");
const fetch = require('node-fetch');
const { DEFAULT_OLLAMA_URL, DEFAULT_NUM_CTX } = require("../../config/constants");

async function request(url, options) {
    let response;
    try {
        response = await fetch(url, options);
    } catch (error) {
        throw new Error(`Ollama is not reachable on ${url}: ${error.message}`);
    }
    if (!response.ok) {
        throw new Error(`Ollama request failed: ${url} (status ${response.status})`);
    }
    return response;
}

/** Local open-weight models. Not selectable in the configuration view until CR2. */
const ollamaProvider = {
    async createModel({ modelName, baseUrl = DEFAULT_OLLAMA_URL, numCtx = DEFAULT_NUM_CTX, notify = () => { } }) {
        const { models = [] } = await (await request(`${baseUrl}/api/tags`)).json();

        if (!models.some(model => model.name === modelName)) {
            notify(`Pulling Ollama model: ${modelName}\n It may require some time.`);
            await request(`${baseUrl}/api/pull`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: modelName, stream: false })
            });
            notify(`Model "${modelName}" successfully downloaded.`);
        }

        return new ChatOllama({ baseUrl, model: modelName, numCtx, temperature: 0 });
    }
};

module.exports = { ollamaProvider };
