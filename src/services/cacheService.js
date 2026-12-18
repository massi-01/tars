const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class CacheService {
    /**
     * @param {string} [storageDir] Directory in cui salvare explanationCache.json
     */
    constructor(storageDir) {
        this.storageDir = storageDir || __dirname;
        this.cachePath = path.join(this.storageDir, 'explanationCache.json');
        this.cache = new Map();
        this.loadFromDisk();
    }

    static buildKey({ sourceCode, userProfile, provider, llmName, stubMode }) {
        const modelScope = stubMode ? 'stub' : `${provider || 'unknown'}:${llmName || 'unknown'}`;
        return `${modelScope}::${sourceCode}::${userProfile || ''}`;
    }

    static hashKey(rawKey) {
        return crypto.createHash('sha256').update(rawKey).digest('hex');
    }

    loadFromDisk() {
        this.cache.clear();
        if (fs.existsSync(this.cachePath)) {
            try {
                const raw = JSON.parse(fs.readFileSync(this.cachePath, 'utf-8'));
                for (const key of Object.keys(raw)) {
                    this.cache.set(key, raw[key]);
                }
                console.log('[Cache] Loaded from disk.');
            } catch {
                console.warn('[Cache] Failed to parse cache file. Starting with empty cache.');
            }
        }
    }

    saveToDisk() {
        if (!fs.existsSync(this.storageDir) && typeof fs.mkdirSync === 'function') {
            fs.mkdirSync(this.storageDir, { recursive: true });
        }
        const obj = Object.fromEntries(this.cache);
        fs.writeFileSync(this.cachePath, JSON.stringify(obj, null, 2), 'utf-8');
        console.log('[Cache] Saved to disk.');
    }

    get(rawKey) {
        const key = CacheService.hashKey(rawKey);
        const element = this.cache.get(key);
        if (element) {
            console.log(`Reading from cache: ${JSON.stringify(element, null, 2)}`);
        }
        return element;
    }

    set(rawKey, elementList) {
        console.log('Saving in cache...');
        const key = CacheService.hashKey(rawKey);
        this.cache.set(key, elementList);
        this.saveToDisk();
    }
}

module.exports = { CacheService };