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
