/** Per-file cached fingerprint used to detect incremental changes. */
export interface CacheEntry {
  /** SHA-256 hex digest of the source file bytes. */
  hash: string;
  /** SHA-256 hex digest of the generated search index entry. */
  outputHash: string;
  /** Byte size of the source file, used as a cheap sanity check. */
  size: number;
}

/** Persistent incremental build cache. */
export interface BuildCache {
  version: number;
  algorithm: 'sha256';
  /** Digest of all options that influence generated output. */
  inputsHash: string;
  /** Timestamp of the last full output generation, reused on no-op builds. */
  generatedAt?: string;
  entries: Record<string, CacheEntry>;
}

export type CacheInvalidationReason =
  | 'cache_missing'
  | 'cache_unreadable'
  | 'cache_corrupt'
  | 'cache_version_mismatch'
  | 'inputs_changed'
  | 'forced';

/** Result of validating a loaded cache object. */
export interface CacheValidation {
  cache: BuildCache | null;
  reason: CacheInvalidationReason | null;
  message?: string;
}

/** Set of source file changes relative to a valid cache. */
export interface IncrementalPlan {
  unchanged: string[];
  added: string[];
  changed: string[];
  removed: string[];
  invalidationReason: CacheInvalidationReason | null;
  fullRebuild: boolean;
  needsRebuild: boolean;
}

export interface CacheStats {
  cached: number;
  unchanged: number;
  added: number;
  changed: number;
  removed: number;
  fullRebuild: boolean;
  invalidationReason: CacheInvalidationReason | null;
}
