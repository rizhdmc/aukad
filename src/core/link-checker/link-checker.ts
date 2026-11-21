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

