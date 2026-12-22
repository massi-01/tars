const vscode = require('vscode');
const { openConfigurationView } = require('../webviews/configurationView');
const { logger } = require('../utils/logger');

/**
 * Asks the user for the LLM configuration and saves it.
 * @returns {Promise<object|undefined>} the saved configuration, or undefined if the view is closed
 */
function configureTars({ extensionUri, configService }) {
    return openConfigurationView(extensionUri, async (value) => {
        const config = await configService.saveConfig(value);
        vscode.window.showInformationMessage("Configuration saved!");
        return config;
    });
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
