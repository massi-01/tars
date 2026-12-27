const assert = require("assert");
const { loadModule, createFakeFs } = require("./helpers/loadModule");

suite("cacheService", () => {
    const load = (fs) => {
        const { CacheService } = loadModule("src/services/cacheService.js", { fs });
        return new CacheService("/virtual");
    };

    test("returns undefined for unknown keys", () => {
        assert.strictEqual(load(createFakeFs()).get("x"), undefined);
    });

    test("stored explanations survive a reload from disk", () => {
        const fs = createFakeFs();
        const explanation = [{ text: "x", description: "d" }];
        load(fs).set("x", explanation);

        const reloaded = load(fs);
        assert.deepStrictEqual(reloaded.get("x"), explanation);
        assert.strictEqual(reloaded.get("y"), undefined);
    });

    test("starts empty when the cache file is corrupted", () => {
        assert.strictEqual(load(createFakeFs("{not json")).get("x"), undefined);
    });

    test("clear removes every explanation, also from disk", () => {
        const fs = createFakeFs();
        const cache = load(fs);
        cache.set("x", []);
        cache.clear();
        assert.strictEqual(cache.get("x"), undefined);
        assert.strictEqual(load(fs).get("x"), undefined);
    });

    test("the key depends on code, profile, provider, model, prompt version and stub mode", () => {
        const { buildKey } = loadModule("src/services/cacheService.js", {}).CacheService;
        const base = { sourceCode: "x", userProfile: "p", provider: "openai", llmName: "m", stubMode: false };
        const variants = [{}, { sourceCode: "y" }, { userProfile: "q" }, { provider: "ollama" }, { llmName: "n" }, { promptVersion: "v2" }, { stubMode: true }];
        assert.strictEqual(new Set(variants.map(v => buildKey({ ...base, ...v }))).size, variants.length);
        assert.strictEqual(buildKey(base), buildKey({ ...base }));
    });
});
