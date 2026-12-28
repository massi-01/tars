const assert = require("assert");
const { loadModules } = require("./helpers/loadModule");
const { Range, SymbolKind, createVscodeMock, createDocument, createEditor, createSymbol } = require("./helpers/vscodeMock");

suite("Ollama decoration fallback", () => {
    const CODE = "function f() {\n  a();\n}\nfunction g() {\n  b();\n}";

    function setup(explainConstruct, provider = "ollama", selection) {
        const vscode = createVscodeMock();
        const document = createDocument(CODE);
        vscode.window.activeTextEditor = createEditor(document, selection);
        vscode.commands.executeCommand = async () => [
            createSymbol(document, "f", SymbolKind.Function, 0, 2),
            createSymbol(document, "g", SymbolKind.Function, 3, 5)
        ];
        const [{ explainCodeCommand }, { DecorationManager }, { logger }] = loadModules(
            ["src/commands/explainCodeCommand.js", "src/utils/extensionUtils.js", "src/utils/logger.js"],
            { vscode, "../agent/llmFactory": { LLMFactory: {} } }
        );
        logger.setOutputChannel(vscode.window.createOutputChannel());
        const decorationManager = new DecorationManager();
        const services = {
            configService: { getConfig: () => ({ provider, llmName: "test-model" }) },
            profileService: { getProfile: () => ({ experience: "Expert" }) },
            explanationService: { explainConstruct },
            decorationManager
        };
        return {
            vscode,
            decorationManager,
            run: () => explainCodeCommand(services)
        };
    }

    test("anchors a single Ollama prose result separately to each construct of a whole file", async () => {
        const { run, decorationManager, vscode } = setup(async ({ construct }) => [{
            text: construct.name === "f" ? "Invokes the first helper." : "Invokes the second helper.",
            description: "Overview"
        }]);
        await run();

        const decorations = decorationManager.decorations;
        assert.deepStrictEqual(decorations.map(({ range }) => range.start.line), [0, 1, 2, 3, 4, 5]);
        const rendered = decorations.map(({ type }) => type.options.after.contentText.trim());
        assert.match(rendered.slice(0, 3).join(" "), /Invokes the first helper/);
        assert.match(rendered.slice(3).join(" "), /Invokes the second helper/);
        assert.doesNotMatch(vscode.messages.info.join(), /No match found/);
    });

    test("does not replace exact matching code snippets with the whole construct", async () => {
        const { run, decorationManager } = setup(async ({ construct }) => [{
            text: construct.name === "f" ? "a();" : "b();",
            description: "Calls a helper."
        }]);
        await run();
        assert.deepStrictEqual(decorationManager.decorations.map(({ range }) => range.start.line), [1, 4]);
    });

    test("does not guess locations for multiple unmatched Ollama results in one construct", async () => {
        const { run, decorationManager, vscode } = setup(async () => [
            { text: "Not source code.", description: "First" },
            { text: "Also not source code.", description: "Second" }
        ], "ollama", new Range(0, 0, 2, 1));
        await run();
        assert.strictEqual(decorationManager.decorations.length, 0);
        assert.match(vscode.messages.warning.join(), /none could be placed/);
    });

    test("keeps strict matching for other providers", async () => {
        const { run, decorationManager, vscode } = setup(async () => [{
            text: "Not source code.", description: "Overview"
        }], "openai");
        await run();
        assert.strictEqual(decorationManager.decorations.length, 0);
        assert.match(vscode.messages.info.join(), /No match found/);
    });
});
