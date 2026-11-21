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
