const { RunnableLambda } = require("@langchain/core/runnables");

const MAX_LINES_PER_BLOCK = 3;

/**
 * Reads a field from the user profile string built in explainCodeCommand
 * (lines like "- experience: Beginner").
 * @param {string} userProfile
 * @param {string} field
 * @returns {string}
 */
function readProfileField(userProfile, field) {
    const match = new RegExp(`-\\s*${field}:\\s*(.*)`, "i").exec(userProfile || "");
    const value = match ? match[1].trim() : "";
    return value && value !== "N/A" ? value : "";
}

/**
 * Splits the source code into blocks of consecutive non-empty lines:
 * the first line (signature) on its own, then groups of MAX_LINES_PER_BLOCK lines.
 * Every block is copied verbatim from the input, so it can be matched in the editor.
 * @param {string} code
 * @returns {string[]}
 */
function splitIntoBlocks(code) {
    const lines = (code || "").split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length === 0) return [];

    const blocks = [lines[0]];
    for (let i = 1; i < lines.length; i += MAX_LINES_PER_BLOCK) {
        blocks.push(lines.slice(i, i + MAX_LINES_PER_BLOCK).join("\n"));
    }
    return blocks;
}

/**
 * A block is trivial when it only contains closing brackets or keywords
 * (the real model answers "No exp" in this case).
 * @param {string} block
 * @returns {boolean}
 */
function isTrivial(block) {
    return /^[\s{}()[\];,]*(else|end|pass|break|continue)?[\s{}()[\];,]*$/i.test(block);
}

/**
 * Builds a deterministic description that shows which inputs reached the model:
 * user profile (Theory of Mind), documentation (RAG) and imported constructs.
 */
function describeBlock(block, index, total, state) {
    const experience = readProfileField(state.userProfile, "experience");
    const style = readProfileField(state.userProfile, "explanation style");
    const tone = readProfileField(state.userProfile, "tone");
    const firstLine = block.trim().split(/\r?\n/)[0];
    const preview = firstLine.length > 40 ? `${firstLine.slice(0, 40)}...` : firstLine;

    const parts = [`[STUB ${index + 1}/${total}]`];

    if (index === 0) {
        parts.push(`Entry point of the snippet: "${preview}".`);
    } else {
        parts.push(`Block of ${block.split(/\r?\n/).length} line(s) starting with "${preview}".`);
    }

    if (/^beginner/i.test(experience)) {
        parts.push("Explained step by step for a beginner.");
    } else if (/^expert/i.test(experience)) {
        parts.push("Concise note for an expert.");
    } else if (experience) {
        parts.push(`Tailored to a ${experience.toLowerCase()} developer.`);
    }

    if (index === 0) {
        if (style) parts.push(`Style: ${style}.`);
        if (tone) parts.push(`Tone: ${tone}.`);
        if (state.documentationContext && state.documentationContext.trim()) {
            parts.push(`RAG context received (${state.documentationContext.length} chars).`);
        }
        const importedCount = Array.isArray(state.importedConstructs) ? state.importedConstructs.length : 0;
        if (importedCount > 0) {
            parts.push(`${importedCount} imported construct(s) available.`);
        }
    }

    return parts.join(" ");
}

/**
 * Builds the stubbed answer with the same shape as the structured output
 * of the OpenAI model: { results: [{ text, description }] }.
 * @param {object} state - the agent state
 */
function buildStubResponse(state) {
    const blocks = splitIntoBlocks(state.inputCode);
    return {
        results: blocks.map((block, index) => ({
            text: block,
            description: isTrivial(block) ? "No exp" : describeBlock(block, index, blocks.length, state)
        }))
    };
}

/**
 * Returns a Runnable that replaces `ChatOpenAI.withStructuredOutput(...)` in the planner node.
 * The prompt is still formatted upstream in the chain, so prompt construction is exercised too.
 * @param {object} state - the agent state
 */
function createStubPlannerModel(state) {
    return RunnableLambda.from(async () => buildStubResponse(state));
}

module.exports = { createStubPlannerModel, buildStubResponse };
