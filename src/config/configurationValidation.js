const { DEFAULT_OLLAMA_URL, DEFAULT_NUM_CTX } = require('./constants');

function text(value) {
    return typeof value === 'string' ? value.trim() : '';
}

function validateOllamaHost(value) {
    let url;
    try {
        url = new URL(text(value));
    } catch {
        throw new Error('Enter a valid Ollama HTTP or HTTPS host (including the protocol).');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
        throw new Error('Enter an Ollama HTTP or HTTPS host without credentials, query or fragment.');
    }
    return url.toString().replace(/\/+$/, '');
}

/** Validates only the user-facing form; legacy state and CR2 services keep their existing contract. */
function validateConfiguration(value, previous = null) {
    if (!value || !['openai', 'ollama'].includes(value.provider)) {
        throw new Error('Select OpenAI or Ollama.');
    }
    const llmName = text(value.llmName);
    if (!llmName) throw new Error('Select or enter a model name.');
    if (value.provider === 'openai') {
        const apiKey = text(value.apiKey) || (previous?.provider === 'openai' ? text(previous.apiKey) : '');
        if (!apiKey) throw new Error('Enter your OpenAI API key.');
        return { provider: 'openai', llmName, apiKey,
            // RAG uses Ollama embeddings even with OpenAI chat; retain its existing host.
            baseUrl: validateOllamaHost(value.baseUrl ?? previous?.baseUrl ?? DEFAULT_OLLAMA_URL),
            numCtx: previous?.numCtx ?? DEFAULT_NUM_CTX };
    }
    const baseUrl = validateOllamaHost(value.baseUrl);
    const numCtx = Number(value.numCtx);
    if (!Number.isSafeInteger(numCtx) || numCtx < 512) {
        throw new Error('The context window must be an integer greater than or equal to 512.');
    }
    return { provider: 'ollama', llmName, baseUrl, numCtx, apiKey: null };
}

module.exports = { validateConfiguration, validateOllamaHost };
