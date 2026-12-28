const assert = require('assert');
const vscode = require('vscode');
const t = require('./helpers/tars');

const BEGINNER = { experience: 'Beginner', explanationStyle: 'Detailed and technical', tone: 'Friendly' };

suite('Explain Code (stub mode)', () => {
	let services;
	let record;

	suiteSetup(async () => {
		services = await t.getServices();
		await t.setStubMode(true);
	});

	setup(async () => {
		await t.resetTars(services);
		await t.seedProfile(services, BEGINNER);
		record = t.recordExplanations(services);
	});

	teardown(async () => {
		record.restore();
		await t.clearStoredState(services);
		services.explanationService.cacheService.clear();
		services.decorationManager.clear();
	});
	suiteTeardown(() => t.setStubMode(false));

	test('explains every function of a file, next to its code', async () => {
		const editor = await t.openSample('src/cart.js', { waitForSymbols: true });
		await t.explainCode();

		const functions = record.explained.filter((e) => ['cartTotal', 'checkout'].includes(e.construct.name));
		assert.strictEqual(functions.length, 2);
		const decorated = t.decoratedLines(services);
		const normalizeLineEndings = (value) => value.replace(/\r\n/g, '\n');
		for (const { construct, explanations } of functions) {
			for (const line of t.codeLines(editor.document, construct.range)) {
				assert.ok(decorated.includes(line), `line ${line} of ${construct.name} has no explanation`);
			}
			for (const { text } of explanations) {
				assert.ok(normalizeLineEndings(construct.sourceCode).includes(normalizeLineEndings(text)), text);
			}
		}
	});

	test('sends to the model the code imported from other files of the project', async () => {
		await t.openSample('src/cart.js', { waitForSymbols: true });
		await t.explainCode();
		assert.match(t.firstDescriptions(record)[0], /1 imported construct\(s\) available/);
	});

	test('explains only the selected code', async () => {
		const editor = await t.openSample('src/cart.js', { waitForSymbols: true });
		editor.selection = new vscode.Selection(4, 0, 6, editor.document.lineAt(6).text.length);
		await t.explainCode();

		assert.deepStrictEqual(record.explained.map((e) => e.construct.sourceCode), [editor.document.getText(editor.selection)]);
		assert.deepStrictEqual(t.decoratedLines(services), [4, 5, 6]);
	});

	test('explains the whole file when the language has no symbol provider', async () => {
		const editor = await t.openSample('src/report.py');
		await t.explainCode();

		assert.deepStrictEqual(record.explained.map((e) => e.construct.sourceCode), [editor.document.getText()]);
		const decorated = t.decoratedLines(services);
		for (const line of t.codeLines(editor.document, new vscode.Range(0, 0, editor.document.lineCount, 0))) {
			assert.ok(decorated.includes(line), `line ${line} has no explanation`);
		}
	});

	test('the explanations follow the profile of the user', async () => {
		await t.openSample('src/cart.js', { waitForSymbols: true });
		await t.explainCode();
		for (const description of t.firstDescriptions(record)) {
			assert.match(description, /for a beginner.*Style: Detailed and technical\. Tone: Friendly\./);
		}

		const callsBefore = record.agentCalls;
		await t.seedProfile(services, { experience: 'Expert', tone: 'Professional' });
		record.explained.length = 0;
		await t.explainCode();
		assert.ok(record.agentCalls > callsBefore, 'the explanations of the old profile were reused');
		for (const description of t.firstDescriptions(record)) assert.match(description, /for an expert.*Tone: Professional\./);
	});

	test('reuses the cached explanations', async () => {
		await t.seedProfile(services, BEGINNER);
		await t.openSample('src/cart.js', { waitForSymbols: true });
		await t.explainCode();
		const calls = record.agentCalls;
		const first = record.explained.map((e) => e.explanations);
		// Seen failing once in about 15 runs: the message shows what changed between the two runs
		const describe = () => JSON.stringify({
			constructs: record.explained.map((e) => [e.construct.name, e.construct.range.start.line, e.construct.range.end.line]),
			stubMode: vscode.workspace.getConfiguration('tars').get('stubMode'),
			profile: services.profileService.getProfile()
		});
		const before = describe();

		record.explained.length = 0;
		await t.explainCode();
		assert.strictEqual(record.agentCalls, calls, `before: ${before}\nafter: ${describe()}`);
		assert.deepStrictEqual(record.explained.map((e) => e.explanations), first);
	});

	test('explanations can be hidden, shown and refreshed', async () => {
		await t.openSample('src/cart.js', { waitForSymbols: true });
		await t.explainCode();
		const lines = t.decoratedLines(services);

		await vscode.commands.executeCommand('tars.toggle-decorations');
		assert.strictEqual(services.decorationManager.decorationsVisible, false);
		await vscode.commands.executeCommand('tars.toggle-decorations');
		assert.strictEqual(services.decorationManager.decorationsVisible, true);

		await t.explainCode();
		assert.deepStrictEqual(t.decoratedLines(services), lines);
	});

	test('without a profile a default one is used, and nothing is saved', async () => {
		await vscode.commands.executeCommand('tars.flush');
		await t.assertStoredState(() => services.profileService.getProfile(), null, 'Profile reset command');
		await t.openSample('src/cart.js', { waitForSymbols: true });
		await t.explainCode();

		assert.match(t.firstDescriptions(record)[0], /intermediate developer/);
		assert.strictEqual(services.profileService.getProfile(), null);
		assert.strictEqual(t.findTab('Theory Of Mind Profiler'), undefined);
	});
});
