const assert = require("assert");
const { loadModule } = require("./helpers/loadModule");
const { knownBug } = require("./helpers/knownBug");

suite("agentUtils", () => {
    const utils = loadModule("src/agent/agentUtils.js", {});

    test("doubleBraces escapes every curly brace", () => {
        assert.strictEqual(utils.doubleBraces("if (a) { b({}) }"), "if (a) {{ b({{}}) }}");
    });

    test("cleanLLMAnswer removes the reasoning of thinking models", () => {
        assert.strictEqual(utils.cleanLLMAnswer("<think>hmm</think>\nOK", "js"), "OK");
    });

    test("cleanLLMAnswer unwraps json and language code fences", () => {
        assert.strictEqual(utils.cleanLLMAnswer("```json\n[1]\n```").trim(), "[1]");
        assert.strictEqual(utils.cleanLLMAnswer("```python\nx = 1\n```", "python").trim(), "x = 1");
    });

    test("parseJsonFromResponse extracts an object from prose and code blocks", () => {
        assert.deepStrictEqual(
            utils.parseJsonFromResponse('Here is the result: ```json\n{"results":[{"text":"f()"}]}\n```'),
            { results: [{ text: "f()" }] }
        );
    });

    test("parseJsonFromResponse handles JSON braces inside strings and rejects invalid output", () => {
        assert.deepStrictEqual(utils.parseJsonFromResponse('{"text":"{ not a delimiter }"}'), {
            text: "{ not a delimiter }"
        });
        assert.throws(() => utils.parseJsonFromResponse("no JSON here"), /did not contain valid JSON/);
    });

    knownBug("cleanLLMAnswer keeps the content of a fence when no language is given", () => {
        assert.strictEqual(utils.cleanLLMAnswer("```\nx = 1\n```").trim(), "x = 1");
    });

    test("extractUsedConstructs returns only the constructs used in the code", () => {
        const imported = { sum: { code: "SUM" }, sub: { code: "SUB" }, mul: { code: "MUL" } };
        assert.strictEqual(utils.extractUsedConstructs("sum(1, mul(2, 3)); subtract()", imported), "SUM\n\nMUL");
        assert.strictEqual(utils.extractUsedConstructs("other()", imported), "");
    });

    knownBug("extractUsedConstructs finds names containing $", () => {
        assert.strictEqual(utils.extractUsedConstructs("$fetch()", { $fetch: { code: "CODE" } }), "CODE");
    });

    knownBug("extractUsedConstructs accepts C++ operators", () => {
        utils.extractUsedConstructs("a++", { "operator++": { code: "CODE" } });
    }, /Invalid regular expression/);
});
