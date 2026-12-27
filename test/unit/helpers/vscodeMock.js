const path = require("path");

const ROOT = path.resolve(__dirname, "../../..");

/**
 * Minimal in-memory replacement of the `vscode` module. It implements only what TARS uses
 * and records messages, panels and decorations so that tests can assert on them.
 */
class Position {
    constructor(line, character) {
        this.line = line;
        this.character = character;
    }
}

class Range {
    constructor(a, b, c, d) {
        this.start = typeof a === "number" ? new Position(a, b) : a;
        this.end = typeof a === "number" ? new Position(c, d) : b;
    }

    get isEmpty() {
        return this.start.line === this.end.line && this.start.character === this.end.character;
    }
}

const SymbolKind = {
    Module: 1, Namespace: 2, Package: 3, Class: 4, Method: 5, Property: 6, Field: 7, Constructor: 8,
    Enum: 9, Interface: 10, Function: 11, Variable: 12, Constant: 13, Struct: 22, TypeParameter: 25
};

class MockEventEmitter {
    constructor() {
        this.listeners = new Set();
        this.event = (listener) => {
            this.listeners.add(listener);
            return { dispose: () => this.listeners.delete(listener) };
        };
    }

    fire(value) {
        for (const listener of this.listeners) listener(value);
    }

    dispose() {
        this.listeners.clear();
    }
}

function createVscodeMock({ settings = {} } = {}) {
    const messages = { info: [], warning: [], error: [] };
    const panels = [];
    const output = [];
    const progressReports = [];
    const registeredCommands = {};
    const registeredTreeViews = {};
    const activeEditorChanges = new MockEventEmitter();
    const configurationChanges = new MockEventEmitter();

    return {
        Position,
        Range,
        EventEmitter: MockEventEmitter,
        ThemeColor: class ThemeColor {
            constructor(id) { this.id = id; }
        },
        SymbolKind,
        ProgressLocation: { Notification: 15 },
        Uri: { joinPath: (base, ...parts) => ({ fsPath: path.join(base.fsPath, ...parts) }) },
        ExtensionMode: { Production: 1, Development: 2, Test: 3 },
        ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3 },
        TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
        ThemeIcon: class ThemeIcon {
            constructor(id) { this.id = id; }
        },
        ViewColumn: { One: 1, Beside: -2 },
        window: {
            registerTreeDataProvider: (id, provider) => {
                registeredTreeViews[id] = provider;
                return { dispose() { delete registeredTreeViews[id]; } };
            },
            onDidChangeActiveTextEditor: activeEditorChanges.event,
            activeTextEditor: undefined,
            activeColorTheme: { kind: 2 },
            showInformationMessage: (m) => { messages.info.push(m); },
            showWarningMessage: (m) => { messages.warning.push(m); },
            showErrorMessage: (m) => { messages.error.push(m); },
            withProgress: async (options, task) => {
                messages.progress = options;
                return task({ report: (progress) => { progressReports.push(progress); } });
            },
            createTextEditorDecorationType: (options) => ({ options, dispose() { this.disposed = true; } }),
            createOutputChannel: () => ({ appendLine: (line) => { output.push(line); } }),
            createWebviewPanel: (id, title, _column, options) => {
                let onDispose = () => { };
                const panel = {
                    id,
                    title,
                    options,
                    disposed: false,
                    // like VS Code, dispose() notifies the listeners synchronously
                    dispose: () => { panel.disposed = true; onDispose(); },
                    onDidDispose: (listener) => { onDispose = listener; },
                    webview: {
                        html: "",
                        cspSource: "csp-source",
                        postedMessages: [],
                        asWebviewUri: (uri) => uri.fsPath,
                        postMessage: async (message) => {
                            panel.webview.postedMessages.push(message);
                            return true;
                        },
                        onDidReceiveMessage: (listener) => { panel.send = listener; }
                    }
                };
                panels.push(panel);
                return panel;
            }
        },
        workspace: {
            onDidChangeConfiguration: configurationChanges.event,
            workspaceFolders: undefined,
            getConfiguration: (section) => ({
                get: (key, defaultValue) => settings[`${section}.${key}`] ?? defaultValue
            }),
            findFiles: async () => [],
            openTextDocument: async () => { throw new Error("openTextDocument not configured"); }
        },
        commands: {
            executeCommand: async () => [],
            registerCommand: (name, callback) => {
                registeredCommands[name] = callback;
                return { dispose() { } };
            }
        },
        // test-only handles
        registeredTreeViews,
        activeEditorChanges,
        configurationChanges,
        settings,
        messages,
        panels,
        output,
        progressReports,
        registeredCommands
    };
}

function createDocument(text, languageId = "javascript") {
    const lines = text.split("\n");
    const offsetAt = ({ line, character }) => {
        if (line >= lines.length) return text.length;
        const lineStart = lines.slice(0, line).reduce((sum, l) => sum + l.length + 1, 0);
        return lineStart + Math.min(character, lines[line].length);
    };

    return {
        uri: `file:///${languageId}`,
        languageId,
        lineCount: lines.length,
        lineAt: (line) => ({ text: lines[line].replace(/\r$/, "") }),
        getText: (range) => range ? text.slice(offsetAt(range.start), offsetAt(range.end)) : text,
        positionAt: (offset) => {
            const before = text.slice(0, offset).split("\n");
            return new Position(before.length - 1, before[before.length - 1].length);
        }
    };
}

function createEditor(document, selection = new Range(0, 0, 0, 0)) {
    const applied = [];
    return {
        document,
        selection,
        applied,
        setDecorations: (type, ranges) => { applied.push({ type, ranges }); }
    };
}

function createContext(initialState = {}) {
    const state = new Map(Object.entries(initialState));
    return {
        subscriptions: [],
        extensionUri: { fsPath: ROOT },
        globalStorageUri: { fsPath: path.join(ROOT, "virtual-storage") },
        globalState: {
            get: (key) => state.get(key),
            update: async (key, value) => { state.set(key, value); }
        }
    };
}

/** Builds a document symbol covering the given lines (inclusive). */
function createSymbol(document, name, kind, startLine, endLine, children = []) {
    const range = new Range(startLine, 0, endLine, document.lineAt(endLine).text.length);
    return { name, kind, range, children };
}

module.exports = {
    Range, SymbolKind, createVscodeMock, createDocument, createEditor, createContext, createSymbol
};
