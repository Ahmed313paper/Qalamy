import type { CustomFontRecord, FontLanguageCategory } from '../types/qalami';
import { MAX_FONT_BYTES } from './security';

export const CUSTOM_FONTS_DB_NAME = 'qalami_custom_fonts';
export const CUSTOM_FONTS_STORE_NAME = 'fonts';
const CUSTOM_FONTS_DB_VERSION = 1;
const MAX_ZIP_FONT_ENTRIES = 120;

export type SupportedFontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';

export interface ExtractedFontEntry {
  fileName: string;
  cleanName: string;
  format: SupportedFontFormat;
  buffer: ArrayBuffer;
}

export interface FontImportResult {
  imported: CustomFontRecord[];
  skipped: string[];
}

const ARABIC_FONT_HINT_RE =
  /[\u0600-\u06FF]|arab|naskh|kufi|ruqaa|thuluth|diwani|amiri|cairo|tajawal|almarai|el[-_ ]?messiri|changa|reem|scheherazade|lateef|aref|katibeh|markazi|harmattan|lemonada|rakkas|mada|lalezar|jomhuria|mirza|qahiri|vazirmatn|readex|alexandria|gulzar|fustat|beiruti|kufam|sakkal|ge[-_ ]?ss|droid[-_ ]?arabic|simplified[-_ ]?arabic|traditional[-_ ]?arabic|andalus/i;

export function hasArabicFontNameHint(name: string): boolean {
  return ARABIC_FONT_HINT_RE.test(String(name || ''));
}

export function cleanFontDisplayName(fileName: string): string {
  const base = String(fileName || '').split('/').pop() || fileName;
  const noExt = base.replace(/\.[^/.]+$/, '').trim();
  return (noExt || 'Custom Font').replace(/[<>{}]/g, '').slice(0, 64);
}

/**
 * Validates .ttf, .otf, .woff, and .woff2 binary buffers using extension, size limit, and magic headers.
 */
export function validateFontBinary(
  fileName: string,
  buffer: ArrayBuffer
): { valid: boolean; format?: SupportedFontFormat; error?: string } {
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (ext !== 'ttf' && ext !== 'otf' && ext !== 'woff' && ext !== 'woff2') {
    return { valid: false, error: 'Unsupported font extension' };
  }
  if (!buffer || buffer.byteLength < 12 || buffer.byteLength > MAX_FONT_BYTES) {
    return { valid: false, error: 'Font file exceeds 10MB limit or is malformed' };
  }

  const bytes = new Uint8Array(buffer.slice(0, 4));
  const tag = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);

  if (ext === 'woff2') {
    if (tag !== 'wOF2') return { valid: false, error: 'Invalid WOFF2 magic header' };
    return { valid: true, format: 'woff2' };
  }
  if (ext === 'woff') {
    if (tag !== 'wOFF') return { valid: false, error: 'Invalid WOFF magic header' };
    return { valid: true, format: 'woff' };
  }
  if (ext === 'otf') {
    if (tag !== 'OTTO') return { valid: false, error: 'Invalid OTF magic header' };
    return { valid: true, format: 'otf' };
  }

  const isTtfSfnt =
    bytes[0] === 0x00 && bytes[1] === 0x01 && bytes[2] === 0x00 && bytes[3] === 0x00;
  if (!isTtfSfnt && tag !== 'true' && tag !== 'typ1') {
    return { valid: false, error: 'Invalid TTF magic header' };
  }
  return { valid: true, format: 'ttf' };
}

function readTag(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function cmapFormat4HasCodepoint(
  view: DataView,
  subtableOffset: number,
  targetCp: number
): boolean {
  if (subtableOffset + 14 > view.byteLength) return false;
  const segCountX2 = view.getUint16(subtableOffset + 6, false);
  const segCount = segCountX2 / 2;
  const endCodeBase = subtableOffset + 14;
  const startCodeBase = endCodeBase + segCountX2 + 2;
  if (startCodeBase + segCountX2 > view.byteLength) return false;

  for (let i = 0; i < segCount; i++) {
    const endCode = view.getUint16(endCodeBase + i * 2, false);
    if (targetCp > endCode) continue;
    const startCode = view.getUint16(startCodeBase + i * 2, false);
    if (targetCp >= startCode && startCode !== 0xffff) {
      return true;
    }
    break;
  }
  return false;
}

function cmapFormat12HasCodepoint(
  view: DataView,
  subtableOffset: number,
  targetCp: number
): boolean {
  if (subtableOffset + 16 > view.byteLength) return false;
  const numGroups = view.getUint32(subtableOffset + 12, false);
  const groupsBase = subtableOffset + 16;
  const maxGroups = Math.min(
    numGroups,
    Math.floor((view.byteLength - groupsBase) / 12)
  );
  for (let i = 0; i < maxGroups; i++) {
    const g = groupsBase + i * 12;
    const startCharCode = view.getUint32(g, false);
    const endCharCode = view.getUint32(g + 4, false);
    if (targetCp >= startCharCode && targetCp <= endCharCode) {
      return true;
    }
  }
  return false;
}

/**
 * Inspects uncompressed SFNT (.ttf / .otf) cmap and OS/2 tables to determine if the font
 * contains Arabic script glyphs (e.g. U+0627, U+0628, U+0645).
 * Returns boolean when definitively determined from SFNT tables, or null for compressed/header-only buffers.
 */
export function detectArabicSupportInFontBuffer(buffer: ArrayBuffer): boolean | null {
  if (!buffer || buffer.byteLength < 12) return null;
  const view = new DataView(buffer);
  const sfntTag = readTag(view, 0);
  const isSfnt =
    (view.getUint8(0) === 0x00 &&
      view.getUint8(1) === 0x01 &&
      view.getUint8(2) === 0x00 &&
      view.getUint8(3) === 0x00) ||
    sfntTag === 'OTTO' ||
    sfntTag === 'true' ||
    sfntTag === 'typ1';

  if (!isSfnt) return null;

  const numTables = view.getUint16(4, false);
  if (numTables === 0 || 12 + numTables * 16 > view.byteLength) {
    return null;
  }

  let cmapOffset = 0;
  let cmapLength = 0;
  let os2Offset = 0;
  let os2Length = 0;

  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = readTag(view, rec);
    const offset = view.getUint32(rec + 8, false);
    const length = view.getUint32(rec + 12, false);
    if (tag === 'cmap') {
      cmapOffset = offset;
      cmapLength = length;
    } else if (tag === 'OS/2') {
      os2Offset = offset;
      os2Length = length;
    }
  }

  if (cmapOffset > 0 && cmapOffset + cmapLength <= view.byteLength && cmapLength >= 12) {
    const numSubtables = view.getUint16(cmapOffset + 2, false);
    let sawSupportedCmap = false;
    const arabicSampleCodepoints = [0x0627, 0x0628, 0x0645]; // ا ب م

    for (let i = 0; i < numSubtables; i++) {
      const entryOffset = cmapOffset + 4 + i * 8;
      if (entryOffset + 8 > view.byteLength) break;
      const platformId = view.getUint16(entryOffset, false);
      const encodingId = view.getUint16(entryOffset + 2, false);
      const relOffset = view.getUint32(entryOffset + 4, false);
      const subtableOffset = cmapOffset + relOffset;
      if (subtableOffset + 4 > view.byteLength) continue;

      const isUnicodeCmap =
        platformId === 0 || (platformId === 3 && (encodingId === 1 || encodingId === 10));
      if (!isUnicodeCmap) continue;

      const format = view.getUint16(subtableOffset, false);
      if (format === 4) {
        sawSupportedCmap = true;
        if (arabicSampleCodepoints.some((cp) => cmapFormat4HasCodepoint(view, subtableOffset, cp))) {
          return true;
        }
      } else if (format === 12) {
        sawSupportedCmap = true;
        if (arabicSampleCodepoints.some((cp) => cmapFormat12HasCodepoint(view, subtableOffset, cp))) {
          return true;
        }
      }
    }

    if (sawSupportedCmap) {
      return false;
    }
  }

  if (os2Offset > 0 && os2Offset + 46 <= view.byteLength && os2Length >= 46) {
    const ulUnicodeRange1 = view.getUint32(os2Offset + 42, false);
    const hasArabicBit = (ulUnicodeRange1 & (1 << 13)) !== 0;
    return hasArabicBit;
  }

  return null;
}

/**
 * Runtime browser canvas probe for WOFF/WOFF2 fonts whose SFNT tables are compressed:
 * renders an Arabic sample onto two canvases with different fallback families.
 * If the custom font covers Arabic glyphs, both renders produce identical metrics/pixels.
 */
export function detectArabicSupportInBrowser(fontFamily: string): boolean | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvasA = document.createElement('canvas');
    const canvasB = document.createElement('canvas');
    canvasA.width = 96;
    canvasA.height = 48;
    canvasB.width = 96;
    canvasB.height = 48;

    const ctxA = canvasA.getContext('2d');
    const ctxB = canvasB.getContext('2d');
    if (!ctxA || !ctxB) return null;

    const sample = 'أبجد';
    ctxA.font = `28px "${fontFamily}", monospace`;
    ctxB.font = `28px "${fontFamily}", serif`;

    const widthA = ctxA.measureText(sample).width;
    const widthB = ctxB.measureText(sample).width;
    if (Math.abs(widthA - widthB) > 0.5) {
      return false;
    }

    ctxA.fillStyle = '#ffffff';
    ctxB.fillStyle = '#ffffff';
    ctxA.fillText(sample, 8, 34);
    ctxB.fillText(sample, 8, 34);

    const dataA = ctxA.getImageData(0, 0, canvasA.width, canvasA.height).data;
    const dataB = ctxB.getImageData(0, 0, canvasB.width, canvasB.height).data;

    let hasInk = false;
    for (let i = 3; i < dataA.length; i += 4) {
      if (dataA[i] > 0) hasInk = true;
      if (dataA[i] !== dataB[i]) {
        return false;
      }
    }
    return hasInk ? true : null;
  } catch {
    return null;
  }
}

export function inferFontCategory(params: {
  name: string;
  buffer?: ArrayBuffer;
  browserSupportsArabic?: boolean | null;
  explicitCategory?: FontLanguageCategory;
}): FontLanguageCategory {
  if (params.explicitCategory === 'ar' || params.explicitCategory === 'en') {
    return params.explicitCategory;
  }
  if (params.buffer) {
    const sfntCheck = detectArabicSupportInFontBuffer(params.buffer);
    if (sfntCheck === true) return 'ar';
    if (sfntCheck === false) return 'en';
  }
  if (params.browserSupportsArabic === true) return 'ar';
  if (params.browserSupportsArabic === false) return 'en';
  return hasArabicFontNameHint(params.name) ? 'ar' : 'en';
}

async function inflateRawDeflate(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream is not available in this environment');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy.buffer])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

/**
 * Pure offline PKZIP extractor supporting STORE (0) and DEFLATE (8) entries.
 * Extracts valid .ttf, .otf, .woff, and .woff2 fonts while ignoring __MACOSX and invalid payloads.
 */
export async function extractFontsFromZipBuffer(
  zipBuffer: ArrayBuffer
): Promise<{ fonts: ExtractedFontEntry[]; skipped: string[] }> {
  const bytes = new Uint8Array(zipBuffer);
  const view = new DataView(zipBuffer);
  const decoder = new TextDecoder('utf-8');
  const fonts: ExtractedFontEntry[] = [];
  const skipped: string[] = [];

  if (bytes.byteLength < 22) {
    return { fonts, skipped };
  }

  // Locate End of Central Directory (EOCD: 0x06054b50)
  const minOffset = Math.max(0, bytes.byteLength - 65557);
  let eocdOffset = -1;
  for (let i = bytes.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    return { fonts, skipped };
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  if (centralDirOffset + centralDirSize > bytes.byteLength) {
    return { fonts, skipped };
  }

  let cursor = centralDirOffset;
  const maxEntries = Math.min(totalEntries, MAX_ZIP_FONT_ENTRIES * 4);

  for (let idx = 0; idx < maxEntries && cursor + 46 <= bytes.byteLength; idx++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;

    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const entryName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    const baseName = entryName.split('/').pop() || '';
    if (
      !baseName ||
      entryName.endsWith('/') ||
      entryName.startsWith('__MACOSX/') ||
      baseName.startsWith('.')
    ) {
      continue;
    }

    const ext = baseName.split('.').pop()?.toLowerCase();
    if (ext !== 'ttf' && ext !== 'otf' && ext !== 'woff' && ext !== 'woff2') {
      continue;
    }

    if (uncompressedSize > MAX_FONT_BYTES || compressedSize > MAX_FONT_BYTES) {
      skipped.push(baseName);
      continue;
    }

    if (
      localHeaderOffset + 30 > bytes.byteLength ||
      view.getUint32(localHeaderOffset, true) !== 0x04034b50
    ) {
      skipped.push(baseName);
      continue;
    }

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > bytes.byteLength) {
      skipped.push(baseName);
      continue;
    }

    const compressedSlice = bytes.subarray(dataStart, dataEnd);
    let rawBytes: Uint8Array;

    try {
      if (method === 0) {
        rawBytes = new Uint8Array(compressedSlice.byteLength);
        rawBytes.set(compressedSlice);
      } else if (method === 8) {
        rawBytes = await inflateRawDeflate(compressedSlice);
      } else {
        skipped.push(baseName);
        continue;
      }
    } catch {
      skipped.push(baseName);
      continue;
    }

    const rawBuffer = rawBytes.buffer.slice(
      rawBytes.byteOffset,
      rawBytes.byteOffset + rawBytes.byteLength
    ) as ArrayBuffer;
    const validation = validateFontBinary(baseName, rawBuffer);
    if (!validation.valid || !validation.format) {
      skipped.push(baseName);
      continue;
    }

    fonts.push({
      fileName: baseName,
      cleanName: cleanFontDisplayName(baseName),
      format: validation.format,
      buffer: rawBuffer,
    });

    if (fonts.length >= MAX_ZIP_FONT_ENTRIES) {
      break;
    }
  }

  return { fonts, skipped };
}

let fontsDbPromise: Promise<IDBDatabase> | null = null;

function openCustomFontsDatabase(): Promise<IDBDatabase> {
  if (fontsDbPromise) return fontsDbPromise;
  fontsDbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(CUSTOM_FONTS_DB_NAME, CUSTOM_FONTS_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CUSTOM_FONTS_STORE_NAME)) {
        db.createObjectStore(CUSTOM_FONTS_STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        fontsDbPromise = null;
      };
      db.onclose = () => {
        fontsDbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      fontsDbPromise = null;
      reject(request.error);
    };
    request.onblocked = () => {
      fontsDbPromise = null;
      reject(new Error('IndexedDB qalami_custom_fonts blocked'));
    };
  });
  return fontsDbPromise;
}

export async function loadAllCustomFontsFromIdb(): Promise<CustomFontRecord[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openCustomFontsDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CUSTOM_FONTS_STORE_NAME, 'readonly');
    const store = tx.objectStore(CUSTOM_FONTS_STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const list = ((req.result as CustomFontRecord[]) || []).sort(
        (a, b) => b.createdAt - a.createdAt
      );
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomFontToIdb(font: CustomFontRecord): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openCustomFontsDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CUSTOM_FONTS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(CUSTOM_FONTS_STORE_NAME);
    const req = store.put(font);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCustomFontFromIdb(id: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openCustomFontsDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CUSTOM_FONTS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(CUSTOM_FONTS_STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function registerCustomFontFace(font: CustomFontRecord): Promise<boolean> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const face = new FontFace(font.family, font.data);
    const loaded = await face.load();
    document.fonts.add(loaded);
    return true;
  } catch {
    return false;
  }
}

export async function buildAndPersistCustomFontRecord(params: {
  fileName: string;
  format: SupportedFontFormat;
  buffer: ArrayBuffer;
  indexOffset?: number;
}): Promise<CustomFontRecord> {
  const cleanName = cleanFontDisplayName(params.fileName);
  const stamp = Date.now();
  const suffix = Math.random().toString(36).slice(2, 6);
  const uniqueId = `font-${stamp}-${params.indexOffset ?? 0}-${suffix}`;
  const family = `QalamiCustom_${stamp}_${params.indexOffset ?? 0}_${suffix}`;

  const draftRecord: CustomFontRecord = {
    id: uniqueId,
    name: cleanName,
    family,
    format: params.format,
    data: params.buffer,
    createdAt: stamp + (params.indexOffset ?? 0),
  };

  await registerCustomFontFace(draftRecord);

  const sfntSupportsArabic = detectArabicSupportInFontBuffer(params.buffer);
  const browserSupportsArabic =
    sfntSupportsArabic === null ? detectArabicSupportInBrowser(family) : null;

  const category = inferFontCategory({
    name: cleanName,
    buffer: params.buffer,
    browserSupportsArabic,
  });

  const finalRecord: CustomFontRecord = {
    ...draftRecord,
    category,
  };

  await saveCustomFontToIdb(finalRecord);
  return finalRecord;
}

/**
 * Processes a batch of user-selected File objects (single/multiple fonts and/or .zip bundles),
 * registers each via FontFace API, detects Arabic vs English script support, and persists to IndexedDB.
 */
export async function importFontFilesBatch(files: FileList | File[]): Promise<FontImportResult> {
  const fileArray = Array.from(files || []);
  const imported: CustomFontRecord[] = [];
  const skipped: string[] = [];
  let seq = 0;

  for (const file of fileArray) {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'zip') {
      try {
        const zipBuf = await file.arrayBuffer();
        const extracted = await extractFontsFromZipBuffer(zipBuf);
        skipped.push(...extracted.skipped);
        for (const entry of extracted.fonts) {
          const rec = await buildAndPersistCustomFontRecord({
            fileName: entry.fileName,
            format: entry.format,
            buffer: entry.buffer,
            indexOffset: seq++,
          });
          imported.push(rec);
        }
      } catch {
        skipped.push(file.name);
      }
      continue;
    }

    try {
      const buffer = await file.arrayBuffer();
      const validation = validateFontBinary(file.name, buffer);
      if (!validation.valid || !validation.format) {
        skipped.push(file.name);
        continue;
      }
      const rec = await buildAndPersistCustomFontRecord({
        fileName: file.name,
        format: validation.format,
        buffer,
        indexOffset: seq++,
      });
      imported.push(rec);
    } catch {
      skipped.push(file.name);
    }
  }

  return { imported, skipped };
}
