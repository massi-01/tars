const vscode = require('vscode');
const { openFormView } = require('./formView');
const { DEFAULT_OLLAMA_URL, DEFAULT_NUM_CTX } = require('../config/constants');
const { isStubMode } = require('../config/extensionConfig');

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
    const hasKey = config?.provider === 'openai' && typeof config.apiKey === 'string' && Boolean(config.apiKey.trim());
    const openAIModel = config?.provider === 'openai' && config.llmName ? config.llmName : 'gpt-4o';
    const models = MODELS.some(([value]) => value === openAIModel)
        ? MODELS : [...MODELS, [openAIModel, openAIModel]];
    const saved = config?.llmName && ['openai', 'ollama'].includes(config.provider)
        ? `${config.provider === 'ollama' ? 'Ollama' : 'OpenAI'} · ${config.llmName}` : 'Not configured';

    return `
    <main class="container">
        <h1>AI configuration</h1>
        <p class="description">Choose the model that generates your TARS code explanations.</p>
        <div class="summary"><span class="description">Saved configuration</span><strong>${escapeHtml(saved)}</strong></div>
        ${isStubMode() ? '<p class="notice" role="status">STUB mode is active. Real models are not used until you disable it in VS Code settings.</p>' : ''}
        <label for="provider">AI provider</label>
        <select id="provider" aria-describedby="providerHint">
            <option value="openai"${provider === 'openai' ? ' selected' : ''}>OpenAI</option>
            <option value="ollama"${provider === 'ollama' ? ' selected' : ''}>Ollama (local)</option>
        </select>
        <p class="description" id="providerHint">OpenAI uses a remote API. Ollama runs on the configured host.</p>

        <section id="openAISettings"${provider === 'ollama' ? ' hidden' : ''}>
            <h2>OpenAI settings</h2>
            <label for="llmName">OpenAI model</label>
            <select id="llmName">
                ${models.map(([value, label]) => `<option value="${escapeHtml(value)}"${value === openAIModel ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('\n                ')}
            </select>
            <label for="apiKey">OpenAI API key</label>
            <input type="password" id="apiKey" autocomplete="off" placeholder="${hasKey ? 'Key already saved' : 'sk-...'}" data-has-key="${hasKey}" aria-describedby="keyHint">
            <p class="description" id="keyHint">${hasKey ? 'Leave blank to keep your saved key, or enter a new one to replace it.' : 'Enter an API key to use OpenAI.'} The key is stored in VS Code global state and is not displayed here.</p>
        </section>

        <section>
            <h2>Ollama connection</h2>
            <label for="baseUrl">Ollama Host</label>
            <input type="url" id="baseUrl" value="${escapeHtml(config?.baseUrl ?? DEFAULT_OLLAMA_URL)}" aria-describedby="hostHint">
            <p class="description" id="hostHint">Used for local chat with Ollama and for PDF embeddings with either provider. Saving does not test the connection.</p>
        </section>

        <section id="ollamaSettings"${provider === 'openai' ? ' hidden' : ''}>
            <h2>Ollama model</h2>
            <button type="button" class="secondary" id="refreshModels">Refresh installed models</button>
            <label for="ollamaModels">Installed models</label>
            <select id="ollamaModels" disabled aria-describedby="modelStatus">
                <option value="">Refresh to load installed models</option>
            </select>
            <p id="modelStatus" class="description" role="status" aria-live="polite">Choose a model from the list or enter its exact name below.</p>
            <label for="ollamaModel">Model name</label>
            <input type="text" id="ollamaModel" placeholder="qwen3:8b" value="${escapeHtml(provider === 'ollama' ? (config?.llmName ?? '') : '')}" aria-describedby="downloadHint">
            <p class="description" id="downloadHint">Missing models are downloaded on first use.</p>

            <label for="numCtx">Context Window (tokens)</label>
            <input type="number" id="numCtx" min="512" step="1" value="${escapeHtml(config?.numCtx ?? DEFAULT_NUM_CTX)}" aria-describedby="contextHint">
            <p class="description" id="contextHint">Larger windows may require more memory. Default: ${DEFAULT_NUM_CTX} tokens.</p>
            ${hasKey ? '<p class="notice">Saving Ollama replaces the OpenAI configuration, including its saved key.</p>' : ''}
        </section>
        <p class="description">After changing the Ollama host or STUB mode, clear the PDF index and index documents again.</p>
        <p id="saveStatus" class="status" role="status" aria-live="polite"></p>
        <div class="actions">
            <button type="button" class="secondary" id="cancel">Cancel</button>
            <button type="button" id="save">Save configuration</button>
        </div>
    </main>`;
}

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
        onMessage,
        keepOpenOnSubmitError: true
    });
}

module.exports = { openConfigurationView };
