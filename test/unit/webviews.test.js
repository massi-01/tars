const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { loadModule } = require("./helpers/loadModule");
const { createVscodeMock, createContext } = require("./helpers/vscodeMock");

const MEDIA = path.resolve(__dirname, "../../media/webview");
const { extensionUri } = createContext();

/** Runs a script of media/webview on fake elements and returns the messages it posts. */
function runScript(file, { byId, options = [], steps = [], initialState }) {
    const messages = [];
    const alerts = [];
    let state = initialState;
    const withClick = (element) => Object.assign(element, {
        addEventListener: (_event, listener) => { element.click = listener; }
    });
    Object.values(byId).forEach(withClick);
    options.forEach(withClick);
    vm.runInNewContext(fs.readFileSync(path.join(MEDIA, file), "utf-8"), {
        acquireVsCodeApi: () => ({
            postMessage: (m) => messages.push(structuredClone(m)),
            getState: () => state,
            setState: (value) => { state = structuredClone(value); }
        }),
        alert: (m) => alerts.push(m),
        document: {
            getElementById: (id) => byId[id],
            querySelectorAll: (selector) => selector === '[data-step]' ? steps : options
        }
    });
    return { messages, alerts, getState: () => state };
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

    function setupQuiz(initialState) {
        const { view, panel } = openQuiz();
        const focusableSection = () => ({ querySelector: () => ({ focus() {} }) });
        const steps = view.QUESTIONS.map(q => ({
            ...focusableSection(), dataset: { step: q.key }
        }));
        const buttons = [...panel.webview.html.matchAll(/data-key="([^"]+)" data-value="([^"]+)"/g)]
            .map(([, key, value]) => {
                const classes = new Set();
                return {
                    dataset: { key, value },
                    classList: { toggle: (name, selected) => selected ? classes.add(name) : classes.delete(name) },
                    setAttribute(name, value) { this[name] = value; }
                };
            });
        assert.strictEqual(buttons.length, view.QUESTIONS.flatMap(q => q.options).length);

        const byId = Object.fromEntries([
            'review', 'back', 'next', 'save', 'error', 'step-label', 'progress',
            ...view.QUESTIONS.map(q => `answer-${q.key}`)
        ].map(id => [id, {}]));
        Object.assign(byId.review, focusableSection());
        const runtime = runScript('profileQuiz.js', { byId, options: buttons, steps, initialState });
        return { ...runtime, questions: view.QUESTIONS, buttons, byId, steps };
    }

    test("the quiz prevents continuing without an answer", () => {
        const { byId, messages, steps } = setupQuiz();
        byId.next.click();
        assert.match(byId.error.textContent, /select an answer/);
        assert.strictEqual(steps[0].hidden, false);
        assert.strictEqual(steps[1].hidden, true);
        byId.save.click();
        assert.deepStrictEqual(messages, []);
    });

    test("the wizard preserves answers, supports multiple languages and submits from the review", () => {
        const { byId, buttons, questions, messages, steps } = setupQuiz();
        const expected = {};
        for (const q of questions) {
            const options = buttons.filter(b => b.dataset.key === q.key);
            if (q.key === 'languages') {
                options[0].click();
                options[1].click();
                options[1].click();
                options[1].click();
                expected[q.key] = q.options.slice(0, 2);
            } else {
                options[0].click();
                options.at(-1).click();
                expected[q.key] = q.options.at(-1);
            }
            byId.next.click();
        }

        assert.strictEqual(byId.review.hidden, false);
        assert.strictEqual(byId['answer-languages'].textContent, 'JavaScript, Python');
        assert.strictEqual(byId.progress.value, questions.length + 1);
        assert.ok(steps.every(step => step.hidden));
        assert.deepStrictEqual(messages, []);

        byId.back.click();
        assert.strictEqual(steps.at(-1).hidden, false);
        assert.strictEqual(buttons.filter(b => b.dataset.key === 'tone').at(-1)['aria-pressed'], 'true');
        byId.next.click();
        byId.save.click();

        assert.deepStrictEqual(messages, [{ type: 'saveConfig', value: expected }]);
    });

    test("the wizard restores an unfinished draft", () => {
        const first = setupQuiz();
        first.buttons.find(b => b.dataset.key === 'experience').click();
        first.byId.next.click();

        const restored = setupQuiz(first.getState());
        assert.strictEqual(restored.steps[1].hidden, false);
        restored.byId.back.click();
        assert.strictEqual(restored.buttons.find(b => b.dataset.key === 'experience')['aria-pressed'], 'true');
    });
});
