const vscode = require('vscode');
const { openFormView } = require('./formView');
const { DEFAULT_OLLAMA_URL, DEFAULT_NUM_CTX } = require('../config/constants');

const MODELS = [
    ['gpt-4o', 'GPT-4o'],
    ['gpt-4.1', 'GPT-4.1'],
    ['gpt-4.1-mini', 'GPT-4.1 Mini'],
    ['gpt-4-turbo', 'GPT-4 Turbo'],
    ['gpt-3.5-turbo', 'GPT-3.5 Turbo']
];

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

function renderBody(config = null) {
    const provider = config?.provider === 'ollama' ? 'ollama' : 'openai';
    const openAIModel = MODELS.some(([value]) => value === config?.llmName)
        ? config.llmName
        : 'gpt-4o';

    return `
    <div class="container">
        <h2>TARS LLM Configuration</h2>

        <label for="provider">Provider</label>
        <select id="provider">
            <option value="openai"${provider === 'openai' ? ' selected' : ''}>OpenAI</option>
            <option value="ollama"${provider === 'ollama' ? ' selected' : ''}>Ollama (local)</option>
        </select>

        <section id="openAISettings"${provider === 'ollama' ? ' hidden' : ''}>
            <label for="llmName">OpenAI Model</label>
            <select id="llmName">
                ${MODELS.map(([value, label]) => `<option value="${value}"${value === openAIModel ? ' selected' : ''}>${label}</option>`).join('\n                ')}
            </select>
            <div class="description">Select the OpenAI model to use inside TARS.</div>

            <label for="apiKey">OpenAI API Key</label>
            <input type="password" id="apiKey" placeholder="sk-...">
            <div class="description">Your API key will be stored inside VS Code global state.</div>
        </section>

        <section id="ollamaSettings"${provider === 'openai' ? ' hidden' : ''}>
            <label for="ollamaModel">Ollama Model</label>
            <input type="text" id="ollamaModel" list="ollamaModels" placeholder="qwen3:8b" value="${escapeHtml(provider === 'ollama' ? (config?.llmName ?? '') : '')}">
            <datalist id="ollamaModels"></datalist>
            <button type="button" id="refreshModels">Refresh installed models</button>
            <div id="modelStatus" class="description" role="status">Refresh to list installed models. A missing model will be downloaded when first used.</div>

            <label for="baseUrl">Ollama Host</label>
            <input type="text" id="baseUrl" value="${escapeHtml(config?.baseUrl ?? DEFAULT_OLLAMA_URL)}">

            <label for="numCtx">Context Window</label>
            <input type="number" id="numCtx" min="512" step="512" value="${config?.numCtx ?? DEFAULT_NUM_CTX}">
            <div class="description">Context size passed to the local model.</div>
        </section>

        <button id="save">Save configuration</button>
        <div id="saveStatus" class="description" role="status" aria-live="polite"></div>
    </div>`;
}

/**
 * @param {vscode.Uri} extensionUri
 * @param {(config: { provider: string, llmName: string, apiKey: string }) => Promise<any>} onSubmit
 * @param {object|null} [currentConfig]
 * @param {(message: any, webview: vscode.Webview) => Promise<void>} [onMessage]
 */
function openConfigurationView(extensionUri, onSubmit, currentConfig = null, onMessage) {
    return openFormView({
        extensionUri,
        viewType: 'configuration',
        title: 'TARS Configuration',
        column: vscode.ViewColumn.One,
        assetName: 'configuration',
        body: renderBody(currentConfig),
        messageType: 'modelConfig',
        onSubmit,
        onMessage
    });
}

module.exports = { openConfigurationView };
