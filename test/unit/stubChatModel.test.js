const assert = require("assert");
const { loadModule } = require("./helpers/loadModule");

suite("stubChatModel", () => {
    const { buildStubResponse, createStubChatModel } = loadModule("src/stubs/stubChatModel.js", {});
    const describeFirst = (state) => buildStubResponse({ inputCode: "run()", ...state }).results[0].description;

    test("splits the code into a first line plus blocks of three lines, copied verbatim", () => {
        const { results } = buildStubResponse({ inputCode: "def f():\n  a()\n\n  b()\r\n  c()\n  d()" });
        assert.deepStrictEqual(results.map(r => r.text), ["def f():", "  a()\n\n  b()\r\n  c()", "  d()"]);
    });

    test("keeps CRLF blocks as exact substrings of the original source", () => {
        const inputCode = "function f() {\r\n\tlet total = 0;\r\n\treturn total;\r\n}";
        const { results } = buildStubResponse({ inputCode });
        assert.deepStrictEqual(results.map(r => r.text), [
            "function f() {", "\tlet total = 0;\r\n\treturn total;\r\n}"
        ]);
        assert.ok(results.every(result => inputCode.includes(result.text)));
    });

    test("returns no results for empty code", () => {
        assert.deepStrictEqual(buildStubResponse({ inputCode: " \n " }), { results: [] });
        assert.deepStrictEqual(buildStubResponse({}), { results: [] });
    });

    test("answers 'No exp' for trivial blocks", () => {
        const { results } = buildStubResponse({ inputCode: "function f() {\n}" });
        assert.strictEqual(results[1].description, "No exp");
    });

    test("adapts the description to the experience level", () => {
        assert.match(describeFirst({ userProfile: "- experience: Beginner" }), /for a beginner/);
        assert.match(describeFirst({ userProfile: "- experience: Expert" }), /for an expert/);
        assert.match(describeFirst({ userProfile: "- experience: Intermediate" }), /intermediate developer/);
        assert.doesNotMatch(describeFirst({ userProfile: "- experience: N/A" }), /Tailored|Explained|Concise/);
    });

    test("reports style, tone, RAG context and imported constructs", () => {
        const description = describeFirst({
            userProfile: "- explanation style: Short and direct\n- tone: Friendly",
            documentationContext: "12345",
            importedConstructs: { sum: { code: "..." }, sub: { code: "..." } }
        });
        assert.match(description, /Style: Short and direct\. Tone: Friendly\./);
        assert.match(description, /RAG context received \(5 chars\)/);
        assert.match(description, /2 imported construct\(s\)/);
    });

    test("shortens long lines in the preview", () => {
        assert.match(describeFirst({ inputCode: "x".repeat(60) }), /"x{40}\.\.\."/);
    });

    test("createStubChatModel replaces a chat model with structured output", async () => {
        const output = await createStubChatModel({ inputCode: "run()" }).withStructuredOutput().invoke("ignored prompt");
        assert.strictEqual(output.results[0].text, "run()");
    });
});
