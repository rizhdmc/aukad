import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseFilename, validateRules } from '../src/core/inventory/parse-filename.ts';
import type { ContentRules } from '../src/core/inventory/types.ts';

const rules: ContentRules = {
  version: 1,
  rootDir: '.',
  outputPath: 'content-manifest.json',
  fileExtension: '.md',
  filename: {
    columnSeparator: '：',
    sourceSeparator: '-',
    yearDigits: 4,
    minYear: 2000,
    maxYear: 2100,
  },
  strict: false,
};

describe('parseFilename', () => {
  it('parses year, column, topic and source', () => {
    const result = parseFilename('2026百科全解：彩神Vll注册大厅-腾讯日报.md', rules);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.item, {
      file: '2026百科全解：彩神Vll注册大厅-腾讯日报.md',
      year: 2026,
      column: '百科全解',
      topic: '彩神Vll注册大厅',
      source: '腾讯日报',
      warnings: [],
    });
  });

  it('keeps hyphens inside topic and uses last separator for source', () => {
    const result = parseFilename('2026第一大势：必赢国际-购彩大厅-顺丰手记.md', rules);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.item.topic, '必赢国际-购彩大厅');
    assert.equal(result.item.source, '顺丰手记');
  });

  it('flags truncated year prefix as suspicious column', () => {
    const result = parseFilename('202秒懂实战版：彩神I争霸购彩大厅-世界财经.md', rules);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.item.year, null);
    assert.equal(result.item.column, '202秒懂实战版');
    assert.deepEqual(result.item.warnings.map((w) => w.code), ['missing_year', 'suspicious_year_prefix']);
  });

  it('reports malformed filenames without separators', () => {
    const result = parseFilename('README.md', rules);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error.code, 'malformed_filename');
  });

  it('rejects non-markdown extensions', () => {
    const result = parseFilename('2026百科全解：主题-来源.txt', rules);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error.code, 'invalid_extension');
  });

  it('rejects empty fields', () => {
    const result = parseFilename('2026百科全解：-来源.md', rules);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error.code, 'empty_field');
  });

  it('rejects empty or missing filename', () => {
    const result = parseFilename('', rules);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error.code, 'empty_filename');
  });

  it('flags years outside configured range', () => {
    const result = parseFilename('1999百科全解：主题-来源.md', rules);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.item.year, 1999);
    assert.deepEqual(result.item.warnings.map((w) => w.code), ['year_out_of_range']);
  });

  it('rejects invalid rules', () => {
    assert.throws(
      () => validateRules({ ...rules, filename: { ...rules.filename, columnSeparator: '-' } }),
      TypeError,
    );
  });
});
