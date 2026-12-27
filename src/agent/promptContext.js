const CHARS_PER_TOKEN_ESTIMATE = 3;
const PROMPT_CONTEXT_FRACTION = 0.65;
const PROMPT_OVERHEAD_CHARS = 256;
const RETRY_PROMPT_RESERVE_CHARS = 1400;
const TRUNCATION_MARKER = "\n[Context truncated to fit the configured model context.]";

function getPromptCharacterBudget(numCtx) {
    if (!Number.isFinite(numCtx) || numCtx <= 0) return Infinity;
    return Math.floor(numCtx * CHARS_PER_TOKEN_ESTIMATE * PROMPT_CONTEXT_FRACTION);
}

function truncateContext(text, maxChars) {
    if (text.length <= maxChars) return text;
    if (maxChars <= TRUNCATION_MARKER.length) return text.slice(0, maxChars);
    return text.slice(0, maxChars - TRUNCATION_MARKER.length) + TRUNCATION_MARKER;
}

function fitPromptContexts({ importedCode, documentation, budget }) {
    const imported = importedCode || "";
    const docs = documentation || "";
    const totalLength = imported.length + docs.length;
    if (totalLength <= budget) {
        return { importedCode: imported, documentation: docs, truncatedImported: false, truncatedDocumentation: false };
    }

    const importedBudget = totalLength === 0
        ? 0
        : Math.min(imported.length, Math.floor(budget * imported.length / totalLength));
    const documentationBudget = Math.min(docs.length, budget - importedBudget);
    const remaining = budget - importedBudget - documentationBudget;
    const adjustedImportedBudget = Math.min(imported.length, importedBudget + remaining);
    const adjustedDocumentationBudget = Math.min(docs.length, documentationBudget + Math.max(0, remaining - (adjustedImportedBudget - importedBudget)));

    return {
        importedCode: truncateContext(imported, adjustedImportedBudget),
        documentation: truncateContext(docs, adjustedDocumentationBudget),
        truncatedImported: adjustedImportedBudget < imported.length,
        truncatedDocumentation: adjustedDocumentationBudget < docs.length
    };
}

function preparePromptContexts({
    numCtx,
    inputCode,
    userProfile,
    systemPrompt,
    importedCode,
    documentation,
    reserveRetry = false
}) {
    const promptBudget = getPromptCharacterBudget(numCtx);
    if (promptBudget === Infinity) {
        return { importedCode: importedCode || "", documentation: documentation || "" };
    }

    const fixedCharacters = inputCode.length + userProfile.length + systemPrompt.length +
        PROMPT_OVERHEAD_CHARS + (reserveRetry ? RETRY_PROMPT_RESERVE_CHARS : 0);
    if (fixedCharacters > promptBudget) {
        throw new Error(
            `Source and required prompt content exceed the estimated ${numCtx}-token context window. ` +
            "Select a smaller code construct or increase the model context size."
        );
    }

    const contexts = fitPromptContexts({
        importedCode,
        documentation,
        budget: promptBudget - fixedCharacters
    });

    return contexts;
}

module.exports = {
    getPromptCharacterBudget,
    fitPromptContexts,
    preparePromptContexts
};
