const CONFIG_KEY = 'tarsConfiguration';
const DEFAULT_BASE_URL = 'http://localhost:11434';
const DEFAULT_NUM_CTX = 4096;

class ConfigService {
    constructor(context) {
        this.context = context;
    }

    _extractPayload(payload = {}) {
        if (Array.isArray(payload.answers)) {
            const byQuestion = {};
            for (const item of payload.answers) {
                if (item && item.question) {
                    byQuestion[item.question] = item.answer ?? null;
                }
            }
            return {
                provider: byQuestion['Provider'] || byQuestion['LLM Type'] || payload.provider || payload.llmType || 'openai',
                llmType: byQuestion['LLM Type'] || byQuestion['Provider'] || payload.llmType || payload.provider,
                llmName: byQuestion['LLM'] ?? payload.llmName ?? null,
                baseUrl: byQuestion['Base URL'] || payload.baseUrl || DEFAULT_BASE_URL,
                numCtx: byQuestion['Context Window'] ?? payload.numCtx ?? DEFAULT_NUM_CTX,
                apiKey: byQuestion['OpenAI API Key'] ?? payload.apiKey ?? null
            };
        }
        return payload;
    }

    getConfig() {
        const raw = this.context.globalState.get(CONFIG_KEY);
        if (!raw || typeof raw !== 'object' || Object.keys(raw).length === 0) {
            return null;
        }
        const provider = raw.provider || raw.llmType || 'openai';
        return {
            schemaVersion: raw.schemaVersion || 1,
            provider,
            llmType: raw.llmType || provider,
            llmName: raw.llmName ?? null,
            baseUrl: raw.baseUrl || DEFAULT_BASE_URL,
            numCtx: Number.isFinite(Number(raw.numCtx)) ? Number(raw.numCtx) : DEFAULT_NUM_CTX,
            apiKey: raw.apiKey ?? null
        };
    }

    hasConfig() {
        return this.getConfig() !== null;
    }

    async saveConfig(payload = {}) {
        const data = this._extractPayload(payload);
        const provider = data.provider || data.llmType || 'openai';
        const normalized = {
            schemaVersion: 1,
            provider,
            llmType: data.llmType || provider,
            llmName: data.llmName ?? null,
            baseUrl: data.baseUrl || DEFAULT_BASE_URL,
            numCtx: Number.isFinite(Number(data.numCtx)) ? Number(data.numCtx) : DEFAULT_NUM_CTX,
            apiKey: data.apiKey ?? null
        };
        await this.context.globalState.update(CONFIG_KEY, normalized);
        return normalized;
    }

    async clearConfig() {
        await this.context.globalState.update(CONFIG_KEY, undefined);
    }
}

module.exports = { ConfigService, CONFIG_KEY, DEFAULT_BASE_URL, DEFAULT_NUM_CTX };