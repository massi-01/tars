const { STORAGE_KEYS, SCHEMA_VERSION, DEFAULT_OLLAMA_URL, DEFAULT_NUM_CTX } = require('../config/constants');

/**
 * Converts a configuration, also in the legacy format { llmName, llmType, apiKey },
 * to the shared schema (contract B).
 * @param {any} raw
 * @returns {object|null} null when nothing has been configured
 */
function normalizeConfig(raw) {
    if (!raw || typeof raw !== 'object' || Object.keys(raw).length === 0) {
        return null;
    }
    const legacyProvider = {
        OpenAIModel: 'openai',
        OllamaModel: 'ollama',
        api: 'openai'
    };
    const provider = raw.provider || legacyProvider[raw.llmType] || raw.llmType || 'openai';
    return {
        schemaVersion: SCHEMA_VERSION,
        provider,
        llmName: raw.llmName ?? null,
        baseUrl: raw.baseUrl || DEFAULT_OLLAMA_URL,
        numCtx: Number(raw.numCtx) > 0 ? Number(raw.numCtx) : DEFAULT_NUM_CTX,
        apiKey: raw.apiKey ?? null
    };
}

/** Single access point to the LLM configuration (D1). */
class ConfigService {
    /** @param {{ get: Function, update: Function }} storage - e.g. `context.globalState` */
    constructor(storage) {
        this.storage = storage;
    }

    getConfig() {
        return normalizeConfig(this.storage.get(STORAGE_KEYS.CONFIG));
    }

    async saveConfig(config) {
        const normalized = normalizeConfig(config);
        await this.storage.update(STORAGE_KEYS.CONFIG, normalized);
        return normalized;
    }

    async clearConfig() {
        await this.storage.update(STORAGE_KEYS.CONFIG, undefined);
    }
}

module.exports = { ConfigService };
