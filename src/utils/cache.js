const { CacheService } = require('../services/cacheService');

const defaultCacheService = new CacheService(__dirname);

function getCachedExplanation(rawKey) {
    return defaultCacheService.get(rawKey);
}

function storeExplanation(rawKey, elementList) {
    defaultCacheService.set(rawKey, elementList);
}

module.exports = {
    CacheService,
    getCachedExplanation,
    storeExplanation
};