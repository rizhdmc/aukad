import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ConfigError } from '../errors/index.ts';
import type { IndexerConfig } from './types.ts';

export const DEFAULT_INDEXER_CONFIG_PATH = 'config/indexer.json';

export const DEFAULT_INDEXER_CONFIG: IndexerConfig = {
  version: 1,
  cacheVersion: 1,
  indexOutput: 'dist/search-index.json',
  sitemapOutput: 'dist/sitemap.xml',
  cachePath: 'dist/.index-cache.json',
  baseUrl: 'https://aukad.local',
  urlPrefix: '/docs',
  changefreq: 'monthly',
  priority: 0.6,
  sortLocale: 'zh-Hans-CN',
  atomicWrite: true,
};

const CHANGEFREQ_VALUES = new Set(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Validate an indexer config object, rejecting unsafe URLs and out-of-range values. */
export function validateIndexerConfig(raw: unknown, file: string = DEFAULT_INDEXER_CONFIG_PATH): IndexerConfig {
  if (!isRecord(raw)) {
    throw new ConfigError(`Indexer config "${file}" must be a JSON object`, { code: 'config_invalid', file });
  }
  const cfg: IndexerConfig = { ...DEFAULT_INDEXER_CONFIG };
  if (raw.version !== undefined) {
    if (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1) {
      throw new ConfigError('Indexer config "version" must be a positive integer', { code: 'config_invalid', file });
    }
    cfg.version = raw.version;
  }
  if (raw.cacheVersion !== undefined) {
    if (typeof raw.cacheVersion !== 'number' || !Number.isInteger(raw.cacheVersion) || raw.cacheVersion < 1) {
      throw new ConfigError('Indexer config "cacheVersion" must be a positive integer', { code: 'config_invalid', file });
    }
    cfg.cacheVersion = raw.cacheVersion;
  }
  for (const key of ['indexOutput', 'sitemapOutput', 'cachePath'] as const) {
    if (raw[key] !== undefined) {
      if (typeof raw[key] !== 'string' || (raw[key] as string).trim() === '') {
        throw new ConfigError(`Indexer config "${key}" must be a non-empty string`, { code: 'config_invalid', file });
      }
      cfg[key] = raw[key] as string;
    }
  }
  if (raw.baseUrl !== undefined) {
    if (typeof raw.baseUrl !== 'string') {
      throw new ConfigError('Indexer config "baseUrl" must be a string', { code: 'config_invalid', file });
    }
    let parsed: URL;
    try {
      parsed = new URL(raw.baseUrl);
    } catch {
      throw new ConfigError('Indexer config "baseUrl" must be an absolute URL', { code: 'config_invalid', file });
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new ConfigError('Indexer config "baseUrl" must use http or https', { code: 'config_invalid', file });
    }
    cfg.baseUrl = raw.baseUrl.replace(/\/+$/, '');
  }
  if (raw.urlPrefix !== undefined) {
    if (typeof raw.urlPrefix !== 'string' || !raw.urlPrefix.startsWith('/') || raw.urlPrefix.includes('..') || raw.urlPrefix.includes('?') || raw.urlPrefix.includes('#')) {
      throw new ConfigError('Indexer config "urlPrefix" must start with "/" and contain no traversal/query chars', {
        code: 'config_invalid',
        file,
      });
    }
    cfg.urlPrefix = raw.urlPrefix.replace(/\/+$/, '');
  }
  if (raw.changefreq !== undefined) {
    if (typeof raw.changefreq !== 'string' || !CHANGEFREQ_VALUES.has(raw.changefreq)) {
      throw new ConfigError('Indexer config "changefreq" is not a valid Sitemap value', { code: 'config_invalid', file });
    }
    cfg.changefreq = raw.changefreq as IndexerConfig['changefreq'];
  }
  if (raw.priority !== undefined) {
    if (typeof raw.priority !== 'number' || !Number.isFinite(raw.priority) || raw.priority < 0 || raw.priority > 1) {
      throw new ConfigError('Indexer config "priority" must be a number between 0 and 1', { code: 'config_invalid', file });
    }
    cfg.priority = raw.priority;
  }
  if (raw.sortLocale !== undefined) {
    if (typeof raw.sortLocale !== 'string' || raw.sortLocale.trim() === '') {
      throw new ConfigError('Indexer config "sortLocale" must be a non-empty BCP-47 tag', { code: 'config_invalid', file });
    }
    cfg.sortLocale = raw.sortLocale;
  }
  if (raw.atomicWrite !== undefined) {
    if (typeof raw.atomicWrite !== 'boolean') {
      throw new ConfigError('Indexer config "atomicWrite" must be a boolean', { code: 'config_invalid', file });
    }
    cfg.atomicWrite = raw.atomicWrite;
  }
  return cfg;
}

export function loadIndexerConfig(path: string = DEFAULT_INDEXER_CONFIG_PATH): IndexerConfig {
  const target = resolve(path);
  if (!existsSync(target)) return { ...DEFAULT_INDEXER_CONFIG };
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(target, 'utf8'));
  } catch (error) {
    throw new ConfigError(`Unable to read indexer config "${path}": ${(error as Error).message}`, {
      code: 'config_read',
      file: path,
      cause: error,
    });
  }
  return validateIndexerConfig(raw, path);
}
