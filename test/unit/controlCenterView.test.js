const assert = require('assert');
const { loadModules } = require('./helpers/loadModule');
const { createVscodeMock, createContext, createDocument, createEditor } = require('./helpers/vscodeMock');
const { validProfileAnswers } = require('./helpers/profileAnswers');
const manifest = require('../../package.json');

suite('TARS control center', () => {
    function setup() {
        const vscode = createVscodeMock();
        const [
            { ControlCenterProvider, registerControlCenter },
            { ProfileService },
            { ConfigService },
            { DecorationManager }
        ] = loadModules([
            'src/views/controlCenterView.js',
            'src/services/profileService.js',
            'src/services/configService.js',
            'src/utils/extensionUtils.js'
        ], { vscode });
        const context = createContext();
        const services = {
            profileService: new ProfileService(context.globalState),
            configService: new ConfigService(context.globalState),
            decorationManager: new DecorationManager()
        };
        const provider = new ControlCenterProvider(services);
        vscode.window.activeTextEditor = createEditor(createDocument('a();'));
        return { vscode, provider, services, register: () => registerControlCenter(services) };
    }

    const items = provider => provider.getChildren().flatMap(item => provider.getChildren(item).length
        ? provider.getChildren(item) : [item]);
    const item = (provider, id) => items(provider).find(candidate => candidate.id === id);

    test('registers the manifest view and releases it on disposal', () => {
        const { vscode, register } = setup();
        const viewId = manifest.contributes.views.tars[0].id;
        const registration = register();
        assert.ok(vscode.registeredTreeViews[viewId]);
        assert.strictEqual(vscode.activeEditorChanges.listeners.size, 1);
        assert.strictEqual(vscode.configurationChanges.listeners.size, 1);
        registration.dispose();
        assert.strictEqual(vscode.registeredTreeViews[viewId], undefined);
        assert.strictEqual(vscode.activeEditorChanges.listeners.size, 0);
        assert.strictEqual(vscode.configurationChanges.listeners.size, 0);
    });

    test('groups actions and connects each one to an existing command', () => {
        const { vscode, provider, services } = setup();
        const editor = vscode.window.activeTextEditor;
        services.decorationManager.decorateExplanation(editor, editor.document, { description: 'd' }, 1, 'a();');
        const roots = provider.getChildren();
        assert.deepStrictEqual(roots.map(item => item.label), ['Profile & AI', 'Code explanations', 'Help']);
        const actions = items(provider);
        const commands = actions.map(item => item.command.command);
        assert.deepStrictEqual(commands, [
            'tars.tom', 'tars.configure-tars', 'workbench.action.openSettings', 'tars.explain-code',
            'tars.toggle-decorations', 'tars.index-project', 'tars.flushDB', 'tars.help-command'
        ]);
        const declared = manifest.contributes.commands.map(command => command.command);
        assert.ok(commands.every(command => declared.includes(command) || command === 'workbench.action.openSettings'));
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
        assert.strictEqual(item(provider, 'index').label, 'Index PDF documentation');
    });

    test('distinguishes missing, incomplete and complete profiles, including after clearing', async () => {
        const { provider, services } = setup();
        assert.strictEqual(item(provider, 'profile').description, 'Not configured');
        await services.profileService.saveProfile({ experience: 'Expert' });
        assert.strictEqual(item(provider, 'profile').description, 'Incomplete');
        await services.profileService.saveProfile(validProfileAnswers());
        assert.strictEqual(item(provider, 'profile').description, 'Configured');
        await services.profileService.resetProfile();
        assert.strictEqual(item(provider, 'profile').description, 'Not configured');
    });

    test('displays saved provider and model without exposing credentials and identifies simulation', async () => {
        const { provider, services, vscode } = setup();
        assert.strictEqual(item(provider, 'configuration').description, 'Not configured');
        await services.configService.saveConfig({ provider: 'openai' });
        assert.strictEqual(item(provider, 'configuration').description, 'Incomplete');
        await services.configService.saveConfig({ provider: 'openai', llmName: 'gpt-4o', apiKey: 'secret-key' });
        assert.strictEqual(item(provider, 'configuration').description, 'OpenAI · gpt-4o');
        assert.ok(!JSON.stringify(provider.getChildren()).includes('secret-key'));
        await services.configService.saveConfig({ provider: 'ollama', llmName: 'llama3.2', baseUrl: 'http://private-host:11434' });
        assert.strictEqual(item(provider, 'configuration').description, 'Ollama · llama3.2');
        assert.ok(!JSON.stringify(provider.getChildren()).includes('private-host'));
        assert.strictEqual(item(provider, 'stub-mode').description, 'Real models');
        vscode.settings['tars.stubMode'] = true;
        assert.strictEqual(item(provider, 'stub-mode').label, 'Execution mode');
        assert.strictEqual(item(provider, 'stub-mode').description, 'STUB');
        assert.strictEqual(item(provider, 'stub-mode').command.command, 'workbench.action.openSettings');
        assert.deepStrictEqual(item(provider, 'stub-mode').command.arguments, ['tars.stubMode']);
        await services.configService.clearConfig();
        assert.strictEqual(item(provider, 'configuration').description, 'Not configured');
    });

    test('enables explanation actions only when appropriate for the active editor', () => {
        const { provider, services, vscode } = setup();
        const editor = vscode.window.activeTextEditor;
        assert.strictEqual(item(provider, 'generate').command.command, 'tars.explain-code');
        assert.strictEqual(item(provider, 'visibility').description, 'None in this editor');
        assert.strictEqual(item(provider, 'visibility').command, undefined);

        const manager = services.decorationManager;
        manager.decorateExplanation(editor, editor.document, { description: 'd' }, 1, 'a();');
        assert.strictEqual(item(provider, 'visibility').label, 'Hide explanations');
        manager.toggle();
        assert.strictEqual(item(provider, 'visibility').label, 'Show explanations');
        assert.strictEqual(item(provider, 'visibility').description, 'Hidden');

        vscode.window.activeTextEditor = createEditor(createDocument('b();'));
        assert.strictEqual(item(provider, 'visibility').command, undefined);
        vscode.window.activeTextEditor = undefined;
        assert.strictEqual(item(provider, 'generate').command, undefined);
        assert.strictEqual(item(provider, 'generate').description, 'Open a code file');
        vscode.window.activeTextEditor = editor;
        assert.strictEqual(item(provider, 'visibility').description, 'Hidden');
    });

    test('refreshes for editor changes, relevant settings and completed commands', async () => {
        const { register, vscode, services } = setup();
        const registration = register();
        const provider = vscode.registeredTreeViews[manifest.contributes.views.tars[0].id];
        let refreshed = 0;
        provider.onDidChangeTreeData(() => refreshed++);
        vscode.activeEditorChanges.fire(undefined);
        vscode.configurationChanges.fire({ affectsConfiguration: () => false });
        assert.strictEqual(refreshed, 1);
        vscode.configurationChanges.fire({ affectsConfiguration: key => key === 'tars.stubMode' });
        assert.strictEqual(refreshed, 2);
        const saved = await registration.runCommand('tars.tom', () => services.profileService.saveProfile(validProfileAnswers()));
        assert.strictEqual(saved.experience, 'Expert');
        assert.strictEqual(refreshed, 3);
        assert.strictEqual(item(provider, 'profile').description, 'Configured');
        const result = await registration.runCommand('tars.tom', () => undefined);
        assert.strictEqual(result, undefined);
        assert.strictEqual(item(provider, 'profile').description, 'Configured');
        assert.strictEqual(refreshed, 4);
        registration.dispose();
        vscode.activeEditorChanges.fire(undefined);
        assert.strictEqual(refreshed, 4);
    });

    test('reports an in-progress request, prevents duplicates and restores actions after success or failure', async () => {
        const { provider, vscode } = setup();
        let finish;
        let calls = 0;
        const pending = new Promise(resolve => { finish = resolve; });
        const running = provider.runCommand('tars.explain-code', () => { calls++; return pending; });
        assert.strictEqual(item(provider, 'generate').label, 'Processing request…');
        assert.strictEqual(item(provider, 'generate').command, undefined);
        await provider.runCommand('tars.explain-code', () => { calls++; });
        assert.strictEqual(calls, 1);
        assert.match(vscode.messages.info.at(-1), /already processing/);
        await provider.runCommand('tars.toggle-decorations', () => { calls++; });
        assert.strictEqual(calls, 1);
        assert.match(vscode.messages.info.at(-1), /Wait for the current/);
        finish('done');
        assert.strictEqual(await running, 'done');
        assert.strictEqual(item(provider, 'generate').command.command, 'tars.explain-code');
        await assert.rejects(provider.runCommand('tars.explain-code', () => { throw new Error('test failure'); }), /test failure/);
        assert.strictEqual(item(provider, 'generate').label, 'Generate explanations');
        assert.strictEqual(item(provider, 'generate').command.command, 'tars.explain-code');
    });
});
