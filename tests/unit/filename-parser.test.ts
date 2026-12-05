import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseFilename, validateRules } from '../../src/core/inventory/parse-filename.ts';
import { DEFAULT_RULES, MALFORMED_FILENAMES } from '../fixtures/exception-fixtures.ts';

describe('parseFilename extended cases', () => {
  it('accepts CJK separators and keeps hyphens inside topic', () => {
    const result = parseFilename('2026第一大势：必赢国际-购彩大厅-顺丰手记.md', DEFAULT_RULES);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.item.year, 2026);
    assert.equal(result.item.column, '第一大势');
    assert.equal(result.item.topic, '必赢国际-购彩大厅');
    assert.equal(result.item.source, '顺丰手记');
    assert.deepEqual(result.item.warnings, []);
  });

  it('supports custom regex-metacharacter separators', () => {
    const rules = {
      ...DEFAULT_RULES,
      filename: { ...DEFAULT_RULES.filename, columnSeparator: '|', sourceSeparator: '::' },
    };
    const result = parseFilename('2026专栏|主题-子题::来源.md', rules);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.item.column, '专栏');
    assert.equal(result.item.topic, '主题-子题');
    assert.equal(result.item.source, '来源');
  });

  it('warns on missing year and on out-of-range year without dropping the file', () => {
    const missing = parseFilename('专栏：主题-来源.md', DEFAULT_RULES);
    assert.equal(missing.ok, true);
    if (!missing.ok) return;
    assert.equal(missing.item.year, null);
    assert.deepEqual(missing.item.warnings.map((w) => w.code), ['missing_year']);

    const early = parseFilename('1999专栏：主题-来源.md', DEFAULT_RULES);
    assert.equal(early.ok, true);
    if (!early.ok) return;
    assert.equal(early.item.year, 1999);
    assert.deepEqual(early.item.warnings.map((w) => w.code), ['year_out_of_range']);

    const late = parseFilename('2200专栏：主题-来源.md', DEFAULT_RULES);
    assert.equal(late.ok, true);
    if (!late.ok) return;
    assert.deepEqual(late.item.warnings.map((w) => w.code), ['year_out_of_range']);
  });

  it('flags truncated year prefix as suspicious column', () => {
    const result = parseFilename('202秒懂实战版：主题-来源.md', DEFAULT_RULES);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.item.year, null);
    assert.deepEqual(result.item.warnings.map((w) => w.code), ['missing_year', 'suspicious_year_prefix']);
  });

  it('classifies every malformed fixture with a stable error code', () => {
    const expected: Record<string, string> = {
      'README.md': 'malformed_filename',
      '2026百科全解：主题-来源.txt': 'invalid_extension',
      '2026百科全解：-来源.md': 'empty_field',
      '2026百科全解：主题-.md': 'empty_field',
      '2026：主题-来源.md': 'empty_field',
      '2026百科全解：主题来源.md': 'malformed_filename',
      '   .md': 'empty_filename',
    };
    for (const filename of MALFORMED_FILENAMES) {
      const result = parseFilename(filename, DEFAULT_RULES);
      assert.equal(result.ok, false, `expected failure for ${filename}`);
      if (result.ok) continue;
      assert.equal(result.error.code, expected[filename], `wrong code for ${filename}`);
      assert.equal(result.error.file, filename);
      assert.ok(result.error.message.length > 0);
    }
  });

  it('rejects invalid rules configurations', () => {
    assert.throws(() => validateRules(null as never), TypeError);
    assert.throws(() => validateRules({ ...DEFAULT_RULES, filename: undefined as never }), TypeError);
    assert.throws(() => validateRules({ ...DEFAULT_RULES, filename: { ...DEFAULT_RULES.filename, columnSeparator: '' } }), TypeError);
    assert.throws(() => validateRules({ ...DEFAULT_RULES, filename: { ...DEFAULT_RULES.filename, columnSeparator: '-' } }), TypeError);
    assert.throws(() => validateRules({ ...DEFAULT_RULES, filename: { ...DEFAULT_RULES.filename, yearDigits: 0 } }), TypeError);
    assert.throws(() => validateRules({ ...DEFAULT_RULES, filename: { ...DEFAULT_RULES.filename, minYear: 2100, maxYear: 2000 } }), TypeError);
    assert.throws(() => validateRules({ ...DEFAULT_RULES, fileExtension: 'md' }), TypeError);
  });
});
