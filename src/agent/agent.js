const { END, START, StateGraph } = require("@langchain/langgraph");
const { ChatPromptTemplate } = require("@langchain/core/prompts");
const { PLANNING_SYSTEM_PROMPT, OLLAMA_PLANNING_SYSTEM_PROMPT, CRITIQUE_SYSTEM_PROMPT } = require("./prompts.js");
const { doubleBraces, cleanLLMAnswer, extractUsedConstructs, parseJsonFromResponse } = require("./agentUtils.js");
const { agentState } = require("./agentState.js");
const { logger } = require("../utils/logger");
const { LLMType } = require("../config/constants");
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

    const isOllama = state["llmType"] === LLMType.OLLAMA;
    const planningSystemPrompt = isOllama ? OLLAMA_PLANNING_SYSTEM_PROMPT : PLANNING_SYSTEM_PROMPT;
    const model = await createModel(state);
    if (isOllama) logger.info("agent", "Ollama model initialized.");
    const llm = isOllama
        ? model.withStructuredOutput(schema, { method: "jsonSchema", includeRaw: true })
        : model.withStructuredOutput(schema, { strict: true });
    if (isOllama) logger.info("agent", "Ollama structured output configured.");

    const importedConstructsCode = extractUsedConstructs(state["inputCode"], state["importedConstructs"]);
    logger.warn("agent", state["inputCode"]);

    let prompt;
    if (state["syntaxCheckMessage"] === undefined) {
        let userInput = `
            ## User mental state:
            ${state["userProfile"]}

            ## Imported Code:
            ${doubleBraces(importedConstructsCode)}

            ## Source code That you will describe:
            ${doubleBraces(state["inputCode"])}`;

        if (state["documentationContext"]) {
            userInput += `
            ## Documentation Context:
            ${doubleBraces(state["documentationContext"])}`;
        }

        prompt = ChatPromptTemplate.fromMessages([
            ["system", planningSystemPrompt],
            ["user", userInput]
        ]);

        state["currentAttemptNumber"] = 0;
    } else if (state["critique"] !== "OK") {
        logger.warn("agent", "critique found.");
        logger.warn("agent", `${state["critique"]}`);
        prompt = ChatPromptTemplate.fromMessages([
            ["system", planningSystemPrompt],
            [
                "user",
                doubleBraces("DO NOT ADD ```json in the response. This is the source code: " + state["inputCode"] + " This is your older answer: " + state["outputString"] + " this is my critique for you: " + state["critique"])
            ]
        ]);

        state["currentAttemptNumber"] = state["currentAttemptNumber"] + 1;
    }

    const formattedPrompt = await prompt.formatPromptValue({});
    if (isOllama) logger.info("agent", "Ollama prompt formatted.");
    if (isOllama) logger.info("agent", "Sending structured request to Ollama.");
    const modelResponse = await llm.invoke(formattedPrompt);
    if (isOllama) logger.info("agent", "Ollama response received.");
    let response = modelResponse;
    if (isOllama && modelResponse && typeof modelResponse === "object" && ("parsed" in modelResponse || "raw" in modelResponse)) {
        response = modelResponse.parsed ?? parseJsonFromResponse(modelResponse.raw?.content);
    }
    const validatedResponse = schema.safeParse(response);
    if (!validatedResponse.success) {
        throw new Error(`LLM returned an invalid explanation structure: ${validatedResponse.error.message}`);
    }

    const jsonList = validatedResponse.data.results.map(item => ({
        text: (item.text ?? "").trimStart(),
        description: item.description ?? ""
    }));

    const newResponseString = JSON.stringify(jsonList, null, 2);

    return {
        inputCode: state["inputCode"],
        outputString: newResponseString,
        currentAttemptNumber: state["currentAttemptNumber"]
    };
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
