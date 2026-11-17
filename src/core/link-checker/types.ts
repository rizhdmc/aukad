export type LinkKind = 'markdown' | 'image' | 'autolink' | 'bare_url' | 'reference_definition';

export type LinkIssueCode =
  | 'unsafe_scheme'
  | 'malformed_url'
  | 'empty_url'
  | 'confusable_host'
  | 'blocked_host'
  | 'disallowed_host'
  | 'unencoded_anchor'
  | 'invalid_anchor_encoding'
  | 'anchor_too_long'
  | 'missing_anchor_target'
  | 'unsafe_relative_path'
  | 'missing_relative_target'
  | 'disallowed_relative_extension'
  | 'unverifiable_external_host';

export type IssueSeverity = 'error' | 'warning';

export interface LinkIssue {
  code: LinkIssueCode;
  severity: IssueSeverity;
  message: string;
}

export interface LinkReference {
  file: string;
  line: number;
  column: number;
  kind: LinkKind;
  raw: string;
  target: string;
  normalizedTarget: string | null;
  external: boolean;
  host: string | null;
  anchor: string | null;
  resolvedPath: string | null;
  issues: LinkIssue[];
}

export interface LinkPolicy {
  version: number;
  reportPath: string;
  allowedSchemes: string[];
  externalHostMode: 'allowlist' | 'blocklist';
  allowedExternalHosts: string[];
  blockedExternalHosts: string[];
  flagConfusableHosts: boolean;
  requireEncodedAnchors: boolean;
  checkAnchorExistence: boolean;
  maxAnchorLength: number;
  allowedRelativeExtensions: string[];
  nearDuplicateThreshold: number;
  containmentDuplicateThreshold: number;
  shingleSize: number;
  minShinglesForNearDuplicate: number;
  maxDuplicatePairs: number;
  strict: boolean;
}

export interface LinkCheckSummary {
  filesScanned: number;
  totalLinks: number;
  internalLinks: number;
  externalLinks: number;
  brokenLinks: number;
  warningCount: number;
  byCode: Record<string, number>;
}

export interface LinkCheckResult {
  references: LinkReference[];
  issues: Array<LinkIssue & { file: string; line: number; target: string }>;
  summary: LinkCheckSummary;
}
