const PROFILE_KEY = 'userMind';

const LEGACY_KEY_MAP = {
    'What is your programming experience level?': 'experience',
    'Which languages do you mainly use?': 'languages',
    'What type of explanations do you prefer?': 'explanationStyle',
    'What is your main goal when asking for an explanation?': 'goal',
    'What tone of voice do you prefer?': 'tone'
};

class ProfileService {
    constructor(context) {
        this.context = context;
    }

    _migrate(raw) {
        if (!raw || typeof raw !== 'object') {
            return null;
        }
        const migrated = {
            schemaVersion: 1,
            experience: null,
            languages: [],
            explanationStyle: null,
            goal: null,
            purpose: null,
            role: null,
            tone: null
        };
        for (const [key, value] of Object.entries(raw)) {
            if (key === 'schemaVersion') continue;
            const mappedKey = LEGACY_KEY_MAP[key] || key;
            migrated[mappedKey] = value;
        }
        if (typeof migrated.languages === 'string') {
            migrated.languages = migrated.languages
                .split(',')
                .map(s => s.trim())
                .filter(Boolean);
        } else if (!Array.isArray(migrated.languages)) {
            migrated.languages = [];
        }
        return migrated;
    }

    hasProfile() {
        const raw = this.context.globalState.get(PROFILE_KEY);
        return raw !== undefined && raw !== null && typeof raw === 'object';
    }

    getProfile() {
        const raw = this.context.globalState.get(PROFILE_KEY);
        if (!raw || typeof raw !== 'object') {
            return null;
        }
        return this._migrate(raw);
    }

    getFormattedProfile() {
        const profile = this.getProfile();
        if (!profile) return '';

        const fields = [
            ['experience', 'Programming experience'],
            ['role', 'Role'],
            ['purpose', 'Purpose'],
            ['languages', 'Main language'],
            ['explanationStyle', 'Preferred explanation style'],
            ['goal', 'Goal'],
            ['tone', 'Preferred tone']
        ];

        return fields
            .map(([key, label]) => {
                const val = profile[key];
                const formatted = Array.isArray(val)
                    ? (val.length > 0 ? val.join(', ') : 'N/A')
                    : (val || 'N/A');
                return `- ${label}: ${formatted}`;
            })
            .join('\n');
    }

    async saveProfile(payload = {}) {
        const normalized = this._migrate(payload);
        await this.context.globalState.update(PROFILE_KEY, normalized);
        return normalized;
    }

    async resetProfile() {
        await this.context.globalState.update(PROFILE_KEY, undefined);
    }
}

module.exports = { ProfileService, PROFILE_KEY };