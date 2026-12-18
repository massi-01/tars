const vscode = require('vscode');
const { ConfigService } = require('../services/configService');
const { logger } = require('../utils/logger');

/**
 * Tars configuration command. Restituisce una Promise risolta al salvataggio o chiusura della WebView.
 * @param {vscode.ExtensionContext} context
 * @returns {Promise<object|undefined>}
 */
function configureTars(context) {
    const configService = new ConfigService(context);

    return new Promise((resolve) => {
        try {
            const panel = vscode.window.createWebviewPanel(
                "configuration",
                "TARS Configuration",
                vscode.ViewColumn.One,
                { enableScripts: true }
            );

            panel.webview.html = viewPanel();

            let settled = false;
            const finish = (value) => {
                if (!settled) {
                    settled = true;
                    resolve(value);
                }
            };

            panel.webview.onDidReceiveMessage(async (message) => {
                if (!message || message.type !== 'modelConfig') {
                    return;
                }
                const saved = await configService.saveConfig(message.value || {});
                vscode.window.showInformationMessage('TARS configuration saved.');
                if (typeof panel.dispose === 'function') {
                    panel.dispose();
                }
                finish(saved);
            });

            if (typeof panel.onDidDispose === 'function') {
                panel.onDidDispose(() => finish(undefined));
            }
        } catch (err) {
            logger.error('main', `Failed to open TARS configuration panel: ${err.message}`);
            resolve(undefined);
        }
    });
}

function viewPanel() {
    return `
    <!DOCTYPE html>
    <html lang="it">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Configurazione TARS</title>
        <style>
            body { font-family: sans-serif; padding: 20px; background-color: #1e1e1e; color: #ffffff; }
            h2 { color: #4fc3f7; }
            label { display: block; margin-top: 15px; font-weight: bold; }
            input, select { width: 100%; padding: 10px; margin-top: 5px; box-sizing: border-box; border-radius: 6px; border: 1px solid #555; background-color: #2d2d2d; color: white; }
            button { margin-top: 25px; padding: 12px; background-color: #007acc; color: white; border: none; border-radius: 6px; cursor: pointer; width: 100%; }
            button:hover { background-color: #005fa3; }
            .container { max-width: 500px; margin: auto; }
            .description { font-size: 12px; color: #bbbbbb; margin-top: 5px; }
        </style>
    </head>
    <body>
        <div class="container">
            <h2>TARS LLM Configuration</h2>

            <label for="provider">Provider</label>
            <select id="provider">
                <option value="openai">OpenAI (Cloud)</option>
                <option value="ollama">Ollama (Local)</option>
            </select>

            <label for="llmName">Model Name</label>
            <select id="llmName">
                <option value="gpt-4o">GPT-4o</option>
                <option value="gpt-4.1">GPT-4.1</option>
                <option value="gpt-4.1-mini">GPT-4.1 Mini</option>
                <option value="gpt-4-turbo">GPT-4 Turbo</option>
                <option value="gpt-3.5-turbo">GPT-3.5 Turbo</option>
            </select>

            <label for="baseUrl">Ollama Base URL</label>
            <input type="text" id="baseUrl" value="http://localhost:11434">

            <label for="apiKey">OpenAI API Key</label>
            <input type="password" id="apiKey" placeholder="sk-...">
            <div class="description">Your API key will be stored inside VSCode global state.</div>

            <button onclick="submitConfig()">Save configuration</button>
        </div>
        <script>
            const vscode = acquireVsCodeApi();
            function submitConfig() {
                const provider = document.getElementById("provider").value;
                const llmName = document.getElementById("llmName").value;
                const baseUrl = document.getElementById("baseUrl").value;
                const apiKey = document.getElementById("apiKey").value;
                if (provider === "openai" && (!apiKey || apiKey.trim() === "")) {
                    alert("Please insert your OpenAI API Key.");
                    return;
                }
                vscode.postMessage({
                    type: "modelConfig",
                    value: { provider, llmName, baseUrl, apiKey }
                });
            }
        </script>
    </body>
    </html>
    `;
}

function getSavedConfig(context) {
    const configService = new ConfigService(context);
    return configService.getConfig();
}

async function flushConfiguration(context) {
    const configService = new ConfigService(context);
    await configService.clearConfig();
    vscode.window.showInformationMessage("TARS configuration cleared");
}

function showConfig(context) {
    const configService = new ConfigService(context);
    const config = configService.getConfig();

    if (!config) {
        vscode.window.showInformationMessage("No TARS configuration found");
        return;
    }

    const configString = [
        `- LLM: ${config.llmName ?? "not set"}`,
        `- Type: ${config.provider ?? "not set"}`,
        `- Base URL: ${config.baseUrl ?? "not set"}`,
        `- OpenAI API: ${config.apiKey ? "******" : "not set"}`
    ].join("\n");

    console.log(configString);
}

module.exports = {
    configureTars,
    flushConfiguration,
    showConfig,
    getSavedConfig
};