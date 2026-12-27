const assert = require("assert");
const { RunnableLambda } = require("@langchain/core/runnables");
const { loadModules, createFakeFs } = require("./helpers/loadModule");
const {
    Range, SymbolKind, createVscodeMock, createDocument, createEditor, createContext, createSymbol
} = require("./helpers/vscodeMock");

const CODE = "function f() {\n  a();\n}\nfunction g() {\n  b();\n}";
const CONFIG = { llmName: "gpt-4o", llmType: "openai", apiKey: "sk-1" };
const READY = { userMind: { experience: "Expert" }, tarsConfiguration: CONFIG };

suite("explainCodeCommand", () => {
    /** Uses the real services; `invoke` replaces the agent, otherwise the real one runs (in stub mode). */
    function setup({ invoke, state = READY, stubMode = true, selection, hasSymbols = true, mocks = {} } = {}) {
        const vscode = createVscodeMock({ settings: { "tars.stubMode": stubMode } });
        const document = createDocument(CODE);
        vscode.window.activeTextEditor = createEditor(document, selection);
        let symbolRequestCount = 0;
        vscode.commands.executeCommand = async () => {
            symbolRequestCount += 1;
            return hasSymbols ? [
                createSymbol(document, "f", SymbolKind.Function, 0, 2),
                createSymbol(document, "g", SymbolKind.Function, 3, 5)
            ] : [];
        };

        const [{ explainCodeCommand }, { createServices }, { QUESTIONS }] = loadModules(
            ["src/commands/explainCodeCommand.js", "extension.js", "src/webviews/profileQuizView.js"],
            { vscode, fs: createFakeFs(), ...mocks });
        const context = createContext(state);
        const services = createServices(context);
        services.ragService.retrieve = async () => ["DOC"];

        const calls = [];
        if (invoke) {
            services.explanationService.agent = {
                invoke: async (agentState) => {
                    calls.push(agentState);
                    return invoke(agentState);
                }
            };
        }
        return {
            vscode, context, calls, QUESTIONS,
            get symbolRequestCount() { return symbolRequestCount; },
            decorations: services.decorationManager,
            run: () => explainCodeCommand(services)
        };
    }
    const answer = (text, description = "explained") => () => ({ outputStructure: [{ text, description }] });

    test("does nothing without an open editor", async () => {
        const { vscode, run, calls } = setup({ invoke: answer("a();") });
        vscode.window.activeTextEditor = undefined;
        await run();
        assert.strictEqual(calls.length, 0);
    });

    test("stub mode explains the whole file without API key", async () => {
        const { vscode, run, decorations } = setup({ state: { userMind: { experience: "Expert" } } });
        await run();
        assert.match(vscode.messages.warning[0], /STUB mode/);
        assert.strictEqual(vscode.panels.length, 0);
        assert.deepStrictEqual(decorations.decorations.map(d => d.range.start.line), [0, 1, 2, 3, 4, 5]);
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
        const { run, calls, symbolRequestCount } = setup({ invoke: answer("a();"), selection: new Range(1, 2, 1, 6) });
        await run();
        assert.deepStrictEqual(calls.map(c => c.inputCode), ["a();"]);
        assert.strictEqual(symbolRequestCount, 0);
    });

    test("anchors Ollama prose output to the selected source code", async () => {
        const state = {
            ...READY,
            tarsConfiguration: {
                provider: "ollama",
                llmName: "qwen3:4b",
                baseUrl: "http://127.0.0.1:11434"
            }
        };
        const { run, decorations } = setup({
            state,
            stubMode: false,
            invoke: () => ({
                outputStructure: [{
                    text: "This function takes two numbers as input and returns their sum.",
                    description: "Brief explanation of the code"
                }]
            }),
            selection: new Range(0, 0, 2, 1)
        });

        await run();
        assert.strictEqual(decorations.decorations.length, 3);
        const renderedText = decorations.decorations
            .map(decoration => decoration.type.options.after.contentText)
            .join(" ");
        assert.match(renderedText, /takes two[\s\u00a0]+numbers[\s\S]*returns their sum/);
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

    test("warns when the model returns no explanations", async () => {
        const { vscode, run } = setup({ invoke: () => ({ outputStructure: [] }), selection: new Range(1, 2, 1, 6) });
        await run();
        assert.match(vscode.messages.warning.join(), /model returned no explanations/i);
    });

    test("shows one warning when several targets return no explanations", async () => {
        const { vscode, run } = setup({ invoke: () => ({ outputStructure: [] }) });
        await run();
        assert.strictEqual(
            vscode.messages.warning.filter(message => /model returned no explanations/i.test(message)).length,
            1
        );
    });

    test("warns when the model output cannot be placed beside the source", async () => {
        const { vscode, run } = setup({ invoke: answer("missing();"), selection: new Range(1, 2, 1, 6) });
        await run();
        assert.match(vscode.messages.warning.join(), /none could be placed/i);
    });

    test("does not show the text 'No exp'", async () => {
        const { run, decorations } = setup({ invoke: answer("a();", "No exp") });
        await run();
        assert.strictEqual(decorations.decorations[0].type.options.after.contentText.trim(), "");
    });

    test("first run: asks for configuration and profile, then uses them", async () => {
        const { vscode, run, calls, QUESTIONS } = setup({ stubMode: false, invoke: answer("a();"), state: {} });
        const answers = Object.fromEntries(QUESTIONS.map(q => [q.key, q.key === "languages" ? [q.options[0]] : q.options[0]]));
        const running = run();

        vscode.panels[0].send({ type: "modelConfig", value: { provider: "openai", llmName: "gpt-4o", apiKey: "sk-1" } });
        while (vscode.panels.length < 2) await new Promise(setImmediate);
        vscode.panels[1].send({ type: "saveConfig", value: answers });
        await running;

        assert.strictEqual(calls[0].llmAPI, "sk-1");
        assert.doesNotMatch(calls[0].userProfile, /N\/A/);
        for (const value of Object.values(answers).flat()) assert.ok(calls[0].userProfile.includes(value), value);
    });

    test("first run: stops when a view is closed without saving", async () => {
        const { vscode, run, calls } = setup({ stubMode: false, invoke: answer("a();"), state: {} });
        const running = run();
        vscode.panels[0].dispose();
        await running;
        assert.strictEqual(calls.length, 0);
        assert.strictEqual(vscode.panels.length, 1);
    });

    test("stub mode works without a profile and does not save a fake one", async () => {
        const { vscode, context, run, decorations } = setup({ state: {} });
        await run();
        assert.ok(decorations.decorations.length > 0);
        assert.strictEqual(vscode.panels.length, 0);
        assert.strictEqual(context.globalState.get("userMind"), undefined);
        assert.strictEqual(context.globalState.get("tarsConfiguration"), undefined);
    });

    test("an agent error (e.g. wrong API key) is shown and not cached", async () => {
        const { vscode, run, calls } = setup({ invoke: () => { throw new Error("401"); } });
        await run();
        assert.match(vscode.messages.error[0], /401/);
        await run();
        assert.strictEqual(calls.length, 4);
    });

    test("the configured provider reaches the agent", async () => {
        const { run, calls } = setup({ stubMode: false, invoke: answer("a();") });
        await run();
        assert.strictEqual(calls[0].llmType, "OpenAIModel");
    });

    test("outside stub mode the model is created with the saved configuration", async () => {
        const created = [];
        class FakeChatOpenAI {
            constructor(options) { created.push(options); }
            withStructuredOutput() {
                return RunnableLambda.from(async () => ({ results: [{ text: "a();", description: "explained" }] }));
            }
        }
        const { run, decorations } = setup({ stubMode: false, mocks: { "@langchain/openai": { ChatOpenAI: FakeChatOpenAI } } });
        await run();
        assert.deepStrictEqual([created[0].model, created[0].apiKey], ["gpt-4o", "sk-1"]);
        assert.strictEqual(decorations.decorations.length, 1);
    });

    test("changing model does not reuse the explanations of the previous one", async () => {
        const { context, run, calls } = setup({ stubMode: false, invoke: answer("a();") });
        await run();
        await context.globalState.update("tarsConfiguration", { ...CONFIG, llmName: "gpt-4.1" });
        await run();
        assert.strictEqual(calls.length, 4);
    });

    test("decorations can still be toggled after a second run", async () => {
        const { run, decorations } = setup({ invoke: answer("a();") });
        await run();
        await run();
        assert.ok(decorations.decorations.length > 0);
    });
});
