const assert = require('assert');
const vscode = require('vscode');
const { getServices, setStubMode, resetTars, waitFor, findTab,
	seedConfig, seedProfile, clearConfig, resetProfile, assertStoredState } = require('./helpers/tars');

suite('Installation', () => {
	let services;

	suiteSetup(async () => {
		services = await getServices();
		await setStubMode(false);
		await resetTars(services);
	});

	test('stub mode is disabled by default', () => {
		assert.strictEqual(vscode.workspace.getConfiguration('tars').inspect('stubMode').defaultValue, false);
	});

	test('all the declared commands are available', async () => {
		const available = await vscode.commands.getCommands(true);
		const declared = vscode.extensions.getExtension('leopoldo.tars').packageJSON.contributes.commands;
		for (const { command } of declared) assert.ok(available.includes(command), command);
	});

	for (const [command, title] of [['tars.configure-tars', 'TARS Configuration'], ['tars.tom', 'Theory Of Mind Profiler']]) {
		test(`${title} opens and can be closed without saving`, async () => {
			const result = vscode.commands.executeCommand(command);
			await vscode.window.tabGroups.close(await waitFor(() => findTab(title), `the ${title} tab`));
			assert.strictEqual(await result, undefined);
		});
	}

	test('an existing Ollama configuration can be reopened and cancelled without losing it', async () => {
		await resetTars(services);
		const original = await seedConfig(services, {
			provider: 'ollama', llmName: 'qwen3:8b', baseUrl: 'http://localhost:11434', numCtx: 4096
		});
		try {
			await assertStoredState(() => services.configService.getConfig(), original, 'Ollama fixture before opening view');
			const result = vscode.commands.executeCommand('tars.configure-tars');
			const tab = await waitFor(() => findTab('TARS Configuration'), 'configuration tab');
			assert.deepStrictEqual(services.configService.getConfig(), original, 'Ollama configuration while view is open');
			await vscode.window.tabGroups.close(tab);
			assert.strictEqual(await result, undefined);
			await assertStoredState(() => services.configService.getConfig(), original, 'Ollama configuration after cancellation');
		} finally {
			await clearConfig(services);
		}
	});

	test('an existing profile can be reopened and cancelled without losing it', async () => {
		await resetTars(services);
		const original = await seedProfile(services, { experience: 'Expert', languages: ['JavaScript'] });
		try {
			await assertStoredState(() => services.profileService.getProfile(), original, 'Profile fixture before opening view');
			const result = vscode.commands.executeCommand('tars.tom');
			const tab = await waitFor(() => findTab('Theory Of Mind Profiler'), 'the quiz tab');
			assert.deepStrictEqual(services.profileService.getProfile(), original, 'Profile while view is open');
			await vscode.window.tabGroups.close(tab);
			assert.strictEqual(await result, undefined);
			await assertStoredState(() => services.profileService.getProfile(), original, 'Profile after cancellation');
		} finally {
			await resetProfile(services);
		}
	});
});
