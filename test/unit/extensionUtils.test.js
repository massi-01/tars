const assert = require("assert");
const path = require("path");
const { spawnSync } = require("child_process");
const { loadModule, loadModules } = require("./helpers/loadModule");
const { knownBug } = require("./helpers/knownBug");
const { createVscodeMock, createDocument, createEditor } = require("./helpers/vscodeMock");

suite("extensionUtils", () => {
    const load = (vscode = createVscodeMock()) => loadModule("src/utils/extensionUtils.js", { vscode });

    function decorate(text, matchText, description = "one two three four") {
        const document = createDocument(text);
        return load().decorateExplanation(createEditor(document), document, { description }, 1, matchText);
    }
    const linesOf = (decorations) => decorations.map(d => d.range.start.line);

    test("normalizeOutputStructure always returns an array", () => {
        const { normalizeOutputStructure } = load();
        assert.deepStrictEqual(normalizeOutputStructure([1]), [1]);
        assert.deepStrictEqual(normalizeOutputStructure({ a: 1 }), [{ a: 1 }]);
        assert.deepStrictEqual(normalizeOutputStructure(undefined), []);
        assert.deepStrictEqual(normalizeOutputStructure(null), []);
    });

    test("getMaxLineLength considers only the given lines", () => {
        assert.strictEqual(load().getMaxLineLength(createDocument("123456\n12\n1234"), 1, 2), 4);
    });

    test("spreads the explanation over the matched lines, aligned in a column", () => {
        const decorations = decorate("start();\nfoo();\nlonger();", "foo();\nlonger();");
        assert.deepStrictEqual(linesOf(decorations), [1, 2]);

        const texts = decorations.map(d => d.type.options.after.contentText);
        assert.strictEqual(texts[0], "  " + " ".repeat(4) + "one two");
        assert.strictEqual(texts[1], "  " + " ".repeat(1) + "three four");
    });

    test("matches code even if indentation and line breaks differ", () => {
        assert.deepStrictEqual(linesOf(decorate("a();\nif (x) {\n\t\tb();\n}", "if (x) { b();")), [1, 2]);
    });

    test("decorates every occurrence of the same code", () => {
        assert.deepStrictEqual(linesOf(decorate("run();\nstop();\nrun();", "run();")), [0, 2]);
    });

    test("returns nothing when the code is not in the document", () => {
        assert.deepStrictEqual(decorate("a();", "b();"), []);
    });

    test("uses a text color readable in the current theme", () => {
        const vscode = createVscodeMock();
        const { createDecorationType } = load(vscode);
        assert.strictEqual(createDecorationType("t", "red").options.after.color, "gray");
        vscode.window.activeColorTheme.kind = vscode.ColorThemeKind.Light;
        assert.strictEqual(createDecorationType("t", "red").options.after.color, "black");
    });

    knownBug("decorates the right line when the document starts with a blank line", () => {
        assert.deepStrictEqual(linesOf(decorate("\nfoo();\nbar();", "bar();")), [2]);
    });

    knownBug("an empty text does not freeze the extension", () => {
        // Infinite loop until memory is exhausted: it must run in a separate process.
        const script = `
            const { loadModule } = require("./test/unit/helpers/loadModule");
            const { createVscodeMock, createDocument } = require("./test/unit/helpers/vscodeMock");
            loadModule("src/utils/extensionUtils.js", { vscode: createVscodeMock() })
                .decorateExplanation({ setDecorations() {} }, createDocument("a();"), { description: "d" }, 1, "");`;
        const { status } = spawnSync(process.execPath, ["--max-old-space-size=64", "-e", script], {
            cwd: path.resolve(__dirname, "../.."), timeout: 10000
        });
        assert.strictEqual(status, 0);
    });
});

suite("toggleDecorations", () => {
    function setup() {
        const vscode = createVscodeMock();
        const [{ toggleDecorations }, { extensionState }] = loadModules(
            ["src/commands/toggleDecorationsCommand.js", "src/utils/extensionUtils.js"], { vscode });
        const editor = vscode.window.activeTextEditor = createEditor(createDocument("a();"));
        return { toggleDecorations, extensionState, editor };
    }

    test("hides and then restores the decorations", () => {
        const { toggleDecorations, extensionState, editor } = setup();
        extensionState.decorations = [{ type: "t", range: "r" }];

        toggleDecorations();
        assert.strictEqual(extensionState.decorationsVisible, false);
        toggleDecorations();
        assert.strictEqual(extensionState.decorationsVisible, true);
        assert.deepStrictEqual(editor.applied, [{ type: "t", ranges: [] }, { type: "t", ranges: ["r"] }]);
    });

    test("does nothing without decorations", () => {
        const { toggleDecorations, extensionState, editor } = setup();
        toggleDecorations();
        assert.strictEqual(extensionState.decorationsVisible, true);
        assert.deepStrictEqual(editor.applied, []);
    });
});
