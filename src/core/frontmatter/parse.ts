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
