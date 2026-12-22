const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
const t = require('./helpers/tars');
const { writePdf } = require('./helpers/pdf');

suite('Project documentation (RAG, stub mode)', () => {
	const docsDir = path.join(vscode.workspace.workspaceFolders[0].uri.fsPath, 'docs');
	let services;
	let record;

	suiteSetup(async () => {
		services = await t.getServices();
		await t.setStubMode(true);
		fs.mkdirSync(docsDir, { recursive: true });
		writePdf(path.join(docsDir, 'manual.pdf'), [
			'cartTotal computes the total of the cart from price and quantity of every item.',
			'checkout applies the discount code to the total of the cart.'
		]);
	});

	setup(async () => {
		await t.resetTars(services);
		await services.profileService.saveProfile({ experience: 'Beginner' });
		record = t.recordExplanations(services);
	});

	teardown(() => record.restore());

	suiteTeardown(async () => {
		fs.rmSync(docsDir, { recursive: true, force: true });
		await t.setStubMode(false);
	});

	test('indexed PDF documents reach the model', async () => {
		await vscode.commands.executeCommand('tars.index-project');
		assert.deepStrictEqual(await services.ragService.retrieve('cartTotal'), [
			'cartTotal computes the total of the cart from price and quantity of every item. checkout applies the discount code to the total of the cart.'
		]);

		await t.openSample('src/cart.js', { waitForSymbols: true });
		await t.explainCode();
		for (const description of t.firstDescriptions(record)) assert.match(description, /RAG context received \(\d+ chars\)/);
	});

	test('after Flush DB the documentation is no longer used', async () => {
		await vscode.commands.executeCommand('tars.index-project');
		await vscode.commands.executeCommand('tars.flushDB');

		await t.openSample('src/cart.js', { waitForSymbols: true });
		await t.explainCode();
		for (const description of t.firstDescriptions(record)) assert.doesNotMatch(description, /RAG context/);
	});
});
