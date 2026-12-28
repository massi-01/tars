const vscode = acquireVsCodeApi();
const get = id => document.getElementById(id);
const provider = get("provider");
const openAISettings = get("openAISettings");
const ollamaSettings = get("ollamaSettings");
const refreshModels = get("refreshModels");
const modelStatus = get("modelStatus");
const ollamaModels = get("ollamaModels");
const saveButton = get("save");
const saveStatus = get("saveStatus");
const cancel = get("cancel");
let saving = false;

provider.addEventListener("change", () => {
    const ollama = provider.value === "ollama";
    openAISettings.hidden = ollama;
    ollamaSettings.hidden = !ollama;
    saveStatus.textContent = "";
});

function modelOption(value, label) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    return option;
}

function resetModels(label) {
    ollamaModels.replaceChildren(modelOption("", label));
    ollamaModels.disabled = true;
}

ollamaModels.addEventListener("change", () => {
    if (ollamaModels.value) get("ollamaModel").value = ollamaModels.value;
});

get("baseUrl").addEventListener("input", () => {
    resetModels("Refresh to load installed models");
    modelStatus.textContent = "Host changed. Refresh to list installed models.";
});

function validHost(value) {
    try {
        const url = new URL(value);
        return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash;
    } catch {
        return false;
    }
}

refreshModels.addEventListener("click", () => {
    if (refreshModels.disabled || saving) return;
    const baseUrl = get("baseUrl").value.trim();
    if (!validHost(baseUrl)) {
        modelStatus.textContent = "Enter a valid HTTP or HTTPS Ollama host without credentials, query or fragment.";
        return;
    }
    refreshModels.disabled = true;
    get("baseUrl").disabled = true;
    resetModels("Loading…");
    modelStatus.textContent = "Contacting Ollama…";
    vscode.postMessage({ type: "listOllamaModels", value: { baseUrl } });
});

function setSaving(value) {
    saving = value;
    saveButton.disabled = value;
    cancel.disabled = value;
    provider.disabled = value;
}

window.addEventListener("message", ({ data }) => {
    if (data?.type === "ollamaModels") {
        ollamaModels.replaceChildren(modelOption("", data.models.length ? "Select a model" : "No installed models"),
            ...data.models.map(name => modelOption(name, name)));
        ollamaModels.disabled = data.models.length === 0;
        if (data.models.includes(get("ollamaModel").value)) ollamaModels.value = get("ollamaModel").value;
        modelStatus.textContent = data.models.length
            ? `Found ${data.models.length} installed model(s). Choose one from the list or type a name.`
            : "No models installed yet. A model will be downloaded when first used.";
        refreshModels.disabled = false;
        get("baseUrl").disabled = false;
    } else if (data?.type === "listOllamaModelsError") {
        modelStatus.textContent = data.message;
        resetModels("Refresh to try again");
        refreshModels.disabled = false;
        get("baseUrl").disabled = false;
    } else if (data?.type === "modelConfigError") {
        saveStatus.textContent = data.message;
        setSaving(false);
    }
});

cancel.addEventListener("click", () => {
    if (!saving) vscode.postMessage({ type: "cancelForm" });
});

saveButton.addEventListener("click", () => {
    if (saving) return;
    let value;
    const baseUrl = get("baseUrl").value.trim().replace(/\/+$/, "");
    if (!validHost(baseUrl)) {
        saveStatus.textContent = "Please enter a valid HTTP or HTTPS Ollama host without credentials, query or fragment.";
        return;
    }
    if (provider.value === "openai") {
        const llmName = get("llmName").value;
        const apiKey = get("apiKey").value.trim();
        if (!apiKey && get("apiKey").dataset.hasKey !== "true") {
            saveStatus.textContent = "Please insert your OpenAI API Key.";
            return;
        }
        value = { provider: "openai", llmName, apiKey, baseUrl };
    } else {
        const llmName = get("ollamaModel").value.trim();
        const numCtx = Number(get("numCtx").value);
        if (!llmName) {
            saveStatus.textContent = "Please insert an Ollama model name.";
            return;
        }
        if (!Number.isSafeInteger(numCtx) || numCtx < 512) {
            saveStatus.textContent = "The context window must be an integer greater than or equal to 512.";
            return;
        }
        value = { provider: "ollama", llmName, baseUrl, numCtx, apiKey: null };
    }
    saveStatus.textContent = "Saving configuration...";
    setSaving(true);
    vscode.postMessage({ type: "modelConfig", value });
});
