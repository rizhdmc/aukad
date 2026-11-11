import { decodeUtf8, FrontmatterSyntaxError } from '../frontmatter/parse.ts';
import type { ContentSchema } from '../frontmatter/types.ts';
import { InputError } from '../errors/index.ts';
import type { Logger } from '../logging/index.ts';
import type { ContentRules } from '../inventory/types.ts';
import { parseFilename } from '../inventory/parse-filename.ts';
import type { HeadingPolicy } from './config.ts';
import type { LoadedDocument } from './loader.ts';

export interface ParsedHeading {
  level: number;
  text: string;
  line: number;
}

export interface ParsedDocument {
  file: string;
  filename: {
    year: number | null;
    column: string;
    topic: string;
    source: string;
    warnings: Array<{ code: string; message: string }>;
  };
  text: string;
  validUtf8: boolean;
  hasBom: boolean;
  headings: ParsedHeading[];
}

export interface ParseOptions {
  rules: ContentRules;
  schema: ContentSchema;
  runtime: { allowBom: boolean; headings: HeadingPolicy };
  logger: Logger;
}

export type ParseOutcome =
  | { ok: true; document: ParsedDocument }
  | { ok: false; error: InputError };

/** Detect fenced code blocks so headings inside code samples are ignored. */
function fencedState(line: string, activeFence: string | null): string | null {
  const trimmed = line.trimStart();
  const match = /^(`{3,}|~{3,})/.exec(trimmed);
  if (!match) return activeFence;
  const marker = match[1];
  const char = marker[0];
  if (activeFence === null) return marker;
  return activeFence[0] === char && marker.length >= activeFence.length && trimmed.slice(marker.length).trim() === ''
    ? null
    : activeFence;
}

/** Extract ATX Markdown headings and validate level/emptiness rules. */
export function extractHeadings(text: string, file: string, policy: HeadingPolicy): ParsedHeading[] {
  const headings: ParsedHeading[] = [];
  let fence: string | null = null;
  let fenceStartLine: number | null = null;
  let previousLevel = 0;
  let h1Count = 0;
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNumber = i + 1;
    const nextFence = fencedState(line, fence);
    if (fence === null && nextFence !== null) {
      fenceStartLine = lineNumber;
    } else if (fence !== null && nextFence === null) {
      fenceStartLine = null;
    }
    fence = nextFence;
    if (fence !== null) continue;

    const match = /^(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(line);
    if (!match) {
      // A stray "#Title" without a space is a malformed heading, not body text.
      if (/^#{1,6}[^#\s]/.test(line)) {
        throw new InputError('heading_malformed', 'Heading requires whitespace after "#" markers', {
          file,
          line: lineNumber,
        });
      }
      continue;
    }

    const level = match[1].length;
    const headingText = match[2].trim();
    if (headingText === '') {
      throw new InputError('heading_empty', 'Markdown heading has empty text', { file, line: lineNumber });
    }
    if (level > policy.maxLevel) {
      throw new InputError('heading_malformed', `Heading level ${level} exceeds maxLevel ${policy.maxLevel}`, {
        file,
        line: lineNumber,
      });
    }
    if (level === 1) {
      h1Count++;
      if (h1Count > 1 && !policy.allowMultipleH1) {
        throw new InputError('heading_multiple_h1', 'Multiple level-1 headings are not allowed', {
          file,
          line: lineNumber,
        });
      }
    }
    if (previousLevel > 0 && level > previousLevel + 1 && !policy.allowLevelSkip) {
      throw new InputError('heading_level_skip', `Heading jumps from level ${previousLevel} to ${level}`, {
        file,
        line: lineNumber,
        details: { previousLevel, level },
      });
    }
    previousLevel = level;
    headings.push({ level, text: headingText, line: lineNumber });
  }

  if (fence !== null && fenceStartLine !== null) {
    throw new InputError('heading_unclosed_fence', 'Unclosed fenced code block', {
      file,
      line: fenceStartLine,
    });
  }
  return headings;
}

/** Parse one loaded document into normalized UTF-8 text, filename metadata and headings. */
export function parseDocument(input: LoadedDocument, options: ParseOptions): ParseOutcome {
  const { file } = input;
  const filenameResult = parseFilename(file, options.rules);
  if (!filenameResult.ok) {
    return {
      ok: false,
      error: new InputError('filename_parse', filenameResult.error.message, {
        file,
        stage: 'parse',
        details: { filenameCode: filenameResult.error.code },
      }),
    };
  }

  const decoded = decodeUtf8(input.buffer);
  if (!decoded.validUtf8) {
    return { ok: false, error: new InputError('invalid_utf8', 'Document is not valid UTF-8', { file, stage: 'parse' }) };
  }
  if (decoded.hasBom && !options.runtime.allowBom) {
    return { ok: false, error: new InputError('bom_present', 'UTF-8 BOM is not allowed', { file, stage: 'parse' }) };
  }

  try {
    const headings = extractHeadings(decoded.text.replace(/^\uFEFF/, ''), file, options.runtime.headings);
    return {
      ok: true,
      document: {
        file,
        filename: {
          year: filenameResult.item.year,
          column: filenameResult.item.column,
          topic: filenameResult.item.topic,
          source: filenameResult.item.source,
          warnings: filenameResult.item.warnings,
        },
        text: decoded.text,
        validUtf8: decoded.validUtf8,
        hasBom: decoded.hasBom,
        headings,
      },
    };
  } catch (error) {
    if (error instanceof InputError) return { ok: false, error };
    if (error instanceof FrontmatterSyntaxError) {
      return { ok: false, error: new InputError('heading_malformed', error.message, { file, stage: 'parse' }) };
    }
    return {
      ok: false,
      error: new InputError('heading_malformed', (error as Error).message, { file, stage: 'parse', cause: error }),
    };
  }
}
