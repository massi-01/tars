const { performance } = require('perf_hooks');
const { CacheService } = require('./cacheService');
const { logger } = require('../utils/logger');
const { getProviderCapabilitiesByName } = require('../agent/providerCapabilities');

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
        const providerCapabilities = getProviderCapabilitiesByName(config.provider);
        const cacheKey = CacheService.buildKey({
            sourceCode: construct.sourceCode,
            userProfile,
            provider: config.provider,
            llmName: config.llmName,
            stubMode,
            promptVersion: providerCapabilities.promptVersion
        });
        const cached = this.cacheService.get(cacheKey);
        if (cached) {
            logger.info('agent', `Using cached explanation for ${config.provider}/${config.llmName}.`);
            return cached;
        }

        logger.info('agent', `Retrieving RAG context for ${construct.name || 'selected code'}.`);
        const documentation = await this.ragService.retrieve(construct.name);
        logger.info('agent', `Calling ${config.provider}/${config.llmName} for ${construct.sourceCode.length} source characters.`);
        const startedAt = performance.now();
        let result;
        try {
            result = await this.agent.invoke({
                modelName: config.llmName,
                inputCode: construct.sourceCode,
                llmType: providerCapabilities.llmType,
                maxAttempts: 3,
                userProfile,
                llmAPI: config.apiKey,
                baseUrl: config.baseUrl,
                numCtx: config.numCtx,
                importedConstructs,
                documentationContext: documentation.join('\n\n\n')
            });
        } catch (error) {
            const durationMs = Math.round(performance.now() - startedAt);
            logger.error(
                'agent',
                `Explanation for ${construct.name || 'selected code'} with ${config.provider}/${config.llmName} failed after ${durationMs} ms: ${error.message}`
            );
            throw error;
        }
        const durationMs = Math.round(performance.now() - startedAt);
        logger.info(
            'agent',
            `Explanation for ${construct.name || 'selected code'} with ${config.provider}/${config.llmName} completed in ${durationMs} ms.`
        );
        const { outputStructure } = result;
        if (!outputStructure) {
            logger.warn('agent', 'The agent completed without an output structure.');
            return [];
        }

        const explanations = [outputStructure].flat();
        logger.info('agent', `Model returned ${explanations.length} explanation(s).`);
        this.cacheService.set(cacheKey, explanations);
        return explanations;
    }
}

module.exports = { ExplanationService };
