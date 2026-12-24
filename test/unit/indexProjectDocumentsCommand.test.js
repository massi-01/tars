const assert = require("assert");
const { loadModule } = require("./helpers/loadModule");
const { createVscodeMock } = require("./helpers/vscodeMock");

suite("indexProjectDocumentsCommand", () => {
    async function index(pages, addDocuments = async () => { }) {
        const vscode = createVscodeMock();
        const logs = [];
        class FakeDirectoryLoader {
            async load() { return pages.map(pageContent => ({ pageContent, metadata: {} })); }
        }
        const { indexProjectCommand } = loadModule("src/commands/indexProjectDocumentsCommand.js", {
            vscode,
            "langchain/document_loaders/fs/directory": { DirectoryLoader: FakeDirectoryLoader },
            "@langchain/community/document_loaders/fs/pdf": {},
            "../utils/logger": {
                logger: {
                    info: (_subsystem, message) => logs.push(message),
                    warn: (_subsystem, message) => logs.push(message),
                    error: (_subsystem, message) => logs.push(message)
                }
            }
        });
        await indexProjectCommand({ ragService: { addDocuments } });
        return { messages: vscode.messages, logs, progressReports: vscode.progressReports };
    }

    test("warns when the project has no PDF", async () => {
        const { messages } = await index([]);
        assert.deepStrictEqual(messages.warning, ["No PDF documents found."]);
        assert.deepStrictEqual(messages.info, []);
    });

    test("indexes clean chunks of limited size", async () => {
        let chunks;
        const pages = ["cart   total\n\nprice", "word ".repeat(300), "  \n "];
        const { messages, logs, progressReports } = await index(pages, async (docs) => { chunks = docs; });

        assert.strictEqual(chunks[0].pageContent, "cart total price");
        assert.ok(chunks.length > 2);
        assert.ok(chunks.every(c => c.pageContent.length > 0 && !/\s{2}/.test(c.pageContent)));
        assert.deepStrictEqual(messages.info, ["Project Completely Indexed"]);
        assert.strictEqual(messages.progress.title, "Indexing project PDFs");
        assert.match(progressReports[0].message, /Reading PDF files/);
        assert.match(progressReports[1].message, /Splitting 3 PDF page/);
        assert.match(progressReports[2].message, new RegExp(`Creating embeddings for ${chunks.length} text chunk`));
        assert.match(progressReports[3].message, new RegExp(`Indexed ${chunks.length} text chunk`));
        assert.ok(logs.some(message => /Starting embedding generation/.test(message)));
        assert.ok(logs.some(message => /Embedding generation completed in \d+ ms/.test(message)));
    });

    test("reports indexing errors without showing success", async () => {
        const { messages } = await index(["text"], async () => { throw new Error("Ollama is down"); });
        assert.deepStrictEqual(messages.info, []);
        assert.deepStrictEqual(messages.error, ["Project indexing failed during embedding generation: Ollama is down"]);
    });

    test("warns when PDFs contain no extractable text", async () => {
        const { messages, progressReports } = await index(["  ", "\n"]);
        assert.deepStrictEqual(messages.warning, ["PDF files were found, but no readable text was extracted."]);
        assert.strictEqual(progressReports.some(report => /Creating embeddings/.test(report.message)), false);
    });
});
