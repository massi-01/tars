const assert = require("assert");
const { loadModules, createFakeFs } = require("./helpers/loadModule");
const { knownBug } = require("./helpers/knownBug");
const {
    Range, SymbolKind, createVscodeMock, createDocument, createEditor, createContext, createSymbol
} = require("./helpers/vscodeMock");

const CODE = "function f() {\n  a();\n}\nfunction g() {\n  b();\n}";
const CONFIG = { llmName: "gpt-4o", llmType: "openai", apiKey: "sk-1" };
const READY = { userMind: {}, tarsConfiguration: CONFIG };

suite("explainCodeCommand", () => {
    /** `invoke` replaces the agent; without it the real agent runs (in stub mode). */
    function setup({ invoke, state = READY, stubMode = true, selection, hasSymbols = true } = {}) {
        const vscode = createVscodeMock({ settings: { "tars.stubMode": stubMode } });
        const document = createDocument(CODE);
        vscode.window.activeTextEditor = createEditor(document, selection);
        vscode.commands.executeCommand = async () => hasSymbols ? [
            createSymbol(document, "f", SymbolKind.Function, 0, 2),
            createSymbol(document, "g", SymbolKind.Function, 3, 5)
        ] : [];

        const calls = [];
        const mocks = {
            vscode,
            fs: createFakeFs(),
            "../vectorDB/vectorRetriever": { retrieve: async () => [[{ pageContent: "DOC" }, 1]] }
        };
        if (invoke) {
            const fakeInvoke = async (agentState) => {
                calls.push(agentState);
                return invoke(agentState);
            };
            mocks["../agent/agent"] = { agent: { compile: () => ({ invoke: fakeInvoke }) } };
        }
        const [{ explainCodeCommand }, { extensionState }, tom] = loadModules(
            ["src/commands/explainCodeCommand.js", "src/utils/extensionUtils.js", "src/commands/tomCommand.js"], mocks);
        const context = createContext(state);
        return { vscode, context, calls, extensionState, tom, run: () => explainCodeCommand(context) };
    }
    const answer = (text, description = "explained") => () => ({ outputStructure: [{ text, description }] });

    test("does nothing without an open editor", async () => {
        const { vscode, run, calls } = setup({ invoke: answer("a();") });
        vscode.window.activeTextEditor = undefined;
        await run();
        assert.strictEqual(calls.length, 0);
    });

    test("stub mode explains the whole file without API key", async () => {
        const { vscode, run, extensionState } = setup({ state: { userMind: {} } });
        await run();
        assert.match(vscode.messages.warning[0], /STUB mode/);
        assert.strictEqual(vscode.panels.length, 0);
        assert.deepStrictEqual(extensionState.decorations.map(d => d.range.start.line), [0, 1, 2, 3, 4, 5]);
    });

    test("sends each construct to the agent with configuration and documentation", async () => {
        const { run, calls } = setup({ stubMode: false, invoke: answer("a();") });
        await run();
        assert.deepStrictEqual(calls.map(c => c.inputCode), ["function f() {\n  a();\n}", "function g() {\n  b();\n}"]);
        assert.strictEqual(calls[0].modelName, "gpt-4o");
        assert.strictEqual(calls[0].llmAPI, "sk-1");
        assert.strictEqual(calls[0].documentationContext, "DOC");
    });

    test("explains only the selected code", async () => {
        const { run, calls } = setup({ invoke: answer("a();"), selection: new Range(1, 2, 1, 6) });
        await run();
        assert.deepStrictEqual(calls.map(c => c.inputCode), ["a();"]);
    });

    test("explains the whole file when it has no functions or classes", async () => {
        const { run, calls } = setup({ invoke: answer("a();"), hasSymbols: false });
        await run();
        assert.deepStrictEqual(calls.map(c => c.inputCode), [CODE]);
    });

    test("reuses cached explanations", async () => {
        const { run, calls } = setup({ invoke: answer("a();") });
        await run();
        await run();
        assert.strictEqual(calls.length, 2);
    });

    test("stub explanations are not reused with the real model", async () => {
        const { vscode, run, calls } = setup({ invoke: answer("a();") });
        await run();
        vscode.settings["tars.stubMode"] = false;
        await run();
        assert.strictEqual(calls.length, 4);
    });

    test("reports explanations that do not match the code", async () => {
        const { vscode, run } = setup({ invoke: answer("missing();") });
        await run();
        assert.match(vscode.messages.info.join(), /No match found/);
    });

    test("does not show the text 'No exp'", async () => {
        const { run, extensionState } = setup({ invoke: answer("a();", "No exp") });
        await run();
        assert.strictEqual(extensionState.decorations[0].type.options.after.contentText.trim(), "");
    });

    test("every quiz answer reaches the profile sent to the agent", async () => {
        // tomCommand and explainCodeCommand share the text of the questions as keys
        const { vscode, context, run, calls, tom } = setup({ invoke: answer("a();"), state: {} });
        tom.runTomQuiz(context);
        const buttons = vscode.panels[0].webview.html.matchAll(/selectAnswer\(this, '([^']+)', '([^']+)'\)/g);
        const answers = Object.fromEntries([...buttons].map(([, question, value]) => [question, value]));
        await vscode.panels[0].send({ type: "saveConfig", value: answers });
        await run();

        assert.strictEqual(Object.keys(answers).length, 7);
        assert.doesNotMatch(calls[0].userProfile, /N\/A/);
        for (const value of Object.values(answers)) assert.ok(calls[0].userProfile.includes(value), value);
    });

    knownBug("first run without a profile does not crash", async () => {
        await setup({ invoke: answer("a();"), state: { tarsConfiguration: CONFIG } }).run();
    }, /Cannot read properties of undefined/);

    knownBug("first run without a configuration does not crash", async () => {
        await setup({ stubMode: false, invoke: answer("a();"), state: { userMind: {} } }).run();
    }, /Cannot read properties of undefined/);

    knownBug("an agent error (e.g. wrong API key) does not crash the command", async () => {
        await setup({ invoke: () => { throw new Error("401"); } }).run();
    }, /Cannot read properties of undefined/);

    knownBug("the configured provider reaches the agent", async () => {
        const { run, calls } = setup({ stubMode: false, invoke: answer("a();") });
        await run();
        assert.strictEqual(calls[0].llmType, "OpenAIModel");
    });

    knownBug("changing model does not reuse the explanations of the previous one", async () => {
        const { context, run, calls } = setup({ stubMode: false, invoke: answer("a();") });
        await run();
        await context.globalState.update("tarsConfiguration", { ...CONFIG, llmName: "gpt-4.1" });
        await run();
        assert.strictEqual(calls.length, 4);
    });

    knownBug("decorations can still be toggled after a second run", async () => {
        const { run, extensionState } = setup({ invoke: answer("a();") });
        await run();
        await run();
        assert.ok(extensionState.decorations.length > 0);
    });
});
