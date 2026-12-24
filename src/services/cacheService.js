const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { logger } = require('../utils/logger');

/** Cache of the explanations: in memory, persisted to a JSON file. */
class CacheService {
    /** @param {string} storageDir - directory of explanationCache.json (created if missing) */
    constructor(storageDir) {
        this.storageDir = storageDir;
        this.cachePath = path.join(storageDir, 'explanationCache.json');
        this.entries = null; // loaded at the first use
    }

    static buildKey({ sourceCode, userProfile, provider, llmName, stubMode, promptVersion }) {
        const modelScope = stubMode ? 'stub' : `${provider}:${llmName}`;
        const promptScope = promptVersion ? `::${promptVersion}` : '';
        const rawKey = `${modelScope}::${sourceCode}::${userProfile}${promptScope}`;
        return crypto.createHash('sha256').update(rawKey).digest('hex');
    }

    load() {
        if (this.entries) return this.entries;

        this.entries = new Map();
        if (fs.existsSync(this.cachePath)) {
            try {
                this.entries = new Map(Object.entries(JSON.parse(fs.readFileSync(this.cachePath, 'utf-8'))));
            } catch {
                logger.warn('cache', 'Failed to parse cache file. Starting with empty cache.');
            }
        }
        return this.entries;
    }

    get(key) {
        return this.load().get(key);
    }

    clear() {
        this.entries = new Map();
        fs.rmSync(this.cachePath, { force: true });
    }

    set(key, explanations) {
        this.load().set(key, explanations);
        fs.mkdirSync(this.storageDir, { recursive: true });
        fs.writeFileSync(this.cachePath, JSON.stringify(Object.fromEntries(this.entries), null, 2), 'utf-8');
    }
}

module.exports = { CacheService };
