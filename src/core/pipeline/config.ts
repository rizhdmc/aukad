import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ConfigError } from '../errors/index.ts';
import { loadRules } from '../inventory/index.ts';
import type { ContentRules } from '../inventory/types.ts';
import { parseLogLevel } from '../logging/index.ts';
import type { LogFormat, LogLevel } from '../logging/types.ts';

export const DEFAULT_RULES_PATH = 'config/content-rules.json';
export const DEFAULT_RUNTIME_PATH = 'config/runtime.json';

export type PipelineMode = 'strict' | 'tolerant';

export interface HeadingPolicy {
  maxLevel: number;
  allowLevelSkip: boolean;
  allowMultipleH1: boolean;
}

export interface RuntimeConfig {
  version: number;
  mode: PipelineMode;
  logLevel: LogLevel;
  logFormat: LogFormat;
  allowBom: boolean;
  atomicWrite: boolean;
  headings: HeadingPolicy;
}

export const DEFAULT_RUNTIME_CONFIG: RuntimeConfig = {
  version: 1,
  mode: 'tolerant',
  logLevel: 'info',
  logFormat: 'text',
  allowBom: false,
  atomicWrite: true,
  headings: { maxLevel: 6, allowLevelSkip: false, allowMultipleH1: false },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

