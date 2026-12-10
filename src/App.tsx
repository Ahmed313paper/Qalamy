import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type {
  AppSettings,
  CustomFontRecord,
  FontLanguageCategory,
  MainTab,
  Notebook,
  Paper,
  PaperSnapshot,
  QalamiBackupFile,
  TaskItem,
  ThemeId,
  TrashedPaper,
} from './types/qalami';
import {
  DEFAULT_SETTINGS,
  deleteCustomFont,
  deleteNotebook,
  deleteTask,
  exportFullBackup,
  getSnapshotsForPaper,
  importFullBackup,
  initQalamiDb,
  permanentlyDeleteTrash,
  restoreTrashedPaper,
  saveNotebook,
  savePaper,
  saveSettings,
  saveSnapshot,
  saveTask,
  softDeletePaper,
} from './db/qalamiDb';
import { CURATED_THEMES, SEMANTIC_EDITOR_COLORS } from './utils/themes';
import { getDateKey, getSmartPaperTitle } from './utils/textUtils';
import { TRANSLATIONS } from './utils/i18n';
import { createEphemeralDraft, hasMeaningfulPaperContent } from './utils/paperDraft';
import { useOnlineStatus } from './hooks/usePWA';
import { useAndroidBackGuard, useBackLayer } from './hooks/useAndroidBackGuard';
import { refreshQalamiAppCaches } from './utils/platform';
import {
  type FontImportResult,
  deleteCustomFontFromIdb,
  importFontFilesBatch,
  inferFontCategory,
  loadAllCustomFontsFromIdb,
  registerCustomFontFace,
  saveCustomFontToIdb,
} from './utils/fontStorage';
import { applyAntiAutofillToSubtree } from './utils/autofillGuard';
import {
  isSelectionAllowedTarget,
  shouldBlockShellContextMenu,
  type SelectionNodeLike,
} from './utils/selectionGuard';
import { NavigationShell } from './components/NavigationShell';
import { LaunchSplash } from './components/LaunchSplash';
import { PapersView } from './components/PapersView';
import { NotebooksView } from './components/NotebooksView';
import { TasksView } from './components/TasksView';
import { StudioView } from './components/StudioView';
import { FontsManagerPage } from './components/FontsManagerPage';
import { PaperEditor } from './components/editor/PaperEditor';
import { ExportQuoteModal } from './components/editor/EditorDrawersAndModals';
import { SmartDownloadModal } from './components/SmartDownloadModal';
import { SoundscapeProvider, useSoundscape } from './context/SoundscapeContext';
import { SoundscapeModal } from './components/SoundscapeModal';
import { BatchExportModal } from './components/BatchExportModal';

function applyThemeCssVariables(themeId: ThemeId) {
  const spec = CURATED_THEMES[themeId];
  const root = document.documentElement;
  root.style.setProperty('--q-bg', spec.bg);
  root.style.setProperty('--q-card', spec.card);
  root.style.setProperty('--q-card-hover', spec.cardHover);
  root.style.setProperty('--q-elevated', spec.elevated);
  root.style.setProperty('--q-ink', spec.ink);
  root.style.setProperty('--q-muted', spec.muted);
  root.style.setProperty('--q-border', spec.border);
  root.style.setProperty('--q-hairline', spec.hairline);
  root.style.setProperty('--q-fold', spec.foldCorner);
  root.style.setProperty('--q-dock', spec.dockBg);

  for (const sem of SEMANTIC_EDITOR_COLORS) {
    root.style.setProperty(
      `--q-sem-${sem.id}-text`,
      spec.isDark ? sem.darkText : sem.lightText
    );
    root.style.setProperty(
      `--q-sem-${sem.id}-hl`,
      spec.isDark ? sem.darkHighlight : sem.lightHighlight
    );
  }

  root.style.backgroundColor = spec.bg;
  if (document.body) {
    document.body.style.backgroundColor = spec.bg;
  }

  if (spec.isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', spec.bg);
  }
}

function AppContent() {
  const { reloadSoundscapeData } = useSoundscape();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<MainTab>('papers');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [trash, setTrash] = useState<TrashedPaper[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>([]);
  const [activePaperId, setActivePaperId] = useState<string | null>(null);
  const [ephemeralDraft, setEphemeralDraft] = useState<Paper | null>(null);
  const [activeSnapshots, setActiveSnapshots] = useState<PaperSnapshot[]>([]);
  const [downloadCenterOpen, setDownloadCenterOpen] = useState(false);
  const [fontsManagerOpen, setFontsManagerOpen] = useState(false);
  const [quickExportPaper, setQuickExportPaper] = useState<Paper | null>(null);
  const [batchExportState, setBatchExportState] = useState<{
    papers: Paper[];
    archiveBaseName?: string;
  } | null>(null);
  const [trashToast, setTrashToast] = useState<TrashedPaper[]>([]);
  const trashToastTimerRef = React.useRef<number | null>(null);
  const isOnline = useOnlineStatus();
  const { showExitToast } = useAndroidBackGuard();

  useBackLayer({
    id: 'fonts-manager-page',
    tier: 'subview',
    priority: 25,
    active: fontsManagerOpen && !activePaperId,
    onBack: () => setFontsManagerOpen(false),
  });

  useBackLayer({
    id: 'app-quick-export',
    tier: 'overlay',
    priority: 70,
    active: Boolean(quickExportPaper),
    onBack: () => setQuickExportPaper(null),
  });

  useBackLayer({
    id: 'app-batch-export',
    tier: 'overlay',
    priority: 70,
    active: Boolean(batchExportState),
    onBack: () => setBatchExportState(null),
  });

  useBackLayer({
    id: 'app-download-center',
    tier: 'overlay',
    priority: 65,
    active: downloadCenterOpen,
    onBack: () => setDownloadCenterOpen(false),
  });

  const reloadFromDb = useCallback(async () => {
    try {
      const [data, idbFonts] = await Promise.all([
        initQalamiDb(),
        loadAllCustomFontsFromIdb().catch(() => [] as CustomFontRecord[]),
      ]);
      setSettings(data.settings);
      setPapers(data.papers);
      setNotebooks(data.notebooks);
      setTasks(data.tasks);
      setTrash(data.trash);

      const fontsById = new Map<string, CustomFontRecord>();
      for (const f of idbFonts) {
        fontsById.set(f.id, f);
      }
      // Backward compatibility: migrate any legacy custom fonts stored in qalami_mivra_db
      for (const legacy of data.customFonts) {
        if (!fontsById.has(legacy.id)) {
          const migrated: CustomFontRecord = {
            ...legacy,
            category:
              legacy.category ||
              inferFontCategory({
                name: legacy.name,
                buffer: legacy.data,
              }),
          };
          fontsById.set(migrated.id, migrated);
          await saveCustomFontToIdb(migrated).catch(() => undefined);
        }
      }

      const mergedFonts = Array.from(fontsById.values()).sort(
        (a, b) => b.createdAt - a.createdAt
      );
      setCustomFonts(mergedFonts);
      await Promise.all(mergedFonts.map((cf) => registerCustomFontFace(cf)));
      await reloadSoundscapeData();
    } finally {
      setLoading(false);
    }
  }, [reloadSoundscapeData]);

  useEffect(() => {
    void reloadFromDb();
  }, [reloadFromDb]);

  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;
    applyAntiAutofillToSubtree(document.body);
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node instanceof Element) {
            applyAntiAutofillToSubtree(node);
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleContextMenu = (e: MouseEvent) => {
      if (shouldBlockShellContextMenu(e.target as SelectionNodeLike | null)) {
        e.preventDefault();
      }
    };
    const handleSelectStart = (e: Event) => {
      if (!isSelectionAllowedTarget(e.target as SelectionNodeLike | null)) {
        e.preventDefault();
      }
    };
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('selectstart', handleSelectStart);
    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('selectstart', handleSelectStart);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (trashToastTimerRef.current) window.clearTimeout(trashToastTimerRef.current);
    };
  }, []);

  const activePaper = useMemo(() => {
    const savedMatch = papers.find((p) => p.id === activePaperId);
    if (savedMatch) return savedMatch;
    if (ephemeralDraft && activePaperId === ephemeralDraft.id) {
      return ephemeralDraft;
    }
    return null;
  }, [ephemeralDraft, papers, activePaperId]);

  const isNewUnsavedDraft = Boolean(
    ephemeralDraft && activePaperId === ephemeralDraft.id
  );

  // Sync language/direction and active theme CSS variables
  useEffect(() => {
    const root = document.documentElement;
    root.lang = settings.language;
    root.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    const effectiveTheme: ThemeId =
      activePaper?.appearanceOverride?.theme || settings.theme;
    applyThemeCssVariables(effectiveTheme);
  }, [settings.language, settings.theme, activePaper?.appearanceOverride?.theme]);

  useEffect(() => {
    if (activePaperId) {
      void getSnapshotsForPaper(activePaperId).then(setActiveSnapshots);
    } else {
      setActiveSnapshots([]);
    }
  }, [activePaperId]);

  const handleUpdateSettings = useCallback(async (next: AppSettings) => {
    setSettings(next);
    await saveSettings(next);
  }, []);

  const handleCreatePaper = useCallback(
    (notebookId = 'free', subSection?: string) => {
      const maxOrder = papers
        .filter((p) => p.notebookId === notebookId)
        .reduce((max, p) => Math.max(max, p.orderIndex), -1);

      const draft = createEphemeralDraft(notebookId, subSection, maxOrder);
      setEphemeralDraft(draft);
      setActivePaperId(draft.id);
    },
    [papers]
  );

  const handleDiscardDraft = useCallback(() => {
    setEphemeralDraft(null);
    setActivePaperId(null);
  }, []);

  const handleSavePaper = useCallback(
    async (updated: Paper, wordsDelta = 0) => {
      const isCommittingDraft = Boolean(ephemeralDraft && updated.id === ephemeralDraft.id);
      if (isCommittingDraft) {
        const linkedCount = tasks.filter((tk) => tk.paperId === updated.id).length;
        const meaningful = hasMeaningfulPaperContent({
          title: updated.title,
          contentHtml: updated.contentHtml,
          plainText: updated.plainText,
          linkedTaskCount: linkedCount,
        });
        if (!meaningful) {
          setEphemeralDraft(updated);
          return;
        }
      }

      await savePaper(updated);
      setPapers((prev) => {
        const exists = prev.some((p) => p.id === updated.id);
        const next = exists
          ? prev.map((p) => (p.id === updated.id ? updated : p))
          : [updated, ...prev];
        return next.sort((a, b) => b.updatedAt - a.updatedAt);
      });
      if (isCommittingDraft) {
        setEphemeralDraft(null);
      }

      if (wordsDelta > 0) {
        const today = getDateKey();
        const nextSettings: AppSettings = {
          ...settings,
          dailyLogs: {
            ...(settings.dailyLogs || {}),
            [today]: ((settings.dailyLogs || {})[today] || 0) + wordsDelta,
          },
        };
        setSettings(nextSettings);
        await saveSettings(nextSettings);
      }
    },
    [settings, ephemeralDraft, tasks]
  );

  const handleDuplicatePaper = useCallback(
    async (paper: Paper, openAfter = true) => {
      const now = Date.now();
      const suffix = settings.language === 'ar' ? 'نسخة' : 'Copy';
      const copyTitle = paper.title.trim()
        ? `${paper.title} (${suffix})`
        : paper.plainText.trim()
          ? `${getSmartPaperTitle(paper.title, paper.plainText, TRANSLATIONS[settings.language].autoEmptyPaper).displayTitle} (${suffix})`
          : '';
      const copy: Paper = {
        ...paper,
        id: `paper-${now}-${Math.random().toString(36).slice(2, 6)}`,
        title: copyTitle,
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      await savePaper(copy);
      setPapers((prev) => [copy, ...prev]);
      if (openAfter) {
        setEphemeralDraft(null);
        setActivePaperId(copy.id);
      }
    },
    [settings.language]
  );

  const handleTogglePinPaper = useCallback(
    async (paper: Paper) => {
      await handleSavePaper({
        ...paper,
        pinned: !paper.pinned,
        updatedAt: Date.now(),
      });
    },
    [handleSavePaper]
  );

  const handleMovePaperToNotebook = useCallback(
    async (paper: Paper, notebookId: string) => {
      await handleSavePaper({
        ...paper,
        notebookId,
        subSection: undefined,
        updatedAt: Date.now(),
      });
    },
    [handleSavePaper]
  );

  const handleToggleLockPaper = useCallback(
    async (paper: Paper) => {
      await handleSavePaper({
        ...paper,
        readOnlyLock: !paper.readOnlyLock,
        updatedAt: Date.now(),
      });
    },
    [handleSavePaper]
  );

  const showTrashToastItems = useCallback((items: TrashedPaper[]) => {
    if (items.length === 0) return;
    setTrashToast(items);
    if (trashToastTimerRef.current) {
      window.clearTimeout(trashToastTimerRef.current);
    }
    trashToastTimerRef.current = window.setTimeout(() => {
      setTrashToast([]);
      trashToastTimerRef.current = null;
    }, 4000);
  }, []);

  const handleTrashPaper = useCallback(
    async (paper: Paper) => {
      if (ephemeralDraft && paper.id === ephemeralDraft.id) {
        setEphemeralDraft(null);
        setActivePaperId(null);
        return;
      }
      const trashed = await softDeletePaper(paper);
      setPapers((prev) => prev.filter((p) => p.id !== paper.id));
      setTrash((prev) => [trashed, ...prev]);
      if (activePaperId === paper.id) {
        setActivePaperId(null);
      }
      showTrashToastItems([trashed]);
    },
    [ephemeralDraft, activePaperId, showTrashToastItems]
  );

  const handleBatchTogglePin = useCallback(
    async (targetPapers: Paper[], pinValue: boolean) => {
      if (targetPapers.length === 0) return;
      const now = Date.now();
      const updatedMap = new Map<string, Paper>();
      for (const p of targetPapers) {
        const next: Paper = { ...p, pinned: pinValue, updatedAt: now };
        await savePaper(next);
        updatedMap.set(next.id, next);
      }
      setPapers((prev) =>
        prev.map((p) => updatedMap.get(p.id) || p).sort((a, b) => b.updatedAt - a.updatedAt)
      );
    },
    []
  );

  const handleBatchMoveToNotebook = useCallback(
    async (targetPapers: Paper[], notebookId: string) => {
      if (targetPapers.length === 0) return;
      const now = Date.now();
      const updatedMap = new Map<string, Paper>();
      for (const p of targetPapers) {
        const next: Paper = { ...p, notebookId, subSection: undefined, updatedAt: now };
        await savePaper(next);
        updatedMap.set(next.id, next);
      }
      setPapers((prev) =>
        prev.map((p) => updatedMap.get(p.id) || p).sort((a, b) => b.updatedAt - a.updatedAt)
      );
    },
    []
  );

  const handleBatchDuplicate = useCallback(
    async (targetPapers: Paper[]) => {
      if (targetPapers.length === 0) return;
      const suffix = settings.language === 'ar' ? 'نسخة' : 'Copy';
      const created: Paper[] = [];
      for (let i = 0; i < targetPapers.length; i++) {
        const paper = targetPapers[i];
        const now = Date.now() + i;
        const baseTitle = paper.title.trim()
          ? paper.title.trim()
          : paper.plainText.trim()
            ? getSmartPaperTitle(
                paper.title,
                paper.plainText,
                TRANSLATIONS[settings.language].autoEmptyPaper
              ).displayTitle
            : '';
        const copy: Paper = {
          ...paper,
          id: `paper-${now}-${Math.random().toString(36).slice(2, 6)}`,
          title: baseTitle ? `${baseTitle} (${suffix})` : '',
          pinned: false,
          createdAt: now,
          updatedAt: now,
        };
        await savePaper(copy);
        created.push(copy);
      }
      setPapers((prev) => [...created, ...prev].sort((a, b) => b.updatedAt - a.updatedAt));
    },
    [settings.language]
  );

  const handleBatchToggleLock = useCallback(
    async (targetPapers: Paper[], lockValue: boolean) => {
      if (targetPapers.length === 0) return;
      const now = Date.now();
      const updatedMap = new Map<string, Paper>();
      for (const p of targetPapers) {
        const next: Paper = { ...p, readOnlyLock: lockValue, updatedAt: now };
        await savePaper(next);
        updatedMap.set(next.id, next);
      }
      setPapers((prev) =>
        prev.map((p) => updatedMap.get(p.id) || p).sort((a, b) => b.updatedAt - a.updatedAt)
      );
    },
    []
  );

  const handleBatchTrashPapers = useCallback(
    async (targetPapers: Paper[]) => {
      if (targetPapers.length === 0) return;
      const trashedItems: TrashedPaper[] = [];
      const removedIds = new Set<string>();
      for (const paper of targetPapers) {
        const trashed = await softDeletePaper(paper);
        trashedItems.push(trashed);
        removedIds.add(paper.id);
      }
      setPapers((prev) => prev.filter((p) => !removedIds.has(p.id)));
      setTrash((prev) => [...trashedItems, ...prev]);
      if (activePaperId && removedIds.has(activePaperId)) {
        setActivePaperId(null);
      }
      showTrashToastItems(trashedItems);
    },
    [activePaperId, showTrashToastItems]
  );

  const handleRestoreTrash = useCallback(async (trashed: TrashedPaper) => {
    const restored = await restoreTrashedPaper(trashed);
    setTrash((prev) => prev.filter((t) => t.id !== trashed.id));
    setPapers((prev) => [restored, ...prev]);
  }, []);

  const handleUndoTrashToast = useCallback(async () => {
    if (trashToast.length === 0) return;
    const items = trashToast;
    setTrashToast([]);
    if (trashToastTimerRef.current) {
      window.clearTimeout(trashToastTimerRef.current);
      trashToastTimerRef.current = null;
    }
    const restoredList: Paper[] = [];
    const restoredIds = new Set<string>();
    for (const item of items) {
      const restored = await restoreTrashedPaper(item);
      restoredList.push(restored);
      restoredIds.add(item.id);
    }
    setTrash((prev) => prev.filter((t) => !restoredIds.has(t.id)));
    setPapers((prev) => [...restoredList, ...prev].sort((a, b) => b.updatedAt - a.updatedAt));
  }, [trashToast]);

  const handlePermanentDeleteTrash = useCallback(async (id: string) => {
    await permanentlyDeleteTrash(id);
    setTrash((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleSaveNotebook = useCallback(async (nb: Notebook) => {
    await saveNotebook(nb);
    setNotebooks((prev) => {
      const exists = prev.some((n) => n.id === nb.id);
      return exists ? prev.map((n) => (n.id === nb.id ? nb : n)) : [...prev, nb];
    });
  }, []);

  const handleDeleteNotebook = useCallback(async (id: string) => {
    await deleteNotebook(id);
    setNotebooks((prev) => prev.filter((n) => n.id !== id));
    setPapers((prev) =>
      prev.map((p) =>
        p.notebookId === id ? { ...p, notebookId: 'free', subSection: undefined } : p
      )
    );
  }, []);

  const handleReorderPapers = useCallback(async (reordered: Paper[]) => {
    for (const p of reordered) {
      await savePaper(p);
    }
    const map = new Map(reordered.map((p) => [p.id, p]));
    setPapers((prev) => prev.map((p) => map.get(p.id) || p));
  }, []);

  const handleSaveTask = useCallback(
    async (task: TaskItem) => {
      if (ephemeralDraft && task.paperId === ephemeralDraft.id) {
        const committed = { ...ephemeralDraft, updatedAt: Date.now() };
        await savePaper(committed);
        setPapers((prev) => [committed, ...prev.filter((p) => p.id !== committed.id)]);
        setEphemeralDraft(null);
      }
      await saveTask(task);
      setTasks((prev) => {
        const exists = prev.some((tk) => tk.id === task.id);
        return exists ? prev.map((tk) => (tk.id === task.id ? task : tk)) : [task, ...prev];
      });
    },
    [ephemeralDraft]
  );

  const handleDeleteTask = useCallback(async (id: string) => {
    await deleteTask(id);
    setTasks((prev) => prev.filter((tk) => tk.id !== id));
  }, []);

  const handleCreateSnapshot = useCallback(async (paper: Paper) => {
    const now = Date.now();
    const snap: PaperSnapshot = {
      id: `snap-${now}`,
      paperId: paper.id,
      title: paper.title,
      contentHtml: paper.contentHtml,
      plainText: paper.plainText,
      wordCount: paper.wordCount,
      createdAt: now,
    };
    await saveSnapshot(snap);
    setActiveSnapshots((prev) => [snap, ...prev]);
  }, []);

  const handleRestoreSnapshot = useCallback(
    async (snap: PaperSnapshot) => {
      if (!activePaper) return;
      const updated: Paper = {
        ...activePaper,
        title: snap.title,
        contentHtml: snap.contentHtml,
        plainText: snap.plainText,
        wordCount: snap.wordCount,
        updatedAt: Date.now(),
      };
      await handleSavePaper(updated);
    },
    [activePaper, handleSavePaper]
  );

  const handleImportCustomFontsBatch = useCallback(
    async (files: FileList | File[]): Promise<FontImportResult> => {
      const result = await importFontFilesBatch(files);
      if (result.imported.length > 0) {
        setCustomFonts((prev) => {
          const map = new Map(prev.map((f) => [f.id, f]));
          for (const rec of result.imported) {
            map.set(rec.id, rec);
          }
          return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
        });
      }
      return result;
    },
    []
  );

  const handleToggleCustomFontCategory = useCallback(
    async (font: CustomFontRecord, nextCategory: FontLanguageCategory) => {
      const updated: CustomFontRecord = { ...font, category: nextCategory };
      await saveCustomFontToIdb(updated);
      setCustomFonts((prev) => prev.map((f) => (f.id === font.id ? updated : f)));
    },
    []
  );

  const handleSelectGlobalFont = useCallback(
    async (fontFamily: string) => {
      const nextSettings: AppSettings = {
        ...settings,
        globalAppearance: {
          ...settings.globalAppearance,
          fontFamily,
        },
      };
      setSettings(nextSettings);
      await saveSettings(nextSettings);
    },
    [settings]
  );

  const handleDeleteCustomFont = useCallback(
    async (id: string) => {
      const target = customFonts.find((f) => f.id === id);
      await Promise.all([
        deleteCustomFontFromIdb(id).catch(() => undefined),
        deleteCustomFont(id).catch(() => undefined),
      ]);
      setCustomFonts((prev) => prev.filter((f) => f.id !== id));

      if (target && settings.globalAppearance.fontFamily === `"${target.family}", sans-serif`) {
        const nextSettings: AppSettings = {
          ...settings,
          globalAppearance: {
            ...settings.globalAppearance,
            fontFamily: DEFAULT_SETTINGS.globalAppearance.fontFamily,
          },
        };
        setSettings(nextSettings);
        await saveSettings(nextSettings);
      }
    },
    [customFonts, settings]
  );

  const handleExportBackup = useCallback(async (): Promise<QalamiBackupFile> => {
    const backup = await exportFullBackup();
    setSettings(backup.settings);
    return backup;
  }, []);

  const handleImportBackup = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as QalamiBackupFile;
        await importFullBackup(parsed, file.size);
        await reloadFromDb();
        return true;
      } catch {
        return false;
      }
    },
    [reloadFromDb]
  );

  const handlePullSync = useCallback(async () => {
    await Promise.all([reloadFromDb(), refreshQalamiAppCaches()]);
  }, [reloadFromDb]);

  const activeThemeId: ThemeId = activePaper?.appearanceOverride?.theme || settings.theme;
  const splashBackground = loading ? '#000000' : CURATED_THEMES[activeThemeId].bg;

  if (loading) {
    return (
      <>
        <LaunchSplash backgroundColor={splashBackground} />
        <div
          className="min-h-screen flex items-center justify-center"
          style={{ backgroundColor: '#000000', color: 'var(--q-ink)' }}
        >
          <img src="/qalami-icon.png" alt="Qalami" className="h-12 w-12 rounded-2xl animate-pulse" />
        </div>
      </>
    );
  }

  return (
    <>
      <LaunchSplash backgroundColor={splashBackground} />
      {!isOnline && (
        <div
          className="fixed top-3 start-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium shadow-lg"
          style={{
            backgroundColor: 'var(--q-elevated)',
            color: 'var(--q-ink)',
            border: '1px solid var(--q-border)',
          }}
        >
          <WifiOff className="h-3.5 w-3.5 text-[#3B82F6]" />
          <span>
            {settings.language === 'ar'
              ? 'وضع عدم الاتصال — حفظ محلي كامل'
              : 'Offline Mode — 100% Local'}
          </span>
        </div>
      )}

      {activePaper ? (
        <PaperEditor
          paper={activePaper}
          isNewUnsavedDraft={isNewUnsavedDraft}
          notebooks={notebooks}
          tasks={tasks}
          settings={settings}
          customFonts={customFonts}
          snapshots={activeSnapshots}
          onBack={() => {
            setActivePaperId(null);
            setEphemeralDraft(null);
          }}
          onDiscardDraft={handleDiscardDraft}
          onSavePaper={handleSavePaper}
          onUpdateSettings={handleUpdateSettings}
          onSaveTask={handleSaveTask}
          onDeleteTask={handleDeleteTask}
          onCreateSnapshot={handleCreateSnapshot}
          onRestoreSnapshot={handleRestoreSnapshot}
          onDuplicatePaper={(p) => handleDuplicatePaper(p, true)}
          onTrashPaper={handleTrashPaper}
        />
      ) : fontsManagerOpen ? (
        <FontsManagerPage
          settings={settings}
          customFonts={customFonts}
          onBack={() => setFontsManagerOpen(false)}
          onSelectFont={handleSelectGlobalFont}
          onImportBatch={handleImportCustomFontsBatch}
          onToggleCustomFontCategory={handleToggleCustomFontCategory}
          onDeleteCustomFont={handleDeleteCustomFont}
        />
      ) : (
        <NavigationShell
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setEphemeralDraft(null);
            setActiveTab(tab);
          }}
          onNewPaper={() => handleCreatePaper('free')}
          lang={settings.language}
        >
          {activeTab === 'papers' && (
            <div key="papers" className="q-tab-enter">
              <PapersView
                papers={papers}
                notebooks={notebooks}
                tasks={tasks}
                lang={settings.language}
                onOpenPaper={(id) => {
                  setEphemeralDraft(null);
                  setActivePaperId(id);
                }}
                onNewPaper={(nbId) => handleCreatePaper(nbId || 'free')}
                onOpenDownloadCenter={() => setDownloadCenterOpen(true)}
                onSyncRefresh={handlePullSync}
                onTogglePin={handleTogglePinPaper}
                onMoveToNotebook={handleMovePaperToNotebook}
                onDuplicatePaper={(p) => handleDuplicatePaper(p, false)}
                onToggleLock={handleToggleLockPaper}
                onQuickExport={(p) => setQuickExportPaper(p)}
                onTrashPaper={handleTrashPaper}
                onBatchTogglePin={handleBatchTogglePin}
                onBatchMoveToNotebook={handleBatchMoveToNotebook}
                onBatchDuplicate={handleBatchDuplicate}
                onBatchToggleLock={handleBatchToggleLock}
                onBatchExport={(list, archiveBaseName) =>
                  setBatchExportState({ papers: list, archiveBaseName })
                }
                onBatchTrashPapers={handleBatchTrashPapers}
              />
            </div>
          )}

          {activeTab === 'notebooks' && (
            <div key="notebooks" className="q-tab-enter">
              <NotebooksView
                notebooks={notebooks}
                papers={papers}
                tasks={tasks}
                lang={settings.language}
                onSaveNotebook={handleSaveNotebook}
                onDeleteNotebook={handleDeleteNotebook}
                onReorderPapers={handleReorderPapers}
                onOpenPaper={(id) => {
                  setEphemeralDraft(null);
                  setActivePaperId(id);
                }}
                onNewPaper={(nbId, sec) => handleCreatePaper(nbId, sec)}
                onSyncRefresh={handlePullSync}
                onTogglePin={handleTogglePinPaper}
                onMoveToNotebook={handleMovePaperToNotebook}
                onDuplicatePaper={(p) => handleDuplicatePaper(p, false)}
                onToggleLock={handleToggleLockPaper}
                onQuickExport={(p) => setQuickExportPaper(p)}
                onTrashPaper={handleTrashPaper}
                onBatchTogglePin={handleBatchTogglePin}
                onBatchMoveToNotebook={handleBatchMoveToNotebook}
                onBatchDuplicate={handleBatchDuplicate}
                onBatchToggleLock={handleBatchToggleLock}
                onBatchExport={(list, archiveBaseName) =>
                  setBatchExportState({ papers: list, archiveBaseName })
                }
                onBatchTrashPapers={handleBatchTrashPapers}
              />
            </div>
          )}

          {activeTab === 'tasks' && (
            <div key="tasks" className="q-tab-enter">
              <TasksView
                tasks={tasks}
                papers={papers}
                lang={settings.language}
                onSaveTask={handleSaveTask}
                onDeleteTask={handleDeleteTask}
                onOpenPaper={(id) => {
                  setEphemeralDraft(null);
                  setActivePaperId(id);
                }}
                onSyncRefresh={handlePullSync}
              />
            </div>
          )}

          {activeTab === 'studio' && (
            <div key="studio" className="q-tab-enter pt-4">
              <StudioView
                settings={settings}
                papers={papers}
                trash={trash}
                customFonts={customFonts}
                onUpdateSettings={handleUpdateSettings}
                onOpenFontsManager={() => setFontsManagerOpen(true)}
                onRestoreTrash={handleRestoreTrash}
                onPermanentDeleteTrash={handlePermanentDeleteTrash}
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
                onOpenDownloadCenter={() => setDownloadCenterOpen(true)}
              />
            </div>
          )}
        </NavigationShell>
      )}

      {quickExportPaper && (
        <ExportQuoteModal
          open={Boolean(quickExportPaper)}
          onClose={() => setQuickExportPaper(null)}
          paper={quickExportPaper}
          initialQuote=""
          themeId={quickExportPaper.appearanceOverride?.theme || settings.theme}
          fontFamily={
            quickExportPaper.appearanceOverride?.fontFamily ||
            settings.globalAppearance.fontFamily
          }
          fontSize={
            quickExportPaper.appearanceOverride?.fontSize ||
            settings.globalAppearance.fontSize
          }
          lineHeight={
            quickExportPaper.appearanceOverride?.lineHeight ||
            settings.globalAppearance.lineHeight
          }
          direction={
            quickExportPaper.appearanceOverride?.direction ||
            settings.globalAppearance.direction
          }
          paperSize={
            quickExportPaper.appearanceOverride?.paperSize ||
            settings.globalAppearance.paperSize ||
            'A4'
          }
          lang={settings.language}
        />
      )}

      {batchExportState && (
        <BatchExportModal
          open={Boolean(batchExportState)}
          papers={batchExportState.papers}
          archiveBaseName={batchExportState.archiveBaseName}
          fontFamily={settings.globalAppearance.fontFamily}
          fontSize={settings.globalAppearance.fontSize}
          lineHeight={settings.globalAppearance.lineHeight}
          direction={settings.globalAppearance.direction}
          paperSize={settings.globalAppearance.paperSize || 'A4'}
          lang={settings.language}
          onClose={() => setBatchExportState(null)}
        />
      )}

      {trashToast.length > 0 && (
        <div
          role="status"
          data-testid="qalami-trash-toast"
          className="fixed inset-x-0 z-50 flex justify-center px-4 pointer-events-none q-sheet-enter bottom-[calc(8.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6"
        >
          <div
            className="pointer-events-auto flex items-center justify-between gap-4 rounded-2xl px-4 py-3 shadow-2xl max-w-sm w-full"
            style={{
              backgroundColor: 'var(--q-elevated)',
              color: 'var(--q-ink)',
              border: '1px solid var(--q-border)',
            }}
          >
            <span className="text-xs sm:text-sm font-medium truncate">
              {trashToast.length === 1
                ? TRANSLATIONS[settings.language].quickActions.movedToTrashToast
                : settings.language === 'ar'
                  ? `${TRANSLATIONS.ar.batchActions.movedManyToTrashPrefix} ${trashToast.length} ${
                      trashToast.length <= 10
                        ? TRANSLATIONS.ar.batchActions.movedManyToTrashPapers
                        : TRANSLATIONS.ar.batchActions.movedManyToTrashAlt
                    }`
                  : `${TRANSLATIONS.en.batchActions.movedManyToTrashPrefix} ${trashToast.length} ${TRANSLATIONS.en.batchActions.movedManyToTrashPapers}`}
            </span>
            <button
              type="button"
              data-testid="qalami-trash-undo-btn"
              onClick={() => void handleUndoTrashToast()}
              className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: '#2563EB' }}
            >
              {TRANSLATIONS[settings.language].quickActions.undo}
            </button>
          </div>
        </div>
      )}

      <SmartDownloadModal
        open={downloadCenterOpen}
        onClose={() => setDownloadCenterOpen(false)}
        lang={settings.language}
      />

      <SoundscapeModal lang={settings.language} />

      {showExitToast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="qalami-exit-toast"
          className="fixed inset-x-0 z-[120] flex justify-center px-4 pointer-events-none q-sheet-enter bottom-[calc(8.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6"
        >
          <div
            className="rounded-full px-4 py-2.5 text-xs sm:text-sm font-medium shadow-2xl q-glass"
            style={{
              backgroundColor: 'rgba(18, 20, 24, 0.94)',
              color: '#ECEEF2',
              border: '1px solid rgba(255, 255, 255, 0.12)',
            }}
          >
            {TRANSLATIONS[settings.language].exitBackToast}
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <SoundscapeProvider>
      <AppContent />
    </SoundscapeProvider>
  );
}
