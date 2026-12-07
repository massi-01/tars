const assert = require("assert");
const { loadModule } = require("./helpers/loadModule");
const { knownBug } = require("./helpers/knownBug");
const { createVscodeMock } = require("./helpers/vscodeMock");

suite("indexProjectDocumentsCommand", () => {
    async function index(pages, addDocuments = async () => { }) {
        const vscode = createVscodeMock();
        class FakeDirectoryLoader {
            async load() { return pages.map(pageContent => ({ pageContent, metadata: {} })); }
        }
        const { indexProjectCommand } = loadModule("src/commands/indexProjectDocumentsCommand.js", {
            vscode,
            "langchain/document_loaders/fs/directory": { DirectoryLoader: FakeDirectoryLoader },
            "@langchain/community/document_loaders/fs/pdf": {},
            "../vectorDB/vectorStore.js": { addDocuments }
        });
        await indexProjectCommand();
        return vscode.messages;
    }

    test("warns when the project has no PDF", async () => {
        const messages = await index([]);
        assert.deepStrictEqual(messages.warning, ["No PDF documents found."]);
        assert.deepStrictEqual(messages.info, []);
    });

    test("indexes clean chunks of limited size", async () => {
        let chunks;
        const pages = ["cart   total\n\nprice", "word ".repeat(300), "  \n "];
        const messages = await index(pages, async (docs) => { chunks = docs; });

        assert.strictEqual(chunks[0].pageContent, "cart total price");
        assert.ok(chunks.length > 2);
        assert.ok(chunks.every(c => c.pageContent.length > 0 && !/\s{2}/.test(c.pageContent)));
        assert.deepStrictEqual(messages.info, ["Project Completely Indexed"]);
    });

    knownBug("does not report success when indexing fails", async () => {
        const messages = await index(["text"], async () => { throw new Error("Ollama is down"); });
        assert.deepStrictEqual(messages.info, []);
    });
});
