const assert = require('assert');
const vscode = require('vscode');
const t = require('./helpers/tars');

// Without stub mode, without an API key: only the behaviours that do not need a real LLM.
suite('Explain Code without stub mode', () => {
	let services;
	let record;

	suiteSetup(async () => {
		services = await t.getServices();
		await t.setStubMode(false);
	});

	setup(async () => {
		await t.resetTars(services);
		record = t.recordExplanations(services);
	});

	teardown(async () => {
		record.restore();
		await t.clearStoredState(services);
		services.explanationService.cacheService.clear();
	});

	test('at the first run asks for the configuration, and stops if it is not saved', async () => {
		await t.openSample('src/cart.js');
		const running = t.explainCode();
		await vscode.window.tabGroups.close(await t.waitFor(() => t.findTab('TARS Configuration'), 'the configuration tab'));
		await running;

		assert.deepStrictEqual(record.explained, []);
		assert.strictEqual(t.findTab('Theory Of Mind Profiler'), undefined);
	});

	test('asks for the profile when only the configuration is saved', async () => {
		await t.seedConfig(services, { provider: 'openai', llmName: 'gpt-4o', apiKey: 'sk-test' });
		await t.openSample('src/cart.js');
		const running = t.explainCode();
		await vscode.window.tabGroups.close(await t.waitFor(() => t.findTab('Theory Of Mind Profiler'), 'the quiz tab'));
		await running;

		assert.deepStrictEqual(record.explained, []);
	});

	test('when the model is not reachable the command ends without explanations and without caching', async () => {
		// Nothing listens on port 9: connections are refused
		await t.seedConfig(services, { provider: 'ollama', llmName: 'qwen', baseUrl: 'http://127.0.0.1:9' });
		assert.strictEqual(services.configService.getConfig().provider, 'ollama');
		await t.seedProfile(services, { experience: 'Expert' });
		assert.strictEqual(services.configService.getConfig().provider, 'ollama');
		assert.strictEqual(services.profileService.getProfile().experience, 'Expert');
		await t.openSample('src/cart.js', { waitForSymbols: true });
		await t.explainCode();

		assert.ok(record.explained.length > 0);
		for (const { error } of record.explained) assert.match(error.message, /Ollama is not reachable/);
		assert.deepStrictEqual(services.decorationManager.decorations, []);

		record.explained.length = 0;
		await t.explainCode();
		assert.ok(record.explained.length > 0, 'the second request did not reach the explanation service');
		assert.ok(record.explained.every((e) => e.error), 'a failed explanation was cached');
	});
});
