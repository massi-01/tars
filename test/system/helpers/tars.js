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

// The VS Code test workbench and extension host asynchronously synchronize the
// extension's shared globalState object. Keep fixture writes separated and check
// the complete state before issuing commands. Never retry a failed write or
// relax the assertions about the feature being tested.
const STORAGE_SETTLE_MS = 500;

function readStoredState(services) {
	return {
		configuration: services.configService.getConfig(),
		profile: services.profileService.getProfile()
	};
}

async function assertStoredState(read, expected, phase) {
	assert.deepStrictEqual(read(), expected, `${phase}: immediate read`);
	await new Promise(resolve => setTimeout(resolve, STORAGE_SETTLE_MS));
	assert.deepStrictEqual(read(), expected, `${phase}: after storage synchronization`);
}

async function confirmFixture(services, expected, phase) {
	await new Promise(resolve => setTimeout(resolve, STORAGE_SETTLE_MS));
	assert.deepStrictEqual(readStoredState(services), expected, `${phase}: fixture after storage synchronization`);
}

async function seedConfig(services, config) {
	const { profile } = readStoredState(services);
	const configuration = await services.configService.saveConfig(config);
	await confirmFixture(services, { configuration, profile }, 'Save configuration');
	return configuration;
}

async function seedProfile(services, answers) {
	const { configuration } = readStoredState(services);
	const profile = await services.profileService.saveProfile(answers);
	await confirmFixture(services, { configuration, profile }, 'Save profile');
	return profile;
}

async function clearConfig(services) {
	const { profile } = readStoredState(services);
	await services.configService.clearConfig();
	await confirmFixture(services, { configuration: null, profile }, 'Clear configuration');
}

async function resetProfile(services) {
	const { configuration } = readStoredState(services);
	await services.profileService.resetProfile();
	await confirmFixture(services, { configuration, profile: null }, 'Reset profile');
}

/** Clear both entries sequentially; do not interleave writes to the shared object. */
async function clearStoredState(services) {
	await resetProfile(services);
	await clearConfig(services);
}

/** Brings TARS back to the state of a fresh installation and closes every editor. */
async function resetTars(services) {
	await vscode.commands.executeCommand('workbench.action.closeAllEditors');
	await clearStoredState(services);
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
	seedConfig, seedProfile, clearConfig, resetProfile, clearStoredState, assertStoredState,
	decoratedLines, codeLines, firstDescriptions, findTab
};
