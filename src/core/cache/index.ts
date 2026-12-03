export {
  DEFAULT_CACHE_VERSION,
  cacheStats,
  computeInputsHash,
  loadCache,
  planIncrementalBuild,
  saveCache,
  serializeCache,
  updateCache,
  validateCache,
} from './cache.ts';
export { combineHashes, hashBytes, hashFile, hashString, isSha256Hex } from './hash.ts';
export type {
  BuildCache,
  CacheEntry,
  CacheInvalidationReason,
  CacheStats,
  CacheValidation,
  IncrementalPlan,
} from './types.ts';
