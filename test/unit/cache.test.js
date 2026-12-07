const assert = require("assert");
const { loadModule, createFakeFs } = require("./helpers/loadModule");

suite("cache", () => {
    const load = (fs) => loadModule("src/utils/cache.js", { fs });

    test("returns undefined for unknown code", () => {
        assert.strictEqual(load(createFakeFs()).getCachedExplanation("x"), undefined);
    });

    test("stored explanations survive a reload from disk", () => {
        const fs = createFakeFs();
        const explanation = [{ text: "x", description: "d" }];
        load(fs).storeExplanation("x", explanation);

        const reloaded = load(fs);
        assert.deepStrictEqual(reloaded.getCachedExplanation("x"), explanation);
        assert.strictEqual(reloaded.getCachedExplanation("y"), undefined);
    });

    test("starts empty when the cache file is corrupted", () => {
        assert.strictEqual(load(createFakeFs("{not json")).getCachedExplanation("x"), undefined);
    });
});
