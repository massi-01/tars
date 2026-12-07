const assert = require("assert");
const { loadModule } = require("./helpers/loadModule");
const { knownBug } = require("./helpers/knownBug");
const { SymbolKind, createVscodeMock, createDocument, createSymbol } = require("./helpers/vscodeMock");

suite("constructsRetriever", () => {
    function load(symbols) {
        const vscode = createVscodeMock();
        vscode.commands.executeCommand = async () => symbols;
        return { vscode, ...loadModule("src/utils/constructsRetriever.js", { vscode }) };
    }

    suite("findConstructs", () => {
        test("returns functions with their source code", async () => {
            const document = createDocument("function f() {\n  a();\n}\n  const x = 1;");
            const constructs = await load([
                createSymbol(document, "f", SymbolKind.Function, 0, 2),
                createSymbol(document, "x", SymbolKind.Constant, 3, 3)
            ]).findConstructs(document);

            assert.deepStrictEqual(constructs.map(c => [c.name, c.type, c.sourceCode]), [
                ["f", "Function", "function f() {\n  a();\n}"],
                ["x", "Constant", "  const x = 1;"]
            ]);
        });

        test("splits a class into its fields and its methods", async () => {
            const document = createDocument("class A {\n  x = 1;\n  m() {\n  }\n}\nclass B {\n}");
            const method = createSymbol(document, "m", SymbolKind.Method, 2, 3);
            const constructs = await load([
                createSymbol(document, "A", SymbolKind.Class, 0, 4, [method]),
                createSymbol(document, "B", SymbolKind.Class, 5, 6)
            ]).findConstructs(document);

            assert.deepStrictEqual(constructs.map(c => [c.name, c.sourceCode]), [
                ["A", "class A {\n  x = 1;\n"],
                ["B", "class B {\n}"],
                ["m", "  m() {\n  }"]
            ]);
        });

        const pythonMain = (eol) => {
            const document = createDocument(["x = 1", "if __name__ == '__main__':", "    run()"].join(eol), "python");
            return load([createSymbol(document, "x", SymbolKind.Variable, 0, 0)]).findConstructs(document);
        };

        test("includes the Python main block", async () => {
            const constructs = await pythonMain("\n");
            assert.strictEqual(constructs[1].name, "__main__");
            assert.strictEqual(constructs[1].range.start.line, 1);
        });

        knownBug("includes the Python main block in files with Windows line endings", async () => {
            assert.strictEqual((await pythonMain("\r\n")).length, 2);
        });

        test("handles missing documents, missing symbols and provider errors", async () => {
            const document = createDocument("a");
            assert.strictEqual(await load([]).findConstructs(null), null);
            assert.deepStrictEqual(await load(undefined).findConstructs(document), []);

            const retriever = load([]);
            retriever.vscode.commands.executeCommand = async () => { throw new Error("provider"); };
            assert.strictEqual(await retriever.findConstructs(document), undefined);
        });
    });

    suite("extractImportedConstructs", () => {
        async function searchedFiles(code, language) {
            const { vscode, extractImportedConstructs } = load([]);
            const searched = [];
            vscode.workspace.findFiles = async (pattern) => {
                searched.push(pattern.replace("**/", ""));
                return [];
            };
            await extractImportedConstructs(createDocument(code, language));
            return searched;
        }

        const cases = [
            ["python", "import pkg.cart\nimport users", ["cart.py", "users.py"]],
            ["javascript", "const a = require('./lib/a');\nimport b from '../b.js';\nrequire('fs')", ["a", "a.js", "b.js"]],
            ["cpp", "#include \"cart.h\"\n#include <vector>", ["cart.h"]],
            ["java", "import com.shop.Cart;\nimport java.util.List;", ["Cart.java"]],
            ["ruby", "require 'cart'", []]
        ];
        for (const [language, code, expected] of cases) {
            test(`looks only for the project files imported in ${language}`, async () => {
                assert.deepStrictEqual(await searchedFiles(code, language), expected);
            });
        }

        test("returns functions and class methods of the imported file", async () => {
            const imported = createDocument("function sum(a) {}\nclass Cart {\n  total() {}\n}");
            const method = createSymbol(imported, "total()", SymbolKind.Method, 2, 2);
            const { vscode, extractImportedConstructs } = load([
                createSymbol(imported, "sum(a)", SymbolKind.Function, 0, 0),
                createSymbol(imported, "Cart", SymbolKind.Class, 1, 3, [method])
            ]);
            vscode.workspace.findFiles = async () => ["uri"];
            vscode.workspace.openTextDocument = async () => imported;

            assert.deepStrictEqual(await extractImportedConstructs(createDocument("require('./cart.js')")), {
                sum: { code: "function sum(a) {}", filePath: "cart.js" },
                total: { code: "  total() {}", filePath: "cart.js" }
            });
        });

        test("skips files that cannot be opened", async () => {
            const { vscode, extractImportedConstructs } = load([]);
            vscode.workspace.findFiles = async () => ["uri"];
            assert.deepStrictEqual(await extractImportedConstructs(createDocument("require('./cart.js')")), {});
        });
    });

    test("extractAllFunctionsFromClass finds nested methods and tolerates invalid symbols", () => {
        const { extractAllFunctionsFromClass } = load([]);
        const inner = { name: "inner", kind: SymbolKind.Method };
        const nested = { name: "Nested", kind: SymbolKind.Class, children: [inner] };
        assert.deepStrictEqual(extractAllFunctionsFromClass({ children: [nested] }), [inner]);
        assert.deepStrictEqual(extractAllFunctionsFromClass(null), []);
    });
});
