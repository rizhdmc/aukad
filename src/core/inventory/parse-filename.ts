import type {
  ContentRules,
  FilenameRules,
  InventoryError,
  InventoryItem,
  InventoryWarning,
} from './types.ts';

export type ParseResult =
  | { ok: true; item: InventoryItem }
  | { ok: false; error: InventoryError };

const REGEXP_SPECIALS = new Set(['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', '\\']);

function escapeRegExp(value: string): string {
  return Array.from(value, (ch) => (REGEXP_SPECIALS.has(ch) ? '\\' + ch : ch)).join('');
}

function buildPattern(rules: FilenameRules): RegExp {
  const col = escapeRegExp(rules.columnSeparator);
  const src = escapeRegExp(rules.sourceSeparator);
  const digits = Math.max(1, Math.floor(rules.yearDigits));
  const yearGroup = '(?<year>\\d{' + digits + '})?';
  const columnGroup = '(?<column>[^' + col + ']*)';
  const topicGroup = '(?<topic>.*)';
  const sourceGroup = '(?<source>[^' + src + ']*)';
  return new RegExp('^' + yearGroup + columnGroup + col + topicGroup + src + sourceGroup + '$', 'u');
}

export function validateRules(rules: ContentRules): void {
  if (!rules || typeof rules !== 'object') {
    throw new TypeError('Content rules must be an object');
  }
  const f = rules.filename;
  if (!f || typeof f !== 'object') {
    throw new TypeError('Content rules must define "filename"');
  }
  if (!f.columnSeparator || !f.sourceSeparator) {
    throw new TypeError('Filename separators must be non-empty strings');
  }
  if (f.columnSeparator === f.sourceSeparator) {
    throw new TypeError('Column and source separators must differ');
  }
  if (!Number.isInteger(f.yearDigits) || f.yearDigits < 1) {
    throw new TypeError('filename.yearDigits must be a positive integer');
  }
  if (!Number.isInteger(f.minYear) || !Number.isInteger(f.maxYear) || f.minYear > f.maxYear) {
    throw new TypeError('filename.minYear/maxYear must be valid ordered integers');
  }
  if (typeof rules.fileExtension !== 'string' || !rules.fileExtension.startsWith('.')) {
    throw new TypeError('fileExtension must start with "."');
  }
}

export function parseFilename(filename: string, rules: ContentRules): ParseResult {
  validateRules(rules);
  if (typeof filename !== 'string' || filename.trim() === '') {
    return {
      ok: false,
      error: { file: filename ?? '', code: 'empty_filename', message: 'Filename is empty' },
    };
  }

  const f = rules.filename;
  const ext = rules.fileExtension.toLowerCase();
  if (!filename.toLowerCase().endsWith(ext)) {
    return {
      ok: false,
      error: {
        file: filename,
        code: 'invalid_extension',
        message: 'Expected extension ' + ext,
      },
    };
  }

  const base = filename.slice(0, -ext.length);
  const match = buildPattern(f).exec(base);
  if (!match || !match.groups) {
    return {
      ok: false,
      error: {
        file: filename,
        code: 'malformed_filename',
        message: 'Filename does not match expected "<year><column>' + f.columnSeparator +
          '<topic>' + f.sourceSeparator + '<source>' + ext + '" layout',
      },
    };
  }

  const column = match.groups.column.trim();
  const topic = match.groups.topic.trim();
  const source = match.groups.source.trim();
  if (!column || !topic || !source) {
    return {
      ok: false,
      error: {
        file: filename,
        code: 'empty_field',
        message: 'Column, topic or source is empty',
      },
    };
  }

  const warnings: InventoryWarning[] = [];
  const rawYear = match.groups.year;
  let year: number | null = null;
  if (rawYear === undefined) {
    warnings.push({
      code: 'missing_year',
      message: 'Filename has no ' + f.yearDigits + '-digit year prefix',
    });
  } else {
    year = Number(rawYear);
    if (year < f.minYear || year > f.maxYear) {
      warnings.push({
        code: 'year_out_of_range',
        message: 'Year ' + year + ' is outside [' + f.minYear + ', ' + f.maxYear + ']',
      });
    }
  }

  if (/^\d/.test(column)) {
    warnings.push({
      code: 'suspicious_year_prefix',
      message: 'Column "' + column + '" starts with digits and may contain a truncated year',
    });
  }

  return {
    ok: true,
    item: { file: filename, year, column, topic, source, warnings },
  };
}
