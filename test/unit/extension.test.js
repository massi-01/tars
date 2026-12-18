const assert = require("assert");
const { loadModule, createFakeFs } = require("./helpers/loadModule");
const { createVscodeMock, createContext } = require("./helpers/vscodeMock");
const manifest = require("../../package.json");

suite("extension", () => {
    function activate() {
        const vscode = createVscodeMock({ settings: { "tars.stubMode": true } });
        const context = createContext();
        const extension = loadModule("extension.js", { vscode, fs: createFakeFs() });
        extension.activate(context);
        return { vscode, context };
    }

    test("registers exactly the commands declared in package.json", () => {
        const { vscode, context } = activate();
        const declared = manifest.contributes.commands.map(c => c.command).sort();
        assert.deepStrictEqual(Object.keys(vscode.registeredCommands).sort(), declared);
        assert.strictEqual(context.subscriptions.length, declared.length);
    });

    test("each command runs its own feature", async () => {
        const { vscode, context } = activate();
        const run = (name) => vscode.registeredCommands[name]();
        const lastMessage = () => vscode.messages.info.at(-1);

        await run("tars.help-command");
        assert.match(lastMessage(), /Tars Help/);

        const tomPromise = run("tars.tom");
        await vscode.panels[0].send({ type: "saveConfig", value: { experience: "Expert" } });
        await tomPromise;

        const configPromise = run("tars.configure-tars");
        await vscode.panels[1].send({
            type: "modelConfig",
            value: { provider: "openai", llmName: "gpt-4o", apiKey: "sk-1" }
        });
        await configPromise;

        assert.deepStrictEqual(vscode.panels.map(p => p.title), ["Theory Of Mind Profiler", "TARS Configuration"]);

        await run("tars.flush");
        assert.strictEqual(context.globalState.get("userMind"), undefined);
        await run("tars.logUserMind");
        assert.match(lastMessage(), /No user profile/);

        await run("tars.flush-tars-config");
        assert.match(lastMessage(), /configuration cleared/);
        await run("tars.show-tars-config");
        assert.match(lastMessage(), /No TARS configuration/);

        await context.globalState.update("userMind", { schemaVersion: 1, experience: "Intermediate" });
        await run("tars.explain-code");
        assert.strictEqual(lastMessage(), "Task Completed!");

        await run("tars.flushDB");
        assert.deepStrictEqual(await run("tars.retrieve"), []);
    });
});