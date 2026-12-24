const fetch = require('node-fetch');
const { Readable } = require('stream');
const { logger } = require("../../utils/logger");

function configureOllamaNodeFetch(client, { subsystem, timeout }) {
    client.fetch = async (url, options) => {
        logger.info(subsystem, `Ollama HTTP ${options?.method ?? "GET"} ${url}`);
        try {
            const response = await fetch(url, { ...options, timeout });
            logger.info(subsystem, `Ollama HTTP response: ${response.status} ${url}`);
            const wrappedResponse = {
                ok: response.ok,
                status: response.status,
                statusText: response.statusText,
                headers: response.headers,
                text: () => response.text(),
                json: () => response.json()
            };
            Object.defineProperty(wrappedResponse, "body", {
                get: () => response.body ? Readable.toWeb(response.body) : null
            });
            return wrappedResponse;
        } catch (error) {
            logger.error(subsystem, `Ollama HTTP request failed: ${error.message}`);
            throw error;
        }
    };
}

module.exports = { configureOllamaNodeFetch };
