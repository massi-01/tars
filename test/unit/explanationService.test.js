const assert = require("assert");
const { loadModule } = require("./helpers/loadModule");

suite("explanationService", () => {
    function setup({ invoke } = {}) {
        const messages = [];
        class FakeCacheService {
            static buildKey() { return "cache-key"; }
            get() { return undefined; }
            set(key, explanations) { this.saved = { key, explanations }; }
        }
        const { ExplanationService } = loadModule("src/services/explanationService.js", {
            "./cacheService": { CacheService: FakeCacheService },
            "../utils/logger": {
                logger: {
                    info: (_subsystem, message) => messages.push(message),
                    warn: (_subsystem, message) => messages.push(message),
                    error: (_subsystem, message) => messages.push(message)
                }
            }
        });
        const service = new ExplanationService({
            agent: { invoke: invoke || (async () => ({ outputStructure: [{ text: "code", description: "explanation" }] })) },
            ragService: { retrieve: async () => [] },
            cacheService: new FakeCacheService()
        });
        return { messages, service };
    }

    const args = {
        construct: { name: "add", sourceCode: "function add() {}" },
        config: { provider: "ollama", llmName: "qwen3:4b" },
        userProfile: "- experience: Intermediate",
        importedConstructs: {},
        stubMode: false
    };

    test("logs elapsed time and model after a successful explanation", async () => {
        const { messages, service } = setup();
        const explanations = await service.explainConstruct(args);

        assert.deepStrictEqual(explanations, [{ text: "code", description: "explanation" }]);
        assert.ok(messages.some(message =>
            /Explanation for add with ollama\/qwen3:4b completed in \d+ ms/.test(message)
        ));
    });

    test("logs elapsed time on failure and propagates the agent error", async () => {
        const failure = new Error("model unavailable");
        const { messages, service } = setup({ invoke: async () => { throw failure; } });

        await assert.rejects(service.explainConstruct(args), error => error === failure);
        assert.ok(messages.some(message =>
            /Explanation for add with ollama\/qwen3:4b failed after \d+ ms: model unavailable/.test(message)
        ));
    });
});
