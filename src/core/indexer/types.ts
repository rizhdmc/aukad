import type { CacheStats, IncrementalPlan } from '../cache/index.ts';

export interface IndexerConfig {
  version: number;
  cacheVersion: number;
  indexOutput: string;
  sitemapOutput: string;
  cachePath: string;
  baseUrl: string;
  urlPrefix: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority: number;
  sortLocale: string;
  atomicWrite: boolean;
}

/** A validated document record eligible for the search index. */
