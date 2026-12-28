const vscode = require('vscode');
const { isStubMode } = require('../config/extensionConfig');
const { QUESTIONS, validateProfileAnswers } = require('../webviews/profileQuizView');

const VIEW_ID = 'tars.controlCenter';

function action(id, label, icon, command, tooltip, description, args) {
    return {
        id,
        label,
        iconPath: new vscode.ThemeIcon(icon),
        collapsibleState: vscode.TreeItemCollapsibleState.None,
        ...(command ? { command: { command, title: label, ...(args ? { arguments: args } : {}) } } : {}),
        tooltip,
        ...(description ? { description } : {})
    };
}

function group(id, label, children) {
    return {
        id,
        label,
        collapsibleState: vscode.TreeItemCollapsibleState.Expanded,
        children
    };
}

function profileStatus(profile) {
    if (!profile) return 'Not configured';
    try {
        validateProfileAnswers(Object.fromEntries(QUESTIONS.map(({ key }) => [key, profile[key]])));
        return 'Configured';
    } catch {
        return 'Incomplete';
    }
}

function configurationStatus(config) {
    if (!config) return 'Not configured';
    const provider = config.provider === 'openai' ? 'OpenAI' :
        config.provider === 'ollama' ? 'Ollama' : undefined;
    if (!provider || !config.llmName || (config.provider === 'openai' && !config.apiKey)) return 'Incomplete';
    // Never expose API keys, endpoints or other credentials in the tree.
    return `${provider} · ${config.llmName}`;
}

/** A native VS Code navigation surface for existing TARS commands. */
class ControlCenterProvider {
    constructor(services) {
        this.services = services;
        this.generating = false;
        this.changes = new vscode.EventEmitter();
        this.onDidChangeTreeData = this.changes.event;
    }

    refresh() {
        this.changes.fire(undefined);
    }

    dispose() {
        this.changes.dispose();
    }

    async runCommand(name, callback, ...args) {
        const generates = name === 'tars.explain-code';
        if (generates && this.generating) {
            vscode.window.showInformationMessage('TARS is already processing an explanation request.');
            return undefined;
        }
        if (name === 'tars.toggle-decorations' && this.generating) {
            vscode.window.showInformationMessage('Wait for the current explanation request to finish.');
            return undefined;
        }
        if (generates) {
            this.generating = true;
            this.refresh();
        }
        try {
            return await callback(...args);
        } finally {
            if (generates) this.generating = false;
            this.refresh();
        }
    }

    getTreeItem(item) {
        return item;
    }

    getChildren(item) {
        if (item) return item.children ?? [];
        const { profileService, configService, decorationManager } = this.services;
        const editor = vscode.window.activeTextEditor;
        const profile = profileStatus(profileService.getProfile());
        const configuration = configurationStatus(configService.getConfig());
        const visibility = decorationManager.getVisibility(editor);
        const stubMode = isStubMode();

        return [
            group('setup', 'Profile & AI', [
                action('profile', 'My profile', 'account', 'tars.tom',
                    `Create, review or edit your Theory of Mind profile. Status: ${profile}.`, profile),
                action('configuration', 'AI configuration', 'settings-gear', 'tars.configure-tars',
                    `Saved AI configuration: ${configuration}. Click to configure. Connection not tested.`, configuration),
                action('stub-mode', 'Execution mode', stubMode ? 'beaker' : 'rocket', 'workbench.action.openSettings',
                    stubMode ? 'Simulation is active. Click to change STUB mode in VS Code settings.' :
                        'Real models are enabled. Click to configure STUB mode in VS Code settings.',
                    stubMode ? 'STUB' : 'Real models', ['tars.stubMode'])
            ]),
            group('explanations', 'Code explanations', [
                action('generate', this.generating ? 'Processing request…' : 'Generate explanations',
                    this.generating ? 'sync~spin' : 'play',
                    editor && !this.generating ? 'tars.explain-code' : undefined,
                    this.generating ? 'An explanation request is running or waiting for setup.' :
                        'Open a code file or select code, then generate explanations.',
                    !editor && !this.generating ? 'Open a code file' : undefined),
                action('visibility', visibility === 'visible' ? 'Hide explanations' :
                    visibility === 'hidden' ? 'Show explanations' : 'Show / hide explanations',
                    visibility === 'hidden' ? 'eye-closed' : 'eye',
                    visibility !== 'none' && !this.generating ? 'tars.toggle-decorations' : undefined,
                    'Toggle existing inline explanations in the active editor without generating them again.',
                    visibility === 'none' ? 'None in this editor' :
                        visibility === 'visible' ? 'Visible' : 'Hidden'),
                action('index', 'Index PDF documentation', 'search', 'tars.index-project',
                    'Index PDF documents in the workspace for retrieval-augmented explanations.'),
                action('clear-index', 'Clear PDF index', 'trash', 'tars.flushDB',
                    'Clear the in-memory PDF index without deleting PDFs. Re-index after changing STUB mode or Ollama host.')
            ]),
            action('help', 'Help', 'question', 'tars.help-command',
                'Show help for the available TARS commands.')
        ];
    }
}

function registerControlCenter(services) {
    const provider = new ControlCenterProvider(services);
    const registration = vscode.window.registerTreeDataProvider(VIEW_ID, provider);
    const activeEditor = vscode.window.onDidChangeActiveTextEditor(() => provider.refresh());
    const settings = vscode.workspace.onDidChangeConfiguration(event => {
        if (event.affectsConfiguration('tars.stubMode')) provider.refresh();
    });
    return {
        runCommand: (name, callback, ...args) => provider.runCommand(name, callback, ...args),
        dispose() {
            settings.dispose();
            activeEditor.dispose();
            registration.dispose();
            provider.dispose();
        }
    };
}

module.exports = { ControlCenterProvider, registerControlCenter };
