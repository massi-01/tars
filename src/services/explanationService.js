const { LLMType } = require('../config/constants');
const { CacheService } = require('./cacheService');

const PROVIDER_TO_LLM_TYPE = {
    openai: LLMType.OPENAI,
    ollama: LLMType.OLLAMA
};

/**
 * Produces the explanations of a code construct (documentation, cache, agent).
 * It does not depend on VS Code: errors are thrown and reported by the caller.
 */
class ExplanationService {
    /**
     * @param {object} deps
     * @param {{ invoke: Function }} deps.agent - compiled LangGraph agent
     * @param {{ retrieve: Function }} deps.ragService
     * @param {CacheService} deps.cacheService
     */
    constructor({ agent, ragService, cacheService }) {
        this.agent = agent;
        this.ragService = ragService;
        this.cacheService = cacheService;
    }

    /** @returns {Promise<{ text: string, description: string }[]>} */
    async explainConstruct({ construct, config, userProfile, importedConstructs, stubMode }) {
        const cacheKey = CacheService.buildKey({
            sourceCode: construct.sourceCode,
            userProfile,
            provider: config.provider,
            llmName: config.llmName,
            stubMode
        });
        const cached = this.cacheService.get(cacheKey);
        if (cached) {
            return cached;
        }

        const documentation = await this.ragService.retrieve(construct.name);
        const { outputStructure } = await this.agent.invoke({
            modelName: config.llmName,
            inputCode: construct.sourceCode,
            llmType: PROVIDER_TO_LLM_TYPE[config.provider],
            maxAttempts: 3,
            userProfile,
            llmAPI: config.apiKey,
            baseUrl: config.baseUrl,
            numCtx: config.numCtx,
            importedConstructs,
            documentationContext: documentation.join('\n\n\n')
        });
        if (!outputStructure) {
            return [];
        }

        const explanations = [outputStructure].flat();
        this.cacheService.set(cacheKey, explanations);
        return explanations;
    }
}

module.exports = { ExplanationService };
