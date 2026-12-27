const assert = require("assert");
const path = require("path");
const { spawnSync } = require("child_process");
const { loadModule, loadModules } = require("./helpers/loadModule");
const { createVscodeMock, createDocument, createEditor } = require("./helpers/vscodeMock");

suite("extensionUtils", () => {
    const load = (vscode = createVscodeMock()) => loadModule("src/utils/extensionUtils.js", { vscode });

    function decorate(text, matchText, description = "one two three four") {
        const document = createDocument(text);
        return new (load().DecorationManager)().decorateExplanation(createEditor(document), document, { description }, 1, matchText);
    }
    const linesOf = (decorations) => decorations.map(d => d.range.start.line);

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

    test("decorates the final line when source and response use different line endings", () => {
        const source = "function f() {\r\n  a();\r\n}\r\n";
        assert.deepStrictEqual(
            linesOf(decorate(source, "function f() {\n  a();\n}")),
            [0, 1, 2]
        );
    });

    test("decorates every occurrence of the same code", () => {
        assert.deepStrictEqual(linesOf(decorate("run();\nstop();\nrun();", "run();")), [0, 2]);
    });

    test("decorates the right line when the document starts with a blank line", () => {
        assert.deepStrictEqual(linesOf(decorate("\nfoo();\nbar();", "bar();")), [2]);
    });

    test("returns nothing when the code is not in the document", () => {
        assert.deepStrictEqual(decorate("a();", "b();"), []);
    });

    test("uses theme-aware colors and normal font weight", () => {
        const vscode = createVscodeMock();
        const { DecorationManager } = load(vscode);
        const document = createDocument("a();");
        const decorateWithTheme = (elementIndex) => new DecorationManager()
            .decorateExplanation(createEditor(document), document, { description: "d" }, elementIndex, "a();")[0].type.options;

        const decoration = decorateWithTheme(1);
        assert.strictEqual(decoration.after.color.id, "editorInlayHint.foreground");
        assert.strictEqual(decoration.after.fontWeight, "normal");
        assert.strictEqual(decoration.borderColor.id, "editorHint.foreground");

        vscode.window.activeColorTheme.kind = vscode.ColorThemeKind.Light;
        assert.strictEqual(decorateWithTheme(2).borderColor.id, "editorInfo.foreground");
        assert.strictEqual(decorateWithTheme(2).after.color.id, "editorInlayHint.foreground");
    });

    test("decorates every line of a CRLF source when the model uses LF", () => {
        const text = "start();\r\nfunction f() {\r\n\treturn 1;\r\n}\r\nend();";
        const snippet = "function f() {\n\treturn 1;\n}";
        assert.deepStrictEqual(linesOf(decorate(text, snippet)), [1, 2, 3]);
    });

    test("does not extend the decoration past the snippet when the model uses extra whitespace", () => {
        assert.deepStrictEqual(linesOf(decorate("a();\nb();\nc();", "a();     b();")), [0, 1]);
    });

    test("maps offsets with leading indentation, blank lines and Unicode characters", () => {
        const text = "  \r\nconst label = '😀';\r\n\tfoo();\r\n\r\n\tbar();";
        assert.deepStrictEqual(linesOf(decorate(text, "foo(); bar();")), [2, 3, 4]);
    });

    test("an empty or whitespace-only text does not freeze the extension", () => {
        // Keep isolation: a regression could otherwise exhaust the test runner's memory.
        const script = `
            const assert = require("assert");
            const { loadModule } = require("./test/unit/helpers/loadModule");
            const { createVscodeMock, createDocument, createEditor } = require("./test/unit/helpers/vscodeMock");
            const { DecorationManager } = loadModule("src/utils/extensionUtils.js", { vscode: createVscodeMock() });
            const document = createDocument("a();");
            for (const text of ["", "  ", "\\t\\n", undefined]) {
                assert.deepStrictEqual(new DecorationManager().decorateExplanation(
                    createEditor(document), document, { description: "d" }, 1, text), []);
            }`;
        const { status } = spawnSync(process.execPath, ["--max-old-space-size=64", "-e", script], {
            cwd: path.resolve(__dirname, "../.."), timeout: 10000
        });
        assert.strictEqual(status, 0);
    });
});

suite("toggleDecorations", () => {
    function setup() {
        const vscode = createVscodeMock();
        const [{ toggleDecorations }, { DecorationManager }] = loadModules(
            ["src/commands/toggleDecorationsCommand.js", "src/utils/extensionUtils.js"], { vscode });
        const document = createDocument("a();");
        const editor = vscode.window.activeTextEditor = createEditor(document);
        const decorationManager = new DecorationManager();
        return { decorationManager, document, editor, toggle: () => toggleDecorations({ decorationManager }) };
    }

    test("hides, restores and clears the decorations", () => {
        const { decorationManager, document, editor, toggle } = setup();
        const [{ type, range }] = decorationManager.decorateExplanation(editor, document, { description: "d" }, 1, "a();");
        editor.applied.length = 0;

        toggle();
        assert.strictEqual(decorationManager.decorationsVisible, false);
        toggle();
        assert.strictEqual(decorationManager.decorationsVisible, true);
        decorationManager.clear(editor);
        assert.deepStrictEqual(decorationManager.decorations, []);
        assert.deepStrictEqual(editor.applied, [{ type, ranges: [] }, { type, ranges: [range] }, { type, ranges: [] }]);
    });

    test("does not toggle annotations in another editor and disposes the old types when cleared", () => {
        const { decorationManager, document, editor } = setup();
        const [{ type }] = decorationManager.decorateExplanation(editor, document, { description: "d" }, 1, "a();");
        const other = createEditor(createDocument("b();"));
        assert.strictEqual(decorationManager.getVisibility(editor), "visible");
        assert.strictEqual(decorationManager.getVisibility(other), "none");
        decorationManager.toggle(other);
        assert.deepStrictEqual(other.applied, []);
        assert.strictEqual(decorationManager.getVisibility(editor), "visible");
        decorationManager.clear(other);
        assert.strictEqual(type.disposed, true);
        assert.strictEqual(decorationManager.getVisibility(editor), "none");
        assert.deepStrictEqual(other.applied, []);
    });

    test("new annotations in another editor replace the previously owned decorations", () => {
        const { decorationManager, document, editor } = setup();
        const [{ type }] = decorationManager.decorateExplanation(editor, document, { description: "d" }, 1, "a();");
        const other = createEditor(createDocument("b();"));
        decorationManager.decorateExplanation(other, other.document, { description: "d" }, 1, "b();");
        assert.strictEqual(type.disposed, true);
        assert.strictEqual(decorationManager.getVisibility(editor), "none");
        assert.strictEqual(decorationManager.getVisibility(other), "visible");
        assert.strictEqual(decorationManager.decorations.length, 1);
    });

    test("does nothing without decorations", () => {
        const { decorationManager, editor, toggle } = setup();
        toggle();
        assert.strictEqual(decorationManager.decorationsVisible, true);
        assert.deepStrictEqual(editor.applied, []);
    });
});
