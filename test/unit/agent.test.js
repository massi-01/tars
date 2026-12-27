const assert = require("assert");
const { Readable } = require("stream");
const { RunnableLambda } = require("@langchain/core/runnables");
const { loadModule } = require("./helpers/loadModule");

suite("agent", () => {
    /** Runs the agent with a fake model that answers with `respond()`. */
    function setup(respond) {
        const { createAgent } = loadModule("src/agent/agent.js", {});
        const calls = { states: [], prompts: [], outputOptions: [] };
        const agent = createAgent({
            createModel: async (state) => {
                calls.states.push(state);
                return {
                    withStructuredOutput: (_schema, options) => {
                        calls.outputOptions.push(options);
                        return RunnableLambda.from(async (prompt) => {
                            calls.prompts.push(prompt.toString());
                            return respond();
                        });
                    }
                };
            }
        });
        return { run: (state) => agent.invoke(state), calls };
    }

    const state = {
        modelName: "gpt-4o",
        llmType: "OpenAIModel",
        llmAPI: "key",
        baseUrl: "http://host",
        numCtx: 2048,
        inputCode: "function f() { return sum(1) }",
        userProfile: "- experience: Expert",
        importedConstructs: { sum: { code: "SUM_SOURCE" }, unused: { code: "UNUSED_SOURCE" } },
        documentationContext: "DOC {context}"
    };

    test("gives the whole configuration to the model and parses the answer", async () => {
        const { run, calls } = setup(() => ({
            results: [
                { text: "  function f()", description: "d" },
                { text: " return sum(1)", description: "e" }
            ]
        }));
        const result = await run(state);

        for (const key of ["modelName", "llmType", "llmAPI", "baseUrl", "numCtx"]) {
            assert.strictEqual(calls.states[0][key], state[key], key);
        }
        assert.deepStrictEqual(calls.outputOptions[0], { strict: true });
        assert.strictEqual(result.syntaxCheckMessage, "OK");
        assert.deepStrictEqual(result.outputStructure, [
            { text: "function f()", description: "d" },
            { text: "return sum(1)", description: "e" }
        ]);
    });

    test("the prompt contains profile, code, documentation and only the used constructs", async () => {
        const { run, calls } = setup(() => ({ results: [] }));
        await run(state);

        for (const expected of [state.userProfile, state.inputCode, "DOC {context}", "SUM_SOURCE"]) {
            assert.ok(calls.prompts[0].includes(expected), `missing in prompt: ${expected}`);
        }
        assert.ok(!calls.prompts[0].includes("UNUSED_SOURCE"));
    });

    test("omits the documentation section when there is no RAG context", async () => {
        const { run, calls } = setup(() => ({ results: [] }));
        await run({ ...state, documentationContext: "" });
        assert.ok(!calls.prompts[0].includes("## Documentation Context"));
    });

    test("uses Ollama JSON schema mode and parses a JSON response wrapped in prose", async () => {
        const raw = 'Result:\n```json\n{"results":[{"text":"f()","description":"Explains f"}]}\n```';
        const { run, calls } = setup(() => ({ parsed: null, raw: { content: raw } }));
        const result = await run({ ...state, llmType: "OllamaModel" });

        assert.deepStrictEqual(calls.outputOptions[0], { method: "jsonSchema", includeRaw: true });
        for (const expected of [state.userProfile, "DOC {context}", "SUM_SOURCE", "Copy each snippet exactly"]) {
            assert.ok(calls.prompts[0].includes(expected), `missing from local prompt: ${expected}`);
        }
        assert.deepStrictEqual(result.outputStructure, [{ text: "f()", description: "Explains f" }]);
    });

    test("rejects Ollama fallback JSON that does not match the output schema", async () => {
        const { run } = setup(() => ({
            parsed: null,
            raw: { content: '{"results":[{"text":7,"description":"wrong type"}]}' }
        }));
        await assert.rejects(run({ ...state, llmType: "OllamaModel" }), /invalid explanation structure/);
    });

    test("retries invalid structured output and succeeds when the next response is valid", async () => {
        const responses = [
            { results: [{ text: 7, description: "invalid" }] },
            { results: [{ text: "sum(1)", description: "valid" }] }
        ];
        const { run, calls } = setup(() => responses.shift());
        const result = await run({ ...state, maxAttempts: 2 });

        assert.strictEqual(calls.prompts.length, 2);
        assert.match(calls.prompts[1], /previous response was invalid/i);
        assert.deepStrictEqual(result.outputStructure, [{ text: "sum(1)", description: "valid" }]);
    });

    test("retries snippets that do not correspond to source code", async () => {
        const responses = [
            { results: [{ text: "different()", description: "wrong" }] },
            { results: [{ text: "sum(1)", description: "correct" }] }
        ];
        const { run, calls } = setup(() => responses.shift());
        const result = await run({ ...state, maxAttempts: 1 });

        assert.strictEqual(calls.prompts.length, 2);
        assert.deepStrictEqual(result.outputStructure, [{ text: "sum(1)", description: "correct" }]);
    });

    test("accepts matching source snippets with different Windows and Unix line endings", async () => {
        const { run } = setup(() => ({
            results: [{ text: "function f() {\n return sum(1)\n}", description: "explains f" }]
        }));
        const result = await run({
            ...state,
            llmType: "OllamaModel",
            inputCode: "function f() {\r\n return sum(1)\r\n}"
        });

        assert.deepStrictEqual(result.outputStructure, [
            { text: "function f() {\n return sum(1)\n}", description: "explains f" }
        ]);
    });

    test("limits imported code and documentation to the configured context budget", async () => {
        const { run, calls } = setup(() => ({ results: [] }));
        await run({
            ...state,
            llmType: "OllamaModel",
            numCtx: 4096,
            importedConstructs: { sum: { code: "SUM_SOURCE ".repeat(700) } },
            documentationContext: "DOCUMENTATION ".repeat(700)
        });

        assert.ok(calls.prompts[0].includes("SUM_SOURCE"));
        assert.ok(calls.prompts[0].includes("DOCUMENTATION"));
        assert.ok((calls.prompts[0].match(/Context truncated to fit/g) || []).length >= 2);
    });

    test("rejects source that cannot fit the estimated context before creating a model", async () => {
        const { run, calls } = setup(() => ({ results: [] }));
        await assert.rejects(run({ ...state, llmType: "OllamaModel", inputCode: "x".repeat(20000) }), /exceed the estimated/);
        assert.strictEqual(calls.states.length, 0);
    });

    test("propagates model errors", async () => {
        const { run } = setup(() => { throw new Error("401 invalid key"); });
        await assert.rejects(run(state), /401 invalid key/);
    });
});

suite("llmFactory", () => {
    class FakeChat {
        constructor(options) {
            this.options = options;
            this.client = { fetch: async () => ({}) };
        }
        invocationParams(options) { return { ...options, temperature: this.options.temperature }; }
    }
    const load = (fetch) => loadModule("src/agent/llmFactory.js", {
        "@langchain/openai": { ChatOpenAI: FakeChat }, "@langchain/ollama": { ChatOllama: FakeChat }, "node-fetch": fetch
    }).LLMFactory;

    for (const type of ["OpenAIModel", "DeepSeek"]) {
        test(`creates a ${type} chat model`, async () => {
            const llm = await load().createLLM(type, { modelName: "model", apiKey: "key" });
            assert.strictEqual(llm.options.model, "model");
            assert.strictEqual(llm.options.apiKey, "key");
        });
    }

    test("rejects unknown providers", async () => {
        await assert.rejects(load().createLLM("unknown", {}), /No valid LLM type/);
    });

    suite("ollama", () => {
        function setup({ installed = [], failing, pullError, chatResponse } = {}) {
            const urls = [];
            const requests = [];
            const factory = load(async (url, options) => {
                urls.push(url);
                requests.push({ url, options });
                if (failing === "network") throw new Error("ECONNREFUSED");
                if (url.endsWith("/api/chat") && chatResponse) return chatResponse(url, options);
                return {
                    ok: !(failing && url.endsWith(failing)),
                    status: 500,
                    json: async () => url.endsWith("/api/pull") && pullError
                        ? { error: pullError }
                        : { models: installed.map(name => ({ name })) }
                };
            });
            const messages = [];
            const create = () => factory.createLLM("OllamaModel", {
                modelName: "qwen", baseUrl: "http://host", numCtx: 2048, notify: (m) => messages.push(m)
            });
            return { create, factory, urls, requests, messages };
        }

        test("uses an installed model with the given host and context size", async () => {
            const { create, urls, messages } = setup({ installed: ["qwen"] });
            const model = await create();
            const { options } = model;
            assert.deepStrictEqual([options.model, options.baseUrl, options.numCtx], ["qwen", "http://host", 2048]);
            assert.deepStrictEqual(model.invocationParams({ format: "json" }), { format: "json", temperature: 0, think: false });
            assert.deepStrictEqual(urls, ["http://host/api/tags"]);
            assert.deepStrictEqual(messages, []);
        });

        test("uses the Node HTTP client and exposes Ollama response bodies as web streams", async () => {
            let requestOptions;
            const { create } = setup({
                installed: ["qwen"],
                chatResponse: (_url, options) => {
                    requestOptions = options;
                    return {
                        ok: true,
                        status: 200,
                        statusText: "OK",
                        headers: { get: () => "application/json" },
                        body: Readable.from([Buffer.from('{"message":{"content":"ok"}}\n')]),
                        text: async () => "",
                        json: async () => ({})
                    };
                }
            });
            const model = await create();
            const response = await model.client.fetch("http://host/api/chat", { method: "POST" });
            const reader = response.body.getReader();
            const { value, done } = await reader.read();

            assert.strictEqual(requestOptions.timeout, 120000);
            assert.strictEqual(done, false);
            assert.match(new TextDecoder().decode(value), /"content":"ok"/);
        });

        test("lists installed model names for the configuration view", async () => {
            const { factory, urls } = setup({ installed: ["qwen:8b", "llama3:latest"] });
            const models = await factory.listModels("OllamaModel", { baseUrl: "http://host/" });
            assert.deepStrictEqual(models, ["qwen:8b", "llama3:latest"]);
            assert.deepStrictEqual(urls, ["http://host/api/tags"]);
        });

        test("downloads a missing model and reports the progress", async () => {
            const { create, urls, requests, messages } = setup();
            await create();
            assert.strictEqual(urls[1], "http://host/api/pull");
            assert.strictEqual(requests[1].options.timeout, 1800000);
            assert.strictEqual(messages.length, 2);
        });

        test("reports connection and download errors", async () => {
            await assert.rejects(setup({ failing: "network" }).create(), /not reachable.*ECONNREFUSED/);
            await assert.rejects(setup({ failing: "/api/tags" }).create(), /api\/tags \(status 500\)/);
            await assert.rejects(setup({ failing: "/api/pull" }).create(), /api\/pull \(status 500\)/);
            const { create, messages } = setup({ pullError: "model not found" });
            await assert.rejects(create(), /could not download.*model not found/);
            assert.strictEqual(messages.some(message => /successfully downloaded/.test(message)), false);
        });

        test("rejects malformed or unsafe host URLs", async () => {
            const { factory } = setup();
            await assert.rejects(factory.listModels("OllamaModel", { baseUrl: "file:///tmp/ollama" }), /valid HTTP or HTTPS URL/);
            await assert.rejects(factory.listModels("OllamaModel", { baseUrl: "http://user:pass@host" }), /without credentials/);
        });
    });
});
