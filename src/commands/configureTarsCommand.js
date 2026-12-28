const vscode = require('vscode');
const { openConfigurationView } = require('../webviews/configurationView');
const { logger } = require('../utils/logger');
const { LLMFactory } = require('../agent/llmFactory');
const { LLMType } = require('../config/constants');
const { validateConfiguration, validateOllamaHost } = require('../config/configurationValidation');

/**
 * Asks the user for the LLM configuration and saves it.
 * @returns {Promise<object|undefined>} the saved configuration, or undefined if the view is closed
 */
async function configureTars({ extensionUri, configService }) {
    try {
        return await openConfigurationView(extensionUri, async (value) => {
            const config = await configService.saveConfig(validateConfiguration(value, configService.getConfig()));
            vscode.window.showInformationMessage("Configuration saved!");
            return config;
        }, configService.getConfig(), async (message, webview) => {
            if (message?.type !== 'listOllamaModels') return;
            const models = await LLMFactory.listModels(LLMType.OLLAMA, {
                baseUrl: validateOllamaHost(message.value?.baseUrl)
            });
            await webview.postMessage({ type: 'ollamaModels', models });
        });
    } catch (error) {
        logger.error("main", `Unable to configure TARS: ${error.message}`);
        vscode.window.showErrorMessage(`Unable to configure TARS: ${error.message}`);
    }
}

async function flushConfiguration({ configService }) {
    await configService.clearConfig();
    vscode.window.showInformationMessage("TARS configuration cleared");
}

function showConfig({ configService }) {
    const config = configService.getConfig();
    if (!config) {
        vscode.window.showInformationMessage("No TARS configuration found");
        return;
    }

    logger.info("main", [
        "TARS configuration:",
        `- LLM: ${config.llmName ?? "not set"}`,
        `- Type: ${config.provider}`,
        `- OpenAI API: ${config.apiKey ? "******" : "not set"}`
    ].join("\n"));
}

module.exports = { configureTars, flushConfiguration, showConfig };
