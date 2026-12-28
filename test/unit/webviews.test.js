const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { validProfileAnswers } = require("./helpers/profileAnswers");
const { loadModule } = require("./helpers/loadModule");
const { createVscodeMock, createContext } = require("./helpers/vscodeMock");

const MEDIA = path.resolve(__dirname, "../../media/webview");
const { extensionUri } = createContext();

/** Runs a script of media/webview on fake elements and returns the messages it posts. */
function runScript(file, { byId, options = [], steps = [], editButtons = [], initialState }) {
    if (file === 'configuration.js') {
        byId.cancel ??= {};
        byId.baseUrl ??= { value: 'http://localhost:11434' };
        if (byId.apiKey) byId.apiKey.dataset ??= {};
        byId.ollamaModel ??= { value: '' };
        byId.ollamaModels ??= {};
        byId.ollamaModels.replaceChildren ??= function (...options) { this.options = options; };
    }
    const messages = [];
    const alerts = [];
    let state = initialState;
    const withClick = (element) => Object.assign(element, {
        addEventListener: (event, listener) => { element[event] = listener; }
    });
    Object.values(byId).forEach(withClick);
    options.forEach(withClick);
    editButtons.forEach(withClick);
    const windowListeners = {};
    vm.runInNewContext(fs.readFileSync(path.join(MEDIA, file), "utf-8"), {
        URL,
        acquireVsCodeApi: () => ({
            postMessage: (m) => messages.push(structuredClone(m)),
            getState: () => state,
            setState: (value) => { state = structuredClone(value); }
        }),
        alert: (m) => alerts.push(m),
        document: {
            getElementById: (id) => byId[id],
            querySelectorAll: (selector) => selector === '[data-step]' ? steps :
                selector === 'button[data-edit-step]' ? editButtons : options,
            createElement: () => ({})
        },
        window: { addEventListener: (event, listener) => { windowListeners[event] = listener; } }
    });
    return { messages, alerts, windowListeners, getState: () => state };
}

suite("webviews", () => {
    function open(file, openName, onSubmit = async (value) => value, profile) {
        const vscode = createVscodeMock();
        const view = loadModule(file, { vscode });
        const result = view[openName](extensionUri, onSubmit, profile);
        return { view, result, panel: vscode.panels[0] };
    }
    const openQuiz = (onSubmit, profile) => open("src/webviews/profileQuizView.js", "openProfileQuizView", onSubmit, profile);
    const openConfiguration = (onSubmit, config) => open("src/webviews/configurationView.js", "openConfigurationView", onSubmit, config);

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
        const valid = validProfileAnswers();
        panel.send({ type: "saveConfig", value: valid });
        panel.send({ type: "saveConfig", value: validProfileAnswers({ tone: "Neutral" }) });
        assert.strictEqual(await result, "saved");
        assert.deepStrictEqual(submitted, [valid]);
    });

    test("propagates errors that occur while saving", async () => {
        const { panel, result } = openQuiz(async () => { throw new Error("disk full"); });
        panel.send({ type: "saveConfig", value: validProfileAnswers() });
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
            { type: "modelConfig", value: { provider: "openai", llmName: "gpt-4o", apiKey: "sk-1", baseUrl: "http://localhost:11434" } }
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
        assert.deepStrictEqual(byId.ollamaModels.options.map(option => option.value), ["", "qwen3:8b"]);
        assert.strictEqual(byId.ollamaModels.disabled, false);
        byId.ollamaModels.value = "qwen3:8b";
        byId.ollamaModels.change();
        assert.strictEqual(byId.ollamaModel.value, "qwen3:8b");
        assert.match(byId.modelStatus.textContent, /Found 1/);
        assert.strictEqual(byId.refreshModels.disabled, false);
        byId.baseUrl.input();
        assert.strictEqual(byId.ollamaModels.disabled, true);
        byId.refreshModels.click();
        windowListeners.message({ data: { type: "ollamaModels", models: [] } });
        assert.match(byId.modelStatus.textContent, /No models installed/);
        assert.strictEqual(byId.ollamaModels.disabled, true);
    });

    test("renders the saved configuration without embedding the secret", () => {
        const { panel } = openConfiguration(undefined, {
            provider: "openai", llmName: "custom-model", apiKey: "secret-key",
            baseUrl: "http://localhost:11434"
        });
        assert.match(panel.webview.html, /data-has-key="true"/);
        assert.match(panel.webview.html, /value="custom-model" selected/);
        assert.doesNotMatch(panel.webview.html, /secret-key/);
    });

    test("reopens Ollama settings and never renders a legacy API key", () => {
        const { panel } = openConfiguration(undefined, {
            provider: "ollama", llmName: "qwen3:8b", baseUrl: "http://localhost:9999",
            numCtx: 8192, apiKey: "legacy-secret"
        });
        assert.match(panel.webview.html, /value="ollama" selected/);
        assert.match(panel.webview.html, /id="openAISettings" hidden/);
        assert.match(panel.webview.html, /value="qwen3:8b"/);
        assert.match(panel.webview.html, /value="http:\/\/localhost:9999"/);
        assert.match(panel.webview.html, /value="8192"/);
        assert.doesNotMatch(panel.webview.html, /legacy-secret/);
    });

    test("allows a retained OpenAI key, retries on error, and cancels", () => {
        const byId = {
            save: {}, provider: { value: "openai" },
            openAISettings: {}, ollamaSettings: {}, refreshModels: {},
            modelStatus: {}, saveStatus: {}, llmName: { value: "gpt-4.1" },
            apiKey: { value: "", dataset: { hasKey: "true" } }
        };
        const { messages, windowListeners } = runScript("configuration.js", { byId });
        byId.save.click();
        byId.save.click();
        assert.strictEqual(messages.length, 1);
        assert.strictEqual(messages[0].value.apiKey, "");
        windowListeners.message({ data: { type: "modelConfigError", message: "Invalid configuration" } });
        assert.strictEqual(byId.save.disabled, false);
        assert.match(byId.saveStatus.textContent, /Invalid configuration/);
        byId.cancel.click();
        assert.deepStrictEqual(messages.at(-1), { type: "cancelForm" });
    });

    test("validates the Ollama host and context, and permits model refresh after an error", () => {
        const byId = {
            save: {}, provider: { value: "ollama" }, openAISettings: {}, ollamaSettings: {},
            refreshModels: {}, modelStatus: {}, saveStatus: {},
            ollamaModel: { value: "qwen3:8b" }, baseUrl: { value: "file:///tmp" },
            numCtx: { value: "511" }
        };
        const { messages, windowListeners } = runScript("configuration.js", { byId });
        byId.refreshModels.click();
        byId.save.click();
        assert.strictEqual(messages.length, 0);
        byId.baseUrl.value = "http://localhost:11434";
        byId.save.click();
        assert.match(byId.saveStatus.textContent, /512/);
        byId.refreshModels.click();
        assert.strictEqual(byId.baseUrl.disabled, true);
        windowListeners.message({ data: { type: "listOllamaModelsError", message: "Unreachable" } });
        assert.strictEqual(byId.baseUrl.disabled, false);
        assert.strictEqual(byId.refreshModels.disabled, false);
        assert.match(byId.modelStatus.textContent, /Unreachable/);
        byId.refreshModels.click();
        assert.strictEqual(messages.length, 2);
    });

    test("configuration form remains open after submission errors and supports retry", async () => {
        let calls = 0;
        const { panel, result } = openConfiguration(async () => {
            if (++calls === 1) throw new Error("invalid");
            return "saved";
        });
        await panel.send({ type: "modelConfig", value: {} });
        assert.strictEqual(panel.disposed, false);
        assert.deepStrictEqual(panel.webview.postedMessages, [{ type: "modelConfigError", message: "invalid" }]);
        await panel.send({ type: "modelConfig", value: {} });
        assert.strictEqual(await result, "saved");
        assert.strictEqual(panel.disposed, true);
    });

    test("configuration cancel command closes without submitting", async () => {
        const { panel, result } = openConfiguration(async () => assert.fail("unexpected save"));
        await panel.send({ type: "cancelForm" });
        assert.strictEqual(await result, undefined);
        assert.strictEqual(panel.disposed, true);
    });

    function setupQuiz(initialState, profile) {
        const { view, panel } = openQuiz(undefined, profile);
        const focusableSection = () => ({ querySelector: () => ({ focus() {} }) });
        const steps = view.QUESTIONS.map(q => ({
            ...focusableSection(), dataset: { step: q.key }
        }));
        const buttons = [...panel.webview.html.matchAll(/data-key="([^"]+)" data-value="([^"]+)" aria-pressed="([^"]+)"/g)]
            .map(([, key, value, pressed]) => {
                const classes = new Set();
                return {
                    dataset: { key, value },
                    "aria-pressed": pressed,
                    getAttribute(name) { return this[name]; },
                    classList: { toggle: (name, selected) => selected ? classes.add(name) : classes.delete(name) },
                    setAttribute(name, value) { this[name] = value; }
                };
            });
        assert.strictEqual(buttons.length, view.QUESTIONS.flatMap(q => q.options).length);

        const byId = Object.fromEntries([
            'review', 'review-status', 'back', 'next', 'save', 'error', 'step-label', 'progress',
            ...view.QUESTIONS.map(q => `answer-${q.key}`)
        ].map(id => [id, {}]));
        Object.assign(byId.review, focusableSection(), {
            dataset: { mode: panel.webview.html.match(/id="review" data-mode="([^"]+)"/)[1] }
        });
        const editButtons = [...panel.webview.html.matchAll(/data-edit-step="([^"]+)"/g)]
            .map(([, editStep]) => ({ dataset: { editStep } }));
        const runtime = runScript('profileQuiz.js', { byId, options: buttons, steps, editButtons, initialState });
        return { ...runtime, questions: view.QUESTIONS, buttons, byId, steps, editButtons };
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

    test("opens an existing profile directly in review without requiring another save", () => {
        const profile = validProfileAnswers();
        const { buttons, byId, messages, steps } = setupQuiz(undefined, profile);
        assert.strictEqual(buttons.find(b => b.dataset.value === 'Expert')['aria-pressed'], 'true');
        assert.strictEqual(buttons.find(b => b.dataset.value === 'Python')['aria-pressed'], 'true');
        assert.strictEqual(byId.review.hidden, false);
        assert.ok(steps.every(step => step.hidden));
        assert.strictEqual(byId['answer-languages'].textContent, 'JavaScript, Python');
        assert.strictEqual(byId.save.disabled, true);
        byId.save.click();
        assert.deepStrictEqual(messages, []);
    });

    test("edits a single answer and only sends changes when explicitly saved", () => {
        const profile = validProfileAnswers();
        const { buttons, byId, messages, editButtons, steps } = setupQuiz(undefined, profile);
        editButtons.find(b => b.dataset.editStep === 'tone').click();
        assert.strictEqual(steps.at(-1).hidden, false);
        assert.strictEqual(byId.review.hidden, true);
        assert.strictEqual(byId.next.textContent, 'Apply');

        buttons.find(b => b.dataset.key === 'tone' && b.dataset.value === 'Neutral').click();
        byId.next.click();
        assert.strictEqual(byId.review.hidden, false);
        assert.strictEqual(byId['answer-tone'].textContent, 'Neutral');
        assert.deepStrictEqual(messages, []);
        assert.strictEqual(byId.save.disabled, false);

        byId.save.click();
        byId.save.click();
        assert.deepStrictEqual(messages, [{ type: 'saveConfig', value: { ...profile, tone: 'Neutral' } }]);
    });

    test("cancelling an individual edit restores the previous answer", () => {
        const { buttons, byId, editButtons } = setupQuiz(undefined, validProfileAnswers());
        editButtons.find(b => b.dataset.editStep === 'experience').click();
        assert.strictEqual(byId.back.disabled, false);
        buttons.find(b => b.dataset.value === 'Beginner').click();
        byId.back.click();
        assert.strictEqual(byId.review.hidden, false);
        assert.strictEqual(byId['answer-experience'].textContent, 'Expert');
        assert.strictEqual(byId.save.disabled, true);
    });

    test("an incomplete saved profile can be reviewed and completed before saving", () => {
        const profile = validProfileAnswers({ tone: null });
        const { buttons, byId, editButtons, messages } = setupQuiz(undefined, profile);
        assert.strictEqual(byId['answer-tone'].textContent, 'Not answered');
        assert.strictEqual(byId.save.disabled, true);
        editButtons.find(b => b.dataset.editStep === 'tone').click();
        byId.next.click();
        assert.match(byId.error.textContent, /select an answer/);
        buttons.find(b => b.dataset.key === 'tone' && b.dataset.value === 'Neutral').click();
        byId.next.click();
        byId.save.click();
        assert.deepStrictEqual(messages, [{ type: 'saveConfig', value: { ...profile, tone: 'Neutral' } }]);
    });

    test("a first-time user can correct one answer from the final review", () => {
        const { buttons, byId, questions, editButtons, messages } = setupQuiz();
        for (const q of questions) {
            buttons.find(b => b.dataset.key === q.key).click();
            byId.next.click();
        }
        editButtons.find(b => b.dataset.editStep === 'role').click();
        buttons.find(b => b.dataset.key === 'role' && b.dataset.value === 'Researcher').click();
        byId.next.click();
        assert.strictEqual(byId.review.hidden, false);
        assert.strictEqual(byId['answer-role'].textContent, 'Researcher');
        byId.save.click();
        assert.strictEqual(messages[0].value.role, 'Researcher');
    });

    test("restores an in-progress individual edit and can still cancel it", () => {
        const profile = validProfileAnswers();
        const first = setupQuiz(undefined, profile);
        first.editButtons.find(b => b.dataset.editStep === 'languages').click();
        first.buttons.find(b => b.dataset.value === 'Python').click();
        const restored = setupQuiz(first.getState(), profile);
        restored.byId.back.click();
        assert.strictEqual(restored.byId['answer-languages'].textContent, 'JavaScript, Python');
        assert.strictEqual(restored.byId.save.disabled, true);
    });

    test("rejects incomplete or invalid answers received from the WebView", async () => {
        const submitted = [];
        const { panel, result } = openQuiz(async value => submitted.push(value));
        panel.send({ type: 'saveConfig', value: { experience: 'Expert' } });
        await assert.rejects(result, /missing answer/);
        assert.deepStrictEqual(submitted, []);
    });

    test("validates the accepted fields, choices and language array", () => {
        const { view } = openQuiz();
        assert.doesNotThrow(() => view.validateProfileAnswers(validProfileAnswers()));
        for (const value of [
            null,
            [],
            validProfileAnswers({ extra: true }),
            validProfileAnswers({ role: 'Unknown' }),
            validProfileAnswers({ languages: 'JavaScript' }),
            validProfileAnswers({ languages: [] }),
            validProfileAnswers({ languages: Array(1) }),
            validProfileAnswers({ languages: ['JavaScript', 'JavaScript'] }),
            validProfileAnswers({ languages: ['Unknown'] })
        ]) {
            assert.throws(() => view.validateProfileAnswers(value));
        }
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
