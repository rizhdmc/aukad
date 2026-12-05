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

describe('frontmatter validation', () => {
  const schema = loadProjectSchema();

  it('loads and validates the project content schema', () => {
    assert.equal(schema.version, 1);
    assert.ok(schema.required.includes('slug'));
    assert.equal(schema['x-validation'].allowBom, false);
    assert.throws(() => validateSchema({ version: 1 }), /required/);
    assert.throws(() => validateSchema({ ...schema, properties: { bad: { pattern: '[unclosed' } } }), /invalid pattern/);
    assert.throws(() => loadSchema('missing-schema.json'), /Unable to read content schema/);
  });

  it('accepts a fully valid document', () => {
    const result = validateDocumentFile('content/2026/example.md', minimalFrontmatter(), schema);
    assert.equal(result.valid, true);
    assert.deepEqual(result.issues, []);
    assert.equal(result.values.status, 'published');
    assert.equal(result.values.year, 2026);
  });

  it('reports invalid UTF-8 and BOM as distinct issues', () => {
    const invalid = validateDocumentFile('bad.md', invalidUtf8Document(), schema);
    assert.equal(invalid.valid, false);
    assert.ok(invalid.issues.some((i) => i.code === 'invalid_utf8'));

    const bom = validateDocumentFile('bom.md', bomDocument(), schema);
    assert.equal(bom.valid, false);
    assert.ok(bom.issues.some((i) => i.code === 'bom_present'));
  });

  it('rejects empty body and missing frontmatter', () => {
    const empty = validateDocumentFile('empty.md', minimalFrontmatter().replace('正文内容。', '   '), schema);
    assert.equal(empty.valid, false);
    assert.ok(empty.issues.some((i) => i.code === 'empty_body'));

    const plain = validateDocumentFile('plain.md', '只有正文', schema);
    assert.equal(plain.valid, false);
    assert.ok(plain.issues.some((i) => i.code === 'missing_frontmatter'));
    assert.ok(plain.issues.some((i) => i.code === 'missing_field'));
  });

  it('checks types, constraints, dates, slug pattern and canonical path safety', () => {
    const bad = minimalFrontmatter({
      year: '"二零二六"',
      slug: 'not-a-slug',
      canonical_path: 'content/2026/../../escape.md',
      status: '"unknown"',
      date: '"2026-02-30"',
      title: '""',
    });
    const result = validateDocumentFile('bad.md', bad, schema);
    assert.equal(result.valid, false);
    const codes = new Set(result.issues.map((i) => i.code));
    assert.ok(codes.has('invalid_type'));
    assert.ok(codes.has('invalid_value'));
    assert.ok(codes.has('invalid_date'));
    assert.ok(codes.has('missing_field'));
    assert.ok(codes.has('unsafe_path'));
  });

  it('reports filename year mismatch and frontmatter syntax errors', () => {
    const mismatch = validateDocumentFile('2025专栏：主题-来源.md', minimalFrontmatter({ year: '2026' }), schema, {
      expectedYear: 2025,
    });
    assert.ok(mismatch.issues.some((i) => i.code === 'year_mismatch' && i.field === 'year'));

    const syntax = validateDocumentFile('syntax.md', '---\ntitle: "x"\n', schema);
    assert.equal(syntax.valid, false);
    assert.equal(syntax.document, null);
    assert.equal(syntax.issues[0].code, 'frontmatter_syntax');

    const parsed = parseContentDocument('no-frontmatter.md', '# 标题\n');
    assert.equal(parsed.hasFrontmatter, false);
    assert.equal(parsed.body, '# 标题\n');
  });
});
