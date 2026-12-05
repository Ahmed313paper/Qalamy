import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZipArchive, crc32, encodeUtf8, formatZipByteSize } from './zipBuilder';

test('crc32 matches IEEE 802.3 standard test vector "123456789"', () => {
  const bytes = encodeUtf8('123456789');
  assert.equal(crc32(bytes), 0xcbf43926);
});

test('buildZipArchive emits valid PKZIP signatures, UTF-8 bit flag 0x0800, and preserves Arabic filenames', () => {
  const arabicFilename = 'الفصل الأول.txt';
  const body = 'بسم الله الرحمن الرحيم — نص تجريبي عربي';
  const archive = buildZipArchive([
    { name: arabicFilename, content: body, modifiedAt: new Date('2026-05-01T10:30:00Z') },
    { name: 'Chapter Two.md', content: '# Chapter Two\n\nHello world\n' },
  ]);

  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);

  // Local file header signature PK\x03\x04
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // General purpose bit flag 0x0800 for UTF-8 filename in local header
  assert.equal(view.getUint16(6, true) & 0x0800, 0x0800);

  const firstNameLen = view.getUint16(26, true);
  const firstDataLen = view.getUint32(22, true);
  const firstNameBytes = archive.slice(30, 30 + firstNameLen);
  assert.equal(new TextDecoder().decode(firstNameBytes), arabicFilename);

  const firstDataBytes = archive.slice(
    30 + firstNameLen,
    30 + firstNameLen + firstDataLen
  );
  assert.equal(new TextDecoder().decode(firstDataBytes), body);
  assert.equal(view.getUint32(14, true), crc32(firstDataBytes));

  // Locate EOCD at the end (no comment => last 22 bytes)
  const eocdOffset = archive.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);

  // Verify Central Directory header signature and UTF-8 flag
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  assert.equal(view.getUint32(cdOffset, true), 0x02014b50);
  assert.equal(view.getUint16(cdOffset + 8, true) & 0x0800, 0x0800);
});

test('formatZipByteSize formats bytes, KB, and MB cleanly in Arabic and English', () => {
  assert.equal(formatZipByteSize(512, 'en'), '512 B');
  assert.equal(formatZipByteSize(512, 'ar'), '512 بايت');
  assert.equal(formatZipByteSize(2048, 'en'), '2.0 KB');
  assert.equal(formatZipByteSize(2048, 'ar'), '2.0 كيلوبايت');
  assert.equal(formatZipByteSize(1572864, 'en'), '1.50 MB');
});
