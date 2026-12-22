const { STORAGE_KEYS, SCHEMA_VERSION } = require('../config/constants');

/**
 * Up to v0.0.2 the answers were stored under the full text of the questions.
 * These strings identify data already saved by users: never change them,
 * even if the questions of the quiz are reworded.
 */
const LEGACY_KEYS = {
    'What is your programming experience level?': 'experience',
    'What is your current role?': 'role',
    'Why are you using this extension?': 'purpose',
    'How do you prefer to receive explanations?': 'explanationStyle',
    'Which languages do you mainly use?': 'languages',
    'What is your main goal with this extension?': 'goal',
    'What tone do you prefer from the assistant?': 'tone'
};

const FIELDS = Object.values(LEGACY_KEYS);

/** Labels read by the LLM (and by the stub model). */
const PROMPT_LABELS = {
    experience: 'experience',
    role: 'role',
    purpose: 'purpose',
    explanationStyle: 'explanation style',
    languages: 'languages',
    goal: 'goal',
    tone: 'tone'
};

/** Labels shown to the user. */
const DISPLAY_LABELS = {
    experience: 'Programming experience',
    role: 'Role',
    purpose: 'Using extension for',
    explanationStyle: 'Preferred explanation style',
    languages: 'Main language',
    goal: 'Main goal',
    tone: 'Preferred tone'
};

/**
 * Converts a profile, also in the legacy format, to the shared schema (contract A).
 * @param {any} raw
 * @returns {object|null} null when the profile has never been filled in
 */
function normalizeProfile(raw) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }

    const answers = {};
    for (const [key, value] of Object.entries(raw)) {
        const field = LEGACY_KEYS[key] || key;
        if (FIELDS.includes(field)) answers[field] = value;
    }
    if (Object.keys(answers).length === 0) {
        return null;
    }

    const profile = { schemaVersion: SCHEMA_VERSION };
    for (const field of FIELDS) {
        profile[field] = answers[field] || null;
    }
    profile.languages = [answers.languages ?? []].flat().filter(Boolean);
    return profile;
}

function formatProfile(profile, labels) {
    return FIELDS
        .map(field => `- ${labels[field]}: ${[profile?.[field] ?? []].flat().join(', ') || 'N/A'}`)
        .join('\n');
}

/** Text of the profile to be included in the LLM prompt. */
function formatProfileForPrompt(profile) {
    return `User profile:\n${formatProfile(profile, PROMPT_LABELS)}`;
}

/** Text of the profile to be shown to the user. */
function formatProfileForDisplay(profile) {
    return formatProfile(profile, DISPLAY_LABELS);
}

/** Single access point to the Theory of Mind profile (D2). */
class ProfileService {
    /** @param {{ get: Function, update: Function }} storage - e.g. `context.globalState` */
    constructor(storage) {
        this.storage = storage;
    }

    getProfile() {
        return normalizeProfile(this.storage.get(STORAGE_KEYS.PROFILE));
    }

    async saveProfile(answers) {
        // A quiz saved without answers is a valid (empty) profile, unlike a missing one
        const profile = normalizeProfile({ experience: null, ...answers });
        await this.storage.update(STORAGE_KEYS.PROFILE, profile);
        return profile;
    }

    async resetProfile() {
        await this.storage.update(STORAGE_KEYS.PROFILE, undefined);
    }
}

module.exports = { ProfileService, formatProfileForPrompt, formatProfileForDisplay };
