/** Unified process exit codes for every CLI entry point. */
export const EXIT_CODES = {
  OK: 0,
  VALIDATION: 1,
  USAGE: 2,
  SECURITY: 3,
  IO: 4,
} as const;

export type ExitCode = (typeof EXIT_CODES)[keyof typeof EXIT_CODES];

export type PipelineErrorCode =
  | 'config_invalid'
  | 'config_read'
  | 'runtime_invalid'
  | 'runtime_read'
  | 'path_traversal'
  | 'root_unreadable'
  | 'filename_parse'
  | 'heading_malformed'
  | 'heading_empty'
  | 'heading_level_skip'
  | 'heading_multiple_h1'
  | 'heading_unclosed_fence'
  | 'invalid_utf8'
  | 'bom_present'
  | 'normalization_failed'
  | 'strict_validation_failed'
  | 'write_failed';

export type PipelineStage = 'config' | 'load' | 'parse' | 'normalize' | 'index' | 'write';
