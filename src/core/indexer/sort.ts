const FALLBACK_LOCALE = 'en';

/** Build a UTF-16 code point comparator as a platform-independent fallback. */
export function compareCodePoints(a: string, b: string): number {
  const left = Array.from(a);
  const right = Array.from(b);
  const length = Math.min(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const diff = left[i].codePointAt(0)! - right[i].codePointAt(0)!;
    if (diff !== 0) return diff;
  }
  return left.length - right.length;
}

function createCollator(locale: string): Intl.Collator | null {
  try {
    return new Intl.Collator(locale, { sensitivity: 'variant', numeric: false });
  } catch {
    try {
      return new Intl.Collator(FALLBACK_LOCALE);
    } catch {
      return null;
    }
  }
}
