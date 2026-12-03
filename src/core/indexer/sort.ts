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

/** Deterministically compare non-ASCII strings using Intl.Collator with a code point fallback. */
export function compareTitles(a: string, b: string, locale: string = 'zh-Hans-CN'): number {
  const collator = createCollator(locale);
  const result = collator ? collator.compare(a, b) : compareCodePoints(a, b);
  return result !== 0 ? result : compareCodePoints(a, b);
}

/** Stable sort by comparator with file-path tie-breaking to guarantee identical output across runs. */
export function stableSortBy<T>(items: readonly T[], compare: (a: T, b: T) => number): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => compare(a.item, b.item) || a.index - b.index)
    .map(({ item }) => item);
}
