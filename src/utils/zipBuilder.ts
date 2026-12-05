import type { Language } from '../types/qalami';

export interface ZipEntryInput {
  name: string;
  content: string | Uint8Array;
  modifiedAt?: number | Date;
}

const utf8Encoder = new TextEncoder();

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function encodeUtf8(text: string): Uint8Array {
  return utf8Encoder.encode(text);
}

function toDosDateTime(input?: number | Date): { dosTime: number; dosDate: number } {
  const d = input instanceof Date ? input : new Date(input ?? Date.now());
  const year = Math.max(1980, Math.min(2107, d.getFullYear()));
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hours = d.getHours();
  const minutes = d.getMinutes();
  const seconds = Math.floor(d.getSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

/**
 * Zero-dependency, 100% offline PKZIP archive builder (STORE method 0) with UTF-8
 * General Purpose Bit Flag 0x0800 set in both local and central headers so Arabic
 * filenames extract cleanly across Windows, macOS, iOS, Android, and Linux.
 */
export function buildZipArchive(entries: ZipEntryInput[]): Uint8Array {
  const UTF8_FLAG = 0x0800;

  interface PreparedEntry {
    nameBytes: Uint8Array;
    dataBytes: Uint8Array;
    crc: number;
    dosTime: number;
    dosDate: number;
    localHeaderOffset: number;
  }

  const prepared: PreparedEntry[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = entry.name.replace(/^\/+/, '') || 'file.txt';
    const nameBytes = encodeUtf8(cleanName);
    const dataBytes =
      typeof entry.content === 'string' ? encodeUtf8(entry.content) : entry.content;
    const crc = crc32(dataBytes);
    const { dosTime, dosDate } = toDosDateTime(entry.modifiedAt);

    prepared.push({
      nameBytes,
      dataBytes,
      crc,
      dosTime,
      dosDate,
      localHeaderOffset: offset,
    });

    offset += 30 + nameBytes.length + dataBytes.length;
  }

  const centralDirStart = offset;
  let centralDirSize = 0;
  for (const item of prepared) {
    centralDirSize += 46 + item.nameBytes.length;
  }

  const totalSize = offset + centralDirSize + 22;
  const output = new Uint8Array(totalSize);
  const view = new DataView(output.buffer);

  // 1. Write Local File Headers + File Data
  for (const item of prepared) {
    const p = item.localHeaderOffset;
    view.setUint32(p + 0, 0x04034b50, true); // Local file header signature
    view.setUint16(p + 4, 20, true); // Version needed to extract (2.0)
    view.setUint16(p + 6, UTF8_FLAG, true); // General purpose bit flag (UTF-8)
    view.setUint16(p + 8, 0, true); // Compression method: 0 (STORE)
    view.setUint16(p + 10, item.dosTime, true);
    view.setUint16(p + 12, item.dosDate, true);
    view.setUint32(p + 14, item.crc, true);
    view.setUint32(p + 18, item.dataBytes.length, true); // Compressed size
    view.setUint32(p + 22, item.dataBytes.length, true); // Uncompressed size
    view.setUint16(p + 26, item.nameBytes.length, true); // File name length
    view.setUint16(p + 28, 0, true); // Extra field length

    output.set(item.nameBytes, p + 30);
    output.set(item.dataBytes, p + 30 + item.nameBytes.length);
  }

  // 2. Write Central Directory File Headers
  let cdCursor = centralDirStart;
  for (const item of prepared) {
    view.setUint32(cdCursor + 0, 0x02014b50, true); // Central directory signature
    view.setUint16(cdCursor + 4, 20, true); // Version made by
    view.setUint16(cdCursor + 6, 20, true); // Version needed to extract
    view.setUint16(cdCursor + 8, UTF8_FLAG, true); // General purpose bit flag (UTF-8)
    view.setUint16(cdCursor + 10, 0, true); // Compression method: 0 (STORE)
    view.setUint16(cdCursor + 12, item.dosTime, true);
    view.setUint16(cdCursor + 14, item.dosDate, true);
    view.setUint32(cdCursor + 16, item.crc, true);
    view.setUint32(cdCursor + 20, item.dataBytes.length, true); // Compressed size
    view.setUint32(cdCursor + 24, item.dataBytes.length, true); // Uncompressed size
    view.setUint16(cdCursor + 28, item.nameBytes.length, true); // File name length
    view.setUint16(cdCursor + 30, 0, true); // Extra field length
    view.setUint16(cdCursor + 32, 0, true); // File comment length
    view.setUint16(cdCursor + 34, 0, true); // Disk number start
    view.setUint16(cdCursor + 36, 0, true); // Internal file attributes
    view.setUint32(cdCursor + 38, 0, true); // External file attributes
    view.setUint32(cdCursor + 42, item.localHeaderOffset, true); // Relative offset of local header

    output.set(item.nameBytes, cdCursor + 46);
    cdCursor += 46 + item.nameBytes.length;
  }

  // 3. Write End of Central Directory Record (EOCD)
  view.setUint32(cdCursor + 0, 0x06054b50, true); // EOCD signature
  view.setUint16(cdCursor + 4, 0, true); // Number of this disk
  view.setUint16(cdCursor + 6, 0, true); // Disk where central directory starts
  view.setUint16(cdCursor + 8, prepared.length, true); // Entries on this disk
  view.setUint16(cdCursor + 10, prepared.length, true); // Total entries
  view.setUint32(cdCursor + 12, centralDirSize, true); // Size of central directory
  view.setUint32(cdCursor + 16, centralDirStart, true); // Offset of start of central directory
  view.setUint16(cdCursor + 20, 0, true); // Comment length

  return output;
}

export function createZipBlob(entries: ZipEntryInput[]): Blob {
  const bytes = buildZipArchive(entries);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/zip' });
}

export function formatZipByteSize(bytes: number, lang: Language): string {
  if (!Number.isFinite(bytes) || bytes < 0) bytes = 0;
  if (bytes < 1024) {
    return lang === 'ar' ? `${bytes} بايت` : `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    const kb = (bytes / 1024).toFixed(1);
    return lang === 'ar' ? `${kb} كيلوبايت` : `${kb} KB`;
  }
  const mb = (bytes / (1024 * 1024)).toFixed(2);
  return lang === 'ar' ? `${mb} ميجابايت` : `${mb} MB`;
}
