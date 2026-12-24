const vscode = acquireVsCodeApi();

const provider = document.getElementById("provider");
const openAISettings = document.getElementById("openAISettings");
const ollamaSettings = document.getElementById("ollamaSettings");
const refreshModels = document.getElementById("refreshModels");
const modelStatus = document.getElementById("modelStatus");
const ollamaModels = document.getElementById("ollamaModels");
const saveButton = document.getElementById("save");
const saveStatus = document.getElementById("saveStatus");

provider.addEventListener("change", () => {
    const ollama = provider.value === "ollama";
    openAISettings.hidden = ollama;
    ollamaSettings.hidden = !ollama;
});

refreshModels.addEventListener("click", () => {
    const baseUrl = document.getElementById("baseUrl").value.trim();
    if (!baseUrl) {
        modelStatus.textContent = "Enter the Ollama host before refreshing models.";
        return;
    }
    refreshModels.disabled = true;
    modelStatus.textContent = "Loading installed models...";
    vscode.postMessage({ type: "listOllamaModels", value: { baseUrl } });
});

window.addEventListener("message", ({ data }) => {
    if (data?.type === "ollamaModels") {
        ollamaModels.replaceChildren(...data.models.map((name) => {
            const option = document.createElement("option");
            option.value = name;
            return option;
        }));
        modelStatus.textContent = data.models.length
            ? `Found ${data.models.length} installed model(s).`
            : "No models installed yet. A model will be downloaded when first used.";
        refreshModels.disabled = false;
    } else if (data?.type === "listOllamaModelsError") {
        modelStatus.textContent = data.message;
        refreshModels.disabled = false;
    }
});

saveButton.addEventListener("click", () => {
    if (provider.value === "openai") {
        const llmName = document.getElementById("llmName").value;
        const apiKey = document.getElementById("apiKey").value.trim();

        if (!apiKey) {
            saveStatus.textContent = "Please insert your OpenAI API Key.";
            return;
        }
        saveStatus.textContent = "Saving configuration...";
        saveButton.disabled = true;
        vscode.postMessage({
            type: "modelConfig",
            value: { provider: "openai", llmName, apiKey }
        });
    } else {
        const llmName = document.getElementById("ollamaModel").value.trim();
        const baseUrl = document.getElementById("baseUrl").value.trim().replace(/\/+$/, "");
        const numCtx = Number(document.getElementById("numCtx").value);

        if (!llmName) {
            saveStatus.textContent = "Please insert an Ollama model name.";
            return;
        }
        if (!baseUrl) {
            saveStatus.textContent = "Please insert the Ollama host.";
            return;
        }
        if (!Number.isInteger(numCtx) || numCtx < 512) {
            saveStatus.textContent = "The context window must be an integer greater than or equal to 512.";
            return;
        }
        saveStatus.textContent = "Saving configuration...";
        saveButton.disabled = true;
        vscode.postMessage({
            type: "modelConfig",
            value: { provider: "ollama", llmName, baseUrl, numCtx, apiKey: null }
        });
    }
});
