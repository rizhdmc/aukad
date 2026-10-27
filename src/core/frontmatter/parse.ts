import type { ParsedContentDocument } from './types.ts';

const FRONTMATTER_DELIMITER = '---';
const KEY_PATTERN = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/;

/** Decode a Markdown file as strict UTF-8, reporting BOM and encoding issues. */
export function decodeUtf8(input: Buffer | Uint8Array | string): { text: string; validUtf8: boolean; hasBom: boolean } {
  if (typeof input === 'string') {
    return { text: input, validUtf8: true, hasBom: input.charCodeAt(0) === 0xfeff };
  }
  const bytes = input instanceof Buffer ? input : Buffer.from(input);
  const hasBom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(hasBom ? bytes.subarray(3) : bytes);
    return { text, validUtf8: true, hasBom };
  } catch {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(hasBom ? bytes.subarray(3) : bytes);
    return { text, validUtf8: false, hasBom };
  }
}

export class FrontmatterSyntaxError extends SyntaxError {
  constructor(
    message: string,
    readonly code: 'frontmatter_syntax' | 'duplicate_key' = 'frontmatter_syntax',
  ) {
    super(message);
    this.name = 'FrontmatterSyntaxError';
  }
}

/**
 * Parse a strict YAML-subset frontmatter (`key: "json string"`, `key: number`, `key: true/false`).
 * Unquoted values are accepted for simple scalars, but list/flow syntax is rejected.
 */
export function parseFrontmatterFields(text: string): { fields: Record<string, string>; body: string; hasFrontmatter: boolean } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines[0]?.trim() !== FRONTMATTER_DELIMITER) {
    return { fields: {}, body: lines.join('\n'), hasFrontmatter: false };
  }
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === FRONTMATTER_DELIMITER);
  if (end < 0) {
    throw new FrontmatterSyntaxError('Unterminated frontmatter block');
  }
  const fields: Record<string, string> = {};
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    const match = KEY_PATTERN.exec(line);
    if (!match) {
      throw new FrontmatterSyntaxError(`Invalid frontmatter line ${i + 1}: "${line}"`);
    }
    const key = match[1];
    if (Object.prototype.hasOwnProperty.call(fields, key)) {
      throw new FrontmatterSyntaxError(`Duplicate frontmatter key: "${key}"`, 'duplicate_key');
    }
    const raw = match[2].trim();
    if (raw === '') {
      fields[key] = '';
      continue;
    }
    if (raw.startsWith('"')) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new FrontmatterSyntaxError(`Invalid double-quoted frontmatter value for "${key}"`);
      }
      if (typeof parsed !== 'string') {
        throw new FrontmatterSyntaxError(`Invalid double-quoted frontmatter value for "${key}"`);
      }
      fields[key] = parsed;
    } else if (raw.startsWith("'")) {
      if (!raw.endsWith("'") || raw.length < 2) {
        throw new FrontmatterSyntaxError(`Invalid single-quoted frontmatter value for "${key}"`);
      }
      fields[key] = raw.slice(1, -1).replace(/''/g, "'");
    } else {
      if (raw.startsWith('[') || raw.startsWith('{') || raw.includes(' #')) {
        throw new FrontmatterSyntaxError(`Unsupported frontmatter value syntax for "${key}": "${raw}"`);
      }
      fields[key] = raw;
    }
  }
  return { fields, body: lines.slice(end + 1).join('\n'), hasFrontmatter: true };
}

/** Parse a file buffer/string into a structured content document without enforcing the schema. */
export function parseContentDocument(file: string, input: Buffer | Uint8Array | string): ParsedContentDocument {
  const { text, validUtf8, hasBom } = decodeUtf8(input);
  let fields: Record<string, string> = {};
  let body = text.replace(/^\uFEFF/, '');
  let hasFrontmatter = false;
  if (text.replace(/^\uFEFF/, '').startsWith(FRONTMATTER_DELIMITER + '\n') ||
      text.replace(/^\uFEFF/, '').startsWith(FRONTMATTER_DELIMITER + '\r\n')) {
    const parsed = parseFrontmatterFields(text);
    fields = parsed.fields;
    body = parsed.body;
    hasFrontmatter = parsed.hasFrontmatter;
  }
  return {
    file,
    fields,
    body: body.replace(/^\n+/, ''),
    hasFrontmatter,
    hasBom,
    validUtf8,
    values: {},
  };
}

/** Serialize frontmatter with deterministic key order (schema order first). */
export function serializeContentFrontmatter(
  fields: Record<string, string | number | boolean | undefined>,
  orderedKeys: string[] = [],
): string {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const key of orderedKeys) {
    if (fields[key] !== undefined && !seen.has(key)) {
      keys.push(key);
      seen.add(key);
    }
  }
  for (const key of Object.keys(fields)) {
    if (fields[key] !== undefined && !seen.has(key)) {
      keys.push(key);
      seen.add(key);
    }
  }
  const lines = [FRONTMATTER_DELIMITER];
  for (const key of keys) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      throw new TypeError(`Invalid frontmatter key: "${key}"`);
    }
    const value = fields[key];
    lines.push(`${key}: ${typeof value === 'string' ? JSON.stringify(value) : String(value)}`);
  }
  lines.push(FRONTMATTER_DELIMITER);
  return lines.join('\n');
}
