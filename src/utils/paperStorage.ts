import type { Paper, PaperAppearance, PaperSize } from '../types/qalami';

export const PAPER_DB_NAME = 'qalami_papers_db';
const PAPER_DB_VERSION = 1;
const PAPER_BODY_STORE = 'paperBodies';

export const PAPER_BODY_MIGRATION_FLAG = 'qalami_papers_migrated_v1';
export const PAPER_META_LOCALSTORAGE_KEY = 'qalami_papers_meta_v1';

export interface PaperSizeSpec {
  id: PaperSize;
  maxWidthPx: number;
  sheetClass: string;
  pageCssSize: string;
  marginCss: string;
}

export const PAPER_SIZE_SPECS: Record<PaperSize, PaperSizeSpec> = {
  A3: {
    id: 'A3',
    maxWidthPx: 1123,
    sheetClass: 'w-full min-w-[780px] sm:min-w-0 max-w-[1123px] mx-auto',
    pageCssSize: 'A3',
    marginCss: '22mm 20mm',
  },
  A4: {
    id: 'A4',
    maxWidthPx: 794,
    sheetClass: 'w-full max-w-[794px] mx-auto',
    pageCssSize: 'A4',
    marginCss: '22mm 20mm',
  },
  A5: {
    id: 'A5',
    maxWidthPx: 559,
    sheetClass: 'w-full max-w-[559px] mx-auto',
    pageCssSize: 'A5',
    marginCss: '16mm 14mm',
  },
};

export function resolvePaperSize(appearance?: Partial<PaperAppearance>): PaperSize {
  if (appearance?.paperSize === 'A3' || appearance?.paperSize === 'A5') {
    return appearance.paperSize;
  }
  return 'A4';
}

export interface StoredPaperBody {
  id: string;
  contentHtml: string;
  plainText: string;
  updatedAt: number;
}

export interface PaperBodySavePayload {
  contentHtml: string;
  plainText: string;
  updatedAt?: number;
}

let paperDbPromise: Promise<IDBDatabase> | null = null;

function openPaperBodyDb(): Promise<IDBDatabase> | null {
  if (typeof indexedDB === 'undefined') return null;
  if (paperDbPromise) return paperDbPromise;

  paperDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(PAPER_DB_NAME, PAPER_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PAPER_BODY_STORE)) {
        db.createObjectStore(PAPER_BODY_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        paperDbPromise = null;
      };
      db.onclose = () => {
        paperDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      paperDbPromise = null;
      reject(req.error);
    };
    req.onblocked = () => {
      paperDbPromise = null;
      reject(new Error('Paper body IndexedDB blocked'));
    };
  });

  return paperDbPromise;
}

export async function savePaperContent(
  id: string,
  content: PaperBodySavePayload
): Promise<void> {
  if (!id) return;
  const dbP = openPaperBodyDb();
  if (!dbP) return;

  const db = await dbP;
  const record: StoredPaperBody = {
    id,
    contentHtml: content.contentHtml || '',
    plainText: content.plainText || '',
    updatedAt: content.updatedAt ?? Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PAPER_BODY_STORE, 'readwrite');
    const store = tx.objectStore(PAPER_BODY_STORE);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function loadPaperContent(id: string): Promise<StoredPaperBody | null> {
  if (!id) return null;
  const dbP = openPaperBodyDb();
  if (!dbP) return null;

  const db = await dbP;
  return new Promise<StoredPaperBody | null>((resolve, reject) => {
    const tx = db.transaction(PAPER_BODY_STORE, 'readonly');
    const store = tx.objectStore(PAPER_BODY_STORE);
    const req = store.get(id);
    req.onsuccess = () => resolve((req.result as StoredPaperBody | undefined) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deletePaperContent(id: string): Promise<void> {
  if (!id) return;
  const dbP = openPaperBodyDb();
  if (!dbP) return;

  const db = await dbP;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PAPER_BODY_STORE, 'readwrite');
    const store = tx.objectStore(PAPER_BODY_STORE);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function clearAllPaperContents(): Promise<void> {
  const dbP = openPaperBodyDb();
  if (!dbP) return;

  const db = await dbP;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PAPER_BODY_STORE, 'readwrite');
    const store = tx.objectStore(PAPER_BODY_STORE);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const LEGACY_BODY_PREFIXES = ['qalami_paper_body_', 'paper_content_', 'qalami_draft_'];

export async function migrateLegacyLocalStorageBodies(
  storage?: StorageLike,
  saveFn: (id: string, payload: PaperBodySavePayload) => Promise<void> = savePaperContent
): Promise<number> {
  const targetStorage: StorageLike | undefined =
    storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!targetStorage) return 0;

  try {
    if (targetStorage.getItem(PAPER_BODY_MIGRATION_FLAG) === 'true') {
      return 0;
    }

    const candidateKeys: string[] = [];
    for (let i = 0; i < targetStorage.length; i++) {
      const k = targetStorage.key(i);
      if (!k) continue;
      if (LEGACY_BODY_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        candidateKeys.push(k);
      }
    }

    let migratedCount = 0;
    for (const key of candidateKeys) {
      const raw = targetStorage.getItem(key);
      if (raw == null) continue;

      const matchedPrefix = LEGACY_BODY_PREFIXES.find((prefix) => key.startsWith(prefix));
      const paperId = matchedPrefix ? key.slice(matchedPrefix.length) : key;
      if (!paperId) continue;

      let contentHtml = '';
      let plainText = '';
      try {
        const parsed = JSON.parse(raw) as Partial<StoredPaperBody>;
        if (parsed && typeof parsed === 'object') {
          contentHtml = typeof parsed.contentHtml === 'string' ? parsed.contentHtml : '';
          plainText = typeof parsed.plainText === 'string' ? parsed.plainText : '';
        } else {
          plainText = raw;
        }
      } catch {
        plainText = raw;
      }

      if (contentHtml || plainText) {
        await saveFn(paperId, {
          contentHtml: contentHtml || plainText,
          plainText,
          updatedAt: Date.now(),
        });
        migratedCount++;
      }
      targetStorage.removeItem(key);
    }

    targetStorage.setItem(PAPER_BODY_MIGRATION_FLAG, 'true');
    return migratedCount;
  } catch {
    return 0;
  }
}

export interface PaperLightMeta {
  id: string;
  title: string;
  paperSize: PaperSize;
  wordCount: number;
  updatedAt: number;
}

export function saveLightPaperMetaIndex(
  papers: Array<Pick<Paper, 'id' | 'title' | 'wordCount' | 'updatedAt' | 'appearanceOverride'>>,
  storage?: Pick<StorageLike, 'setItem'>
): void {
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!targetStorage) return;

  try {
    const compact: PaperLightMeta[] = papers.map((p) => ({
      id: p.id,
      title: (p.title || '').slice(0, 140),
      paperSize: resolvePaperSize(p.appearanceOverride),
      wordCount: p.wordCount || 0,
      updatedAt: p.updatedAt || 0,
    }));
    targetStorage.setItem(PAPER_META_LOCALSTORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Never throw on browser storage restrictions or quota limits
  }
}

export function buildPasteFragmentFromPlainText(doc: Document, rawText: string): DocumentFragment {
  const frag = doc.createDocumentFragment();
  if (!rawText) return frag;

  const text = rawText.indexOf('\r') === -1 ? rawText : rawText.replace(/\r\n?/g, '\n');

  if (text.indexOf('\n') === -1 && text.length < 2000) {
    frag.appendChild(doc.createTextNode(text));
    return frag;
  }

  let start = 0;
  const len = text.length;
  while (start <= len) {
    const nl = text.indexOf('\n', start);
    const end = nl === -1 ? len : nl;
    const line = text.slice(start, end);

    const p = doc.createElement('p');
    p.setAttribute('dir', 'auto');
    if (line.length === 0) {
      p.appendChild(doc.createElement('br'));
    } else {
      p.appendChild(doc.createTextNode(line));
    }
    frag.appendChild(p);

    if (nl === -1) break;
    start = nl + 1;
  }

  return frag;
}

export function insertTextIntoTextareaAtomic(
  textarea: HTMLTextAreaElement,
  text: string
): void {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? start;
  textarea.setRangeText(text, start, end, 'end');
}
