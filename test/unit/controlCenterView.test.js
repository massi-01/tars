const assert = require('assert');
const { loadModule } = require('./helpers/loadModule');
const { createVscodeMock } = require('./helpers/vscodeMock');
const manifest = require('../../package.json');

suite('TARS control center', () => {
    function setup() {
        const vscode = createVscodeMock();
        const { ControlCenterProvider, registerControlCenter } = loadModule('src/views/controlCenterView.js', { vscode });
        return { vscode, provider: new ControlCenterProvider(), registerControlCenter };
    }

    test('registers the manifest view and releases it on disposal', () => {
        const { vscode, registerControlCenter } = setup();
        const viewId = manifest.contributes.views.tars[0].id;
        const registration = registerControlCenter();
        assert.ok(vscode.registeredTreeViews[viewId]);
        registration.dispose();
        assert.strictEqual(vscode.registeredTreeViews[viewId], undefined);
    });

    test('groups actions and connects each one to an existing command', () => {
        const { vscode, provider } = setup();
        const roots = provider.getChildren();
        assert.deepStrictEqual(roots.map(item => item.label), ['Profile & AI', 'Code explanations', 'Help']);

        const actions = roots.flatMap(item => item.children ?? [item]);
        const commands = actions.map(item => item.command.command);
        assert.deepStrictEqual(commands, [
            'tars.tom',
            'tars.configure-tars',
            'tars.explain-code',
            'tars.toggle-decorations',
            'tars.index-project',
            'tars.help-command'
        ]);
        const declared = manifest.contributes.commands.map(command => command.command);
        assert.ok(commands.every(command => declared.includes(command)));
        for (const action of actions) {
            assert.strictEqual(action.collapsibleState, vscode.TreeItemCollapsibleState.None);
            assert.ok(action.iconPath.id);
            assert.ok(action.tooltip);
            assert.strictEqual(provider.getTreeItem(action), action);
            assert.deepStrictEqual(provider.getChildren(action), []);
        }
        for (const group of roots.filter(item => item.children)) {
            assert.strictEqual(group.collapsibleState, vscode.TreeItemCollapsibleState.Expanded);
            assert.deepStrictEqual(provider.getChildren(group), group.children);
        }
    });
});
