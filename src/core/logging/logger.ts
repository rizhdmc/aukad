import type { LogContext, LogLevel, LogRecord, Logger, LoggerOptions } from './types.ts';

export const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error'];

export function levelRank(level: LogLevel): number {
  return LOG_LEVELS.indexOf(level);
}

export function parseLogLevel(value: unknown): LogLevel {
  if (typeof value === 'string' && LOG_LEVELS.includes(value as LogLevel)) return value as LogLevel;
  return 'info';
}

