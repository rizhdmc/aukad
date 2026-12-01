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
export interface IndexableDocument {
  file: string;
  title: string;
  year: number | null;
  column: string;
  topic: string;
  source: string;
  /** Optional document-level summary extracted from the body. */
  excerpt?: string;
  /** Canonical URL path including urlPrefix, e.g. /docs/2026/....html */
  url: string;
}

export interface SearchIndexEntry {
  id: string;
  title: string;
  year: number | null;
  column: string;
  topic: string;
  source: string;
  file: string;
  url: string;
  excerpt: string;
  /** Lowercase normalized search tokens for simple client-side matching. */
  keywords: string[];
}

export interface SearchIndexStats {
  total: number;
  byYear: Record<string, number>;
  byColumn: Record<string, number>;
  bySource: Record<string, number>;
}

export interface SearchIndex {
  version: number;
  generatedAt: string;
  baseUrl: string;
  sortLocale: string;
  entries: SearchIndexEntry[];
  stats: SearchIndexStats;
}

export interface SitemapUrl {
  loc: string;
  lastmod: string;
  changefreq: IndexerConfig['changefreq'];
  priority: number;
}

export interface Sitemap {
  urls: SitemapUrl[];
}

export interface IndexBuildOptions {
  config?: IndexerConfig;
  configPath?: string;
  rootDir?: string;
  generatedAt?: string;
  force?: boolean;
  cachePath?: string;
  indexOutput?: string;
  sitemapOutput?: string;
  dryRun?: boolean;
  /** Restrict documents to a validated subset (used by incremental rebuilds). */
  documents?: IndexableDocument[];
}

export interface IndexBuildResult {
  index: SearchIndex;
  sitemap: Sitemap;
  indexJson: string;
  sitemapXml: string;
  plan: IncrementalPlan;
  cacheStats: CacheStats;
  outputHash: string;
  written: boolean;
  files: {
    index?: string;
    sitemap?: string;
    cache?: string;
  };
}
