const vscode = require('vscode');

/**
 * Shows the available commands
 */
function helpCommand() {
    vscode.window.showInformationMessage(
        `🤖 Tars Help:
- "Configure Tars": Choose OpenAI or Ollama, set the model and Ollama host, and save the configuration.
- "Explain Code": Select a piece of code and get a detailed natural language explanation.
- "Index Project": Index PDF documents from the open workspace for RAG retrieval.
- "Flush DB": Clear the indexed PDF documents.
- "Flush Tars State": Reset internal state and clear any temporary cache or data.
- "Theory Of Mind Profiler": Run a ToM-based profiling analysis of the code.`
    );
}

module.exports = {
    helpCommand
};