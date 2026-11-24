import { existsSync, readFileSync } from 'node:fs';
import { ConfigError } from '../errors/index.ts';
import type { LinkPolicy } from './types.ts';

export const DEFAULT_LINK_POLICY_PATH = 'config/link-policy.json';

export const DEFAULT_LINK_POLICY: LinkPolicy = {
  version: 1,
  reportPath: 'reports/quality-report.json',
  allowedSchemes: ['http', 'https', 'mailto'],
  externalHostMode: 'blocklist',
  allowedExternalHosts: [],
  blockedExternalHosts: [],
  flagConfusableHosts: true,
  requireEncodedAnchors: true,
  checkAnchorExistence: true,
  maxAnchorLength: 256,
  allowedRelativeExtensions: ['.md', '.json', '.txt', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.pdf'],
  nearDuplicateThreshold: 0.85,
  containmentDuplicateThreshold: 0.94,
  shingleSize: 3,
  minShinglesForNearDuplicate: 8,
  maxDuplicatePairs: 2000,
  strict: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function stringArray(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) return fallback;
  return value.map((item) => item.trim().toLowerCase()).filter(Boolean);
}

function numberInRange(value: unknown, fallback: number, min: number, max: number, file: string, field: string): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new ConfigError(`Link policy "${field}" must be a number between ${min} and ${max}`, {
      code: 'config_invalid',
      file,
    });
  }
  return value;
}

export function validateLinkPolicy(raw: unknown, file: string = DEFAULT_LINK_POLICY_PATH): LinkPolicy {
  if (!isRecord(raw)) {
    throw new ConfigError(`Link policy "${file}" must be a JSON object`, { code: 'config_invalid', file });
  }
  const mode = raw.externalHostMode ?? DEFAULT_LINK_POLICY.externalHostMode;
  if (mode !== 'allowlist' && mode !== 'blocklist') {
    throw new ConfigError(`Link policy "externalHostMode" must be "allowlist" or "blocklist"`, { code: 'config_invalid', file });
  }
  const policy: LinkPolicy = {
    version: typeof raw.version === 'number' ? raw.version : DEFAULT_LINK_POLICY.version,
    reportPath: typeof raw.reportPath === 'string' && raw.reportPath.trim() ? raw.reportPath : DEFAULT_LINK_POLICY.reportPath,
    allowedSchemes: stringArray(raw.allowedSchemes, DEFAULT_LINK_POLICY.allowedSchemes),
    externalHostMode: mode,
    allowedExternalHosts: stringArray(raw.allowedExternalHosts, DEFAULT_LINK_POLICY.allowedExternalHosts),
    blockedExternalHosts: stringArray(raw.blockedExternalHosts, DEFAULT_LINK_POLICY.blockedExternalHosts),
    flagConfusableHosts: typeof raw.flagConfusableHosts === 'boolean' ? raw.flagConfusableHosts : DEFAULT_LINK_POLICY.flagConfusableHosts,
    requireEncodedAnchors: typeof raw.requireEncodedAnchors === 'boolean' ? raw.requireEncodedAnchors : DEFAULT_LINK_POLICY.requireEncodedAnchors,
    checkAnchorExistence: typeof raw.checkAnchorExistence === 'boolean' ? raw.checkAnchorExistence : DEFAULT_LINK_POLICY.checkAnchorExistence,
    maxAnchorLength: numberInRange(raw.maxAnchorLength, DEFAULT_LINK_POLICY.maxAnchorLength, 1, 4096, file, 'maxAnchorLength'),
    allowedRelativeExtensions: stringArray(raw.allowedRelativeExtensions, DEFAULT_LINK_POLICY.allowedRelativeExtensions).map((ext) => ext.startsWith('.') ? ext : `.${ext}`),
    nearDuplicateThreshold: numberInRange(raw.nearDuplicateThreshold, DEFAULT_LINK_POLICY.nearDuplicateThreshold, 0.5, 1, file, 'nearDuplicateThreshold'),
    containmentDuplicateThreshold: numberInRange(raw.containmentDuplicateThreshold, DEFAULT_LINK_POLICY.containmentDuplicateThreshold, 0.5, 1, file, 'containmentDuplicateThreshold'),
    shingleSize: Math.trunc(numberInRange(raw.shingleSize, DEFAULT_LINK_POLICY.shingleSize, 1, 20, file, 'shingleSize')),
    minShinglesForNearDuplicate: Math.trunc(numberInRange(raw.minShinglesForNearDuplicate, DEFAULT_LINK_POLICY.minShinglesForNearDuplicate, 1, 1000, file, 'minShinglesForNearDuplicate')),
    maxDuplicatePairs: Math.trunc(numberInRange(raw.maxDuplicatePairs, DEFAULT_LINK_POLICY.maxDuplicatePairs, 1, 100000, file, 'maxDuplicatePairs')),
    strict: typeof raw.strict === 'boolean' ? raw.strict : DEFAULT_LINK_POLICY.strict,
  };
  return policy;
}

export function loadLinkPolicy(path: string = DEFAULT_LINK_POLICY_PATH): LinkPolicy {
  if (!existsSync(path)) return { ...DEFAULT_LINK_POLICY };
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new ConfigError(`Unable to read link policy "${path}": ${(error as Error).message}`, {
      code: 'config_read',
      file: path,
      cause: error,
    });
  }
  return validateLinkPolicy(raw, path);
}
