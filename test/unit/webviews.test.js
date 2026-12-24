const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { loadModule } = require("./helpers/loadModule");
const { createVscodeMock, createContext } = require("./helpers/vscodeMock");

const MEDIA = path.resolve(__dirname, "../../media/webview");
const { extensionUri } = createContext();

/** Runs a script of media/webview on fake elements and returns the messages it posts. */
function runScript(file, { byId, options = [] }) {
    const messages = [];
    const alerts = [];
    const withClick = (element) => Object.assign(element, {
        addEventListener: (event, listener) => { element[event] = listener; }
    });
    Object.values(byId).forEach(withClick);
    options.forEach(withClick);
    const windowListeners = {};
    vm.runInNewContext(fs.readFileSync(path.join(MEDIA, file), "utf-8"), {
        acquireVsCodeApi: () => ({ postMessage: (m) => messages.push(structuredClone(m)) }),
        alert: (m) => alerts.push(m),
        document: {
            getElementById: (id) => byId[id],
            querySelectorAll: () => options,
            createElement: () => ({})
        },
        window: { addEventListener: (event, listener) => { windowListeners[event] = listener; } }
    });
    return { messages, alerts, windowListeners };
}

suite("webviews", () => {
    function open(file, openName, onSubmit = async (value) => value) {
        const vscode = createVscodeMock();
        const view = loadModule(file, { vscode });
        const result = view[openName](extensionUri, onSubmit);
        return { view, result, panel: vscode.panels[0] };
    }
    const openQuiz = (onSubmit) => open("src/webviews/profileQuizView.js", "openProfileQuizView", onSubmit);
    const openConfiguration = (onSubmit) => open("src/webviews/configurationView.js", "openConfigurationView", onSubmit);

    for (const [name, openView] of [["configuration", openConfiguration], ["profileQuiz", openQuiz]]) {
        test(`${name} loads existing assets, only from media/webview`, () => {
            const { panel } = openView();
            const assets = [...panel.webview.html.matchAll(/(?:href|src)="([^"]+)"/g)].map(match => match[1]);
            assert.deepStrictEqual(assets, [`${name}.css`, `${name}.js`].map(file => path.join(MEDIA, file)));
            for (const asset of assets) assert.ok(fs.existsSync(asset), asset);
            assert.deepStrictEqual(panel.options.localResourceRoots, [{ fsPath: MEDIA }]);
            assert.match(panel.webview.html, /default-src 'none'; style-src csp-source; script-src csp-source/);
        });
    }

    test("ignores unknown messages and submits only once", async () => {
        const submitted = [];
        const { panel, result } = openQuiz(async (value) => { submitted.push(value); return "saved"; });
        panel.send({ type: "other" });
        panel.send(undefined);
        panel.send({ type: "saveConfig", value: 1 });
        panel.send({ type: "saveConfig", value: 2 });
        assert.strictEqual(await result, "saved");
        assert.deepStrictEqual(submitted, [1]);
    });

    test("propagates errors that occur while saving", async () => {
        const { panel, result } = openQuiz(async () => { throw new Error("disk full"); });
        panel.send({ type: "saveConfig", value: {} });
        await assert.rejects(result, /disk full/);
    });

    test("the configuration view offers OpenAI and Ollama", () => {
        const html = openConfiguration().panel.webview.html;
        assert.match(html, /Ollama \(local\)/i);
        assert.match(html, /Ollama Host/i);
        assert.match(html, /Context Window/i);
    });

    test("the configuration script requires the API key and sends the configuration", () => {
        const byId = {
            save: {},
            provider: { value: "openai", addEventListener: () => {} },
            openAISettings: {},
            ollamaSettings: {},
            refreshModels: {},
            modelStatus: {},
            ollamaModels: {},
            saveStatus: {},
            llmName: { value: "gpt-4o" },
            apiKey: { value: " " }
        };
        const { messages } = runScript("configuration.js", { byId });
        byId.save.click();
        assert.match(byId.saveStatus.textContent, /insert your OpenAI API Key/);
        assert.deepStrictEqual(messages, []);

        byId.apiKey.value = "sk-1";
        byId.save.click();
        assert.match(byId.saveStatus.textContent, /Saving configuration/);
        assert.strictEqual(byId.save.disabled, true);
        assert.deepStrictEqual(messages, [
            { type: "modelConfig", value: { provider: "openai", llmName: "gpt-4o", apiKey: "sk-1" } }
        ]);
    });

    test("the configuration script sends Ollama settings", () => {
        const byId = {
            save: {},
            provider: { value: "ollama", addEventListener: () => {} },
            openAISettings: {},
            ollamaSettings: {},
            refreshModels: {},
            modelStatus: {},
            ollamaModels: { replaceChildren(...options) { this.options = options; } },
            saveStatus: {},
            ollamaModel: { value: "qwen3:8b" },
            baseUrl: { value: "http://127.0.0.1:11434/" },
            numCtx: { value: "8192" }
        };
        const { messages } = runScript("configuration.js", { byId });
        byId.save.click();
        assert.match(byId.saveStatus.textContent, /Saving configuration/);
        assert.deepStrictEqual(messages, [{
            type: "modelConfig",
            value: {
                provider: "ollama",
                llmName: "qwen3:8b",
                baseUrl: "http://127.0.0.1:11434",
                numCtx: 8192,
                apiKey: null
            }
        }]);
    });

    test("the configuration script refreshes model names through the extension", () => {
        const byId = {
            save: {},
            provider: { value: "ollama" },
            openAISettings: {},
            ollamaSettings: {},
            refreshModels: {},
            modelStatus: {},
            ollamaModels: { replaceChildren(...options) { this.options = options; } },
            baseUrl: { value: "http://localhost:11434" }
        };
        const { messages, windowListeners } = runScript("configuration.js", { byId });
        byId.refreshModels.click();
        assert.deepStrictEqual(messages, [{
            type: "listOllamaModels",
            value: { baseUrl: "http://localhost:11434" }
        }]);
        windowListeners.message({ data: { type: "ollamaModels", models: ["qwen3:8b"] } });
        assert.deepStrictEqual(byId.ollamaModels.options.map(option => option.value), ["qwen3:8b"]);
        assert.match(byId.modelStatus.textContent, /Found 1/);
        assert.strictEqual(byId.refreshModels.disabled, false);
    });

    test("the quiz script sends the last option selected for each question", () => {
        const { view, panel } = openQuiz();
        const buttons = [...panel.webview.html.matchAll(/data-key="([^"]+)" data-value="([^"]+)"/g)]
            .map(([, key, value]) => ({ dataset: { key, value }, classList: new Set() }));
        assert.strictEqual(buttons.length, view.QUESTIONS.flatMap(q => q.options).length);
        for (const button of buttons) {
            button.classList.remove = button.classList.delete;
            button.parentElement = { children: buttons.filter(b => b.dataset.key === button.dataset.key) };
        }

        const byId = { save: {} };
        const { messages } = runScript("profileQuiz.js", { byId, options: buttons });
        buttons.forEach(button => button.click());
        byId.save.click();

        const lastOptions = Object.fromEntries(view.QUESTIONS.map(q => [q.key, q.options.at(-1)]));
        assert.deepStrictEqual(messages, [{ type: "saveConfig", value: lastOptions }]);
        assert.strictEqual(buttons.filter(b => b.classList.has("selected")).length, view.QUESTIONS.length);
    });
});
