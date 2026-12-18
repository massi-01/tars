const vscode = require('vscode');

const STORAGE_KEYS = {
    CONFIG: 'tarsConfiguration',
    PROFILE: 'userMind'
};

const DEFAULT_OLLAMA_URL = 'http://localhost:11434';
const DEFAULT_NUM_CTX = 4096;

const LEGACY_TOM_KEY_MAP = {
    'What is your programming experience level?': 'experience',
    'What is your current role?': 'role',
    'Why are you using this extension?': 'purpose',
    'How do you prefer to receive explanations?': 'explanationStyle',
    'Which languages do you mainly use?': 'languages',
    'What is your main goal with this extension?': 'goal',
    'What tone do you prefer from the assistant?': 'tone'
};

/**
 * Returns true when TARS must run with stubbed LLM and embedding models
 * (setting `tars.stubMode`). Stub mode lets the whole pipeline (configuration,
 * Theory of Mind profile, RAG, agent, cache, decorations) be exercised without
 * an OpenAI API key or a running Ollama instance.
 * @returns {boolean}
 */
function isStubMode() {
    return vscode.workspace.getConfiguration('tars').get('stubMode', false) === true;
}

/**
 * Normalizza e migra la configurazione LLM (D1) al nuovo schema condiviso.
 * Supporta sia il formato legacy { llmName, llmType, apiKey } sia il nuovo formato.
 * @param {any} raw
 * @returns {object|null}
 */
function normalizeConfig(raw) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }

    const provider = raw.provider
        || (raw.llmType === 'ollama' ? 'ollama' : 'openai');

    return {
        schemaVersion: 1,
        provider,
        llmType: provider, // retrocompatibilità con eventuali letture legacy
        llmName: raw.llmName ?? null,
        baseUrl: raw.baseUrl || DEFAULT_OLLAMA_URL,
        numCtx: typeof raw.numCtx === 'number' ? raw.numCtx : DEFAULT_NUM_CTX,
        apiKey: raw.apiKey ?? null
    };
}

/**
 * Normalizza e migra il profilo Theory of Mind (D2) al nuovo schema a chiavi stabili.
 * @param {any} raw
 * @returns {object|null}
 */
function normalizeUserMind(raw) {
    if (!raw || typeof raw !== 'object' || Object.keys(raw).length === 0) {
        return null;
    }

    if (raw.schemaVersion === 1) {
        const languages = Array.isArray(raw.languages)
            ? raw.languages
            : (typeof raw.languages === 'string' && raw.languages ? [raw.languages] : []);

        return {
            schemaVersion: 1,
            experience: raw.experience || null,
            role: raw.role || null,
            purpose: raw.purpose || null,
            explanationStyle: raw.explanationStyle || null,
            languages,
            goal: raw.goal || null,
            tone: raw.tone || null
        };
    }

    // Migrazione da chiavi testuali legacy
    const migrated = {
        schemaVersion: 1,
        experience: null,
        role: null,
        purpose: null,
        explanationStyle: null,
        languages: [],
        goal: null,
        tone: null
    };

    let matched = false;
    for (const [legacyKey, stableKey] of Object.entries(LEGACY_TOM_KEY_MAP)) {
        if (raw[legacyKey] !== undefined && raw[legacyKey] !== null && raw[legacyKey] !== '') {
            matched = true;
            if (stableKey === 'languages') {
                migrated.languages = Array.isArray(raw[legacyKey])
                    ? raw[legacyKey]
                    : [raw[legacyKey]];
            } else {
                migrated[stableKey] = raw[legacyKey];
            }
        }
    }

    return matched ? migrated : null;
}

/**
 * Costruisce la rappresentazione testuale del profilo utente per il prompt dell'LLM e per la UI.
 * @param {object|null} rawUserMind
 * @returns {string}
 */
function formatUserProfile(rawUserMind) {
    const profile = normalizeUserMind(rawUserMind);
    if (!profile) {
        return 'No user profile configured.';
    }

    const languagesText = profile.languages.length > 0
        ? profile.languages.join(', ')
        : 'N/A';

    return [
        `- Programming experience: ${profile.experience || 'N/A'}`,
        `- Role: ${profile.role || 'N/A'}`,
        `- Using extension for: ${profile.purpose || 'N/A'}`,
        `- Preferred explanation style: ${profile.explanationStyle || 'N/A'}`,
        `- Main language: ${languagesText}`,
        `- Main goal: ${profile.goal || 'N/A'}`,
        `- Preferred tone: ${profile.tone || 'N/A'}`
    ].join('\n');
}

module.exports = {
    STORAGE_KEYS,
    DEFAULT_OLLAMA_URL,
    DEFAULT_NUM_CTX,
    LEGACY_TOM_KEY_MAP,
    isStubMode,
    normalizeConfig,
    normalizeUserMind,
    formatUserProfile
};