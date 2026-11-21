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
export function checkDocumentLinks(options: CheckSingleOptions): LinkReference[] {
  const { file, content, rootDir, policy, documents, availableFiles } = options;
  const occurrences = extractLinkOccurrences(content);
  const references: LinkReference[] = [];
  const allowedSchemes = new Set(policy.allowedSchemes.map((s) => s.toLowerCase()));
  const allowedExts = new Set(policy.allowedRelativeExtensions.map((e) => e.toLowerCase()));

  for (const occurrence of occurrences) {
    const issues: LinkIssue[] = [];
    const parsed = parseLinkTarget(occurrence.target);
    if (parsed === null || occurrence.target === '') {
      issues.push(issue(occurrence.target === '' ? 'empty_url' : 'malformed_url', 'error', `Malformed or empty link target "${occurrence.target}"`));
    }

    let external = false;
    let host: string | null = null;
    let anchor: string | null = null;
    let resolvedPath: string | null = null;
    let normalizedTarget: string | null = null;

    if (parsed !== null) {
      normalizedTarget = parsed.normalizedTarget;
      host = parsed.host;
      anchor = parsed.anchor;
      external = parsed.scheme !== null || (parsed.host !== null && occurrence.target.startsWith('//'));

      if (parsed.scheme !== null && !allowedSchemes.has(parsed.scheme)) {
        issues.push(issue('unsafe_scheme', 'error', `Disallowed URL scheme "${parsed.scheme}"`));
      }
      if (parsed.confusableHost && policy.flagConfusableHosts && host !== null) {
        issues.push(issue('confusable_host', 'error', `Host "${host}" uses confusable Unicode characters`));
      }
      if (host !== null) {
        if (policy.externalHostMode === 'allowlist') {
          if (!hostMatches(host, policy.allowedExternalHosts)) {
            issues.push(issue('disallowed_host', 'error', `Host "${host}" is not in the external host allowlist`));
          }
        } else if (hostMatches(host, policy.blockedExternalHosts)) {
          issues.push(issue('blocked_host', 'error', `Host "${host}" is blocked by policy`));
        } else {
          issues.push(issue('unverifiable_external_host', 'warning', `External host "${host}" cannot be verified offline`));
        }
      }

      if (anchor !== null) {
        if (anchor.length > policy.maxAnchorLength) {
          issues.push(issue('anchor_too_long', 'error', `Anchor exceeds ${policy.maxAnchorLength} characters`));
        }
        const encoding = inspectAnchorEncoding(anchor);
        if (encoding.malformed) {
          issues.push(issue('invalid_anchor_encoding', 'error', `Anchor contains malformed percent-encoding or non-ASCII characters`));
        } else if (policy.requireEncodedAnchors && !encoding.encoded && /[^\x20-\x7e]|[\s]/.test(anchor)) {
          issues.push(issue('unencoded_anchor', 'error', `Anchor "${anchor}" must be percent-encoded`));
        }
        if (policy.checkAnchorExistence) {
          let index = options.headingIndexCache?.get(file);
          if (!index) {
            index = collectHeadingAnchors(content);
            options.headingIndexCache?.set(file, index);
          }
          let htmlIds = options.htmlIdCache?.get(file);
          if (!htmlIds) {
            htmlIds = collectHtmlAnchorIds(content);
            options.htmlIdCache?.set(file, htmlIds);
          }
          const decoded = decodeAnchor(anchor) ?? anchor;
          if (!anchorExists(anchor, index) && !htmlIds.has(decoded.toLowerCase())) {
            issues.push(issue('missing_anchor_target', 'error', `Anchor "#${decoded}" has no matching heading in "${file}"`));
          }
        }
      }

      if (!external && parsed.pathname !== '' && !parsed.pathname.startsWith('#')) {
        const relative = safeRelativeTarget(parsed.pathname);
        if (relative === null) {
          issues.push(issue('unsafe_relative_path', 'error', `Relative path "${parsed.pathname}" escapes the content root`));
        } else {
          const ext = extname(relative).toLowerCase();
          if (ext && !allowedExts.has(ext)) {
            issues.push(issue('disallowed_relative_extension', 'error', `Relative link extension "${ext}" is not allowed`));
          }
          const fromDir = posix.dirname(file.replace(/\\/g, '/'));
          const joined = posix.normalize(fromDir === '.' ? relative : posix.join(fromDir, relative));
          resolvedPath = joined.replace(/\\/g, '/');
          const candidate = documents?.has(joined) || availableFiles.has(joined)
            ? joined
            : (documents?.has(relative) || availableFiles.has(relative) ? relative : null);
          if (candidate === null) {
            issues.push(issue('missing_relative_target', 'error', `Relative target "${relative}" does not exist`));
          }
        }
      }
    }

    references.push({
      file,
      line: occurrence.line,
      column: occurrence.column,
      kind: occurrence.kind,
      raw: occurrence.raw,
      target: occurrence.target,
      normalizedTarget,
      external,
      host,
      anchor,
      resolvedPath,
      issues,
    });
  }
  return references;
}

/** Check links across a set of Markdown documents and build a structured summary. */
export function checkLinks(options: CheckLinksOptions): LinkCheckResult {
  const policy = options.policy ?? loadLinkPolicy(options.policyPath);
  const rootDir = resolve(options.rootDir);
  const documents = new Map<string, string>();
  if (options.documents) {
    for (const [key, value] of options.documents) documents.set(key.replace(/\\/g, '/'), value);
  }
  const availableFiles = new Set<string>(options.availableFiles ?? []);
  for (const key of documents.keys()) availableFiles.add(key);

  const headingIndexCache = new Map<string, ReturnType<typeof collectHeadingAnchors>>();
  const htmlIdCache = new Map<string, Set<string>>();
  const references: LinkReference[] = [];
  const byCode: Record<string, number> = {};
  const issues: LinkCheckResult['issues'] = [];

  for (const [file, content] of documents) {
    const found = checkDocumentLinks({
      file,
      content,
      rootDir,
      policy,
      documents,
      availableFiles,
      headingIndexCache,
      htmlIdCache,
    });
    references.push(...found);
    for (const ref of found) {
      for (const item of ref.issues) {
        byCode[item.code] = (byCode[item.code] ?? 0) + 1;
        issues.push({ ...item, file: ref.file, line: ref.line, target: ref.target });
      }
    }
  }

  const errors = issues.filter((item) => item.severity === 'error').length;
  return {
    references,
    issues,
    summary: {
      filesScanned: documents.size,
      totalLinks: references.length,
      internalLinks: references.filter((ref) => !ref.external).length,
      externalLinks: references.filter((ref) => ref.external).length,
      brokenLinks: errors,
      warningCount: issues.length - errors,
      byCode,
    },
  };
}

/** Load Markdown documents from disk under rootDir for link checking. */
export function loadDocumentsForLinkCheck(rootDir: string, files: string[]): Map<string, string> {
  const base = resolve(rootDir);
  const documents = new Map<string, string>();
  for (const file of files) {
    const normalized = file.replace(/\\/g, '/');
    const abs = resolve(base, normalized);
    if (!abs.startsWith(base + sep) && abs !== base) continue;
    if (!existsSync(abs) || !statSync(abs).isFile()) continue;
    documents.set(normalized, readFileSync(abs, 'utf8'));
  }
  return documents;
}
