/**
 * Escapes all curly braces in a string by doubling them.
 * @param {string} input - The input string containing curly braces.
 * @returns {string} - The string with all `{` and `}` doubled (i.e., escaped).
 */
function escapeCurlyBraces(input) {
    return input.replace(/[\{\}]/g, match => match + match);
}

/**
 * This function removes unnecessary tokens from the LLM Answers
 * @param {import("@langchain/core/messages").MessageContent} LLMAnswer
 */
function cleanLLMAnswer(LLMAnswer, programmingLanguage = "") {
    // Deepseek-specific cleaning
    let responseString = LLMAnswer.toString().split("</think>\n").pop();

    // check if this starts with ```json or ```language
    if (responseString.startsWith('\`\`\`json') || responseString.startsWith(' \`\`\`json') || responseString.startsWith('\n\`\`\`json')) {
        responseString = responseString.toString().split("```json").pop();
        responseString = responseString.toString().split("```")[0];
    }

    if (responseString.startsWith(`\`\`\`${programmingLanguage}`)) {
        responseString = responseString.toString().split(`\`\`\`${programmingLanguage}`).pop();
        responseString = responseString.toString().split("```")[0];
    }

    return responseString
}

function parseJsonFromResponse(content) {
    const textContent = Array.isArray(content)
        ? content.map(part => typeof part === "string" ? part : part?.text ?? "").join("")
        : content?.toString?.() ?? "";
    const text = cleanLLMAnswer(textContent).trim();
    try {
        return JSON.parse(text);
    } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
    }

    for (let start = 0; start < text.length; start++) {
        if (text[start] !== "{" && text[start] !== "[") continue;
        const closing = [];
        let inString = false;
        let escaped = false;
        for (let end = start; end < text.length; end++) {
            const character = text[end];
            if (inString) {
                if (escaped) escaped = false;
                else if (character === "\\") escaped = true;
                else if (character === '"') inString = false;
                continue;
            }
            if (character === '"') {
                inString = true;
            } else if (character === "{") {
                closing.push("}");
            } else if (character === "[") {
                closing.push("]");
            } else if (character === "}" || character === "]") {
                if (closing.pop() !== character) break;
                if (closing.length === 0) {
                    try {
                        return JSON.parse(text.slice(start, end + 1));
                    } catch (error) {
                        if (!(error instanceof SyntaxError)) throw error;
                        break;
                    }
                }
            }
        }
    }
    throw new SyntaxError("The model response did not contain valid JSON.");
}

function extractUsedConstructs(inputCode, importedConstructs) {
    const usedCodes = [];

    for (const [funcName, data] of Object.entries(importedConstructs)) {
        const regex = new RegExp(`\\b${funcName}\\b`, 'g');
        if (regex.test(inputCode)) {
            usedCodes.push(data.code);
        }
    }

    return usedCodes.join("\n\n");
}

function validateExplanationCode(results, inputCode, allowUnmatchedSingle = false) {
    const source = inputCode.replace(/\s+/g, " ").trim();
    let searchStart = 0;

    for (let index = 0; index < results.length; index++) {
        const code = results[index].text.replace(/\s+/g, " ").trim();
        if (!code) {
            return `Explanation ${index + 1} contains empty source text.`;
        }
        const matchIndex = source.indexOf(code, searchStart);
        if (matchIndex === -1) {
            if (allowUnmatchedSingle && results.length === 1) return undefined;
            return `Explanation ${index + 1} does not match the source code in order.`;
        }
        searchStart = matchIndex + code.length;
    }

    return undefined;
}

module.exports = {
    doubleBraces: escapeCurlyBraces,
    cleanLLMAnswer,
    parseJsonFromResponse,
    extractUsedConstructs,
    validateExplanationCode
}
