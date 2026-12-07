const assert = require("assert");
const { loadModule, loadModules } = require("./helpers/loadModule");
const { createVscodeMock } = require("./helpers/vscodeMock");

const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

suite("stubEmbeddings", () => {
    const { StubEmbeddings } = loadModule("src/stubs/stubEmbeddings.js", {});
    const embeddings = new StubEmbeddings();

    test("produces deterministic, normalized vectors", async () => {
        const vector = await embeddings.embedQuery("Cart total");
        assert.strictEqual(vector.length, 256);
        assert.ok(Math.abs(dot(vector, vector) - 1) < 1e-9);
        assert.deepStrictEqual(await embeddings.embedDocuments(["cart TOTAL"]), [vector]);
    });

    test("gives a null vector to empty text", async () => {
        assert.ok((await embeddings.embedQuery(undefined)).every(v => v === 0));
    });

    test("texts sharing words are more similar", async () => {
        const [query, close, far] = await embeddings.embedDocuments(["cart total", "the cart total price", "user login"]);
        assert.ok(dot(query, close) > dot(query, far));
    });
});

suite("embeddingsModel", () => {
    class FakeOllama {
        async embedQuery() { return ["ollama"]; }
        async embedDocuments() { return [["ollama"]]; }
    }

    test("follows tars.stubMode at every call", async () => {
        const vscode = createVscodeMock({ settings: { "tars.stubMode": false } });
        const { embeddings } = loadModule("src/vectorDB/embeddingsModel.js", {
            vscode, "@langchain/ollama": { OllamaEmbeddings: FakeOllama }
        });
        assert.deepStrictEqual(await embeddings.embedQuery("a"), ["ollama"]);
        assert.deepStrictEqual(await embeddings.embedDocuments(["a"]), [["ollama"]]);

        vscode.settings["tars.stubMode"] = true;
        assert.strictEqual((await embeddings.embedQuery("a")).length, 256);
    });
});

suite("vectorStore and vectorRetriever", () => {
    const load = (stubMode, extra = {}) => loadModules(
        ["src/vectorDB/vectorStore.js", "src/vectorDB/vectorRetriever.js"],
        { vscode: createVscodeMock({ settings: { "tars.stubMode": stubMode } }), ...extra }
    );

    test("retrieves at most three documents, the most similar first", async () => {
        const [store, { retrieve }] = load(true);
        await store.addDocuments(["user login", "cart total", "send email", "print page"]
            .map(pageContent => ({ pageContent, metadata: {} })));

        const results = await retrieve("cart total");
        assert.strictEqual(results.length, 3);
        assert.strictEqual(results[0][0].pageContent, "cart total");
    });

    test("flushDB removes every document", async () => {
        const [store, { retrieve }] = load(true);
        await store.addDocuments([{ pageContent: "cart", metadata: {} }]);
        store.flushDB();
        assert.deepStrictEqual(await retrieve("cart"), []);
    });

    test("retrieve returns an empty list when the embedding service is down", async () => {
        class DownOllama {
            async embedQuery() { throw new Error("ECONNREFUSED"); }
        }
        const [, { retrieve }] = load(false, { "@langchain/ollama": { OllamaEmbeddings: DownOllama } });
        assert.deepStrictEqual(await retrieve("cart"), []);
    });
});
