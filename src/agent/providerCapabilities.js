const { LLMType } = require("../config/constants");
const { PLANNING_SYSTEM_PROMPT, OLLAMA_PLANNING_SYSTEM_PROMPT } = require("./prompts");
const { parseJsonFromResponse } = require("./agentUtils");

const PROVIDER_CAPABILITIES = {
    [LLMType.OPENAI]: {
        planningSystemPrompt: PLANNING_SYSTEM_PROMPT,
        promptVersion: undefined,
        anchorUnmatchedSingleExplanation: false,
        contextBudget: false,
        configureStructuredOutput: (model, schema) => model.withStructuredOutput(schema, { strict: true }),
        parseStructuredOutput: response => response
    },
    [LLMType.OLLAMA]: {
        planningSystemPrompt: OLLAMA_PLANNING_SYSTEM_PROMPT,
        promptVersion: "ollama-v3",
        anchorUnmatchedSingleExplanation: true,
        contextBudget: true,
        configureStructuredOutput: (model, schema) =>
            model.withStructuredOutput(schema, { method: "jsonSchema", includeRaw: true }),
        parseStructuredOutput: response => {
            if (response && typeof response === "object" && ("parsed" in response || "raw" in response)) {
                return response.parsed ?? parseJsonFromResponse(response.raw?.content);
            }
            return response;
        }
    }
};

const CONFIG_PROVIDER_TYPES = {
    openai: LLMType.OPENAI,
    ollama: LLMType.OLLAMA,
    deepseek: LLMType.DEEPSEEK,
    stub: LLMType.OPENAI
};

PROVIDER_CAPABILITIES[LLMType.DEEPSEEK] = PROVIDER_CAPABILITIES[LLMType.OPENAI];

function getProviderCapabilities(llmType) {
    const capabilities = PROVIDER_CAPABILITIES[llmType];
    if (!capabilities) {
        throw new Error(`No provider capabilities registered for "${llmType}".`);
    }
    return capabilities;
}

function getProviderCapabilitiesByName(provider) {
    const llmType = CONFIG_PROVIDER_TYPES[provider];
    if (!llmType) {
        throw new Error(`No provider capabilities registered for "${provider}".`);
    }
    return { ...getProviderCapabilities(llmType), llmType };
}

module.exports = { getProviderCapabilities, getProviderCapabilitiesByName };
