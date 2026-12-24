const assert = require("assert");
const { Readable } = require("stream");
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
        constructor(options) {
            this.options = options;
            FakeOllama.lastOptions = options;
            this.model = options.model;
            this.client = { fetch: async () => ({}) };
        }
        async embedQuery(text) { return (await this.embeddingWithRetry([text]))[0]; }
        async embedDocuments(texts) { return this.embeddingWithRetry(texts); }
        async embeddingWithRetry(texts) { return texts.map(() => [this.options.baseUrl]); }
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

    test("uses the Node Ollama transport and logs embedding request duration", async () => {
        const transportOptions = [];
        const logs = [];
        const { ConfigurableEmbeddings } = loadModule("src/vectorDB/embeddingsModel.js", {
            "@langchain/ollama": { OllamaEmbeddings: FakeOllama },
            "../agent/providers/ollamaTransport": {
                configureOllamaNodeFetch: (client, options) => {
                    transportOptions.push(options);
                    client.fetch = async () => ({ ok: true, status: 200 });
                }
            },
            "../utils/logger": {
                logger: {
                    info: (_subsystem, message) => logs.push(message),
                    error: (_subsystem, message) => logs.push(message)
                }
            }
        });
        const embeddings = new ConfigurableEmbeddings({
            isStubMode: () => false,
            getBaseUrl: () => "http://ollama"
        });

        assert.deepStrictEqual(await embeddings.embedDocuments(["a", "b"]), [
            ["http://ollama"], ["http://ollama"]
        ]);
        assert.strictEqual(FakeOllama.lastOptions.truncate, true);
        assert.deepStrictEqual(transportOptions, [{ subsystem: "retriever", timeout: 300000 }]);
        assert.ok(logs.some(message => /Requesting embeddings for 2 text chunk/.test(message)));
        assert.ok(logs.some(message => /Received 2 embeddings in \d+ ms/.test(message)));
    });
});

suite("ollamaTransport", () => {
    test("keeps JSON response bodies readable for non-streaming Ollama endpoints", async () => {
        let bodyAccesses = 0;
        const { configureOllamaNodeFetch } = loadModule("src/agent/providers/ollamaTransport.js", {
            "node-fetch": async () => {
                const response = {
                    ok: true,
                    status: 200,
                    statusText: "OK",
                    headers: { get: () => "application/json" },
                    text: async () => '{"embeddings":[[1]]}',
                    json: async () => ({ embeddings: [[1]] })
                };
                Object.defineProperty(response, "body", {
                    get: () => {
                        bodyAccesses += 1;
                        return Readable.from([Buffer.from('{"embeddings":[[1]]}')]);
                    }
                });
                return response;
            },
            "../../utils/logger": { logger: { info: () => { }, error: () => { } } }
        });
        const client = {};
        configureOllamaNodeFetch(client, { subsystem: "retriever", timeout: 300000 });

        const response = await client.fetch("http://ollama/api/embed", { method: "POST" });
        assert.deepStrictEqual(await response.json(), { embeddings: [[1]] });
        assert.strictEqual(bodyAccesses, 0);
    });

    test("adapts Node fetch responses to Ollama web streams with a timeout", async () => {
        let fetchOptions;
        const logs = [];
        const { configureOllamaNodeFetch } = loadModule("src/agent/providers/ollamaTransport.js", {
            "node-fetch": async (_url, options) => {
                fetchOptions = options;
                return {
                    ok: true,
                    status: 200,
                    statusText: "OK",
                    headers: { get: () => "application/json" },
                    body: Readable.from([Buffer.from('{"embeddings":[[1]]}')]),
                    text: async () => "",
                    json: async () => ({ embeddings: [[1]] })
                };
            },
            "../../utils/logger": {
                logger: {
                    info: (_subsystem, message) => logs.push(message),
                    error: (_subsystem, message) => logs.push(message)
                }
            }
        });
        const client = {};
        configureOllamaNodeFetch(client, { subsystem: "retriever", timeout: 300000 });

        const response = await client.fetch("http://ollama/api/embed", { method: "POST" });
        const { value, done } = await response.body.getReader().read();

        assert.strictEqual(fetchOptions.timeout, 300000);
        assert.strictEqual(response.status, 200);
        assert.strictEqual(done, false);
        assert.match(new TextDecoder().decode(value), /embeddings/);
        assert.ok(logs.some(message => /Ollama HTTP POST/.test(message)));
        assert.ok(logs.some(message => /Ollama HTTP response: 200/.test(message)));
    });
});

suite("ragService", () => {
    const { RagService } = loadModule("src/services/ragService.js", {});
    const documents = (...texts) => texts.map(pageContent => ({ pageContent, metadata: {} }));

    test("skips embedding when there are no indexed documents", async () => {
        let queryEmbeddingCalls = 0;
        const embeddings = {
            embedQuery: async () => {
                queryEmbeddingCalls += 1;
                throw new Error("should not embed an empty index");
            }
        };
        const rag = new RagService({ embeddings });
        assert.deepStrictEqual(await rag.retrieve("add function"), []);
        assert.strictEqual(queryEmbeddingCalls, 0);
    });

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
