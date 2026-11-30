import type { NormalizeOptions, TokenizeOptions } from './types.ts';

/**
 * Unicode Mathematical Alphanumeric Symbols (U+1D400..U+1D7FF) encode look-alike
 * ASCII letters and digits. Spam links routinely rely on these to evade naive
 * host filtering, so map every alphabetic block back to plain ASCII.
 */
const MATH_UPPER_BLOCKS = [0x1d400, 0x1d434, 0x1d468, 0x1d49c, 0x1d4d0, 0x1d504, 0x1d538, 0x1d56c, 0x1d5a0, 0x1d5d4, 0x1d608, 0x1d63c, 0x1d670];
const MATH_LOWER_BLOCKS = [0x1d41a, 0x1d44e, 0x1d482, 0x1d4b6, 0x1d4ea, 0x1d52e, 0x1d562, 0x1d596, 0x1d5ba, 0x1d5ee, 0x1d622, 0x1d656, 0x1d68a];
const MATH_DIGIT_BLOCKS = [0x1d7ce, 0x1d7d8, 0x1d7e2, 0x1d7ec, 0x1d7f6];
/** Mathematical script/fraktur/double-struck code points that are canonical letters, not ASCII look-alikes. */
const MATH_EXCEPTIONS = new Set([
  0x1d455, 0x1d49d, 0x1d4a0, 0x1d4a1, 0x1d4ad, 0x1d4ba, 0x1d4bc, 0x1d4c4, 0x1d506, 0x1d50b,
  0x1d50c, 0x1d515, 0x1d51d, 0x1d53a, 0x1d53f, 0x1d545, 0x1d547, 0x1d548, 0x1d549, 0x1d551,
  0x1d6a6, 0x1d7ca,
]);

function mapMathAlphanumeric(code: number): string | null {
  if (MATH_EXCEPTIONS.has(code)) return null;
  for (const base of MATH_UPPER_BLOCKS) {
    if (code >= base && code < base + 26) return String.fromCharCode(65 + (code - base));
  }
  for (const base of MATH_LOWER_BLOCKS) {
    if (code >= base && code < base + 26) return String.fromCharCode(97 + (code - base));
  }
  for (const base of MATH_DIGIT_BLOCKS) {
    if (code >= base && code < base + 10) return String.fromCharCode(48 + (code - base));
  }
  return null;
}

/** Fold fullwidth forms, confusable math symbols, invisible characters, and case. */
export function normalizeText(input: string, options: NormalizeOptions = {}): string {
  if (typeof input !== 'string' || input.length === 0) return '';
  const stripCombiningMarks = options.stripCombiningMarks ?? true;
  let out = '';
  for (const char of input.normalize('NFKC')) {
    const code = char.codePointAt(0) ?? 0;
    const mapped = mapMathAlphanumeric(code);
    if (mapped !== null) {
      out += mapped;
      continue;
    }
    if (/[\p{Mn}\p{Me}\p{Cf}\p{Cc}]/u.test(char)) {
      // Keep common whitespace controls (tab/newline) so collapsing still works.
      if (char === '\t' || char === '\n' || char === '\r') out += ' ';
      continue;
    }
    if (stripCombiningMarks && /\p{M}/u.test(char)) continue;
    out += char;
  }
  const collapsed = out.replace(/\s+/g, ' ').trim();
  return options.preserveCase ? collapsed : collapsed.toLowerCase();
}

/** Strip all non-alphanumeric characters to form a stable comparison key. */
export function normalizeForFingerprint(input: string, options: NormalizeOptions = {}): string {
  return normalizeText(input, options).replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Tokenize into CJK character n-grams and Latin/digit words for similarity comparisons. */
export function tokenize(input: string, options: TokenizeOptions = {}): string[] {
  const normalized = normalizeText(input, options);
  if (!normalized) return [];
  const bigramSize = Math.max(1, Math.min(options.cjkBigramSize ?? 2, 6));
  const tokens: string[] = [];
  const runs = normalized.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|[\p{L}\p{N}]+/gu) ?? [];
  for (const run of runs) {
    const isCjk = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+$/u.test(run);
    if (!isCjk || run.length <= bigramSize) {
      tokens.push(run);
      continue;
    }
    const chars = Array.from(run);
    for (let i = 0; i <= chars.length - bigramSize; i++) {
      tokens.push(chars.slice(i, i + bigramSize).join(''));
    }
  }
  return tokens;
}

/** GitHub-style heading anchor slug for Chinese and Latin headings. */
export function headingToAnchor(heading: string): string {
  return normalizeText(heading)
    .replace(/[`*_~[\](){}<>!?"'.,;:，。！？：；、“”‘’（）【】《》—…·\/\\|+=&%$#@^]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
}
