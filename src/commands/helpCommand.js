const vscode = require('vscode');

/**
 * Shows the available commands
 */
function helpCommand() {
    vscode.window.showInformationMessage(
        `🤖 Tars Help:
Open the TARS icon in the Activity Bar to use the Control Center.
- My profile: Create, review or edit your Theory of Mind profile.
- AI configuration: Choose OpenAI or Ollama and configure the model and host.
- Execution mode: Open settings to enable or disable STUB simulation.
- Generate explanations: Explain the selected code or active file.
- Show / hide explanations: Toggle existing inline annotations.
- Index PDF documentation: Index workspace PDFs for RAG retrieval.
- Clear PDF index: Clear indexed documents, then re-index after changing the Ollama host or STUB mode.
The same commands are available from the Command Palette.`
    );
}

module.exports = {
    helpCommand
};