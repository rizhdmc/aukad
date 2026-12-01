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

