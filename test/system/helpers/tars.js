// Helpers of the system tests: they drive the real extension through its commands.
const assert = require('assert');
const vscode = require('vscode');

const EXTENSION_ID = 'leopoldo.tars';

/** Waits until `condition()` returns a truthy value, and returns it. */
async function waitFor(condition, description, timeout = 30000) {
	const end = Date.now() + timeout;
	for (; ;) {
		const value = await condition();
		if (value) return value;
		if (Date.now() > end) assert.fail(`Timeout waiting for ${description}`);
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
}

/** Activates TARS and returns its services (exposed only in test mode). */
async function getServices() {
	return vscode.extensions.getExtension(EXTENSION_ID).activate();
}

async function setStubMode(enabled) {
	await vscode.workspace.getConfiguration('tars')
		.update('stubMode', enabled ? true : undefined, vscode.ConfigurationTarget.Global);
}

/** Brings TARS back to the state of a fresh installation and closes every editor. */
async function resetTars(services) {
	await vscode.commands.executeCommand('workbench.action.closeAllEditors');
	await services.profileService.resetProfile();
	await services.configService.clearConfig();
	services.ragService.flush();
	services.explanationService.cacheService.clear();
	services.decorationManager.clear();
}

/** Records every construct explained and every call to the agent. */
function recordExplanations(services) {
	const service = services.explanationService;
	const record = { explained: [], agentCalls: 0 };

	const { explainConstruct } = service;
	service.explainConstruct = async function (args) {
		try {
			const explanations = await explainConstruct.call(this, args);
			record.explained.push({ construct: args.construct, explanations });
			return explanations;
		} catch (error) {
			record.explained.push({ construct: args.construct, error });
			throw error;
		}
	};

	const agent = service.agent;
	service.agent = { invoke: (state) => { record.agentCalls++; return agent.invoke(state); } };

	record.restore = () => {
		service.explainConstruct = explainConstruct;
		service.agent = agent;
	};
	return record;
}

/** Opens a file of the sample project, with nothing selected; with `waitForSymbols`, waits for the language server. */
async function openSample(relativePath, { waitForSymbols = false } = {}) {
	const uri = vscode.Uri.joinPath(vscode.workspace.workspaceFolders[0].uri, relativePath);
	const editor = await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri));
	editor.selection = new vscode.Selection(0, 0, 0, 0); // VS Code restores the last selection of a file
	if (waitForSymbols) {
		await waitFor(async () => (await vscode.commands.executeCommand(
			'vscode.executeDocumentSymbolProvider', uri))?.length > 0, `the symbols of ${relativePath}`);
	}
	return editor;
}

async function explainCode() {
	await vscode.commands.executeCommand('tars.explain-code');
}

/** Lines of the editor that show an explanation. */
function decoratedLines(services) {
	return [...new Set(services.decorationManager.decorations.map((d) => d.range.start.line))].sort((a, b) => a - b);
}

/** Lines of a range that contain code. */
function codeLines(document, range) {
	const lines = [];
	for (let line = range.start.line; line <= Math.min(range.end.line, document.lineCount - 1); line++) {
		if (document.lineAt(line).text.trim()) lines.push(line);
	}
	return lines;
}

const firstDescriptions = (record) => record.explained.map((e) => e.explanations[0].description);

function findTab(title) {
	return vscode.window.tabGroups.all.flatMap((group) => group.tabs).find((tab) => tab.label === title);
}

module.exports = {
	waitFor, getServices, setStubMode, resetTars, recordExplanations, openSample, explainCode,
	decoratedLines, codeLines, firstDescriptions, findTab
};
