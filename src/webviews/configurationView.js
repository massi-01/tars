const vscode = require('vscode');
const { openFormView } = require('./formView');

// Local models (Ollama) are not offered here until CR2 completes their support
const MODELS = [
    ['gpt-4o', 'GPT-4o'],
    ['gpt-4.1', 'GPT-4.1'],
    ['gpt-4.1-mini', 'GPT-4.1 Mini'],
    ['gpt-4-turbo', 'GPT-4 Turbo'],
    ['gpt-3.5-turbo', 'GPT-3.5 Turbo']
];

function renderBody() {
    return `
    <div class="container">
        <h2>TARS LLM Configuration</h2>

        <label for="llmName">OpenAI Model</label>
        <select id="llmName">
            ${MODELS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('\n            ')}
        </select>
        <div class="description">Select the OpenAI model to use inside TARS.</div>

        <label for="apiKey">OpenAI API Key</label>
        <input type="password" id="apiKey" placeholder="sk-...">
        <div class="description">Your API key will be stored inside VSCode global state.</div>

        <button id="save">Save configuration</button>
    </div>`;
}

/**
 * @param {vscode.Uri} extensionUri
 * @param {(config: { provider: string, llmName: string, apiKey: string }) => Promise<any>} onSubmit
 */
function openConfigurationView(extensionUri, onSubmit) {
    return openFormView({
        extensionUri,
        viewType: 'configuration',
        title: 'TARS Configuration',
        column: vscode.ViewColumn.One,
        assetName: 'configuration',
        body: renderBody(),
        messageType: 'modelConfig',
        onSubmit
    });
}

module.exports = { openConfigurationView };
