const { LLMType } = require('../agent/agentState');
const { normalizeOutputStructure } = require('../utils/extensionUtils');
const { CacheService } = require('./cacheService');

class ExplanationService {
    /**
     * @param {object} deps
     * @param {object} deps.agentCompiled
     * @param {Function} deps.retrieveFn
     * @param {Function} deps.getCachedFn
     * @param {Function} deps.storeCacheFn
     */
    constructor({ agentCompiled, retrieveFn, getCachedFn, storeCacheFn }) {
        this.agentCompiled = agentCompiled;
        this.retrieveFn = retrieveFn;
        this.getCachedFn = getCachedFn;
        this.storeCacheFn = storeCacheFn;
    }

    async explainConstruct({
        construct,
        config,
        userProfile,
        importedConstructs,
        stubMode
    }) {
        const documentation = await this.retrieveFn(construct.name);
        const contentString = Array.isArray(documentation)
            ? documentation.map(doc => doc[0]?.pageContent || '').join('\n\n\n')
            : '';

        const cacheKey = CacheService.buildKey({
            sourceCode: construct.sourceCode,
            userProfile,
            provider: config.provider,
            llmName: config.llmName,
            stubMode
        });

        const cached = this.getCachedFn(cacheKey);
        if (cached) {
            return normalizeOutputStructure(cached);
        }

        let agentResponse;
        try {
            agentResponse = await this.agentCompiled.invoke({
                modelName: config.llmName,
                inputCode: construct.sourceCode,
                llmType: config.provider === 'openai' ? LLMType.OPENAI : LLMType.OLLAMA,
                maxAttempts: 3,
                userProfile,
                llmAPI: config.apiKey,
                baseUrl: config.baseUrl,
                numCtx: config.numCtx,
                importedConstructs,
                documentationContext: contentString
            });
        } catch (error) {
            console.error('Error during agent invocation:', error);
            return [];
        }

        if (!agentResponse || !agentResponse.outputStructure) {
            return [];
        }

        const outputList = normalizeOutputStructure(agentResponse.outputStructure);
        this.storeCacheFn(cacheKey, outputList);
        return outputList;
    }
}

module.exports = { ExplanationService };