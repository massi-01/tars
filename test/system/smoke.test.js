const assert = require('assert');
const vscode = require('vscode');
const { getServices, setStubMode, resetTars, waitFor, findTab } = require('./helpers/tars');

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
});
