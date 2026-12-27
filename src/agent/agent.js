const { END, START, StateGraph } = require("@langchain/langgraph");
const { ChatPromptTemplate } = require("@langchain/core/prompts");
const { CRITIQUE_SYSTEM_PROMPT } = require("./prompts.js");
const {
    doubleBraces,
    cleanLLMAnswer,
    extractUsedConstructs,
    validateExplanationCode
} = require("./agentUtils.js");
const { agentState } = require("./agentState.js");
const { logger } = require("../utils/logger");
const { getProviderCapabilities } = require("./providerCapabilities");
const { preparePromptContexts } = require("./promptContext");
const { z } = require('zod');

async function planner(state, createModel) {
    const schema = z.object({
        results: z.array(
            z.object({
                text: z.string().describe("Code snippet exactly as has been sent from the user (no change in indentation or spaces)"),
                description: z.string().describe("A natural language description of what the code does written in a way that follows the user preferences.  Write the string \"No exp\" as description if the code is trivial and explanations are useless (e.g. simple assign statement, simple declarations, basic return statements)")
            })
        ).describe("A list of code snippets with their descriptions")
    }).describe("An object containing a list of results");

    const providerCapabilities = getProviderCapabilities(state["llmType"]);
    const planningSystemPrompt = providerCapabilities.planningSystemPrompt;
    const maxRetries = Number.isInteger(state["maxAttempts"]) && state["maxAttempts"] > 0
        ? state["maxAttempts"]
        : 0;

    const importedConstructsCode = extractUsedConstructs(state["inputCode"], state["importedConstructs"]);
    const userProfile = state["userProfile"] || "";
    const contexts = preparePromptContexts({
        numCtx: providerCapabilities.contextBudget ? state["numCtx"] : undefined,
        inputCode: state["inputCode"],
        userProfile,
        systemPrompt: planningSystemPrompt,
        importedCode: importedConstructsCode,
        documentation: state["documentationContext"],
        reserveRetry: maxRetries > 0
    });
    if (contexts.truncatedImported) {
        logger.warn("agent", "Imported code was shortened to fit the configured model context.");
    }
    if (contexts.truncatedDocumentation) {
        logger.warn("agent", "Retrieved documentation was shortened to fit the configured model context.");
    }
    const model = await createModel(state);
    const llm = providerCapabilities.configureStructuredOutput(model, schema);

    const userInput = `
            ## User mental state:
            ${userProfile}

            ## Imported Code:
            ${doubleBraces(contexts.importedCode)}

            ## Source code That you will describe:
            ${doubleBraces(state["inputCode"])}`;

    const userInputWithDocumentation = contexts.documentation ? `${userInput}
            ## Documentation Context:
            ${doubleBraces(contexts.documentation)}` : userInput;
    let previousResponse = "";

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const retryInstructions = attempt === 0 ? "" : `

            Your previous response was invalid. Correct it and return only a response matching the required schema.
            Validation error: ${doubleBraces(previousResponse.error)}
            Previous response: ${doubleBraces(previousResponse.content)}`;
        const prompt = ChatPromptTemplate.fromMessages([
            ["system", planningSystemPrompt],
            ["user", `${userInputWithDocumentation}${retryInstructions}`]
        ]);
        const formattedPrompt = await prompt.formatPromptValue({});
        const modelResponse = await llm.invoke(formattedPrompt);
        let validatedResponse;
        let validationError;
        let responseContent;

        try {
            const response = providerCapabilities.parseStructuredOutput(modelResponse);
            responseContent = typeof response === "string" ? response : JSON.stringify(response);
            validatedResponse = schema.safeParse(response);
            if (!validatedResponse.success) {
                validationError = validatedResponse.error.message;
            } else {
                validationError = validateExplanationCode(
                    validatedResponse.data.results,
                    state["inputCode"],
                    providerCapabilities.anchorUnmatchedSingleExplanation
                );
            }
        } catch (error) {
            validationError = error.message;
            responseContent = modelResponse?.raw?.content ?? modelResponse;
            if (typeof responseContent !== "string") {
                responseContent = JSON.stringify(responseContent);
            }
        }

        if (!validationError) {
            const jsonList = validatedResponse.data.results.map(item => ({
                text: item.text.trimStart(),
                description: item.description
            }));

            return {
                inputCode: state["inputCode"],
                outputString: JSON.stringify(jsonList, null, 2),
                currentAttemptNumber: attempt
            };
        }

        previousResponse = {
            error: validationError,
            content: String(responseContent || "").slice(0, 1200)
        };
        if (attempt === maxRetries) {
            throw new Error(
                `LLM returned an invalid explanation structure after ${attempt + 1} attempt(s): ${validationError}`
            );
        }
        logger.warn("agent", `Invalid explanation structure; retrying (${attempt + 1}/${maxRetries}).`);
    }
}

async function syntaxCheckNode(state) {
    let parsed;

    try {
        parsed = JSON.parse(state["outputString"]);

        if (Array.isArray(parsed)) {
            parsed.forEach((item, index) => {
                if (typeof item["text"] === "string") {
                    parsed[index]["text"] = item["text"].trimStart();
                }
            });
        } else {
            logger.warn("agent", "Expected a list of JSON objects, got a single object.");
            if (typeof parsed["text"] === "string") {
                parsed["text"] = parsed["text"].trimStart();
            }
        }
    } catch (err) {
        logger.error("agent", `JSON was not correct - error: ${err}`);
        return {
            syntaxCheckMessage: `The following string does not represent a correct JSON, please correct it. ${state["outputString"]}`
        };
    }

    return {
        syntaxCheckMessage: "OK",
        outputStructure: parsed
    };
}

// The critique loop below is not part of the graph yet: it is kept for the local models (CR2).
async function critiqueNode(state, createModel) {
    const llm = await createModel(state);

    const prompt = ChatPromptTemplate.fromMessages([
        ["system", CRITIQUE_SYSTEM_PROMPT],
        [
            "user",
            doubleBraces("Respond only with OK or NOT OK. This is the structure: \n" + doubleBraces(JSON.stringify(state["outputStructure"])))
        ]
    ]);

    const chain = prompt.pipe(llm);
    let response = await chain.invoke();
    let critiqueResponseString = cleanLLMAnswer(response["content"]);

    if (!critiqueResponseString) {
        return { inputCode: state["inputCode"] };
    }

    return { critique: critiqueResponseString };
}

async function isCritiqueOK(state) {
    if (state["critique"] === "OK" || state["critique"] === "\nOK") {
        return END;
    }
    if (state["currentAttemptNumber"] > state["maxAttempts"]) {
        return END;
    }
    return "plannerNode";
}

async function isSyntaxOK(state) {
    if (state["syntaxCheckMessage"] === "OK") {
        return END;
    }
    if (state["currentAttemptNumber"] > state["maxAttempts"]) {
        logger.warn("agent", `Can not provide explanations for ${state["inputCode"].slice(0, 30)}`);
        return END;
    }
    return "plannerNode";
}

/**
 * Builds the agent. It does not depend on VS Code: errors are thrown to the caller.
 * @param {object} deps
 * @param {(state: object) => any} deps.createModel - returns the chat model to be used for a state
 */
function createAgent({ createModel }) {
    return new StateGraph(agentState)
        .addNode("plannerNode", (state) => planner(state, createModel))
        .addNode("syntaxCheck", syntaxCheckNode)
        .addEdge(START, "plannerNode")
        .addEdge("plannerNode", "syntaxCheck")
        .compile();
}

module.exports = { createAgent, critiqueNode, isCritiqueOK, isSyntaxOK };
