const assert = require("assert");
const { RunnableLambda } = require("@langchain/core/runnables");
const { loadModule } = require("./helpers/loadModule");

suite("agent", () => {
    /** Runs the agent with a fake model that answers with `respond()`. */
    function setup(respond) {
        const { createAgent } = loadModule("src/agent/agent.js", {});
        const calls = { states: [], prompts: [] };
        const agent = createAgent({
            createModel: async (state) => {
                calls.states.push(state);
                return {
                    withStructuredOutput: () => RunnableLambda.from(async (prompt) => {
                        calls.prompts.push(prompt.toString());
                        return respond();
                    })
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
        const { run, calls } = setup(() => ({ results: [{ text: "  a()", description: "d" }, {}] }));
        const result = await run(state);

        for (const key of ["modelName", "llmType", "llmAPI", "baseUrl", "numCtx"]) {
            assert.strictEqual(calls.states[0][key], state[key], key);
        }
        assert.strictEqual(result.syntaxCheckMessage, "OK");
        assert.deepStrictEqual(result.outputStructure, [{ text: "a()", description: "d" }, { text: "", description: "" }]);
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

    test("propagates model errors", async () => {
        const { run } = setup(() => { throw new Error("401 invalid key"); });
        await assert.rejects(run(state), /401 invalid key/);
    });
});

suite("llmFactory", () => {
    class FakeChat {
        constructor(options) { this.options = options; }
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
        function setup({ installed = [], failing } = {}) {
            const urls = [];
            const factory = load(async (url) => {
                urls.push(url);
                if (failing === "network") throw new Error("ECONNREFUSED");
                return { ok: !(failing && url.endsWith(failing)), status: 500, json: async () => ({ models: installed.map(name => ({ name })) }) };
            });
            const messages = [];
            const create = () => factory.createLLM("OllamaModel", {
                modelName: "qwen", baseUrl: "http://host", numCtx: 2048, notify: (m) => messages.push(m)
            });
            return { create, urls, messages };
        }

        test("uses an installed model with the given host and context size", async () => {
            const { create, urls, messages } = setup({ installed: ["qwen"] });
            const { options } = await create();
            assert.deepStrictEqual([options.model, options.baseUrl, options.numCtx], ["qwen", "http://host", 2048]);
            assert.deepStrictEqual(urls, ["http://host/api/tags"]);
            assert.deepStrictEqual(messages, []);
        });

        test("downloads a missing model and reports the progress", async () => {
            const { create, urls, messages } = setup();
            await create();
            assert.strictEqual(urls[1], "http://host/api/pull");
            assert.strictEqual(messages.length, 2);
        });

        test("reports connection and download errors", async () => {
            await assert.rejects(setup({ failing: "network" }).create(), /not reachable.*ECONNREFUSED/);
            await assert.rejects(setup({ failing: "/api/pull" }).create(), /api\/pull \(status 500\)/);
        });
    });
});
