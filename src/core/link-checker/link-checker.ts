import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, posix, resolve, sep } from 'node:path';
import { normalizeText } from '../text-normalization/index.ts';
import { anchorExists, collectHeadingAnchors, collectHtmlAnchorIds, decodeAnchor, inspectAnchorEncoding } from './anchors.ts';
import { extractLinkOccurrences } from './extract.ts';
import { DEFAULT_LINK_POLICY, loadLinkPolicy } from './policy.ts';
import type {
  LinkCheckResult,
  LinkIssue,
  LinkIssueCode,
  LinkPolicy,
  LinkReference,
} from './types.ts';

export interface CheckLinksOptions {
  rootDir: string;
  policy?: LinkPolicy;
  policyPath?: string;
  /** Map of repository-relative file path -> Markdown content. */
  documents?: Map<string, string>;
  /** List of repository-relative file paths (when contents are not supplied). */
  availableFiles?: string[];
}

function issue(code: LinkIssueCode, severity: LinkIssue['severity'], message: string): LinkIssue {
  return { code, severity, message };
}

/** Normalize a confusable/percent-encoded host to lowercase ASCII. */
export function normalizeHost(rawHost: string): { host: string; confusable: boolean } {
  const decoded = (() => {
    try {
      return decodeURIComponent(rawHost);
    } catch {
      return rawHost;
    }
  })();
  const folded = normalizeText(decoded);
  // Strip Unicode dots/slashes that NFKC may leave from fullwidth separators.
  const host = folded.replace(/[\u3002\uff0e\uff0f]/g, (ch) => (ch === '\uff0f' ? '/' : '.'));
  return { host, confusable: host !== rawHost.toLowerCase() };
}

function hostMatches(host: string, patterns: string[]): boolean {
  return patterns.some((pattern) => {
    const clean = pattern.replace(/^\*\./, '').toLowerCase();
    return host === clean || host.endsWith(`.${clean}`);
  });
}

function safeRelativeTarget(target: string): string | null {
  if (target.startsWith('/') || /^[A-Za-z]:/.test(target) || target.includes('\0')) return null;
  const unified = target.replace(/\\/g, '/');
  const segments: string[] = [];
  for (const segment of unified.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') return null;
    segments.push(segment);
  }
  return segments.length > 0 ? segments.join('/') : null;
}

interface ParsedTarget {
  scheme: string | null;
  host: string | null;
  confusableHost: boolean;
  pathname: string;
  anchor: string | null;
  query: string | null;
  normalizedTarget: string | null;
}

/** Parse a link target into scheme, host, path, and fragment; null on malformed URLs. */
export function parseLinkTarget(target: string): ParsedTarget | null {
  const trimmed = target.trim();
  if (trimmed === '') return null;
  const hashIndex = trimmed.indexOf('#');
  const anchor = hashIndex === -1 ? null : trimmed.slice(hashIndex + 1);
  const beforeHash = hashIndex === -1 ? trimmed : trimmed.slice(0, hashIndex);
  const queryIndex = beforeHash.indexOf('?');
  const query = queryIndex === -1 ? null : beforeHash.slice(queryIndex + 1);
  const beforeQuery = queryIndex === -1 ? beforeHash : beforeHash.slice(0, queryIndex);

  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):(.*)$/.exec(beforeQuery);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    const rest = schemeMatch[2];
    if (scheme === 'mailto') {
      return { scheme, host: null, confusableHost: false, pathname: rest, anchor, query, normalizedTarget: null };
    }
    if (!rest.startsWith('//')) {
      return { scheme, host: null, confusableHost: false, pathname: rest, anchor, query, normalizedTarget: null };
    }
    const authorityAndPath = rest.slice(2);
    const slashIndex = authorityAndPath.indexOf('/');
    const rawAuthority = slashIndex === -1 ? authorityAndPath : authorityAndPath.slice(0, slashIndex);
    const pathname = slashIndex === -1 ? '/' : authorityAndPath.slice(slashIndex);
    const userinfoIndex = rawAuthority.lastIndexOf('@');
    const hostPort = userinfoIndex === -1 ? rawAuthority : rawAuthority.slice(userinfoIndex + 1);
    const rawHost = hostPort.startsWith('[') ? hostPort.slice(0, hostPort.indexOf(']') + 1) : hostPort.split(':')[0];
    if (!rawHost) return null;
    const { host, confusable } = normalizeHost(rawHost);
    if (!/^[a-z0-9.-]+$|^\[[0-9a-f:]+\]$/i.test(host) || host.startsWith('.') || host.endsWith('.') || host.includes('..')) return null;
    const normalizedAuthority = hostPort.replace(rawHost, host);
    const normalizedTarget = `${scheme}://${normalizedAuthority}${pathname}${query === null ? '' : `?${query}`}${anchor === null ? '' : `#${anchor}`}`;
    return { scheme, host, confusableHost: confusable, pathname, anchor, query, normalizedTarget };
  }

  // Protocol-relative URL
  if (beforeQuery.startsWith('//')) {
    const rest = beforeQuery.slice(2);
    const slashIndex = rest.indexOf('/');
    const rawAuthority = slashIndex === -1 ? rest : rest.slice(0, slashIndex);
    const pathname = slashIndex === -1 ? '/' : rest.slice(slashIndex);
    const rawHost = rawAuthority.split('@').pop()?.split(':')[0] ?? '';
    const { host, confusable } = normalizeHost(rawHost);
    if (!/^[a-z0-9.-]+$/i.test(host)) return null;
    const normalizedTarget = `//${rawAuthority.replace(rawHost, host)}${pathname}${query === null ? '' : `?${query}`}${anchor === null ? '' : `#${anchor}`}`;
    return { scheme: null, host, confusableHost: confusable, pathname, anchor, query, normalizedTarget };
  }

  // Relative or fragment-only link
  const decodedPath = (() => {
    try {
      return decodeURIComponent(beforeQuery);
    } catch {
      return beforeQuery;
    }
  })();
  return { scheme: null, host: null, confusableHost: false, pathname: decodedPath, anchor, query, normalizedTarget: null };
}

export interface CheckSingleOptions {
  file: string;
  content: string;
  rootDir: string;
  policy: LinkPolicy;
  documents?: Map<string, string>;
  availableFiles: Set<string>;
  headingIndexCache?: Map<string, ReturnType<typeof collectHeadingAnchors>>;
  htmlIdCache?: Map<string, Set<string>>;
}

/** Validate every link in a single Markdown document. */
