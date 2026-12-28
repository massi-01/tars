const vscode = require('vscode');
const { explainCodeCommand } = require('./src/commands/explainCodeCommand');
const { runTomQuiz, flushUserMind, showUserMentalState } = require('./src/commands/tomCommand');
const { configureTars, showConfig, flushConfiguration } = require('./src/commands/configureTarsCommand');
const { helpCommand } = require('./src/commands/helpCommand');
const { toggleDecorations } = require('./src/commands/toggleDecorationsCommand');
const { indexProjectCommand } = require('./src/commands/indexProjectDocumentsCommand');
const { createAgent } = require('./src/agent/agent');
const { LLMFactory } = require('./src/agent/llmFactory');
const { isStubMode } = require('./src/config/extensionConfig');
const { DEFAULT_OLLAMA_URL } = require('./src/config/constants');
const { CacheService } = require('./src/services/cacheService');
const { ConfigService } = require('./src/services/configService');
const { ExplanationService } = require('./src/services/explanationService');
const { ProfileService } = require('./src/services/profileService');
const { RagService } = require('./src/services/ragService');
const { createStubChatModel } = require('./src/stubs/stubChatModel');
const { DecorationManager } = require('./src/utils/extensionUtils');
const { logger } = require('./src/utils/logger');
const { ConfigurableEmbeddings } = require('./src/vectorDB/embeddingsModel');
const { registerControlCenter } = require('./src/views/controlCenterView');

/**
 * Composition root: the only place where the services are created and connected.
 * @param {vscode.ExtensionContext} context
 */
function createServices(context) {
    const configService = new ConfigService(context.globalState);

    const ragService = new RagService({
        embeddings: new ConfigurableEmbeddings({
            isStubMode,
            getBaseUrl: () => configService.getConfig()?.baseUrl ?? DEFAULT_OLLAMA_URL
        })
    });

    const agent = createAgent({
        createModel: (state) => isStubMode()
            ? createStubChatModel(state)
            : LLMFactory.createLLM(state.llmType, {
                modelName: state.modelName,
                apiKey: state.llmAPI,
                baseUrl: state.baseUrl,
                numCtx: state.numCtx,
                notify: (message) => vscode.window.showInformationMessage(message)
            })
    });

    return {
        extensionUri: context.extensionUri,
        configService,
        profileService: new ProfileService(context.globalState),
        ragService,
        explanationService: new ExplanationService({
            agent,
            ragService,
            cacheService: new CacheService(context.globalStorageUri.fsPath)
        }),
        decorationManager: new DecorationManager()
    };
}

/**
 * @param {vscode.ExtensionContext} context
 * @returns {object|undefined} the services, only when running the system tests
 */
function activate(context) {
    const channel = vscode.window.createOutputChannel('TARS');
    logger.setOutputChannel(channel);
    context.subscriptions.push(channel);

    const services = createServices(context);

    const commands = {
        'tars.explain-code': async () => {
            await explainCodeCommand(services);
            vscode.window.showInformationMessage('Task Completed!');
        },
        'tars.flush': () => flushUserMind(services),
        'tars.tom': () => runTomQuiz(services),
        'tars.logUserMind': () => showUserMentalState(services),
        'tars.configure-tars': () => configureTars(services),
        'tars.flush-tars-config': () => flushConfiguration(services),
        'tars.show-tars-config': () => showConfig(services),
        'tars.help-command': () => helpCommand(),
        'tars.toggle-decorations': () => toggleDecorations(services),
        'tars.index-project': () => indexProjectCommand(services),
        'tars.flushDB': () => {
            services.ragService.flush();
            vscode.window.showInformationMessage('TARS PDF index cleared.');
        }
    };

    const controlCenter = registerControlCenter(services);
    context.subscriptions.push(controlCenter);

    for (const [name, callback] of Object.entries(commands)) {
        context.subscriptions.push(vscode.commands.registerCommand(name,
            (...args) => controlCenter.runCommand(name, callback, ...args)));
    }

    return context.extensionMode === vscode.ExtensionMode.Test ? services : undefined;
}

function deactivate() { }

module.exports = { activate, deactivate, createServices };
