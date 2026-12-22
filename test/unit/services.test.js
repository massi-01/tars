const assert = require("assert");
const { loadModule } = require("./helpers/loadModule");
const { createContext } = require("./helpers/vscodeMock");

suite("configService", () => {
    const { ConfigService } = loadModule("src/services/configService.js", {});
    const create = (tarsConfiguration) => new ConfigService(createContext({ tarsConfiguration }).globalState);

    test("migrates the legacy format", () => {
        assert.deepStrictEqual(create({ llmName: "gpt-4o", llmType: "openai", apiKey: "sk-1" }).getConfig(), {
            schemaVersion: 1, provider: "openai", llmName: "gpt-4o", baseUrl: "http://localhost:11434", numCtx: 4096, apiKey: "sk-1"
        });
    });

    test("keeps the values of a local provider", async () => {
        const service = create();
        const saved = await service.saveConfig({ provider: "ollama", llmName: "qwen", baseUrl: "http://host", numCtx: 2048 });
        assert.deepStrictEqual(saved, {
            schemaVersion: 1, provider: "ollama", llmName: "qwen", baseUrl: "http://host", numCtx: 2048, apiKey: null
        });
        assert.deepStrictEqual(service.getConfig(), saved);
    });

    test("is null when missing, empty or cleared", async () => {
        assert.strictEqual(create(undefined).getConfig(), null);
        assert.strictEqual(create({}).getConfig(), null);
        const service = create({ llmName: "x" });
        await service.clearConfig();
        assert.strictEqual(service.getConfig(), null);
    });
});

suite("profileService", () => {
    const { ProfileService, formatProfileForPrompt, formatProfileForDisplay } = loadModule("src/services/profileService.js", {});
    const create = (userMind) => new ProfileService(createContext({ userMind }).globalState);

    // Exactly what v0.0.2 stored: do not update these texts when the quiz changes
    const LEGACY_PROFILE = {
        "What is your programming experience level?": "Beginner",
        "What is your current role?": "Student",
        "Why are you using this extension?": "To learn a language",
        "How do you prefer to receive explanations?": "Short and direct",
        "Which languages do you mainly use?": "C++",
        "What is your main goal with this extension?": "Saving time",
        "What tone do you prefer from the assistant?": "Friendly"
    };
    const PROFILE = {
        schemaVersion: 1,
        experience: "Beginner",
        role: "Student",
        purpose: "To learn a language",
        explanationStyle: "Short and direct",
        languages: ["C++"],
        goal: "Saving time",
        tone: "Friendly"
    };

    test("migrates every answer of a legacy profile", () => {
        assert.deepStrictEqual(create(LEGACY_PROFILE).getProfile(), PROFILE);
    });

    test("saves the answers in the shared schema", async () => {
        const service = create();
        assert.deepStrictEqual(await service.saveProfile({ ...PROFILE, languages: "C++", unknown: "x" }), PROFILE);
        assert.deepStrictEqual(service.getProfile(), PROFILE);
    });

    test("missing, empty and reset profiles are not configured", async () => {
        assert.strictEqual(create(undefined).getProfile(), null);
        assert.strictEqual(create({}).getProfile(), null); // left by the reset command of v0.0.2
        const service = create(PROFILE);
        await service.resetProfile();
        assert.strictEqual(service.getProfile(), null);
    });

    test("a quiz saved without answers counts as configured", async () => {
        const service = create();
        await service.saveProfile({});
        assert.deepStrictEqual(service.getProfile().languages, []);
    });

    test("formats the profile for the user and for the prompt", () => {
        assert.match(formatProfileForDisplay({ experience: "Expert", languages: ["Java", "C++"] }),
            /^- Programming experience: Expert\n- Role: N\/A[^]*- Main language: Java, C\+\+/);
        assert.match(formatProfileForPrompt(PROFILE), /^User profile:\n- experience: Beginner\n/);
    });

    test("the stub model understands the profile sent in the prompt", () => {
        const { buildStubResponse } = loadModule("src/stubs/stubChatModel.js", {});
        const [{ description }] = buildStubResponse({ inputCode: "run()", userProfile: formatProfileForPrompt(PROFILE) }).results;
        assert.match(description, /for a beginner.*Style: Short and direct\. Tone: Friendly\./);
    });
});
