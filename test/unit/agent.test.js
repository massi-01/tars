const assert = require("assert");
const { RunnableLambda } = require("@langchain/core/runnables");
const { loadModule } = require("./helpers/loadModule");
const { createVscodeMock } = require("./helpers/vscodeMock");

suite("agent", () => {
    /** Loads the agent with a fake OpenAI model that answers with `respond(prompt)`. */
    function loadAgent({ stubMode = false, respond } = {}) {
        const vscode = createVscodeMock({ settings: { "tars.stubMode": stubMode } });
        const calls = { options: [], prompts: [] };
        class FakeChatOpenAI {
            constructor(options) { calls.options.push(options); }
            withStructuredOutput() {
                return RunnableLambda.from(async (prompt) => {
                    calls.prompts.push(prompt.toString());
                    return respond();
                });
            }
        }
        const { agent } = loadModule("src/agent/agent.js", {
            vscode, "@langchain/OpenAI": { ChatOpenAI: FakeChatOpenAI }
        });
        return { run: (state) => agent.compile().invoke(state), calls, vscode };
    }

    const state = {
        modelName: "gpt-4o",
        llmAPI: "key",
        inputCode: "function f() { return sum(1) }",
        userProfile: "- experience: Expert",
        importedConstructs: { sum: { code: "SUM_SOURCE" }, unused: { code: "UNUSED_SOURCE" } },
        documentationContext: "DOC {context}"
    };

    test("calls OpenAI with the configured model and key and parses the answer", async () => {
        const { run, calls } = loadAgent({ respond: () => ({ results: [{ text: "  a()", description: "d" }, {}] }) });
        const result = await run(state);

        assert.strictEqual(calls.options[0].model, "gpt-4o");
        assert.strictEqual(calls.options[0].apiKey, "key");
        assert.strictEqual(result.syntaxCheckMessage, "OK");
        assert.deepStrictEqual(result.outputStructure, [{ text: "a()", description: "d" }, { text: "", description: "" }]);
    });

    test("the prompt contains profile, code, documentation and only the used constructs", async () => {
        const { run, calls } = loadAgent({ respond: () => ({ results: [] }) });
        await run(state);

        for (const expected of [state.userProfile, state.inputCode, "DOC {context}", "SUM_SOURCE"]) {
            assert.ok(calls.prompts[0].includes(expected), `missing in prompt: ${expected}`);
        }
        assert.ok(!calls.prompts[0].includes("UNUSED_SOURCE"));
    });

    test("omits the documentation section when there is no RAG context", async () => {
        const { run, calls } = loadAgent({ respond: () => ({ results: [] }) });
        await run({ ...state, documentationContext: "" });
        assert.ok(!calls.prompts[0].includes("## Documentation Context"));
    });

    test("shows and propagates model errors", async () => {
        const { run, vscode } = loadAgent({ respond: () => { throw new Error("401 invalid key"); } });
        await assert.rejects(run(state), /401 invalid key/);
        assert.match(vscode.messages.error[0], /401 invalid key/);
    });

    test("never creates the OpenAI model in stub mode", async () => {
        const { run, calls } = loadAgent({ stubMode: true });
        const result = await run({ ...state, llmAPI: null });
        assert.strictEqual(calls.options.length, 0);
        assert.match(result.outputStructure[0].description, /^\[STUB 1\/1\]/);
    });
});

suite("llmFactory", () => {
    class FakeChatOpenAI {
        constructor(options) { this.options = options; }
    }
    const { LLMFactory } = loadModule("src/agent/llmFactory.js", {
        vscode: createVscodeMock(), "@langchain/OpenAI": { ChatOpenAI: FakeChatOpenAI }
    });

    for (const type of ["OpenAIModel", "DeepSeek"]) {
        test(`creates a ${type} chat model`, async () => {
            const llm = await LLMFactory.createLLM(type, "model", "key");
            assert.strictEqual(llm.options.model, "model");
            assert.strictEqual(llm.options.apiKey, "key");
        });
    }

    test("rejects unknown providers", async () => {
        await assert.rejects(LLMFactory.createLLM("unknown", "model", "key"), /No valid LLM type/);
    });
});
