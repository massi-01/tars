const assert = require("assert");
const { loadModule } = require("./helpers/loadModule");

const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const { StubEmbeddings } = loadModule("src/stubs/stubEmbeddings.js", {});

suite("stubEmbeddings", () => {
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
        constructor(options) { this.options = options; }
        async embedQuery() { return [this.options.baseUrl]; }
        async embedDocuments() { return [[this.options.baseUrl]]; }
    }

    test("follows stub mode and Ollama address at every call", async () => {
        const { ConfigurableEmbeddings } = loadModule("src/vectorDB/embeddingsModel.js", {
            "@langchain/ollama": { OllamaEmbeddings: FakeOllama }
        });
        let stubMode = false;
        let baseUrl = "http://a";
        const embeddings = new ConfigurableEmbeddings({ isStubMode: () => stubMode, getBaseUrl: () => baseUrl });
        assert.deepStrictEqual(await embeddings.embedQuery("x"), ["http://a"]);

        baseUrl = "http://b";
        assert.deepStrictEqual(await embeddings.embedDocuments(["x"]), [["http://b"]]);

        stubMode = true;
        assert.strictEqual((await embeddings.embedQuery("x")).length, 256);
    });
});

suite("ragService", () => {
    const { RagService } = loadModule("src/services/ragService.js", {});
    const documents = (...texts) => texts.map(pageContent => ({ pageContent, metadata: {} }));

    test("retrieves a limited number of chunks, the most similar first", async () => {
        const rag = new RagService({ embeddings: new StubEmbeddings() });
        await rag.addDocuments(documents("user login", "cart total", "send email", "print page"));
        const results = await rag.retrieve("cart total");
        assert.strictEqual(results.length, 3);
        assert.strictEqual(results[0], "cart total");
    });

    test("the number of chunks is configurable", async () => {
        const rag = new RagService({ embeddings: new StubEmbeddings(), maxResults: 1 });
        await rag.addDocuments(documents("a", "b"));
        assert.deepStrictEqual(await rag.retrieve("b"), ["b"]);
    });

    test("flush removes every document", async () => {
        const rag = new RagService({ embeddings: new StubEmbeddings() });
        await rag.addDocuments(documents("cart"));
        rag.flush();
        assert.deepStrictEqual(await rag.retrieve("cart"), []);
    });

    test("returns an empty list when the embedding service is down", async () => {
        const embeddings = { embedQuery: async () => { throw new Error("ECONNREFUSED"); } };
        assert.deepStrictEqual(await new RagService({ embeddings }).retrieve("cart"), []);
    });
});
