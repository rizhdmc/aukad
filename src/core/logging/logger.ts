import type { LogContext, LogLevel, LogRecord, Logger, LoggerOptions } from './types.ts';

export const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error'];

export function levelRank(level: LogLevel): number {
  return LOG_LEVELS.indexOf(level);
}

export function parseLogLevel(value: unknown): LogLevel {
  if (typeof value === 'string' && LOG_LEVELS.includes(value as LogLevel)) return value as LogLevel;
  return 'info';
}

export function formatLogRecord(record: LogRecord, format: 'text' | 'json'): string {
  if (format === 'json') return JSON.stringify(record);
  const context = [
    record.stage ? `stage=${record.stage}` : undefined,
    record.file ? `file=${record.file}` : undefined,
    record.line === undefined ? undefined : `line=${record.line}`,
    record.code ? `code=${record.code}` : undefined,
  ].filter(Boolean).join(' ');
  const details = record.details && Object.keys(record.details).length > 0
    ? ` details=${JSON.stringify(record.details)}`
    : '';
  return `${record.timestamp} [${record.level.toUpperCase()}] ${record.event}: ${record.message}${context ? ` (${context})` : ''}${details}`;
}

/** Create a structured logger that keeps records in memory and emits through a sink. */
export function createLogger(options: LoggerOptions = {}): Logger {
  const level = options.level ?? 'info';
  const format = options.format ?? 'text';
  const sink = options.sink ?? ((line: string) => {
    if (levelRank(level) >= levelRank('warn')) process.stderr.write(line + '\n');
    else process.stdout.write(line + '\n');
  });
  const clock = options.clock ?? (() => new Date().toISOString());
  const records: LogRecord[] = [];
  const threshold = levelRank(level);

  const emit = (recordLevel: LogLevel, event: string, message: string, context: LogContext = {}): void => {
    if (levelRank(recordLevel) < threshold) return;
    const record: LogRecord = {
      timestamp: clock(),
      level: recordLevel,
      event,
      message,
      ...(context.stage === undefined ? {} : { stage: context.stage }),
      ...(context.file === undefined ? {} : { file: context.file }),
      ...(context.line === undefined ? {} : { line: context.line }),
      ...(context.code === undefined ? {} : { code: context.code }),
      ...(context.details === undefined ? {} : { details: context.details }),
    };
    records.push(record);
    sink(formatLogRecord(record, format), record);
  };

  return {
    level,
    format,
    debug: (event, message, context) => emit('debug', event, message, context),
    info: (event, message, context) => emit('info', event, message, context),
    warn: (event, message, context) => emit('warn', event, message, context),
    error: (event, message, context) => emit('error', event, message, context),
    records: () => records,
  };
}

/** Logger that discards output, used in tests and pure library calls. */
export function createSilentLogger(level: LogLevel = 'error'): Logger {
  return createLogger({ level, sink: () => {} });
}
