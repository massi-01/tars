// Integration tests: they run inside a real VS Code instance, on the bundle in dist/.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vscode = require('vscode');

const CACHE_FILE = path.resolve(__dirname, '../.vscode-test/user-data/User/globalStorage/leopoldo.tars/explanationCache.json');

suite('TARS in VS Code', function () {
	this.timeout(60000); // loading the bundle takes a few seconds

	const settings = () => vscode.workspace.getConfiguration('tars');

	suiteSetup(async () => {
		await vscode.extensions.getExtension('leopoldo.tars').activate();
		await settings().update('stubMode', true, vscode.ConfigurationTarget.Global);
	});

	suiteTeardown(async () => {
		await settings().update('stubMode', undefined, vscode.ConfigurationTarget.Global);
		fs.rmSync(CACHE_FILE, { force: true });
	});

	test('stub mode is disabled by default', () => {
		assert.strictEqual(settings().inspect('stubMode').defaultValue, false);
	});

	test('all the declared commands are available', async () => {
		const available = await vscode.commands.getCommands(true);
		const declared = vscode.extensions.getExtension('leopoldo.tars').packageJSON.contributes.commands;
		for (const { command } of declared) assert.ok(available.includes(command), command);
	});

	for (const [command, title] of [['tars.configure-tars', 'TARS Configuration'], ['tars.tom', 'Theory Of Mind Profiler']]) {
		test(`${title} opens and can be closed without saving`, async () => {
			const findTab = () => vscode.window.tabGroups.all.flatMap(group => group.tabs).find(tab => tab.label === title);
			const result = vscode.commands.executeCommand(command);
			while (!findTab()) await new Promise(resolve => setTimeout(resolve, 50));
			await vscode.window.tabGroups.close(findTab());
			assert.strictEqual(await result, undefined);
		});
	}

	test('Explain Code works in stub mode without an API key', async () => {
		const marker = `run_${Date.now()}`; // unique, so it can not come from the cache
		const document = await vscode.workspace.openTextDocument({ language: 'javascript', content: `${marker}();` });
		const editor = await vscode.window.showTextDocument(document);
		editor.selection = new vscode.Selection(0, 0, 0, document.lineAt(0).text.length);

		await vscode.commands.executeCommand('tars.flush'); // stub mode does not require the quiz
		await vscode.commands.executeCommand('tars.explain-code');

		// Decorations can not be read through the VS Code API: check the explanation that was produced.
		const explanations = Object.values(JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'))).flat();
		const explanation = explanations.find(e => e.text === `${marker}();`);
		assert.match(explanation.description, /^\[STUB 1\/1\]/);
	});
});
