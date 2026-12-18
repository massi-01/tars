const assert = require("assert");
const { loadModule, createFakeFs } = require("./helpers/loadModule");
const { createVscodeMock, createContext, createDocument, createEditor } = require("./helpers/vscodeMock");

suite("CR3 services and contracts", () => {
    test("ConfigService migrates legacy llmType and sets default baseUrl and numCtx", async () => {
        const vscode = createVscodeMock();
        const { ConfigService } = loadModule("src/services/configService.js", { vscode });
        const context = createContext({
            tarsConfiguration: { llmName: "gpt-4o", llmType: "openai", apiKey: "sk-test" }
        });

        const service = new ConfigService(context);
        const cfg = service.getConfig();

        assert.strictEqual(cfg.provider, "openai");
        assert.strictEqual(cfg.baseUrl, "http://localhost:11434");
        assert.strictEqual(cfg.numCtx, 4096);
        assert.strictEqual(cfg.apiKey, "sk-test");

        await service.clearConfig();
        assert.strictEqual(service.hasConfig(), false);
    });

    test("ProfileService migrates legacy question keys and converts languages to array", async () => {
        const vscode = createVscodeMock();
        const { ProfileService } = loadModule("src/services/profileService.js", { vscode });
        const context = createContext({
            userMind: {
                "What is your programming experience level?": "Expert",
                "Which languages do you mainly use?": "Python"
            }
        });

        const service = new ProfileService(context);
        assert.strictEqual(service.hasProfile(), true);

        const profile = service.getProfile();
        assert.strictEqual(profile.experience, "Expert");
        assert.deepStrictEqual(profile.languages, ["Python"]);
        assert.match(service.getFormattedProfile(), /Main language: Python/);

        await service.resetProfile();
        assert.strictEqual(service.hasProfile(), false);
        assert.strictEqual(context.globalState.get("userMind"), undefined);
    });

    test("CacheService scopes keys by provider and model name", () => {
        const { CacheService } = loadModule("src/services/cacheService.js", { fs: createFakeFs() });
        const cache = new CacheService("/virtual");

        const keyGpt4 = CacheService.buildKey({
            sourceCode: "x = 1",
            userProfile: "Expert",
            provider: "openai",
            llmName: "gpt-4o",
            stubMode: false
        });
        const keyOllama = CacheService.buildKey({
            sourceCode: "x = 1",
            userProfile: "Expert",
            provider: "ollama",
            llmName: "qwen2.5-coder",
            stubMode: false
        });

        cache.set(keyGpt4, [{ text: "x = 1", description: "OpenAI desc" }]);
        assert.deepStrictEqual(cache.get(keyGpt4), [{ text: "x = 1", description: "OpenAI desc" }]);
        assert.strictEqual(cache.get(keyOllama), undefined);
    });

    test("DecorationManager toggles and clears decorations cleanly across runs", () => {
        const vscode = createVscodeMock();
        const { DecorationManager } = loadModule("src/utils/extensionUtils.js", { vscode });
        const doc = createDocument("const a = 1;\nconst b = 2;");
        const editor = createEditor(doc);

        const manager = new DecorationManager();
        manager.decorateExplanation(editor, doc, { text: "const a = 1;", description: "init a" }, 1, "const a = 1;");
        assert.strictEqual(manager.decorations.length, 1);
        assert.strictEqual(manager.decorationsVisible, true);

        manager.toggle(editor);
        assert.strictEqual(manager.decorationsVisible, false);

        manager.toggle(editor);
        assert.strictEqual(manager.decorationsVisible, true);

        manager.clear(editor);
        assert.strictEqual(manager.decorations.length, 0);
        assert.strictEqual(manager.decoratedIndexes.length, 0);
    });
});