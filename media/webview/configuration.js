const vscode = acquireVsCodeApi();

document.getElementById("save").addEventListener("click", () => {
    const llmName = document.getElementById("llmName").value;
    const apiKey = document.getElementById("apiKey").value.trim();

    if (!apiKey) {
        alert("Please insert your OpenAI API Key.");
        return;
    }
    vscode.postMessage({ type: "modelConfig", value: { provider: "openai", llmName, apiKey } });
});
