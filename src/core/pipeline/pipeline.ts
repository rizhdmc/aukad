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
