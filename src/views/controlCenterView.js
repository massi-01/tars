const vscode = require('vscode');

const VIEW_ID = 'tars.controlCenter';

function action(id, label, icon, command, tooltip) {
    return {
        id,
        label,
        iconPath: new vscode.ThemeIcon(icon),
        collapsibleState: vscode.TreeItemCollapsibleState.None,
        command: { command, title: label },
        tooltip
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

/** A native VS Code navigation surface for existing TARS commands. */
class ControlCenterProvider {
    constructor() {
        this.items = [
            group('setup', 'Profile & AI', [
                action('profile', 'My profile', 'account', 'tars.tom',
                    'Create, review or edit your Theory of Mind profile.'),
                action('configuration', 'AI configuration', 'settings-gear', 'tars.configure-tars',
                    'Configure the AI provider and model using the existing TARS settings.')
            ]),
            group('explanations', 'Code explanations', [
                action('generate', 'Generate explanations', 'play', 'tars.explain-code',
                    'Open a code file or select code, then generate explanations.'),
                action('visibility', 'Show / hide explanations', 'eye', 'tars.toggle-decorations',
                    'Toggle existing inline explanations without generating them again.'),
                action('index', 'Index project', 'search', 'tars.index-project',
                    'Index project documents for retrieval-augmented explanations.')
            ]),
            action('help', 'Help', 'question', 'tars.help-command',
                'Show help for the available TARS commands.')
        ];
    }

    getTreeItem(item) {
        return item;
    }

    getChildren(item) {
        return item ? item.children ?? [] : this.items;
    }
}

function registerControlCenter() {
    return vscode.window.registerTreeDataProvider(VIEW_ID, new ControlCenterProvider());
}

module.exports = { ControlCenterProvider, registerControlCenter };
