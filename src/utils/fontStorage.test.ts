import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZipArchive } from './zipBuilder';
import {
  cleanFontDisplayName,
  detectArabicSupportInFontBuffer,
  extractFontsFromZipBuffer,
  inferFontCategory,
  validateFontBinary,
} from './fontStorage';

/**
 * Builds a minimal valid SFNT TTF buffer with a cmap Format 4 subtable covering [startCode..endCode].
 */
function buildMinimalTtfWithCmapRange(startCode: number, endCode: number): ArrayBuffer {
  // SFNT header (12 bytes) + 1 table record (16 bytes) = 28 bytes
  // cmap header (4 bytes) + 1 encoding record (8 bytes) = 12 bytes -> subtable at relOffset 12
  // cmap format 4 with 2 segments (requested range + 0xFFFF sentinel):
  // header (14) + endCode (4) + reservedPad (2) + startCode (4) + idDelta (4) + idRangeOffset (4) = 32 bytes
  const cmapOffset = 28;
  const cmapLen = 12 + 32;
  const buf = new ArrayBuffer(cmapOffset + cmapLen);
  const view = new DataView(buf);

  // SFNT version 0x00010000
  view.setUint32(0, 0x00010000, false);
  view.setUint16(4, 1, false); // numTables = 1

  // Table record 'cmap'
  view.setUint8(12, 0x63); // c
  view.setUint8(13, 0x6d); // m
  view.setUint8(14, 0x61); // a
  view.setUint8(15, 0x70); // p
  view.setUint32(16, 0, false); // checksum
  view.setUint32(20, cmapOffset, false);
  view.setUint32(24, cmapLen, false);

  // cmap header
  view.setUint16(cmapOffset + 0, 0, false); // version
  view.setUint16(cmapOffset + 2, 1, false); // numTables
  view.setUint16(cmapOffset + 4, 3, false); // platformID = Windows
  view.setUint16(cmapOffset + 6, 1, false); // encodingID = Unicode BMP
  view.setUint32(cmapOffset + 8, 12, false); // relOffset

  const st = cmapOffset + 12;
  view.setUint16(st + 0, 4, false); // format 4
  view.setUint16(st + 2, 32, false); // length
  view.setUint16(st + 4, 0, false); // language
  view.setUint16(st + 6, 4, false); // segCountX2 = 2 * 2

  // endCode[0], endCode[1]
  view.setUint16(st + 14, endCode, false);
  view.setUint16(st + 16, 0xffff, false);
  // reservedPad
  view.setUint16(st + 18, 0, false);
  // startCode[0], startCode[1]
  view.setUint16(st + 20, startCode, false);
  view.setUint16(st + 22, 0xffff, false);

  return buf;
}

test('validateFontBinary accepts ttf, otf, woff, woff2 and rejects invalid headers', () => {
  const ttf = new Uint8Array([0x00, 0x01, 0x00, 0x00, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;
  const otf = new Uint8Array([0x4f, 0x54, 0x54, 0x4f, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;
  const woff = new Uint8Array([0x77, 0x4f, 0x46, 0x46, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;
  const woff2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;
  const bad = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;

  assert.deepEqual(validateFontBinary('Amiri.ttf', ttf), { valid: true, format: 'ttf' });
  assert.deepEqual(validateFontBinary('Inter.otf', otf), { valid: true, format: 'otf' });
  assert.deepEqual(validateFontBinary('Cairo.woff', woff), { valid: true, format: 'woff' });
  assert.deepEqual(validateFontBinary('Tajawal.woff2', woff2), { valid: true, format: 'woff2' });
  assert.equal(validateFontBinary('Broken.ttf', bad).valid, false);
  assert.equal(validateFontBinary('Notes.txt', ttf).valid, false);
});

test('detectArabicSupportInFontBuffer inspects SFNT cmap table accurately', () => {
  const arabicTtf = buildMinimalTtfWithCmapRange(0x0600, 0x06ff);
  const latinTtf = buildMinimalTtfWithCmapRange(0x0020, 0x007f);

  assert.equal(detectArabicSupportInFontBuffer(arabicTtf), true);
  assert.equal(detectArabicSupportInFontBuffer(latinTtf), false);

  assert.equal(inferFontCategory({ name: 'MyCustomFont', buffer: arabicTtf }), 'ar');
  assert.equal(inferFontCategory({ name: 'MyCustomFont', buffer: latinTtf }), 'en');
});

test('inferFontCategory uses name hints for compressed formats when binary cmap is unavailable', () => {
  const woff2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;
  assert.equal(inferFontCategory({ name: 'Kufi-Bold', buffer: woff2 }), 'ar');
  assert.equal(inferFontCategory({ name: 'Merriweather-Regular', buffer: woff2 }), 'en');
  assert.equal(
    inferFontCategory({ name: 'Merriweather', buffer: woff2, explicitCategory: 'ar' }),
    'ar'
  );
});

test('extractFontsFromZipBuffer extracts multiple valid font files and skips non-font/corrupt entries', async () => {
  const arabicBytes = new Uint8Array(buildMinimalTtfWithCmapRange(0x0600, 0x06ff));
  const latinBytes = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0]);
  const corruptBytes = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0, 0, 0, 0, 0, 0, 0, 0]);

  const zipBytes = buildZipArchive([
    { name: 'fonts/Qalami-Naskh.ttf', content: arabicBytes },
    { name: 'fonts/Inter-Medium.woff2', content: latinBytes },
    { name: '__MACOSX/._Qalami-Naskh.ttf', content: arabicBytes },
    { name: 'fonts/readme.txt', content: 'Ignore me' },
    { name: 'fonts/Corrupted.otf', content: corruptBytes },
  ]);

  const zipBuffer = zipBytes.buffer.slice(
    zipBytes.byteOffset,
    zipBytes.byteOffset + zipBytes.byteLength
  ) as ArrayBuffer;

  const { fonts, skipped } = await extractFontsFromZipBuffer(zipBuffer);
  assert.equal(fonts.length, 2);
  assert.equal(fonts[0].cleanName, 'Qalami-Naskh');
  assert.equal(fonts[0].format, 'ttf');
  assert.equal(fonts[1].cleanName, 'Inter-Medium');
  assert.equal(fonts[1].format, 'woff2');
  assert.deepEqual(skipped, ['Corrupted.otf']);
});

test('cleanFontDisplayName strips paths, extensions, and unsafe chars', () => {
  assert.equal(cleanFontDisplayName('bundle/subfolder/Cairo-SemiBold.ttf'), 'Cairo-SemiBold');
  assert.equal(cleanFontDisplayName('<Bad>Name.woff2'), 'BadName');
});
