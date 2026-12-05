import type {
  AppSettings,
  AudioTrackRecord,
  CustomFontRecord,
  MoodProfile,
  Notebook,
  Paper,
  PaperSnapshot,
  QalamiBackupFile,
  TaskItem,
  ToolbarToolId,
  TrashedPaper,
} from '../types/qalami';
import { countWords, getDateKey, stripHtmlToText } from '../utils/textUtils';
import { sanitizeRichHtml, validateBackupFile } from '../utils/security';
import { getStarterMoodProfiles } from '../utils/soundscapeLogic';
import {
  clearAllPaperContents,
  deletePaperContent,
  loadPaperContent,
  migrateLegacyLocalStorageBodies,
  saveLightPaperMetaIndex,
  savePaperContent,
} from '../utils/paperStorage';

const DB_NAME = 'qalami_mivra_db';
const DB_VERSION = 2;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export const DEFAULT_TOOLBAR_TOOLS: ToolbarToolId[] = [
  'findReplace',
  'undo',
  'redo',
  'h1',
  'h2',
  'bold',
  'italic',
  'colorHighlight',
  'bulletList',
  'orderedList',
  'checklist',
  'blockquote',
  'smartBrackets',
  'cursorLeft',
  'cursorRight',
  'clearFormat',
  'focusMode',
];

export const AUTHOR_TOOLBAR_PRESET: ToolbarToolId[] = [
  'findReplace',
  'undo',
  'redo',
  'h1',
  'h2',
  'h3',
  'bold',
  'italic',
  'blockquote',
  'smartBrackets',
  'cursorLeft',
  'cursorRight',
  'jumpTop',
  'jumpBottom',
  'focusMode',
];

export const STUDENT_TOOLBAR_PRESET: ToolbarToolId[] = [
  'findReplace',
  'undo',
  'redo',
  'h1',
  'h2',
  'bold',
  'underline',
  'colorHighlight',
  'bulletList',
  'orderedList',
  'checklist',
  'insertImage',
  'clearFormat',
  'focusMode',
];

export const ALL_TOOLBAR_TOOLS: ToolbarToolId[] = [
  'findReplace',
  'undo',
  'redo',
  'cursorLeft',
  'cursorRight',
  'h1',
  'h2',
  'h3',
  'bold',
  'italic',
  'underline',
  'strike',
  'colorHighlight',
  'bulletList',
  'orderedList',
  'checklist',
  'blockquote',
  'smartBrackets',
  'jumpTop',
  'jumpBottom',
  'clearFormat',
  'insertImage',
  'focusMode',
];

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  language: 'ar',
  theme: 'night',
  globalAppearance: {
    fontFamily: '"IBM Plex Sans Arabic", sans-serif',
    fontSize: 18,
    lineHeight: 1.85,
    pageMargin: 24,
    align: 'right',
    direction: 'auto',
    pattern: 'plain',
    patternOpacity: 0.35,
    paperSize: 'A4',
  },
  toolbarTools: DEFAULT_TOOLBAR_TOOLS,
  recentColors: [],
  dailyLogs: {},
  initialized: false,
  soundProfilesSeeded: false,
  soundMasterVolume: 0.65,
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const stores = [
        'papers',
        'notebooks',
        'tasks',
        'snapshots',
        'customFonts',
        'settings',
        'trash',
        'audioTracks',
        'soundProfiles',
      ];
      for (const name of stores) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' });
        }
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
    request.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB open blocked'));
    };
  });
  return dbPromise;
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function getOneFromStore<T>(storeName: string, id: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, item: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deleteFromStore(storeName: string, id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

const WELCOME_HTML = `<h1>أهلاً بك في قلمي (Qalami)</h1>
<p>مساحتك الهادئة للكتابة الإبداعية وتدوين الملاحظات الدراسية، مبنية محلياً 100% على جهازك ضمن منظومة <strong>MIVRA</strong> بدون تسجيل دخول أو اشتراكات.</p>
<h2>ماذا يقدّم لك قلمي؟</h2>
<p>يدعم المحرر الكتابة باللغتين العربية والإنجليزية تلقائياً في كل فقرة (Automatic BiDi)، بحيث يمكنك كتابة مصطلح مثل <em>Local-First IndexedDB</em> داخل جملة عربية بدون أي تشوّه في علامات الترقيم.</p>
<blockquote>«الكتابة الهادئة تبدأ بصفحة تحترم تركيزك ولا تشتّتك بالأزرار.»</blockquote>
<ul><li data-checked="true">حفظ فوري تلقائي في ذاكرة المتصفح المحلية</li><li data-checked="false">جرّب تفعيل وضع التحرير من الشريط السفلي ثم خصّص أدواتك أو مظهر الورقة</li></ul>`;

export async function initQalamiDb(): Promise<{
  settings: AppSettings;
  papers: Paper[];
  notebooks: Notebook[];
  tasks: TaskItem[];
  trash: TrashedPaper[];
  customFonts: CustomFontRecord[];
}> {
  try {
    await migrateLegacyLocalStorageBodies();
  } catch {
    // Migration failure should never block database initialization
  }

  let settings = await getOneFromStore<AppSettings>('settings', 'app');

  if (!settings || !settings.initialized) {
    const now = Date.now();
    const todayKey = getDateKey(now);
    const plain = stripHtmlToText(WELCOME_HTML);
    const welcomeWordCount = countWords(plain);

    const freeNotebook: Notebook = {
      id: 'free',
      name: 'أوراق حرة',
      mode: 'author',
      accent: 'sapphire',
      subSections: [],
      createdAt: now,
      updatedAt: now,
    };

    const welcomePaper: Paper = {
      id: 'welcome-paper',
      title: 'مرحباً بك في استوديو قلمي',
      contentHtml: WELCOME_HTML,
      plainText: plain,
      notebookId: 'free',
      tags: [],
      wordCount: welcomeWordCount,
      wordGoal: 250,
      pinned: true,
      readOnlyLock: false,
      orderIndex: 0,
      createdAt: now,
      updatedAt: now,
    };

    const newSettings: AppSettings = {
      ...DEFAULT_SETTINGS,
      dailyLogs: { [todayKey]: welcomeWordCount },
      initialized: true,
    };

    await putInStore('notebooks', freeNotebook);
    await putInStore('papers', welcomePaper);
    await putInStore('settings', newSettings);
    settings = newSettings;
  }

  // Seed starter Mood Profiles once without disturbing existing v1 data
  if (!settings.soundProfilesSeeded) {
    const existingProfiles = await getAllFromStore<MoodProfile>('soundProfiles');
    if (existingProfiles.length === 0) {
      for (const starter of getStarterMoodProfiles()) {
        await putInStore('soundProfiles', starter);
      }
    }
    const updatedSettings: AppSettings = {
      ...settings,
      soundProfilesSeeded: true,
      soundMasterVolume: settings.soundMasterVolume ?? 0.65,
    };
    await putInStore('settings', updatedSettings);
    settings = updatedSettings;
  }

  // Purge trash older than 30 days
  const allTrash = await getAllFromStore<TrashedPaper>('trash');
  const now = Date.now();
  const validTrash: TrashedPaper[] = [];
  for (const item of allTrash) {
    if (now - item.deletedAt > THIRTY_DAYS_MS) {
      await deleteFromStore('trash', item.id);
    } else {
      validTrash.push(item);
    }
  }

  const [papers, notebooks, tasks, customFonts] = await Promise.all([
    getAllFromStore<Paper>('papers'),
    getAllFromStore<Notebook>('notebooks'),
    getAllFromStore<TaskItem>('tasks'),
    getAllFromStore<CustomFontRecord>('customFonts'),
  ]);

  // Ensure default 'free' notebook always exists
  if (!notebooks.some((n) => n.id === 'free')) {
    const freeNb: Notebook = {
      id: 'free',
      name: 'أوراق حرة',
      mode: 'author',
      accent: 'sapphire',
      subSections: [],
      createdAt: now,
      updatedAt: now,
    };
    await putInStore('notebooks', freeNb);
    notebooks.unshift(freeNb);
  }

  // Hydrate any paper body stored or flushed more recently in qalami_papers_db
  const hydratedPapers = await Promise.all(
    papers.map(async (p) => {
      try {
        const storedBody = await loadPaperContent(p.id);
        if (
          storedBody &&
          ((!p.contentHtml && storedBody.contentHtml) ||
            storedBody.updatedAt > p.updatedAt)
        ) {
          const recoveredHtml = storedBody.contentHtml;
          const recoveredPlain =
            storedBody.plainText || stripHtmlToText(recoveredHtml);
          return {
            ...p,
            contentHtml: recoveredHtml,
            plainText: recoveredPlain,
            wordCount: countWords(recoveredPlain),
            updatedAt: Math.max(p.updatedAt, storedBody.updatedAt),
          };
        }
      } catch {
        // Fallback silently to paper record already stored in qalami_mivra_db
      }
      return p;
    })
  );

  saveLightPaperMetaIndex(hydratedPapers);

  return {
    settings,
    papers: hydratedPapers.sort((a, b) => b.updatedAt - a.updatedAt),
    notebooks,
    tasks: tasks.sort((a, b) => b.createdAt - a.createdAt),
    trash: validTrash.sort((a, b) => b.deletedAt - a.deletedAt),
    customFonts,
  };
}

export async function savePaper(paper: Paper): Promise<void> {
  const sanitizedHtml = sanitizeRichHtml(paper.contentHtml);
  await Promise.all([
    putInStore('papers', {
      ...paper,
      contentHtml: sanitizedHtml,
    }),
    savePaperContent(paper.id, {
      contentHtml: sanitizedHtml,
      plainText: paper.plainText,
      updatedAt: paper.updatedAt,
    }).catch(() => undefined),
  ]);
}

export async function softDeletePaper(paper: Paper): Promise<TrashedPaper> {
  const trashed: TrashedPaper = {
    ...paper,
    deletedAt: Date.now(),
  };
  await putInStore('trash', trashed);
  await deleteFromStore('papers', paper.id);
  await deletePaperContent(paper.id).catch(() => undefined);
  return trashed;
}

export async function restoreTrashedPaper(trashed: TrashedPaper): Promise<Paper> {
  const { deletedAt: _deletedAt, ...paper } = trashed;
  const restored: Paper = { ...paper, updatedAt: Date.now() };
  await putInStore('papers', restored);
  await savePaperContent(restored.id, {
    contentHtml: restored.contentHtml,
    plainText: restored.plainText,
    updatedAt: restored.updatedAt,
  }).catch(() => undefined);
  await deleteFromStore('trash', trashed.id);
  return restored;
}

export async function permanentlyDeleteTrash(id: string): Promise<void> {
  await deleteFromStore('trash', id);
  await deletePaperContent(id).catch(() => undefined);
}

export async function saveNotebook(notebook: Notebook): Promise<void> {
  await putInStore('notebooks', notebook);
}

export async function deleteNotebook(id: string): Promise<void> {
  if (id === 'free') return;
  const papers = await getAllFromStore<Paper>('papers');
  for (const p of papers) {
    if (p.notebookId === id) {
      await putInStore('papers', { ...p, notebookId: 'free', subSection: undefined });
    }
  }
  await deleteFromStore('notebooks', id);
}

export async function saveTask(task: TaskItem): Promise<void> {
  await putInStore('tasks', task);
}

export async function deleteTask(id: string): Promise<void> {
  await deleteFromStore('tasks', id);
}

export async function getSnapshotsForPaper(paperId: string): Promise<PaperSnapshot[]> {
  const all = await getAllFromStore<PaperSnapshot>('snapshots');
  return all.filter((s) => s.paperId === paperId).sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveSnapshot(snapshot: PaperSnapshot): Promise<void> {
  await putInStore('snapshots', snapshot);
}

export async function saveCustomFont(font: CustomFontRecord): Promise<void> {
  await putInStore('customFonts', font);
}

export async function deleteCustomFont(id: string): Promise<void> {
  await deleteFromStore('customFonts', id);
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await putInStore('settings', settings);
}

export async function exportFullBackup(): Promise<QalamiBackupFile> {
  const [papers, notebooks, tasks, snapshots, trash, settings] = await Promise.all([
    getAllFromStore<Paper>('papers'),
    getAllFromStore<Notebook>('notebooks'),
    getAllFromStore<TaskItem>('tasks'),
    getAllFromStore<PaperSnapshot>('snapshots'),
    getAllFromStore<TrashedPaper>('trash'),
    getOneFromStore<AppSettings>('settings', 'app'),
  ]);

  const now = Date.now();
  const nextSettings: AppSettings = {
    ...(settings || DEFAULT_SETTINGS),
    lastBackupAt: now,
  };
  await putInStore('settings', nextSettings);

  return {
    app: 'Qalami',
    version: '1.5.0',
    exportedAt: now,
    papers,
    notebooks,
    tasks,
    snapshots,
    trash,
    settings: nextSettings,
  };
}

export async function importFullBackup(backup: QalamiBackupFile, byteSize = 0): Promise<void> {
  const check = validateBackupFile(backup, byteSize);
  if (!check.valid || !check.data) {
    throw new Error(check.error || 'Invalid Qalami backup file');
  }
  const safeBackup = check.data;
  await Promise.all([
    clearStore('papers'),
    clearStore('notebooks'),
    clearStore('tasks'),
    clearStore('snapshots'),
    clearStore('trash'),
    clearAllPaperContents().catch(() => undefined),
  ]);

  for (const p of safeBackup.papers) {
    await putInStore('papers', p);
    await savePaperContent(p.id, {
      contentHtml: p.contentHtml,
      plainText: p.plainText,
      updatedAt: p.updatedAt,
    }).catch(() => undefined);
  }
  for (const nb of safeBackup.notebooks || []) await putInStore('notebooks', nb);
  for (const tk of safeBackup.tasks || []) await putInStore('tasks', tk);
  for (const sn of safeBackup.snapshots || []) await putInStore('snapshots', sn);
  for (const tr of safeBackup.trash || []) await putInStore('trash', tr);
  if (safeBackup.settings) {
    await putInStore('settings', { ...safeBackup.settings, id: 'app', initialized: true });
  }
  saveLightPaperMetaIndex(safeBackup.papers);
}

export async function registerFontInDocument(font: CustomFontRecord): Promise<void> {
  try {
    const face = new FontFace(font.family, font.data);
    const loaded = await face.load();
    document.fonts.add(loaded);
  } catch {
    // Ignore malformed font registration
  }
}

export async function getAllAudioTracks(): Promise<AudioTrackRecord[]> {
  const tracks = await getAllFromStore<AudioTrackRecord>('audioTracks');
  return tracks.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveAudioTrack(track: AudioTrackRecord): Promise<void> {
  await putInStore('audioTracks', track);
}

export async function deleteAudioTrack(id: string): Promise<void> {
  await deleteFromStore('audioTracks', id);
}

export async function getAllSoundProfiles(): Promise<MoodProfile[]> {
  const profiles = await getAllFromStore<MoodProfile>('soundProfiles');
  return profiles.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveSoundProfile(profile: MoodProfile): Promise<void> {
  await putInStore('soundProfiles', profile);
}

export async function deleteSoundProfile(id: string): Promise<void> {
  await deleteFromStore('soundProfiles', id);
}

