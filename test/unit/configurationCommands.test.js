const assert = require("assert");
const { loadModule } = require("./helpers/loadModule");
const { createVscodeMock, createContext } = require("./helpers/vscodeMock");

suite("configureTarsCommand", () => {
    function setup(state) {
        const vscode = createVscodeMock();
        return { vscode, context: createContext(state), ...loadModule("src/commands/configureTarsCommand.js", { vscode }) };
    }

    test("saves the model and the API key sent by the webview", async () => {
        const { vscode, context, configureTars, getSavedConfig } = setup();
        configureTars(context);
        await vscode.panels[0].send({
            type: "modelConfig",
            value: { answers: [{ question: "LLM", answer: "gpt-4o" }, { question: "OpenAI API Key", answer: "sk-1" }] }
        });
        assert.deepStrictEqual(getSavedConfig(context), {
            schemaVersion: 1,
            provider: "openai",
            llmType: "openai",
            llmName: "gpt-4o",
            baseUrl: "http://localhost:11434",
            numCtx: 4096,
            apiKey: "sk-1"
        });
    });

    test("ignores unknown messages and stores missing answers as null", async () => {
        const { vscode, context, configureTars, getSavedConfig } = setup();
        configureTars(context);
        await vscode.panels[0].send({ type: "other" });
        assert.strictEqual(getSavedConfig(context), null);
        await vscode.panels[0].send({ type: "modelConfig", value: { answers: [] } });
        assert.deepStrictEqual(getSavedConfig(context), {
            schemaVersion: 1,
            provider: "openai",
            llmType: "openai",
            llmName: null,
            baseUrl: "http://localhost:11434",
            numCtx: 4096,
            apiKey: null
        });
    });

    test("flushConfiguration deletes the configuration", async () => {
        const { context, flushConfiguration, getSavedConfig } = setup({ tarsConfiguration: { llmName: "x" } });
        await flushConfiguration(context);
        assert.strictEqual(getSavedConfig(context), null);
    });

    test("showConfig never prints the API key", () => {
        const { context, showConfig } = setup({ tarsConfiguration: { llmName: "gpt-4o", apiKey: "sk-secret" } });
        const printed = [];
        console.log = (line) => printed.push(line); // restored by the afterEach hook
        showConfig(context);
        assert.match(printed.join(), /gpt-4o/);
        assert.doesNotMatch(printed.join(), /sk-secret/);
    });

    test("showConfig reports a missing configuration", () => {
        const { vscode, context, showConfig } = setup();
        showConfig(context);
        assert.match(vscode.messages.info[0], /No TARS configuration/);
    });
});

suite("tomCommand", () => {
    const EXPERIENCE = "What is your programming experience level?";

    function setup(state) {
        const vscode = createVscodeMock();
        return { vscode, context: createContext(state), ...loadModule("src/commands/tomCommand.js", { vscode }) };
    }

    test("saves the answers sent by the quiz and shows them", async () => {
        const { vscode, context, runTomQuiz, getSavedAnswers, showUserMentalState } = setup();
        runTomQuiz(context);
        await vscode.panels[0].send({ type: "other" });
        assert.deepStrictEqual(getSavedAnswers(context), {});

        await vscode.panels[0].send({ type: "saveConfig", value: { [EXPERIENCE]: "Expert" } });
        assert.deepStrictEqual(getSavedAnswers(context), {
            schemaVersion: 1,
            experience: "Expert",
            role: null,
            purpose: null,
            explanationStyle: null,
            languages: [],
            goal: null,
            tone: null
        });

        showUserMentalState(context);
        assert.match(vscode.messages.info.at(-1), /Programming experience: Expert\n- Role: N\/A/);
    });

    test("flushUserMind deletes the profile", async () => {
        const { vscode, context, flushUserMind, showUserMentalState } = setup({ userMind: { [EXPERIENCE]: "Expert" } });
        await flushUserMind(context);
        showUserMentalState(context);
        assert.deepStrictEqual(vscode.messages.info, ["No user profile found."]);
    });

    test("does not open the quiz again when the profile is already configured", () => {
        const { vscode, context, runTomQuiz } = setup({ userMind: { [EXPERIENCE]: "Expert" } });
        runTomQuiz(context);
        assert.strictEqual(vscode.panels.length, 0);
    });
});