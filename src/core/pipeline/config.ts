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

export function validateRuntimeConfig(raw: unknown, file: string = DEFAULT_RUNTIME_PATH): RuntimeConfig {
  if (!isRecord(raw)) {
    throw new ConfigError(`Runtime config "${file}" must be a JSON object`, { code: 'runtime_invalid', file });
  }
  const mode = raw.mode ?? DEFAULT_RUNTIME_CONFIG.mode;
  if (mode !== 'strict' && mode !== 'tolerant') {
    throw new ConfigError(`Runtime config "mode" must be "strict" or "tolerant"`, { code: 'runtime_invalid', file });
  }
  if (raw.logFormat !== undefined && raw.logFormat !== 'text' && raw.logFormat !== 'json') {
    throw new ConfigError(`Runtime config "logFormat" must be "text" or "json"`, { code: 'runtime_invalid', file });
  }
  const headingsRaw = raw.headings === undefined ? {} : raw.headings;
  if (!isRecord(headingsRaw)) {
    throw new ConfigError(`Runtime config "headings" must be an object`, { code: 'runtime_invalid', file });
  }
  const maxLevel = headingsRaw.maxLevel ?? DEFAULT_RUNTIME_CONFIG.headings.maxLevel;
  if (typeof maxLevel !== 'number' || !Number.isInteger(maxLevel) || maxLevel < 1 || maxLevel > 6) {
    throw new ConfigError(`Runtime config "headings.maxLevel" must be an integer between 1 and 6`, { code: 'runtime_invalid', file });
  }
  const cfg: RuntimeConfig = {
    version: typeof raw.version === 'number' ? raw.version : DEFAULT_RUNTIME_CONFIG.version,
    mode,
    logLevel: parseLogLevel(raw.logLevel),
    logFormat: (raw.logFormat as LogFormat | undefined) ?? DEFAULT_RUNTIME_CONFIG.logFormat,
    allowBom: typeof raw.allowBom === 'boolean' ? raw.allowBom : DEFAULT_RUNTIME_CONFIG.allowBom,
    atomicWrite: typeof raw.atomicWrite === 'boolean' ? raw.atomicWrite : DEFAULT_RUNTIME_CONFIG.atomicWrite,
    headings: {
      maxLevel,
      allowLevelSkip: headingsRaw.allowLevelSkip === true,
      allowMultipleH1: headingsRaw.allowMultipleH1 === true,
    },
  };
  return cfg;
}

export function loadRuntimeConfig(path: string = DEFAULT_RUNTIME_PATH): RuntimeConfig {
  const target = resolve(path);
  if (!existsSync(target)) return { ...DEFAULT_RUNTIME_CONFIG, headings: { ...DEFAULT_RUNTIME_CONFIG.headings } };
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(target, 'utf8'));
  } catch (error) {
    throw new ConfigError(`Unable to read runtime config "${path}": ${(error as Error).message}`, {
      code: 'runtime_read',
      file: path,
      cause: error,
    });
  }
  return validateRuntimeConfig(raw, path);
}

export interface PipelineConfigInput {
  rulesPath?: string;
  runtimePath?: string;
  rootDir?: string;
  outputPath?: string;
  mode?: PipelineMode;
  logLevel?: LogLevel;
  logFormat?: LogFormat;
}

export interface PipelineConfig {
  rules: ContentRules;
  runtime: RuntimeConfig;
  rootDir: string;
  outputPath: string;
  mode: PipelineMode;
  logLevel: LogLevel;
  logFormat: LogFormat;
}

/** Load and validate rules + runtime configuration, resolving CLI overrides. */
export function loadPipelineConfig(input: PipelineConfigInput = {}): PipelineConfig {
  const rulesPath = input.rulesPath ?? DEFAULT_RULES_PATH;
  const runtime = loadRuntimeConfig(input.runtimePath ?? DEFAULT_RUNTIME_PATH);
  let rules: ContentRules;
  try {
    rules = loadRules(rulesPath);
  } catch (error) {
    throw new ConfigError(`Unable to load rules "${rulesPath}": ${(error as Error).message}`, {
      code: 'config_read',
      file: rulesPath,
      cause: error,
    });
  }
  const mode: PipelineMode = input.mode ?? (rules.strict ? 'strict' : runtime.mode);
  return {
    rules,
    runtime,
    rootDir: resolve(input.rootDir ?? rules.rootDir),
    outputPath: input.outputPath ?? rules.outputPath,
    mode,
    logLevel: input.logLevel ?? runtime.logLevel,
    logFormat: input.logFormat ?? runtime.logFormat,
  };
}
