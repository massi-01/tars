const vscode = require('vscode');

/**
 * Returns true when TARS must run with stubbed LLM and embedding models
 * (setting `tars.stubMode`). Stub mode lets the whole pipeline (configuration,
 * Theory of Mind profile, RAG, agent, cache, decorations) be exercised without
 * an OpenAI API key or a running Ollama instance.
 * @returns {boolean}
 */
function isStubMode() {
    return vscode.workspace.getConfiguration('tars').get('stubMode', false) === true;
}

module.exports = { isStubMode };
