const assert = require("assert");
const { validProfileAnswers } = require("./helpers/profileAnswers");
const { loadModules } = require("./helpers/loadModule");
const { createVscodeMock, createContext } = require("./helpers/vscodeMock");

/** Loads a command module with its real service. */
function setup(commandFile, serviceFile, state, extraMocks = {}) {
    const vscode = createVscodeMock();
    const [commands, serviceModule, { logger }] = loadModules(
        [commandFile, serviceFile, "src/utils/logger.js"],
        { vscode, ...extraMocks }
    );
    logger.setOutputChannel(vscode.window.createOutputChannel());
    return { vscode, commands, serviceModule, context: createContext(state) };
}

suite("configureTarsCommand", () => {
    function create(tarsConfiguration, extraMocks) {
        const { vscode, commands, serviceModule, context } = setup(
            "src/commands/configureTarsCommand.js", "src/services/configService.js", { tarsConfiguration }, { "../agent/llmFactory": { LLMFactory: {} }, ...extraMocks });
        const configService = new serviceModule.ConfigService(context.globalState);
        return { vscode, commands, configService, services: { configService, extensionUri: context.extensionUri } };
    }

    test("saves the configuration, closes the view and returns what was saved", async () => {
        const { vscode, commands, configService, services } = create();
        const result = commands.configureTars(services);
        vscode.panels[0].send({ type: "modelConfig", value: { provider: "openai", llmName: "gpt-4o", apiKey: "sk-1" } });

        const config = await result;
        assert.strictEqual(config.apiKey, "sk-1");
        assert.deepStrictEqual(configService.getConfig(), config);
        assert.strictEqual(vscode.panels[0].disposed, true);
    });

    test("returns undefined when the view is closed without saving", async () => {
        const { vscode, commands, configService, services } = create();
        const result = commands.configureTars(services);
        vscode.panels[0].dispose();
        assert.strictEqual(await result, undefined);
        assert.strictEqual(configService.getConfig(), null);
    });

    test("model refresh relays the installed Ollama models to the webview", async () => {
        const llmFactory = { listModels: async (_type, options) => {
            assert.strictEqual(options.baseUrl, "http://localhost:11434");
            return ["qwen3:8b"];
        } };
        const { vscode, commands, services } = create(undefined, { "../agent/llmFactory": { LLMFactory: llmFactory } });
        commands.configureTars(services);
        await vscode.panels[0].send({
            type: "listOllamaModels",
            value: { baseUrl: "http://localhost:11434" }
        });
        assert.deepStrictEqual(vscode.panels[0].webview.postedMessages, [{
            type: "ollamaModels",
            models: ["qwen3:8b"]
        }]);
    });

    test("invalid discovery host is rejected without a provider call; connection errors are relayed", async () => {
        let calls = 0;
        const { vscode, commands, services } = create(undefined, {
            "../agent/llmFactory": { LLMFactory: { listModels: async () => {
                calls++;
                throw new Error("Ollama not reachable");
            } } }
        });
        const result = commands.configureTars(services);
        const panel = vscode.panels[0];
        await panel.send({ type: "listOllamaModels", value: { baseUrl: "file:///tmp" } });
        assert.strictEqual(calls, 0);
        assert.strictEqual(panel.webview.postedMessages.at(-1).type, "listOllamaModelsError");
        await panel.send({ type: "listOllamaModels", value: { baseUrl: "http://localhost:11434" } });
        assert.strictEqual(calls, 1);
        assert.deepStrictEqual(panel.webview.postedMessages.at(-1), {
            type: "listOllamaModelsError", message: "Ollama not reachable"
        });
        await panel.send({ type: "cancelForm" });
        assert.strictEqual(await result, undefined);
    });

    test("retains a saved OpenAI key and preserves the selected Ollama host", async () => {
        const { vscode, commands, services, configService } = create({
            provider: "openai", llmName: "gpt-4o", apiKey: "sk-existing",
            baseUrl: "http://localhost:11434"
        });
        const result = commands.configureTars(services);
        assert.doesNotMatch(vscode.panels[0].webview.html, /sk-existing/);
        await vscode.panels[0].send({ type: "modelConfig", value: {
            provider: "openai", llmName: "gpt-4.1", apiKey: "",
            baseUrl: "http://127.0.0.1:11434/"
        } });
        assert.strictEqual((await result).apiKey, "sk-existing");
        assert.strictEqual(configService.getConfig().baseUrl, "http://127.0.0.1:11434");
    });

    test("rejects invalid configurations without overwriting existing state, then saves Ollama", async () => {
        const { vscode, commands, services, configService } = create({
            provider: "openai", llmName: "gpt-4o", apiKey: "sk-existing"
        });
        const original = configService.getConfig();
        const result = commands.configureTars(services);
        const panel = vscode.panels[0];
        for (const value of [
            { provider: "unknown" },
            { provider: "openai", llmName: "" },
            { provider: "ollama", llmName: "qwen3:8b", baseUrl: "file:///tmp", numCtx: 4096 },
            { provider: "ollama", llmName: "qwen3:8b", baseUrl: "http://user:pass@localhost:11434", numCtx: 4096 },
            { provider: "ollama", llmName: "qwen3:8b", baseUrl: "http://localhost:11434", numCtx: 511 }
        ]) {
            await panel.send({ type: "modelConfig", value });
            assert.strictEqual(panel.disposed, false);
            assert.deepStrictEqual(configService.getConfig(), original);
            assert.strictEqual(panel.webview.postedMessages.at(-1).type, "modelConfigError");
        }
        await panel.send({ type: "modelConfig", value: {
            provider: "ollama", llmName: " qwen3:8b ", baseUrl: "http://localhost:11434/", numCtx: 4096
        } });
        const saved = await result;
        assert.strictEqual(saved.llmName, "qwen3:8b");
        assert.strictEqual(saved.apiKey, null);
        assert.strictEqual(saved.baseUrl, "http://localhost:11434");
    });

    test("rejects a missing key on first OpenAI setup and allows cancelling", async () => {
        const { vscode, commands, services, configService } = create();
        const result = commands.configureTars(services);
        const panel = vscode.panels[0];
        await panel.send({ type: "modelConfig", value: { provider: "openai", llmName: "gpt-4o", apiKey: "" } });
        assert.strictEqual(panel.disposed, false);
        assert.strictEqual(configService.getConfig(), null);
        await panel.send({ type: "cancelForm" });
        assert.strictEqual(await result, undefined);
    });

    test("reports configuration view errors to the user", async () => {
        const openConfigurationView = () => { throw new Error("webview failed to open"); };
        const { vscode, commands, services } = create(undefined, {
            "../webviews/configurationView": { openConfigurationView }
        });
        await commands.configureTars(services);
        assert.deepStrictEqual(vscode.messages.error, [
            "Unable to configure TARS: webview failed to open"
        ]);
        assert.match(vscode.output.join(), /Unable to configure TARS: webview failed to open/);
    });

    test("flushConfiguration deletes the configuration", async () => {
        const { commands, configService, services } = create({ llmName: "x" });
        await commands.flushConfiguration(services);
        assert.strictEqual(configService.getConfig(), null);
    });

    test("showConfig never prints the API key", () => {
        const { vscode, commands, services } = create({ llmName: "gpt-4o", apiKey: "sk-secret" });
        commands.showConfig(services);
        assert.match(vscode.output.join(), /gpt-4o/);
        assert.doesNotMatch(vscode.output.join(), /sk-secret/);
    });

    test("showConfig reports a missing configuration", () => {
        const { vscode, commands, services } = create();
        commands.showConfig(services);
        assert.match(vscode.messages.info[0], /No TARS configuration/);
    });
});

suite("tomCommand", () => {
    function create(userMind) {
        const { vscode, commands, serviceModule, context } = setup(
            "src/commands/tomCommand.js", "src/services/profileService.js", { userMind });
        const profileService = new serviceModule.ProfileService(context.globalState);
        return { vscode, commands, profileService, services: { profileService, extensionUri: context.extensionUri } };
    }

    test("saves the answers, returns the profile and shows it", async () => {
        const { vscode, commands, profileService, services } = create();
        const result = commands.runTomQuiz(services);
        vscode.panels[0].send({ type: "saveConfig", value: validProfileAnswers() });

        assert.deepStrictEqual(await result, profileService.getProfile());
        commands.showUserMentalState(services);
        assert.match(vscode.messages.info.at(-1), /Programming experience: Expert\n- Role: Student/);
    });

    test("opens an existing profile for editing without overwriting on cancel", async () => {
        const { vscode, commands, profileService, services } = create(validProfileAnswers());
        const original = profileService.getProfile();
        const result = commands.runTomQuiz(services);
        assert.strictEqual(vscode.panels.length, 1);
        assert.match(vscode.panels[0].webview.html, /data-value="Expert" aria-pressed="true"/);
        vscode.panels[0].dispose();

        assert.strictEqual(await result, undefined);
        assert.deepStrictEqual(profileService.getProfile(), original);
    });

    test("saves changes made to an existing profile", async () => {
        const { vscode, commands, profileService, services } = create(validProfileAnswers());
        const result = commands.runTomQuiz(services);
        vscode.panels[0].send({ type: "saveConfig", value: validProfileAnswers({ tone: "Neutral" }) });

        assert.strictEqual((await result).tone, "Neutral");
        assert.strictEqual(profileService.getProfile().tone, "Neutral");
    });

    test("invalid answers never overwrite a previously saved profile", async () => {
        const { vscode, commands, profileService, services } = create(validProfileAnswers());
        const original = profileService.getProfile();
        const result = commands.runTomQuiz(services);
        vscode.panels[0].send({ type: "saveConfig", value: { experience: "Beginner" } });

        assert.strictEqual(await result, undefined);
        assert.deepStrictEqual(profileService.getProfile(), original);
        assert.match(vscode.messages.error.at(-1), /Unable to save profile/);
    });

    test("the quiz can be taken again after a reset", async () => {
        const { vscode, commands, services } = create({ experience: "Expert" });
        await commands.flushUserMind(services);
        commands.showUserMentalState(services);
        assert.deepStrictEqual(vscode.messages.info, ["No user profile found."]);
        commands.runTomQuiz(services);
        assert.strictEqual(vscode.panels.length, 1);
    });
});
