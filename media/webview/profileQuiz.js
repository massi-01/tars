const vscode = acquireVsCodeApi();
const answers = {};

document.querySelectorAll("button[data-key]").forEach(button => {
    button.addEventListener("click", () => {
        Array.from(button.parentElement.children).forEach(sibling => sibling.classList.remove("selected"));
        button.classList.add("selected");
        answers[button.dataset.key] = button.dataset.value;
    });
});

document.getElementById("save").addEventListener("click", () => {
    vscode.postMessage({ type: "saveConfig", value: answers });
});
