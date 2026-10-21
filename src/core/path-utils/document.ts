import type { DocumentMetadata, ParsedDocument } from './types.ts';

const FRONTMATTER_DELIMITER = '---';

/** Parse a YAML-subset frontmatter block (`key: "value"` or `key: number`). */
export function parseFrontmatter(content: string): ParsedDocument {
  const text = content.replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== FRONTMATTER_DELIMITER) {
    return { fields: {}, body: text, hasFrontmatter: false };
  }
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === FRONTMATTER_DELIMITER);
  if (end < 0) {
    throw new SyntaxError('Unterminated frontmatter block');
  }
  const fields: Record<string, string> = {};
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    const match = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(line);
    if (!match) {
      throw new SyntaxError(`Invalid frontmatter line ${i + 1}: "${line}"`);
    }
    const key = match[1];
    if (Object.prototype.hasOwnProperty.call(fields, key)) {
      throw new SyntaxError(`Duplicate frontmatter key: "${key}"`);
    }
    const raw = match[2].trim();
    if (raw.startsWith('"')) {
      try {
        fields[key] = String(JSON.parse(raw));
      } catch {
        throw new SyntaxError(`Invalid quoted frontmatter value for "${key}"`);
      }
    } else if (raw.startsWith("'")) {
      if (!raw.endsWith("'") || raw.length < 2) {
        throw new SyntaxError(`Invalid single-quoted frontmatter value for "${key}"`);
      }
      fields[key] = raw.slice(1, -1).replace(/''/g, "'");
    } else if (raw !== '') {
      fields[key] = raw;
    }
  }
  return { fields, body: lines.slice(end + 1).join('\n').replace(/^\n/, ''), hasFrontmatter: true };
}

/** Serialize metadata as YAML-subset frontmatter with safe double-quoted strings. */
export function serializeFrontmatter(fields: Record<string, string | number>): string {
  const lines = [FRONTMATTER_DELIMITER];
  for (const [key, value] of Object.entries(fields)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      throw new TypeError(`Invalid frontmatter key: "${key}"`);
    }
    lines.push(`${key}: ${JSON.stringify(String(value))}`);
  }
  lines.push(FRONTMATTER_DELIMITER);
  return lines.join('\n');
}

export function extractDocumentMetadata(fields: Record<string, string>): DocumentMetadata {
  const required = ['original_title', 'year', 'column', 'topic', 'source', 'slug', 'migrated_from'] as const;
  for (const key of required) {
    if (typeof fields[key] !== 'string' || fields[key].trim() === '') {
      throw new Error(`Missing required document metadata: ${key}`);
    }
  }
  const year = Number(fields.year);
  if (!Number.isInteger(year) || String(year) !== fields.year.trim()) {
    throw new Error(`Invalid year in document metadata: "${fields.year}"`);
  }
  return {
    title: fields.title ?? fields.original_title,
    original_title: fields.original_title,
    year,
    column: fields.column,
    topic: fields.topic,
    source: fields.source,
    slug: fields.slug,
    migrated_from: fields.migrated_from,
  };
}

/** Build the full migrated Markdown document while preserving the original body verbatim. */
export function createMigratedDocument(metadata: DocumentMetadata, originalBody: string): string {
  const frontmatter = serializeFrontmatter({
    title: metadata.title,
    original_title: metadata.original_title,
    year: metadata.year,
    column: metadata.column,
    topic: metadata.topic,
    source: metadata.source,
    slug: metadata.slug,
    migrated_from: metadata.migrated_from,
  });
  const body = originalBody.replace(/^\uFEFF/, '').replace(/^\n+/, '');
  return `${frontmatter}\n\n${body}${body.endsWith('\n') ? '' : '\n'}`;
}
