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
        addEventListener: (_event, listener) => { element.click = listener; }
    });
    Object.values(byId).forEach(withClick);
    options.forEach(withClick);
    vm.runInNewContext(fs.readFileSync(path.join(MEDIA, file), "utf-8"), {
        acquireVsCodeApi: () => ({ postMessage: (m) => messages.push(structuredClone(m)) }),
        alert: (m) => alerts.push(m),
        document: { getElementById: (id) => byId[id], querySelectorAll: () => options }
    });
    return { messages, alerts };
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

    test("the configuration view does not offer local models yet", () => {
        assert.doesNotMatch(openConfiguration().panel.webview.html, /ollama/i);
    });

    test("the configuration script requires the API key and sends the configuration", () => {
        const byId = { save: {}, llmName: { value: "gpt-4o" }, apiKey: { value: " " } };
        const { messages, alerts } = runScript("configuration.js", { byId });
        byId.save.click();
        assert.strictEqual(alerts.length, 1);
        assert.deepStrictEqual(messages, []);

        byId.apiKey.value = "sk-1";
        byId.save.click();
        assert.deepStrictEqual(messages, [
            { type: "modelConfig", value: { provider: "openai", llmName: "gpt-4o", apiKey: "sk-1" } }
        ]);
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
