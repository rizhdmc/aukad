import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FrontmatterSyntaxError,
  decodeUtf8,
  loadSchema,
  parseContentDocument,
  parseFrontmatterFields,
  serializeContentFrontmatter,
  validateDocumentFile,
  validateSchema,
} from '../../src/core/frontmatter/index.ts';
import {
  bomDocument,
  invalidUtf8Document,
  loadProjectSchema,
  minimalFrontmatter,
} from '../fixtures/exception-fixtures.ts';

describe('frontmatter decoding and parsing', () => {
  it('decodes strict UTF-8 and detects BOM', () => {
    const valid = decodeUtf8(Buffer.from('中文正文', 'utf8'));
    assert.equal(valid.validUtf8, true);
    assert.equal(valid.hasBom, false);
    assert.equal(valid.text, '中文正文');

    const bom = decodeUtf8(bomDocument());
    assert.equal(bom.hasBom, true);
    assert.equal(bom.validUtf8, true);
    assert.ok(bom.text.startsWith('---'));

    const broken = decodeUtf8(Buffer.from([0x61, 0xff, 0xfe]));
    assert.equal(broken.validUtf8, false);
    assert.equal(broken.hasBom, false);
  });

  it('parses double-quoted, single-quoted, numeric and boolean scalars', () => {
    const parsed = parseFrontmatterFields([
      '---',
      'title: "中文标题"',
      "single: 'it''s fine'",
      'year: 2026',
      'published: true',
      'empty:',
      '# comment line',
      '---',
      '正文',
    ].join('\n'));
    assert.equal(parsed.hasFrontmatter, true);
    assert.equal(parsed.fields.title, '中文标题');
    assert.equal(parsed.fields.single, "it's fine");
    assert.equal(parsed.fields.year, '2026');
    assert.equal(parsed.fields.published, 'true');
    assert.equal(parsed.fields.empty, '');
    assert.equal(parsed.body, '正文');
  });

  it('rejects unterminated, duplicate-key, and unsupported-syntax frontmatter', () => {
    assert.throws(() => parseFrontmatterFields('---\ntitle: "x"\n'), /Unterminated frontmatter/);
    assert.throws(
      () => parseFrontmatterFields('---\ntitle: "a"\ntitle: "b"\n---\nbody'),
      (error: unknown) => error instanceof FrontmatterSyntaxError && error.code === 'duplicate_key',
    );
    assert.throws(() => parseFrontmatterFields('---\ntitle: [a, b]\n---\nbody'), /Unsupported frontmatter/);
    assert.throws(() => parseFrontmatterFields('---\ntitle: "unterminated\n---\nbody'), /Invalid double-quoted/);
    assert.throws(() => parseFrontmatterFields('---\n: value\n---\nbody'), /Invalid frontmatter line/);
  });

  it('serializes frontmatter in deterministic key order', () => {
    const text = serializeContentFrontmatter(
      { extra: 'value', title: '标题', year: 2026, skip: undefined },
      ['title', 'year'],
    );
    assert.equal(text, '---\ntitle: "标题"\nyear: 2026\nextra: "value"\n---');
    assert.throws(() => serializeContentFrontmatter({ 'bad-key': 'x' }), /Invalid frontmatter key/);
  });
});
