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

