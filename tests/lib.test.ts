import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  appendDedupeFiles,
  exportSizeError,
  formatKB,
  formatMP,
  MAX_EXPORT_DIMENSION,
  normalizeHex,
  splitFileName,
} from '../src/scripts/tools/lib.ts';

test('normalizeHex normalizes valid colors to lowercase #rrggbb', () => {
  assert.equal(normalizeHex('#FF4136'), '#ff4136');
  assert.equal(normalizeHex('ff4136'), '#ff4136');
  assert.equal(normalizeHex('  #ABCDEF  '), '#abcdef');
});

test('normalizeHex rejects invalid colors', () => {
  assert.equal(normalizeHex('#fff'), null);
  assert.equal(normalizeHex('#GGGGGG'), null);
  assert.equal(normalizeHex('#12345'), null);
  assert.equal(normalizeHex('red'), null);
  assert.equal(normalizeHex(''), null);
});

test('splitFileName splits off the final extension', () => {
  assert.deepEqual(splitFileName('archive.tar.gz'), { base: 'archive.tar', ext: 'gz' });
  assert.deepEqual(splitFileName('photo.PNG'), { base: 'photo', ext: 'png' });
});

test('splitFileName leaves extensionless names and dotfiles intact', () => {
  assert.deepEqual(splitFileName('README'), { base: 'README', ext: '' });
  assert.deepEqual(splitFileName('.gitignore'), { base: '.gitignore', ext: '' });
  assert.deepEqual(splitFileName('.env.local'), { base: '.env', ext: 'local' });
});

test('formatKB renders bytes as KB with one decimal place', () => {
  assert.equal(formatKB(0), '0.0 KB');
  assert.equal(formatKB(512), '0.5 KB');
  assert.equal(formatKB(1024), '1.0 KB');
  assert.equal(formatKB(1536), '1.5 KB');
});

test('formatMP renders megapixels with one decimal place', () => {
  assert.equal(formatMP(1_000_000), '1.0 MP');
  assert.equal(formatMP(33_177_600), '33.2 MP');
});

test('exportSizeError allows exports inside the shared limits', () => {
  assert.equal(exportSizeError(1920, 1080), null);
  assert.equal(exportSizeError(MAX_EXPORT_DIMENSION, 4000), null);
});

test('exportSizeError rejects a side over the dimension limit', () => {
  const msg = exportSizeError(MAX_EXPORT_DIMENSION + 1, 100);
  assert.match(msg ?? '', /exceeds the 8000 px limit on each side/);
});

test('exportSizeError rejects a total over the pixel budget', () => {
  const msg = exportSizeError(8000, 6000);
  assert.match(msg ?? '', /48\.0 MP/);
  assert.match(msg ?? '', /33\.2 MP limit/);
});

test('exportSizeError rejects invalid sizes', () => {
  assert.match(exportSizeError(0, 100) ?? '', /at least 1 × 1 px/);
  assert.match(exportSizeError(Number.NaN, 100) ?? '', /at least 1 × 1 px/);
});

test('appendDedupeFiles ignores empty incoming lists', () => {
  const files = [new File(['a'], 'a.png', { lastModified: 1 })];
  assert.equal(appendDedupeFiles(files, undefined), files);
  assert.equal(appendDedupeFiles(files, null), files);
  assert.equal(appendDedupeFiles(files, []), files);
  assert.equal(files.length, 1);
});

test('appendDedupeFiles dedupes on name, size and lastModified', () => {
  const existing = new File(['aaa'], 'a.png', { lastModified: 1 });
  const files: File[] = [existing];
  const duplicate = new File(['aaa'], 'a.png', { lastModified: 1 });
  const newer = new File(['aaa'], 'a.png', { lastModified: 2 });
  const otherName = new File(['aaa'], 'b.png', { lastModified: 1 });

  const result = appendDedupeFiles(files, [duplicate, newer, otherName]);

  assert.equal(result, files, 'mutates and returns the input array');
  assert.deepEqual(result, [existing, newer, otherName]);
});
