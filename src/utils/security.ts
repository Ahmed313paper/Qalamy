import type {
  AppSettings,
  Notebook,
  Paper,
  PaperSnapshot,
  QalamiBackupFile,
  TaskItem,
  TrashedPaper,
} from '../types/qalami';

export const MAX_FONT_BYTES = 10 * 1024 * 1024; // 10MB
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024; // 25MB
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024; // 50MB

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'del',
  'h1',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'blockquote',
  'span',
  'div',
  'mark',
  'img',
]);

const STRIP_WITH_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'svg',
  'math',
  'noscript',
  'template',
  'textarea',
  'title',
]);

const VOID_TAGS = new Set(['br', 'img']);

const SAFE_IMAGE_DATA_URI_RE =
  /^data:image\/(png|jpe?g|webp|gif|bmp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_COLOR_VALUE_RE =
  /^(#[0-9a-f]{3,8}|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|hsla?\(\s*\d+\s*,\s*\d+%\s*,\s*\d+%(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|transparent|inherit|currentcolor|black|white|red|blue|green|yellow|orange|purple|gray|grey)$/i;
const SAFE_PERCENT_RE = /^(?:100|[1-9]?\d)%$/;
const SAFE_TOKEN_RE = /^[a-z0-9-]+$/i;

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeImageSrc(src: string): boolean {
  const trimmed = String(src || '').trim();
  if (!trimmed) return false;
  if (SAFE_IMAGE_DATA_URI_RE.test(trimmed)) return true;
  // Allow only clean relative PNG/WebP/JPG local assets
  if (/^\/[a-zA-Z0-9._/-]+\.(?:png|jpe?g|webp|gif)$/.test(trimmed)) return true;
  return false;
}

export function sanitizeInlineStyle(rawStyle: string): string {
  const parts = String(rawStyle || '')
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);
  const safeParts: string[] = [];

  for (const part of parts) {
    const colon = part.indexOf(':');
    if (colon <= 0) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    const lowerVal = val.toLowerCase();

    if (
      lowerVal.includes('url(') ||
      lowerVal.includes('expression(') ||
      lowerVal.includes('javascript:')
    ) {
      continue;
    }

    if (prop === 'width' && SAFE_PERCENT_RE.test(val)) {
      safeParts.push(`width: ${val}`);
    } else if (
      (prop === 'color' || prop === 'background-color') &&
      SAFE_COLOR_VALUE_RE.test(val)
    ) {
      safeParts.push(`${prop}: ${val}`);
    } else if (
      prop === 'text-align' &&
      /^(start|end|left|right|center|justify)$/i.test(val)
    ) {
      safeParts.push(`text-align: ${lowerVal}`);
    }
  }

  return safeParts.join('; ');
}

function sanitizeAttribute(
  tagName: string,
  attrNameRaw: string,
  attrValRaw: string
): [string, string] | null {
  const attrName = attrNameRaw.toLowerCase();
  const attrVal = String(attrValRaw || '');

  // Block all inline event handlers and dangerous URI attributes
  if (attrName.startsWith('on')) return null;

  if (attrName === 'dir' && /^(auto|rtl|ltr)$/i.test(attrVal.trim())) {
    return ['dir', attrVal.trim().toLowerCase()];
  }
  if (
    tagName === 'li' &&
    attrName === 'data-checked' &&
    /^(true|false)$/i.test(attrVal.trim())
  ) {
    return ['data-checked', attrVal.trim().toLowerCase()];
  }
  if (
    (attrName === 'data-qcolor' || attrName === 'data-qhl') &&
    SAFE_TOKEN_RE.test(attrVal.trim())
  ) {
    return [attrName, attrVal.trim()];
  }
  if (tagName === 'mark' && attrName === 'class') {
    const safeClasses = attrVal
      .split(/\s+/)
      .filter((c) => c === 'q-find-hit' || c === 'q-find-active');
    if (safeClasses.length > 0) return ['class', safeClasses.join(' ')];
    return null;
  }
  if (attrName === 'style') {
    const cleaned = sanitizeInlineStyle(attrVal);
    return cleaned ? ['style', cleaned] : null;
  }
  if (tagName === 'img' && attrName === 'src') {
    return isSafeImageSrc(attrVal) ? ['src', attrVal.trim()] : null;
  }
  if (tagName === 'img' && attrName === 'alt') {
    return ['alt', attrVal.slice(0, 200)];
  }
  return null;
}

function serializeSanitizedNode(node: Node): string {
  if (node.nodeType === 3) {
    return escapeHtml(node.textContent || '');
  }
  if (node.nodeType !== 1) return '';

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (STRIP_WITH_CONTENT_TAGS.has(tag)) {
    return '';
  }

  let childrenHtml = '';
  for (const child of Array.from(el.childNodes)) {
    childrenHtml += serializeSanitizedNode(child);
  }

  if (!ALLOWED_TAGS.has(tag)) {
    return childrenHtml;
  }

  const safeAttrs: string[] = [];
  let hasValidImgSrc = tag !== 'img';

  for (const attr of Array.from(el.attributes)) {
    const clean = sanitizeAttribute(tag, attr.name, attr.value);
    if (clean) {
      if (tag === 'img' && clean[0] === 'src') {
        hasValidImgSrc = true;
      }
      safeAttrs.push(`${clean[0]}="${escapeHtml(clean[1])}"`);
    }
  }

  if (tag === 'img' && !hasValidImgSrc) {
    return '';
  }

  const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
  if (VOID_TAGS.has(tag)) {
    return `<${tag}${attrStr} />`;
  }
  return `<${tag}${attrStr}>${childrenHtml}</${tag}>`;
}

function sanitizeRichHtmlPure(rawHtml: string): string {
  // Remove HTML comments first
  let working = String(rawHtml || '').replace(/<!--[\s\S]*?-->/g, '');

  // Strip dangerous container elements along with their inner content
  for (const tag of STRIP_WITH_CONTENT_TAGS) {
    const pairRe = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    const openOnlyRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    working = working.replace(pairRe, '').replace(openOnlyRe, '');
  }

  const tagRe = /<\/?([a-zA-Z0-9-]+)([^>]*)>/g;
  let out = '';
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(working)) !== null) {
    out += escapeHtml(working.slice(lastIdx, match.index));
    lastIdx = tagRe.lastIndex;

    const fullTag = match[0];
    const tag = match[1].toLowerCase();
    const rawAttrStr = match[2] || '';
    const isClosing = fullTag.startsWith('</');

    if (!ALLOWED_TAGS.has(tag)) {
      continue;
    }

    if (isClosing) {
      if (!VOID_TAGS.has(tag)) {
        out += `</${tag}>`;
      }
      continue;
    }

    const attrRe = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    const safeAttrs: string[] = [];
    let hasValidImgSrc = tag !== 'img';
    let attrMatch: RegExpExecArray | null;

    while ((attrMatch = attrRe.exec(rawAttrStr)) !== null) {
      const aName = attrMatch[1];
      const aVal = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
      const clean = sanitizeAttribute(tag, aName, aVal);
      if (clean) {
        if (tag === 'img' && clean[0] === 'src') {
          hasValidImgSrc = true;
        }
        safeAttrs.push(`${clean[0]}="${escapeHtml(clean[1])}"`);
      }
    }

    if (tag === 'img' && !hasValidImgSrc) {
      continue;
    }

    const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
    if (VOID_TAGS.has(tag)) {
      out += `<${tag}${attrStr} />`;
    } else {
      out += `<${tag}${attrStr}>`;
    }
  }

  out += escapeHtml(working.slice(lastIdx));
  return out;
}

/**
 * Strict allowlist HTML/XSS sanitizer applied to rich-text rendering, clipboard paste,
 * JSON backup imports, and print-ready PDF output.
 */
export function sanitizeRichHtml(rawHtml: string): string {
  const input = String(rawHtml || '');
  if (!input.trim()) return '';

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(input, 'text/html');
      let result = '';
      for (const child of Array.from(doc.body.childNodes)) {
        result += serializeSanitizedNode(child);
      }
      return result;
    } catch {
      return sanitizeRichHtmlPure(input);
    }
  }

  return sanitizeRichHtmlPure(input);
}

/**
 * Strips potentially dangerous CSS tokens from font-family strings before embedding in HTML/print output.
 */
export function sanitizeFontFamilyCss(fontFamily: string): string {
  const cleaned = String(fontFamily || '').replace(/[<>{};\\`]/g, '').trim();
  return cleaned || '"IBM Plex Sans Arabic", sans-serif';
}

/**
 * Validates custom font uploads (.ttf, .otf, .woff2) by extension, 10MB size limit, and magic binary headers.
 */
export function validateCustomFontUpload(
  fileName: string,
  buffer: ArrayBuffer
): { valid: boolean; format?: 'ttf' | 'otf' | 'woff2'; error?: string } {
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (ext !== 'ttf' && ext !== 'otf' && ext !== 'woff2') {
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
  if (ext === 'otf') {
    if (tag !== 'OTTO') return { valid: false, error: 'Invalid OTF magic header' };
    return { valid: true, format: 'otf' };
  }

  // TTF magic headers: 0x00010000, 'true', or 'typ1'
  const isTtfSfnt =
    bytes[0] === 0x00 && bytes[1] === 0x01 && bytes[2] === 0x00 && bytes[3] === 0x00;
  if (!isTtfSfnt && tag !== 'true' && tag !== 'typ1') {
    return { valid: false, error: 'Invalid TTF magic header' };
  }
  return { valid: true, format: 'ttf' };
}

const AUDIO_EXT_TO_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
};

/**
 * Validates local audio file uploads (.mp3, .m4a, .wav, .ogg) by extension, size limit (50MB),
 * and non-empty binary payload.
 */
export function validateAudioUpload(
  fileName: string,
  mimeType: string,
  buffer: ArrayBuffer
): { valid: boolean; mimeType?: string; cleanName?: string; error?: string } {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (!(ext in AUDIO_EXT_TO_MIME)) {
    return { valid: false, error: 'Unsupported audio format (.mp3, .m4a, .wav, .ogg)' };
  }
  if (!buffer || buffer.byteLength < 16 || buffer.byteLength > MAX_AUDIO_BYTES) {
    return { valid: false, error: 'Audio file is empty or exceeds 50MB limit' };
  }
  const normalizedMime =
    mimeType && mimeType.startsWith('audio/') ? mimeType : AUDIO_EXT_TO_MIME[ext];
  const cleanName =
    fileName
      .replace(/\.[^/.]+$/, '')
      .replace(/[<>{}]/g, '')
      .trim()
      .slice(0, 80) || 'Audio Track';
  return { valid: true, mimeType: normalizedMime, cleanName };
}

function stripDangerousObjectKeys<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripDangerousObjectKeys(item)) as unknown as T;
  }
  if (obj && typeof obj === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      clean[k] = stripDangerousObjectKeys(v);
    }
    return clean as T;
  }
  return obj;
}

/**
 * Validates `.qalami.json` backup files before restoring into IndexedDB and sanitizes every paper/snapshot body.
 */
export function validateBackupFile(
  raw: unknown,
  byteSize = 0
): { valid: boolean; data?: QalamiBackupFile; error?: string } {
  if (byteSize > MAX_BACKUP_BYTES) {
    return { valid: false, error: 'Backup file exceeds 25MB limit' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Invalid backup structure' };
  }

  const cleanObj = stripDangerousObjectKeys(raw) as Record<string, unknown>;
  if (cleanObj.app !== 'Qalami' || typeof cleanObj.version !== 'string') {
    return { valid: false, error: 'Unsupported backup format' };
  }
  if (!Array.isArray(cleanObj.papers)) {
    return { valid: false, error: 'Missing papers collection' };
  }

  const sanitizePaperRecord = (p: unknown): Paper | null => {
    if (!p || typeof p !== 'object') return null;
    const rec = p as Record<string, unknown>;
    if (typeof rec.id !== 'string' || !rec.id.trim()) return null;
    const rawHtml = typeof rec.contentHtml === 'string' ? rec.contentHtml : '<p dir="auto"><br></p>';
    const cleanHtml = sanitizeRichHtml(rawHtml) || '<p dir="auto"><br></p>';
    return {
      ...(rec as unknown as Paper),
      id: rec.id,
      title: typeof rec.title === 'string' ? rec.title.slice(0, 500) : '',
      contentHtml: cleanHtml,
      plainText: typeof rec.plainText === 'string' ? rec.plainText : '',
      notebookId: typeof rec.notebookId === 'string' ? rec.notebookId : 'free',
      tags: Array.isArray(rec.tags)
        ? rec.tags.filter((tg): tg is string => typeof tg === 'string')
        : [],
      wordCount: typeof rec.wordCount === 'number' && Number.isFinite(rec.wordCount) ? rec.wordCount : 0,
      pinned: Boolean(rec.pinned),
      readOnlyLock: Boolean(rec.readOnlyLock),
      orderIndex: typeof rec.orderIndex === 'number' ? rec.orderIndex : 0,
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
      updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now(),
    };
  };

  const validPapers = cleanObj.papers
    .map(sanitizePaperRecord)
    .filter((p): p is Paper => p !== null);

  const sanitizeNotebookRecord = (n: unknown): Notebook | null => {
    if (!n || typeof n !== 'object') return null;
    const rec = n as Record<string, unknown>;
    if (typeof rec.id !== 'string' || !rec.id.trim()) return null;
    const nb = rec as unknown as Notebook;
    const safeType = nb.notebookType === 'writer' ? 'writer' : 'student';

    let safeWorldData = undefined;
    if (nb.worldData && typeof nb.worldData === 'object') {
      const wd = nb.worldData;
      const safeChars = Array.isArray(wd.characters)
        ? wd.characters
            .filter((c) => Boolean(c && typeof c === 'object' && typeof c.id === 'string'))
            .map((c) => ({
              ...c,
              name: typeof c.name === 'string' ? c.name.slice(0, 200) : '',
              portraitDataUrl:
                typeof c.portraitDataUrl === 'string' && isSafeImageSrc(c.portraitDataUrl)
                  ? c.portraitDataUrl
                  : undefined,
              status:
                c.status === 'alive' || c.status === 'dead' || c.status === 'unknown'
                  ? c.status
                  : ('unknown' as const),
              titles: Array.isArray(c.titles)
                ? c.titles.filter((t): t is string => typeof t === 'string')
                : [],
              notes: typeof c.notes === 'string' ? c.notes : '',
            }))
        : [];

      const safeCountries = Array.isArray(wd.places?.countries)
        ? wd.places.countries
            .filter((p) => Boolean(p && typeof p === 'object' && typeof p.id === 'string'))
            .map((p) => ({
              ...p,
              cities: Array.isArray(p.cities)
                ? p.cities.filter((ct) => Boolean(ct && typeof ct === 'object' && typeof ct.id === 'string'))
                : [],
            }))
        : [];

      safeWorldData = {
        ...wd,
        characters: safeChars,
        places: {
          worldName: typeof wd.places?.worldName === 'string' ? wd.places.worldName : '',
          continents: Array.isArray(wd.places?.continents) ? wd.places.continents : [],
          countries: safeCountries,
        },
        events: Array.isArray(wd.events)
          ? wd.events.filter((ev) => Boolean(ev && typeof ev === 'object' && typeof ev.id === 'string'))
          : [],
      };
    }

    return {
      ...nb,
      notebookType: nb.notebookType ? safeType : undefined,
      worldData: safeWorldData,
      subSections: Array.isArray(nb.subSections)
        ? nb.subSections.filter((s): s is string => typeof s === 'string')
        : [],
    };
  };

  const validNotebooks = Array.isArray(cleanObj.notebooks)
    ? cleanObj.notebooks
        .map(sanitizeNotebookRecord)
        .filter((n): n is Notebook => n !== null)
    : [];

  const validTasks = Array.isArray(cleanObj.tasks)
    ? cleanObj.tasks.filter(
        (tk): tk is TaskItem =>
          Boolean(tk && typeof tk === 'object' && typeof (tk as TaskItem).id === 'string')
      )
    : [];

  const validSnapshots = Array.isArray(cleanObj.snapshots)
    ? cleanObj.snapshots
        .filter(
          (sn): sn is PaperSnapshot =>
            Boolean(sn && typeof sn === 'object' && typeof (sn as PaperSnapshot).id === 'string')
        )
        .map((sn) => ({
          ...sn,
          contentHtml: sanitizeRichHtml(sn.contentHtml || ''),
        }))
    : [];

  const validTrash = Array.isArray(cleanObj.trash)
    ? (cleanObj.trash
        .map((tr) => {
          const base = sanitizePaperRecord(tr);
          if (!base) return null;
          const deletedAt =
            typeof (tr as TrashedPaper).deletedAt === 'number'
              ? (tr as TrashedPaper).deletedAt
              : Date.now();
          return { ...base, deletedAt };
        })
        .filter((tr): tr is TrashedPaper => tr !== null))
    : [];

  const validated: QalamiBackupFile = {
    app: 'Qalami',
    version: cleanObj.version,
    exportedAt: typeof cleanObj.exportedAt === 'number' ? cleanObj.exportedAt : Date.now(),
    papers: validPapers,
    notebooks: validNotebooks,
    tasks: validTasks,
    snapshots: validSnapshots,
    trash: validTrash,
    settings: cleanObj.settings as AppSettings,
  };

  return { valid: true, data: validated };
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getCryptoSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto is required for PIN hashing');
  }
  return subtle;
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/**
 * Hashes a paper lock PIN using SHA-256 + per-paper random salt via Web Crypto API.
 */
export async function hashPin(
  pin: string,
  saltHex = generateSaltHex()
): Promise<{ pinHash: string; pinSalt: string }> {
  const subtle = getCryptoSubtle();
  const encoder = new TextEncoder();
  const payload = encoder.encode(`${saltHex}:${pin.trim()}`);
  const digest = await subtle.digest('SHA-256', payload);
  return {
    pinHash: toHex(new Uint8Array(digest)),
    pinSalt: saltHex,
  };
}

/**
 * Verifies a candidate PIN against a salted SHA-256 hash (with fallback for legacy pinCode migration).
 */
export async function verifyPin(
  candidatePin: string,
  stored: { pinHash?: string; pinSalt?: string; pinCode?: string }
): Promise<boolean> {
  const clean = candidatePin.trim();
  if (!clean) return false;
  if (stored.pinHash && stored.pinSalt) {
    const { pinHash } = await hashPin(clean, stored.pinSalt);
    if (pinHash.length !== stored.pinHash.length) return false;
    // Constant-time string comparison
    let diff = 0;
    for (let i = 0; i < pinHash.length; i++) {
      diff |= pinHash.charCodeAt(i) ^ stored.pinHash.charCodeAt(i);
    }
    return diff === 0;
  }
  if (stored.pinCode) {
    return clean === stored.pinCode;
  }
  return false;
}
