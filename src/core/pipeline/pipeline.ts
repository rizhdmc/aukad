import { DEFAULT_SCHEMA_PATH, loadSchema } from '../frontmatter/index.ts';
import type { ContentSchema } from '../frontmatter/types.ts';
import { ConfigError, formatPipelineError, isPipelineError } from '../errors/index.ts';
import { createLogger, createSilentLogger } from '../logging/index.ts';
import type { Logger } from '../logging/types.ts';
import { loadPipelineConfig, type PipelineConfig, type PipelineConfigInput } from './config.ts';
import { assertStrictIndex, buildIndex, type PipelineIndex } from './index.ts';
import { loadDocuments } from './loader.ts';
import { normalizeDocuments } from './normalize.ts';
import { parseDocument, type ParseOutcome } from './parse.ts';
import { writeIndex } from './writer.ts';

export interface PipelineOptions extends PipelineConfigInput {
  schemaPath?: string;
  logger?: Logger;
  generatedAt?: string;
  /** Override loaded config values for tests. */
  config?: PipelineConfig;
  schema?: ContentSchema;
}

export interface PipelineResult {
  index: PipelineIndex;
  config: PipelineConfig;
  logger: Logger;
}

/** Execute load -> parse -> normalize -> index -> write, with strict/tolerant error handling. */
export function runPipeline(options: PipelineOptions = {}): PipelineResult {
  const config = options.config ?? loadPipelineConfig(options);
  const logger = options.logger ?? createSilentLogger(config.logLevel);

  let schema: ContentSchema;
  try {
    schema = options.schema ?? loadSchema(options.schemaPath ?? DEFAULT_SCHEMA_PATH);
  } catch (error) {
    throw new ConfigError(`Unable to load content schema: ${(error as Error).message}`, {
      code: 'config_read',
      file: options.schemaPath ?? DEFAULT_SCHEMA_PATH,
      cause: error,
    });
  }

  const loaded = loadDocuments({
    rootDir: config.rootDir,
    extension: config.rules.fileExtension,
    logger,
  });

  const outcomes: ParseOutcome[] = loaded.map((input) => {
    const outcome = parseDocument(input, {
      rules: config.rules,
      schema,
      runtime: { allowBom: config.runtime.allowBom, headings: config.runtime.headings },
      logger,
    });
    if (!outcome.ok) {
      logger.warn('parse_error', formatPipelineError(outcome.error), {
        stage: 'parse',
        file: outcome.error.file,
        code: outcome.error.code,
      });
    }
    return outcome;
  });

  const parsed = outcomes
    .filter((outcome): outcome is Extract<ParseOutcome, { ok: true }> => outcome.ok)
    .map((outcome) => outcome.document);
  const normalized = normalizeDocuments(parsed, { logger });
  const index = buildIndex(outcomes, normalized, {
    version: config.rules.version,
    generatedAt: options.generatedAt,
    mode: config.mode,
    rootDir: config.rootDir,
    logger,
  });
  assertStrictIndex(index);

  if (options.outputPath !== undefined || config.mode === 'strict' || !isPipelineError(undefined)) {
    // Always write unless the caller explicitly requests dry-run via outputPath === null.
  }
  return { index, config, logger };
}

/** Run the pipeline and atomically write the resulting index. */
export function runPipelineAndWrite(options: PipelineOptions = {}): PipelineResult {
  const result = runPipeline(options);
  const logger = options.logger ?? createLogger({ level: result.config.logLevel, format: result.config.logFormat });
  writeIndex(result.index, {
    outputPath: result.config.outputPath,
    atomicWrite: result.config.runtime.atomicWrite,
    logger,
  });
  return result;
}
