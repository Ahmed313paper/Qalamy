import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  AudioLines,
  Check,
  CheckSquare,
  Copy,
  Eye,
  FolderInput,
  Globe2,
  History,
  ListTree,
  Lock,
  Maximize2,
  Minimize2,
  MoreVertical,
  Palette,
  Pencil,
  Pin,
  Search,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CustomFontRecord,
  Notebook,
  Paper,
  PaperAppearance,
  PaperSnapshot,
  TaskItem,
  ThemeId,
  ToolbarToolId,
} from '../../types/qalami';
import { TRANSLATIONS } from '../../utils/i18n';
import { ANTI_AUTOFILL_INPUT_PROPS } from '../../utils/autofillGuard';
import { CURATED_THEMES } from '../../utils/themes';
import {
  countWords,
  countWordsFast,
  findSmartMatches,
  getSmartPaperTitle,
  stripHtmlToText,
} from '../../utils/textUtils';
import {
  PAPER_SIZE_SPECS,
  buildPasteFragmentFromPlainText,
  resolvePaperSize,
  savePaperContent,
} from '../../utils/paperStorage';
import { MivraPixelBurst } from '../MivraPixelBurst';
import { ToolbarCustomizerSheet, getToolIcon } from './ToolbarCustomizerSheet';
import { ColorHighlightPopover } from './ColorHighlightPopover';
import { PaperAppearanceSheet } from './PaperAppearanceSheet';
import {
  AutoOutlineSidebar,
  DocumentStatsSheet,
  ExportQuoteModal,
  PaperLinkedTasksDrawer,
  PinPromptModal,
  SnapshotsModal,
} from './EditorDrawersAndModals';
import { ShortcutsReferenceModal } from './ShortcutsReferenceModal';
import { useSoundscape } from '../../context/SoundscapeContext';
import { EqualizerBars } from '../SoundscapeModal';
import { useEditorShortcuts } from '../../hooks/useEditorShortcuts';
import { useVisualViewport } from '../../hooks/useVisualViewport';
import { escapeHtml, isSafeImageSrc, sanitizeRichHtml } from '../../utils/security';
import { hasMeaningfulPaperContent } from '../../utils/paperDraft';
import { getNotebookType } from '../../utils/worldBible';
import { WorldQuickPeekDrawer } from '../world/WorldQuickPeekDrawer';
import { useBackLayer } from '../../hooks/useAndroidBackGuard';

interface PaperEditorProps {
  paper: Paper;
  isNewUnsavedDraft?: boolean;
  notebooks: Notebook[];
  tasks: TaskItem[];
  settings: AppSettings;
  customFonts: CustomFontRecord[];
  snapshots: PaperSnapshot[];
  onBack: () => void;
  onDiscardDraft?: () => void;
  onSavePaper: (paper: Paper, wordsDelta?: number) => Promise<void>;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onSaveTask: (task: TaskItem) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onCreateSnapshot: (paper: Paper) => Promise<void>;
  onRestoreSnapshot: (snap: PaperSnapshot) => Promise<void>;
  onDuplicatePaper: (paper: Paper) => Promise<void>;
  onTrashPaper: (paper: Paper) => Promise<void>;
}

function removeFindMarksFromHtml(html: string): string {
  if (!html || html.indexOf('q-find-') === -1) {
    return html || '';
  }
  const container = document.createElement('div');
  container.innerHTML = html;
  const marks = container.querySelectorAll('mark.q-find-hit, mark.q-find-active');
  marks.forEach((m) => {
    const text = document.createTextNode(m.textContent || '');
    m.parentNode?.replaceChild(text, m);
  });
  container.normalize();
  return container.innerHTML;
}

function hasVisibleEditorContent(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.childElementCount > 2) return true;
  if (el.querySelector('img')) return true;
  return Boolean(el.textContent && el.textContent.trim().length > 0);
}

function readTitleSnippetFromDom(el: HTMLElement | null): string {
  if (!el) return '';
  const firstEl = el.firstElementChild;
  const raw = firstEl ? firstEl.textContent || '' : el.textContent || '';
  return raw.slice(0, 220).trim();
}

function getPaperPatternStyle(
  pattern: PaperAppearance['pattern'],
  opacity: number,
  isDark: boolean
): React.CSSProperties {
  if (pattern === 'plain') return {};
  const lineColor = isDark
    ? `rgba(255, 255, 255, ${0.14 * opacity})`
    : `rgba(18, 24, 38, ${0.13 * opacity})`;
  if (pattern === 'lined') {
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, ${lineColor} 31px, ${lineColor} 32px)`,
    };
  }
  if (pattern === 'dotted') {
    return {
      backgroundImage: `radial-gradient(${lineColor} 1.2px, transparent 1.2px)`,
      backgroundSize: '20px 20px',
    };
  }
  // grid
  return {
    backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
    backgroundSize: '24px 24px',
  };
}

export const PaperEditor: React.FC<PaperEditorProps> = ({
  paper,
  isNewUnsavedDraft = false,
  notebooks,
  tasks,
  settings,
  customFonts,
  snapshots,
  onBack,
  onDiscardDraft,
  onSavePaper,
  onUpdateSettings,
  onSaveTask,
  onDeleteTask,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDuplicatePaper,
  onTrashPaper,
}) => {
  const lang = settings.language;
  const t = TRANSLATIONS[lang];

  const [unlocked, setUnlocked] = useState(!paper.pinCode && !paper.pinHash);
  const [title, setTitle] = useState(paper.title);
  const [liveWordCount, setLiveWordCount] = useState<number>(
    () => paper.wordCount || countWordsFast(paper.plainText)
  );
  const [isBodyEmpty, setIsBodyEmpty] = useState<boolean>(
    () => !paper.plainText.trim() && !/<img\b/i.test(paper.contentHtml)
  );
  const [bodyPreviewSnippet, setBodyPreviewSnippet] = useState<string>(() =>
    paper.plainText.slice(0, 220)
  );
  const [pasteToast, setPasteToast] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [focusMode, setFocusMode] = useState(false);

  // Overlays & Sheets
  const {
    isPlaying: isSoundscapePlaying,
    isMixerOpen,
    openMixer,
    closeMixer,
    toggleQuickPlayPause,
    getBadgeLabel,
  } = useSoundscape();
  const [menuOpen, setMenuOpen] = useState(false);
  const [moveNotebookOpen, setMoveNotebookOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState('');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [saveFlashVisible, setSaveFlashVisible] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [appearanceScope, setAppearanceScope] = useState<'global' | 'paper'>(
    paper.appearanceOverride ? 'paper' : 'global'
  );
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [colorPopoverOpen, setColorPopoverOpen] = useState(false);
  const [bracketsOpen, setBracketsOpen] = useState(false);
  const [setPinModalOpen, setSetPinModalOpen] = useState(false);
  const [worldPeekOpen, setWorldPeekOpen] = useState(false);

  // Find & Replace
  const [findOpen, setFindOpen] = useState(false);
  const [replaceExpanded, setReplaceExpanded] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [arabicSmartMatch, setArabicSmartMatch] = useState(true);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [totalMatches, setTotalMatches] = useState(0);

  // Image inline width slider
  const [selectedImg, setSelectedImg] = useState<HTMLImageElement | null>(null);
  const [selectedImgWidth, setSelectedImgWidth] = useState<number>(100);

  // Goal hit celebration
  const [goalBurst, setGoalBurst] = useState(false);
  const prevWordCountRef = useRef(paper.wordCount);
  const goalCelebratedRef = useRef(
    Boolean(paper.wordGoal && paper.wordCount >= paper.wordGoal)
  );

  const editorRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const analysisTimerRef = useRef<number | null>(null);
  const idleCallbackRef = useRef<number | null>(null);
  const pasteToastTimerRef = useRef<number | null>(null);
  const saveFlashTimerRef = useRef<number | null>(null);
  const titleTapTimerRef = useRef<number | null>(null);
  const bodyLastTouchRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const pendingCaretRequestRef = useRef<{ x: number; y: number; scrollTop: number } | null>(null);
  const paperRef = useRef(paper);
  paperRef.current = paper;
  const latestTitleRef = useRef(paper.title);
  const latestHtmlRef = useRef(paper.contentHtml);
  const dirtyRef = useRef(false);
  const isBodyEmptyRef = useRef(isBodyEmpty);
  isBodyEmptyRef.current = isBodyEmpty;
  const saveStateRef = useRef<'saved' | 'saving'>(saveState);
  saveStateRef.current = saveState;
  const isNewUnsavedDraftRef = useRef(isNewUnsavedDraft);
  isNewUnsavedDraftRef.current = isNewUnsavedDraft;
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  // Sync when switching to another paper — ALWAYS initialize in Reading Mode first
  useEffect(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (analysisTimerRef.current) {
      window.clearTimeout(analysisTimerRef.current);
      analysisTimerRef.current = null;
    }
    latestTitleRef.current = paper.title;
    latestHtmlRef.current = paper.contentHtml;
    dirtyRef.current = false;
    setTitle(paper.title);
    const initialCount = paper.wordCount || countWordsFast(paper.plainText);
    setLiveWordCount(initialCount);
    const initialEmpty = !paper.plainText.trim() && !/<img\b/i.test(paper.contentHtml);
    isBodyEmptyRef.current = initialEmpty;
    setIsBodyEmpty(initialEmpty);
    setBodyPreviewSnippet(paper.plainText.slice(0, 220));
    setUnlocked(!paper.pinCode && !paper.pinHash);
    setIsEditing(false);
    setCustomizerOpen(false);
    setMenuOpen(false);
    setWorldPeekOpen(false);
    setSaveState('saved');
    prevWordCountRef.current = paper.wordCount;
    goalCelebratedRef.current = Boolean(
      paper.wordGoal && paper.wordCount >= paper.wordGoal
    );
    if (editorRef.current) {
      editorRef.current.innerHTML =
        sanitizeRichHtml(paper.contentHtml) || '<p dir="auto"><br></p>';
    }
  }, [paper.id]);

  useEffect(() => {
    if (unlocked && editorRef.current && !dirtyRef.current) {
      editorRef.current.innerHTML =
        sanitizeRichHtml(latestHtmlRef.current) || '<p dir="auto"><br></p>';
    }
  }, [unlocked]);

  // Cleanup pending timers on unmount (never stop global Soundscapes here)
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (analysisTimerRef.current) window.clearTimeout(analysisTimerRef.current);
      if (pasteToastTimerRef.current) window.clearTimeout(pasteToastTimerRef.current);
      if (saveFlashTimerRef.current) window.clearTimeout(saveFlashTimerRef.current);
      if (titleTapTimerRef.current) window.clearTimeout(titleTapTimerRef.current);
      if (
        idleCallbackRef.current !== null &&
        typeof (window as unknown as { cancelIdleCallback?: (id: number) => void })
          .cancelIdleCallback === 'function'
      ) {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(
          idleCallbackRef.current
        );
      }
    };
  }, []);

  const effectiveAppearance: PaperAppearance = useMemo(() => {
    return {
      ...settings.globalAppearance,
      ...(paper.appearanceOverride || {}),
    };
  }, [settings.globalAppearance, paper.appearanceOverride]);

  const effectiveThemeId: ThemeId = effectiveAppearance.theme || settings.theme;
  const effectiveTheme = CURATED_THEMES[effectiveThemeId];

  const currentNotebook = useMemo(
    () => notebooks.find((n) => n.id === paper.notebookId),
    [notebooks, paper.notebookId]
  );

  const isWriterNotebook = Boolean(
    currentNotebook && getNotebookType(currentNotebook) === 'writer'
  );

  const activePaperSize = resolvePaperSize(effectiveAppearance);
  const activePaperSizeSpec = PAPER_SIZE_SPECS[activePaperSize];

  const currentPaperHasContent = useMemo(
    () =>
      Boolean(
        title.trim().length > 0 ||
          !isBodyEmpty ||
          tasks.some((tk) => tk.paperId === paper.id)
      ),
    [title, isBodyEmpty, tasks, paper.id]
  );

  // Background debounced word count & reading snippet update (never blocks typing keystrokes)
  const scheduleBackgroundAnalysis = useCallback((delayMs = 350) => {
    if (analysisTimerRef.current) {
      window.clearTimeout(analysisTimerRef.current);
    }
    const winIdle = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (idleCallbackRef.current !== null && typeof winIdle.cancelIdleCallback === 'function') {
      winIdle.cancelIdleCallback(idleCallbackRef.current);
      idleCallbackRef.current = null;
    }

    analysisTimerRef.current = window.setTimeout(() => {
      analysisTimerRef.current = null;
      const runAnalysis = () => {
        const el = editorRef.current;
        if (!el) return;
        const text = el.innerText || el.textContent || '';
        const count = countWordsFast(text);
        setLiveWordCount(count);
        setBodyPreviewSnippet(readTitleSnippetFromDom(el));

        const currentGoal = paperRef.current.wordGoal;
        if (currentGoal && count >= currentGoal && !goalCelebratedRef.current) {
          goalCelebratedRef.current = true;
          setGoalBurst(true);
          window.setTimeout(() => setGoalBurst(false), 650);
        }
      };

      if (typeof winIdle.requestIdleCallback === 'function') {
        idleCallbackRef.current = winIdle.requestIdleCallback(
          () => {
            idleCallbackRef.current = null;
            runAnalysis();
          },
          { timeout: 600 }
        );
      } else {
        runAnalysis();
      }
    }, delayMs);
  }, []);

  const persistCurrentEditorState = useCallback(
    async (explicitHtml?: string): Promise<boolean> => {
      const nextTitle = latestTitleRef.current;
      const rawHtml =
        explicitHtml ?? editorRef.current?.innerHTML ?? latestHtmlRef.current;
      const cleanHtml = removeFindMarksFromHtml(rawHtml);
      latestHtmlRef.current = cleanHtml;

      const linkedCount = tasksRef.current.filter(
        (tk) => tk.paperId === paperRef.current.id
      ).length;
      const meaningful = hasMeaningfulPaperContent({
        title: nextTitle,
        contentHtml: cleanHtml,
        linkedTaskCount: linkedCount,
      });

      if (isNewUnsavedDraftRef.current && !meaningful) {
        dirtyRef.current = false;
        return false;
      }

      const plain = stripHtmlToText(cleanHtml);
      const words = countWordsFast(plain);
      const delta = Math.max(0, words - prevWordCountRef.current);
      prevWordCountRef.current = words;
      setLiveWordCount(words);
      setBodyPreviewSnippet(plain.slice(0, 220));

      const currentPaper = paperRef.current;
      if (
        currentPaper.wordGoal &&
        words >= currentPaper.wordGoal &&
        !goalCelebratedRef.current
      ) {
        goalCelebratedRef.current = true;
        setGoalBurst(true);
        window.setTimeout(() => setGoalBurst(false), 650);
      }

      const updatedAt = Date.now();
      dirtyRef.current = false;

      // Persist body directly to async IndexedDB store immediately alongside app state
      await savePaperContent(currentPaper.id, {
        contentHtml: cleanHtml,
        plainText: plain,
        updatedAt,
      }).catch(() => undefined);

      await onSavePaper(
        {
          ...currentPaper,
          title: nextTitle,
          contentHtml: cleanHtml,
          plainText: plain,
          wordCount: words,
          updatedAt,
        },
        delta
      );
      return true;
    },
    [onSavePaper]
  );

  // Debounced auto-save (800ms after typing stops) so rapid typing never queues IndexedDB writes
  const scheduleSave = useCallback(
    (explicitHtml?: string) => {
      dirtyRef.current = true;
      const el = editorRef.current;
      const emptyCheck = explicitHtml
        ? !explicitHtml.trim()
        : !hasVisibleEditorContent(el);

      if (isNewUnsavedDraftRef.current && !latestTitleRef.current.trim() && emptyCheck) {
        const linkedCount = tasksRef.current.filter(
          (tk) => tk.paperId === paperRef.current.id
        ).length;
        if (linkedCount === 0) {
          if (saveTimerRef.current) {
            window.clearTimeout(saveTimerRef.current);
            saveTimerRef.current = null;
          }
          if (saveStateRef.current !== 'saved') setSaveState('saved');
          return;
        }
      }

      if (saveStateRef.current !== 'saving') {
        setSaveState('saving');
      }
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        saveTimerRef.current = null;
        await persistCurrentEditorState(explicitHtml);
        setSaveState('saved');
      }, 800);
    },
    [persistCurrentEditorState]
  );

  const flushSaveNow = useCallback(
    async (silent = false) => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      await persistCurrentEditorState();
      setSaveState('saved');
      if (!silent) {
        setSaveFlashVisible(true);
        if (saveFlashTimerRef.current) {
          window.clearTimeout(saveFlashTimerRef.current);
        }
        saveFlashTimerRef.current = window.setTimeout(() => {
          setSaveFlashVisible(false);
          saveFlashTimerRef.current = null;
        }, 2000);
      }
    },
    [persistCurrentEditorState]
  );

  // Immediate save flush on tab background, window unload, or unmount if dirty
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && (dirtyRef.current || saveTimerRef.current !== null)) {
        void flushSaveNow(true);
      }
    };
    const handleBeforeUnload = () => {
      if (dirtyRef.current || saveTimerRef.current !== null) {
        void flushSaveNow(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      if (dirtyRef.current || saveTimerRef.current !== null) {
        void flushSaveNow(true);
      }
    };
  }, [flushSaveNow]);

  const handleBack = useCallback(async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    const saved = await persistCurrentEditorState();
    if (!saved && isNewUnsavedDraftRef.current) {
      (onDiscardDraft || onBack)();
      return;
    }

    onBack();
  }, [persistCurrentEditorState, onBack, onDiscardDraft]);

  useBackLayer({
    id: 'editor-active-paper',
    tier: 'subview',
    priority: 30,
    active: true,
    onBack: () => {
      if (!unlocked) {
        onBack();
        return;
      }
      void handleBack();
    },
  });

  useBackLayer({
    id: 'editor-shortcuts-modal',
    tier: 'overlay',
    priority: 90,
    active: shortcutsOpen,
    onBack: () => setShortcutsOpen(false),
  });

  useBackLayer({
    id: 'editor-world-peek-drawer',
    tier: 'overlay',
    priority: 80,
    active: worldPeekOpen,
    onBack: () => setWorldPeekOpen(false),
  });

  useBackLayer({
    id: 'editor-set-pin-modal',
    tier: 'overlay',
    priority: 75,
    active: setPinModalOpen,
    onBack: () => setSetPinModalOpen(false),
  });

  useBackLayer({
    id: 'editor-export-modal',
    tier: 'overlay',
    priority: 70,
    active: exportOpen,
    onBack: () => setExportOpen(false),
  });

  useBackLayer({
    id: 'editor-snapshots-modal',
    tier: 'overlay',
    priority: 70,
    active: snapshotsOpen,
    onBack: () => setSnapshotsOpen(false),
  });

  useBackLayer({
    id: 'editor-tasks-drawer',
    tier: 'overlay',
    priority: 70,
    active: tasksOpen,
    onBack: () => setTasksOpen(false),
  });

  useBackLayer({
    id: 'editor-outline-sidebar',
    tier: 'overlay',
    priority: 70,
    active: outlineOpen,
    onBack: () => setOutlineOpen(false),
  });

  useBackLayer({
    id: 'editor-stats-sheet',
    tier: 'overlay',
    priority: 70,
    active: statsOpen,
    onBack: () => setStatsOpen(false),
  });

  useBackLayer({
    id: 'editor-appearance-sheet',
    tier: 'overlay',
    priority: 70,
    active: appearanceOpen,
    onBack: () => setAppearanceOpen(false),
  });

  useBackLayer({
    id: 'editor-move-notebook-modal',
    tier: 'overlay',
    priority: 70,
    active: moveNotebookOpen,
    onBack: () => setMoveNotebookOpen(false),
  });

  useBackLayer({
    id: 'editor-customizer-sheet',
    tier: 'overlay',
    priority: 65,
    active: customizerOpen,
    onBack: () => setCustomizerOpen(false),
  });

  useBackLayer({
    id: 'editor-color-popover',
    tier: 'overlay',
    priority: 65,
    active: colorPopoverOpen,
    onBack: () => setColorPopoverOpen(false),
  });

  useBackLayer({
    id: 'editor-brackets-popover',
    tier: 'overlay',
    priority: 65,
    active: bracketsOpen,
    onBack: () => setBracketsOpen(false),
  });

  useBackLayer({
    id: 'editor-find-replace-bar',
    tier: 'overlay',
    priority: 60,
    active: findOpen,
    onBack: () => setFindOpen(false),
  });

  useBackLayer({
    id: 'editor-more-menu',
    tier: 'overlay',
    priority: 60,
    active: menuOpen,
    onBack: () => setMenuOpen(false),
  });

  useBackLayer({
    id: 'editor-focus-mode',
    tier: 'overlay',
    priority: 50,
    active: focusMode,
    onBack: () => setFocusMode(false),
  });

  const enterEditAtPoint = useCallback(
    (clientX: number, clientY: number) => {
      if (isEditing || paper.readOnlyLock) return;
      const savedScrollTop = scrollContainerRef.current?.scrollTop ?? 0;
      pendingCaretRequestRef.current = { x: clientX, y: clientY, scrollTop: savedScrollTop };
      setIsEditing(true);
    },
    [isEditing, paper.readOnlyLock]
  );

  // Restore exact scrollTop & place collapsed caret at double-tap coordinates after switching to Editing Mode
  useEffect(() => {
    if (!isEditing || !pendingCaretRequestRef.current) return;
    const req = pendingCaretRequestRef.current;
    pendingCaretRequestRef.current = null;

    requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = req.scrollTop;
      }
      const editor = editorRef.current;
      if (!editor) return;
      editor.focus({ preventScroll: true });

      let range: Range | null = null;
      const docAny = document as unknown as {
        caretRangeFromPoint?: (x: number, y: number) => Range | null;
        caretPositionFromPoint?: (
          x: number,
          y: number
        ) => { offsetNode: Node; offset: number } | null;
      };

      if (typeof docAny.caretRangeFromPoint === 'function') {
        range = docAny.caretRangeFromPoint(req.x, req.y);
      } else if (typeof docAny.caretPositionFromPoint === 'function') {
        const pos = docAny.caretPositionFromPoint(req.x, req.y);
        if (pos) {
          range = document.createRange();
          range.setStart(pos.offsetNode, pos.offset);
          range.collapse(true);
        }
      }

      if (range && editor.contains(range.startContainer)) {
        range.collapse(true);
      } else {
        range = document.createRange();
        range.selectNodeContents(editor);
        range.collapse(false);
      }

      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
        savedRangeRef.current = range.cloneRange();
      }

      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = req.scrollTop;
      }
    });
  }, [isEditing]);

  const handleEditorInput = () => {
    const editor = editorRef.current;
    if (!editor) return;

    // Enforce dir="auto" ONLY on the active block under the caret (O(depth) instead of scanning thousands of children)
    const sel = window.getSelection();
    if (sel && sel.anchorNode && editor.contains(sel.anchorNode)) {
      let node: Node | null = sel.anchorNode;
      while (node && node.parentNode !== editor) {
        node = node.parentNode;
      }
      if (node instanceof HTMLElement && !node.getAttribute('dir')) {
        node.setAttribute('dir', 'auto');
      }
    }

    const nextEmpty = !hasVisibleEditorContent(editor);
    if (nextEmpty !== isBodyEmptyRef.current) {
      isBodyEmptyRef.current = nextEmpty;
      setIsBodyEmpty(nextEmpty);
    }

    scheduleBackgroundAnalysis(350);
    scheduleSave();
  };

  const handleTitleChange = (next: string) => {
    latestTitleRef.current = next;
    setTitle(next);
    scheduleSave();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const editor = editorRef.current;
    if (!isEditing || paper.readOnlyLock || !editor) return;

    const plain = e.clipboardData?.getData('text/plain') || '';
    const html = e.clipboardData?.getData('text/html') || '';
    if (!plain && !html) return;

    e.preventDefault();

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }

    // Use plain structured fragments for all large pastes (>4k chars) or plain clipboard payloads to prevent DOM parser lag
    const usePlainFastPath = !html || plain.length > 4000 || html.length > 16000;
    const pastedWordCount = plain
      ? countWordsFast(plain)
      : countWordsFast(stripHtmlToText(html));

    window.requestAnimationFrame(() => {
      const targetEditor = editorRef.current;
      if (!targetEditor) return;

      let fragment: DocumentFragment;
      if (usePlainFastPath) {
        fragment = buildPasteFragmentFromPlainText(document, plain);
      } else {
        const safeHtml = sanitizeRichHtml(html);
        if (safeHtml) {
          const tpl = document.createElement('template');
          tpl.innerHTML = safeHtml;
          fragment = tpl.content;
        } else {
          fragment = buildPasteFragmentFromPlainText(document, plain);
        }
      }

      const activeSel = window.getSelection();
      let range = savedRangeRef.current;
      if (!range || !targetEditor.contains(range.startContainer)) {
        if (activeSel && activeSel.rangeCount > 0 && targetEditor.contains(activeSel.anchorNode)) {
          range = activeSel.getRangeAt(0);
        } else {
          range = document.createRange();
          range.selectNodeContents(targetEditor);
          range.collapse(false);
        }
      }

      const marker = document.createTextNode('');
      fragment.appendChild(marker);
      range.deleteContents();
      range.insertNode(fragment);

      const collapsed = document.createRange();
      collapsed.setStartAfter(marker);
      collapsed.collapse(true);
      marker.parentNode?.removeChild(marker);

      if (activeSel) {
        activeSel.removeAllRanges();
        activeSel.addRange(collapsed);
      }
      savedRangeRef.current = collapsed.cloneRange();

      if (isBodyEmptyRef.current && (plain.trim().length > 0 || html.trim().length > 0)) {
        isBodyEmptyRef.current = false;
        setIsBodyEmpty(false);
      }

      scheduleBackgroundAnalysis(pastedWordCount > 2000 ? 60 : 350);
      scheduleSave();

      if (pastedWordCount > 2000) {
        setPasteToast(t.editor.pastedWordsSuccess(pastedWordCount));
        if (pasteToastTimerRef.current) window.clearTimeout(pasteToastTimerRef.current);
        pasteToastTimerRef.current = window.setTimeout(() => {
          setPasteToast(null);
          pasteToastTimerRef.current = null;
        }, 3200);
      }
    });
  };

  const captureSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const sel = window.getSelection();
    if (savedRangeRef.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    } else if (editorRef.current) {
      editorRef.current.focus();
    }
  };

  const execEditorCommand = (cmd: string, value?: string) => {
    if (!isEditing || paper.readOnlyLock) return;
    restoreSelection();
    document.execCommand(cmd, false, value);
    handleEditorInput();
  };

  const toggleChecklistAtCaret = () => {
    if (!isEditing || paper.readOnlyLock || !editorRef.current) return;
    restoreSelection();
    document.execCommand('insertUnorderedList');
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      let node: Node | null = sel.anchorNode;
      while (node && node !== editorRef.current) {
        if (node instanceof HTMLLIElement) {
          if (node.hasAttribute('data-checked')) {
            node.removeAttribute('data-checked');
          } else {
            node.setAttribute('data-checked', 'false');
          }
          break;
        }
        node = node.parentNode;
      }
    }
    handleEditorInput();
  };

  const applyWrapTag = (tagName: string, attrs: Record<string, string>) => {
    if (!isEditing || paper.readOnlyLock || !editorRef.current) return;
    restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (range.collapsed) return;

    const span = document.createElement(tagName);
    Object.entries(attrs).forEach(([k, v]) => span.setAttribute(k, v));
    try {
      const frag = range.extractContents();
      span.appendChild(frag);
      range.insertNode(span);
      range.selectNodeContents(span);
      sel.removeAllRanges();
      sel.addRange(range);
      savedRangeRef.current = range.cloneRange();
      handleEditorInput();
    } catch {
      // Fallback if selection spans incompatible nodes
    }
  };

  const handleApplySemanticColor = (mode: 'text' | 'highlight', tokenId: string) => {
    const attr = mode === 'text' ? 'data-qcolor' : 'data-qhl';
    applyWrapTag('span', { [attr]: tokenId });
  };

  const handleApplyCustomHex = (mode: 'text' | 'highlight', hex: string) => {
    if (mode === 'text') {
      execEditorCommand('foreColor', hex);
    } else {
      execEditorCommand('hiliteColor', hex);
    }
    const recent = [hex, ...settings.recentColors.filter((c) => c !== hex)].slice(0, 6);
    void onUpdateSettings({ ...settings, recentColors: recent });
  };

  const handleResetColorFormat = (mode: 'text' | 'highlight') => {
    if (!isEditing || !editorRef.current) return;
    restoreSelection();
    if (mode === 'text') {
      execEditorCommand('removeFormat');
    } else {
      execEditorCommand('hiliteColor', 'transparent');
    }
  };

  const moveCaretByOffset = (delta: -1 | 1) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const sel = window.getSelection();
    if (!sel) return;
    const selAny = sel as unknown as {
      modify?: (alter: string, direction: string, granularity: string) => void;
    };
    if (typeof selAny.modify === 'function') {
      selAny.modify('move', delta < 0 ? 'left' : 'right', 'character');
    }
  };

  const insertSmartBrackets = (openCh: string, closeCh: string) => {
    if (!isEditing || paper.readOnlyLock || !editorRef.current) return;
    restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const selectedText = range.toString();
    const wrapped = selectedText
      ? `${openCh}${selectedText}${closeCh}`
      : `${openCh}${closeCh}`;
    range.deleteContents();
    const textNode = document.createTextNode(wrapped);
    range.insertNode(textNode);

    const nextRange = document.createRange();
    if (selectedText) {
      nextRange.setStartAfter(textNode);
      nextRange.collapse(true);
    } else {
      nextRange.setStart(textNode, openCh.length);
      nextRange.collapse(true);
    }
    sel.removeAllRanges();
    sel.addRange(nextRange);
    savedRangeRef.current = nextRange.cloneRange();
    setBracketsOpen(false);
    handleEditorInput();
  };

  const handleImagePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editorRef.current) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl || !isSafeImageSrc(dataUrl)) return;
      restoreSelection();
      const safeAlt = escapeHtml(file.name);
      const imgHtml = `<img src="${dataUrl}" alt="${safeAlt}" style="width: 100%;" />`;
      document.execCommand('insertHTML', false, imgHtml);
      handleEditorInput();
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Find & Replace highlighting over DOM text nodes
  const runFindHighlight = useCallback(
    (query: string, smart: boolean, targetActiveIdx: number) => {
      const root = editorRef.current;
      if (!root) return;

      // Clear previous marks
      const existingMarks = root.querySelectorAll('mark.q-find-hit, mark.q-find-active');
      existingMarks.forEach((m) => {
        m.replaceWith(document.createTextNode(m.textContent || ''));
      });
      root.normalize();

      if (!query.trim()) {
        setTotalMatches(0);
        setActiveMatchIdx(0);
        return;
      }

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const textNodes: Text[] = [];
      let current = walker.nextNode();
      while (current) {
        if (current instanceof Text && current.nodeValue && current.nodeValue.length > 0) {
          textNodes.push(current);
        }
        current = walker.nextNode();
      }

      let matchGlobalIdx = 0;
      const hitElements: HTMLElement[] = [];

      for (const tNode of textNodes) {
        const text = tNode.nodeValue || '';
        const ranges = findSmartMatches(text, query, smart);
        if (ranges.length === 0) continue;

        const frag = document.createDocumentFragment();
        let cursor = 0;
        for (const r of ranges) {
          if (r.start > cursor) {
            frag.appendChild(document.createTextNode(text.slice(cursor, r.start)));
          }
          const mark = document.createElement('mark');
          mark.className = 'q-find-hit';
          mark.textContent = text.slice(r.start, r.end);
          frag.appendChild(mark);
          hitElements.push(mark);
          matchGlobalIdx++;
          cursor = r.end;
        }
        if (cursor < text.length) {
          frag.appendChild(document.createTextNode(text.slice(cursor)));
        }
        tNode.replaceWith(frag);
      }

      setTotalMatches(hitElements.length);
      if (hitElements.length > 0) {
        const clamped =
          ((targetActiveIdx % hitElements.length) + hitElements.length) %
          hitElements.length;
        setActiveMatchIdx(clamped);
        const activeEl = hitElements[clamped];
        activeEl.className = 'q-find-active';
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        setActiveMatchIdx(0);
      }
    },
    []
  );

  useEffect(() => {
    if (findOpen) {
      runFindHighlight(findQuery, arabicSmartMatch, activeMatchIdx);
    } else if (editorRef.current) {
      const existing = editorRef.current.querySelectorAll('mark.q-find-hit, mark.q-find-active');
      if (existing.length > 0) {
        existing.forEach((m) => m.replaceWith(document.createTextNode(m.textContent || '')));
        editorRef.current.normalize();
      }
    }
  }, [findOpen, findQuery, arabicSmartMatch]);

  const stepMatch = (delta: 1 | -1) => {
    if (totalMatches === 0) return;
    const nextIdx = (activeMatchIdx + delta + totalMatches) % totalMatches;
    runFindHighlight(findQuery, arabicSmartMatch, nextIdx);
  };

  const replaceActiveMatch = () => {
    if (!editorRef.current || paper.readOnlyLock) return;
    const activeMark = editorRef.current.querySelector('mark.q-find-active');
    if (!activeMark) return;
    activeMark.replaceWith(document.createTextNode(replaceQuery));
    editorRef.current.normalize();
    const cleaned = removeFindMarksFromHtml(editorRef.current.innerHTML);
    latestHtmlRef.current = cleaned;
    scheduleBackgroundAnalysis(120);
    scheduleSave(cleaned);
    setTimeout(() => runFindHighlight(findQuery, arabicSmartMatch, activeMatchIdx), 10);
  };

  const replaceAllMatches = () => {
    if (!editorRef.current || paper.readOnlyLock) return;
    const marks = editorRef.current.querySelectorAll('mark.q-find-hit, mark.q-find-active');
    if (marks.length === 0) return;
    marks.forEach((m) => m.replaceWith(document.createTextNode(replaceQuery)));
    editorRef.current.normalize();
    const cleaned = removeFindMarksFromHtml(editorRef.current.innerHTML);
    latestHtmlRef.current = cleaned;
    scheduleBackgroundAnalysis(120);
    scheduleSave(cleaned);
    setTotalMatches(0);
    setActiveMatchIdx(0);
  };

  const handleToolbarClick = (tool: ToolbarToolId) => {
    switch (tool) {
      case 'findReplace':
        setFindOpen((v) => !v);
        break;
      case 'undo':
        execEditorCommand('undo');
        break;
      case 'redo':
        execEditorCommand('redo');
        break;
      case 'cursorLeft':
        moveCaretByOffset(-1);
        break;
      case 'cursorRight':
        moveCaretByOffset(1);
        break;
      case 'h1':
        execEditorCommand('formatBlock', '<h1>');
        break;
      case 'h2':
        execEditorCommand('formatBlock', '<h2>');
        break;
      case 'h3':
        execEditorCommand('formatBlock', '<h3>');
        break;
      case 'bold':
        execEditorCommand('bold');
        break;
      case 'italic':
        execEditorCommand('italic');
        break;
      case 'underline':
        execEditorCommand('underline');
        break;
      case 'strike':
        execEditorCommand('strikeThrough');
        break;
      case 'colorHighlight':
        captureSelection();
        setColorPopoverOpen((v) => !v);
        setBracketsOpen(false);
        break;
      case 'bulletList':
        execEditorCommand('insertUnorderedList');
        break;
      case 'orderedList':
        execEditorCommand('insertOrderedList');
        break;
      case 'checklist':
        toggleChecklistAtCaret();
        break;
      case 'blockquote':
        execEditorCommand('formatBlock', '<blockquote>');
        break;
      case 'smartBrackets':
        captureSelection();
        setBracketsOpen((v) => !v);
        setColorPopoverOpen(false);
        break;
      case 'jumpTop':
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'jumpBottom':
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTo({
            top: scrollContainerRef.current.scrollHeight,
            behavior: 'smooth',
          });
        }
        break;
      case 'clearFormat':
        execEditorCommand('removeFormat');
        break;
      case 'insertImage':
        captureSelection();
        imageInputRef.current?.click();
        break;
      case 'focusMode':
        setFocusMode((v) => !v);
        break;
    }
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    // Toggle interactive checklist item on click near its checkbox area or in reading mode
    const li = target.closest('li[data-checked]');
    if (li) {
      const rect = li.getBoundingClientRect();
      const clickNearStart =
        lang === 'ar' ? e.clientX >= rect.right - 34 : e.clientX <= rect.left + 34;
      if (!isEditing || clickNearStart) {
        const curr = li.getAttribute('data-checked') === 'true';
        li.setAttribute('data-checked', curr ? 'false' : 'true');
        if (editorRef.current) {
          scheduleSave(editorRef.current.innerHTML);
        }
        return;
      }
    }

    if (target instanceof HTMLImageElement) {
      const widthMatch = target.style.width?.match(/(\d+)%/);
      setSelectedImg(target);
      setSelectedImgWidth(widthMatch ? Number(widthMatch[1]) : 100);
    } else {
      setSelectedImg(null);
    }
  };

  const handleJumpToHeading = (index: number) => {
    if (!editorRef.current) return;
    const headings = editorRef.current.querySelectorAll('h1, h2, h3');
    const target = headings[index];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleUpdateAppearance = (patch: Partial<PaperAppearance>) => {
    if (appearanceScope === 'global') {
      void onUpdateSettings({
        ...settings,
        globalAppearance: { ...settings.globalAppearance, ...patch },
      });
    } else {
      void onSavePaper({
        ...paper,
        appearanceOverride: { ...(paper.appearanceOverride || {}), ...patch },
        updatedAt: Date.now(),
      });
    }
  };

  const handleChangeThemeFromSheet = (tid: ThemeId) => {
    if (appearanceScope === 'global') {
      void onUpdateSettings({ ...settings, theme: tid });
    } else {
      void onSavePaper({
        ...paper,
        appearanceOverride: { ...(paper.appearanceOverride || {}), theme: tid },
        updatedAt: Date.now(),
      });
    }
  };

  const handleResetAppearance = () => {
    if (appearanceScope === 'paper') {
      void onSavePaper({
        ...paper,
        appearanceOverride: undefined,
        updatedAt: Date.now(),
      });
    } else {
      void onUpdateSettings({
        ...settings,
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
      });
    }
  };

  useEditorShortcuts({
    enabled: unlocked,
    isEditing,
    readOnlyLock: paper.readOnlyLock,
    onShortcut: (shortcutId) => {
      switch (shortcutId) {
        case 'undo':
          execEditorCommand('undo');
          return true;
        case 'redo':
          execEditorCommand('redo');
          return true;
        case 'find':
          setFindOpen(true);
          setReplaceExpanded(false);
          requestAnimationFrame(() => findInputRef.current?.focus());
          return true;
        case 'replace':
          setFindOpen(true);
          if (!paper.readOnlyLock) setReplaceExpanded(true);
          requestAnimationFrame(() => findInputRef.current?.focus());
          return true;
        case 'bold':
          execEditorCommand('bold');
          return true;
        case 'italic':
          execEditorCommand('italic');
          return true;
        case 'underline':
          execEditorCommand('underline');
          return true;
        case 'strike':
          execEditorCommand('strikeThrough');
          return true;
        case 'h1':
          execEditorCommand('formatBlock', '<h1>');
          return true;
        case 'h2':
          execEditorCommand('formatBlock', '<h2>');
          return true;
        case 'h3':
          execEditorCommand('formatBlock', '<h3>');
          return true;
        case 'bulletList':
          execEditorCommand('insertUnorderedList');
          return true;
        case 'orderedList':
          execEditorCommand('insertOrderedList');
          return true;
        case 'checklist':
          toggleChecklistAtCaret();
          return true;
        case 'blockquote':
          execEditorCommand('formatBlock', '<blockquote>');
          return true;
        case 'clearFormat':
          execEditorCommand('removeFormat');
          return true;
        case 'toggleMode':
          if (!paper.readOnlyLock) {
            setCustomizerOpen(false);
            setIsEditing((v) => !v);
          }
          return true;
        case 'focusMode':
          setFocusMode((v) => !v);
          return true;
        case 'paperTasks':
          setTasksOpen((v) => !v);
          return true;
        case 'saveLocal':
          void flushSaveNow();
          return true;
        case 'openMixer':
          openMixer();
          return true;
        case 'toggleAudio':
          toggleQuickPlayPause();
          return true;
        case 'shortcutsModal':
          setShortcutsOpen((v) => !v);
          return true;
        case 'escape':
          if (worldPeekOpen) {
            setWorldPeekOpen(false);
            return true;
          }
          if (shortcutsOpen) {
            setShortcutsOpen(false);
            return true;
          }
          if (isMixerOpen) {
            closeMixer();
            return true;
          }
          if (customizerOpen) {
            setCustomizerOpen(false);
            return true;
          }
          if (colorPopoverOpen) {
            setColorPopoverOpen(false);
            return true;
          }
          if (bracketsOpen) {
            setBracketsOpen(false);
            return true;
          }
          if (findOpen) {
            setFindOpen(false);
            return true;
          }
          if (appearanceOpen) {
            setAppearanceOpen(false);
            return true;
          }
          if (statsOpen) {
            setStatsOpen(false);
            return true;
          }
          if (outlineOpen) {
            setOutlineOpen(false);
            return true;
          }
          if (tasksOpen) {
            setTasksOpen(false);
            return true;
          }
          if (snapshotsOpen) {
            setSnapshotsOpen(false);
            return true;
          }
          if (exportOpen) {
            setExportOpen(false);
            return true;
          }
          if (moveNotebookOpen) {
            setMoveNotebookOpen(false);
            return true;
          }
          if (menuOpen) {
            setMenuOpen(false);
            return true;
          }
          if (focusMode) {
            setFocusMode(false);
            return true;
          }
          return false;
      }
    },
  });

  const { height: visualHeight, offsetTop: visualOffsetTop } = useVisualViewport();

  // PIN Lock Gate
  if (!unlocked) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-4"
        style={{ backgroundColor: effectiveTheme.bg, color: effectiveTheme.ink }}
      >
        <PinPromptModal
          open={true}
          mode="unlock"
          expectedPin={paper.pinCode}
          expectedPinHash={paper.pinHash}
          expectedPinSalt={paper.pinSalt}
          onSuccess={(hashed) => {
            setUnlocked(true);
            if (paper.pinCode && !paper.pinHash) {
              void onSavePaper({
                ...paper,
                pinCode: undefined,
                pinHash: hashed.pinHash,
                pinSalt: hashed.pinSalt,
              });
            }
          }}
          onCancel={onBack}
          lang={lang}
        />
      </div>
    );
  }

  const goalPct =
    paper.wordGoal && paper.wordGoal > 0
      ? Math.min(100, Math.round((liveWordCount / paper.wordGoal) * 100))
      : 0;

  return (
    <div
      className="fixed inset-x-0 top-0 overflow-hidden flex flex-col transition-colors duration-200 q-editor-enter"
      style={{
        height: `${visualHeight}px`,
        transform: `translateY(${visualOffsetTop}px)`,
        backgroundColor: effectiveTheme.bg,
        color: effectiveTheme.ink,
      }}
    >
      {/* Top Header (locked above scroll container; hidden in Focus Mode) */}
      {!focusMode && (
        <header
          className="shrink-0 relative z-30 q-glass pt-safe px-safe"
          style={{
            backgroundColor: effectiveTheme.dockBg,
            borderBottom: `1px solid ${effectiveTheme.hairline}`,
          }}
        >
          <div className="max-w-4xl mx-auto px-3 sm:px-6 h-14 q-landscape-compact-bar flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => void handleBack()}
                aria-label={t.editor.back}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-colors"
                style={{ color: effectiveTheme.ink }}
              >
                {lang === 'ar' ? (
                  <ArrowRight className="h-4 w-4" />
                ) : (
                  <ArrowLeft className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">{t.editor.back}</span>
              </button>

              {saveFlashVisible ? (
                <span
                  data-testid="editor-save-flash-badge"
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium shrink-0 q-accordion-enter"
                  style={{
                    backgroundColor: 'rgba(37, 99, 235, 0.16)',
                    color: '#3B82F6',
                    border: '1px solid rgba(37, 99, 235, 0.35)',
                  }}
                >
                  <Check className="h-3 w-3" />
                  <span>{t.savedConfirmationBadge.replace(/\s*✓$/, '')}</span>
                </span>
              ) : (
                <span className="text-[11px] truncate" style={{ color: effectiveTheme.muted }}>
                  {paper.readOnlyLock
                    ? t.editor.readOnlyBadge
                    : saveState === 'saving'
                      ? t.editor.saving
                      : isNewUnsavedDraft && !currentPaperHasContent
                        ? t.quickActions.newDraft
                        : t.editor.saved}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Editing Mode: Sleek Return-to-Reading-Mode Pill */}
              {isEditing && !paper.readOnlyLock && (
                <button
                  type="button"
                  data-testid="editor-return-reading-btn"
                  onClick={() => {
                    setCustomizerOpen(false);
                    setColorPopoverOpen(false);
                    setBracketsOpen(false);
                    setIsEditing(false);
                    if (dirtyRef.current || saveTimerRef.current !== null) {
                      void flushSaveNow(true);
                    }
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors shrink-0"
                  style={{
                    backgroundColor: 'rgba(37, 99, 235, 0.14)',
                    color: '#3B82F6',
                    border: '1px solid rgba(37, 99, 235, 0.34)',
                  }}
                >
                  <Eye className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.editor.readingMode}</span>
                </button>
              )}

              {/* Soundscapes Button (Single clean icon when idle; animated Sapphire pill when playing) */}
              <button
                type="button"
                data-testid="editor-soundscape-btn"
                onClick={openMixer}
                aria-label={t.soundscapes.openMixer}
                title={t.soundscapes.openMixer}
                className={`flex h-9 items-center justify-center rounded-full transition-all shrink-0 ${
                  isSoundscapePlaying ? 'gap-1.5 px-2.5 max-w-[130px]' : 'w-9'
                }`}
                style={{
                  backgroundColor: isSoundscapePlaying
                    ? 'rgba(37, 99, 235, 0.15)'
                    : 'transparent',
                  border: isSoundscapePlaying
                    ? '1px solid rgba(37, 99, 235, 0.42)'
                    : '1px solid transparent',
                  color: isSoundscapePlaying ? '#3B82F6' : effectiveTheme.ink,
                }}
              >
                {isSoundscapePlaying ? (
                  <>
                    <EqualizerBars active className="shrink-0" />
                    <span className="hidden sm:inline text-xs font-medium truncate">
                      {getBadgeLabel(lang)}
                    </span>
                  </>
                ) : (
                  <AudioLines className="h-4 w-4" />
                )}
              </button>

              {/* 3-Dot Menu */}
              <div className="relative">
                <button
                  type="button"
                  data-testid="editor-more-menu-btn"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-label="Paper actions menu"
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ color: effectiveTheme.ink }}
                >
                  <MoreVertical className="h-4 w-4" />
                </button>

                {menuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setMenuOpen(false)}
                    />
                    <div
                      data-testid="editor-more-menu-dropdown"
                      className="absolute end-0 mt-2 z-50 w-64 max-h-[75dvh] overflow-y-auto rounded-2xl p-2 shadow-2xl space-y-1 text-xs font-medium"
                      style={{
                        backgroundColor: effectiveTheme.elevated,
                        color: effectiveTheme.ink,
                        border: `1px solid ${effectiveTheme.border}`,
                      }}
                    >
                      {/* Section 1: Quick Work */}
                      <div className="px-2.5 py-1 text-[10px]" style={{ color: effectiveTheme.muted }}>
                        {t.editor.menuQuickWork}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setFindOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                      >
                        <Search className="h-3.5 w-3.5 text-[#3B82F6]" />
                        <span>{t.editor.menuFindReplace}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setTasksOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                      >
                        <CheckSquare className="h-3.5 w-3.5 text-[#3B82F6]" />
                        <span>{t.editor.menuPaperTasks}</span>
                      </button>
                      {isWriterNotebook && (
                        <button
                          type="button"
                          data-testid="editor-menu-world-peek"
                          onClick={() => {
                            setMenuOpen(false);
                            setWorldPeekOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                        >
                          <Globe2 className="h-3.5 w-3.5 text-[#3B82F6]" />
                          <span>{t.world.quickPeekBtn}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="editor-menu-appearance"
                        onClick={() => {
                          setMenuOpen(false);
                          setAppearanceOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                      >
                        <Palette className="h-3.5 w-3.5 text-[#3B82F6]" />
                        <span>{t.editor.menuAppearance}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void onSavePaper({ ...paper, pinned: !paper.pinned });
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                      >
                        <Pin className="h-3.5 w-3.5 text-[#3B82F6]" />
                        <span>{paper.pinned ? t.editor.menuUnpin : t.editor.menuPin}</span>
                      </button>

                      <div className="my-1 h-px" style={{ backgroundColor: effectiveTheme.hairline }} />

                      {/* Section 2: File & History */}
                      <div className="px-2.5 py-1 text-[10px]" style={{ color: effectiveTheme.muted }}>
                        {t.editor.menuFileHistory}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setMoveNotebookOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                      >
                        <FolderInput className="h-3.5 w-3.5" style={{ color: effectiveTheme.muted }} />
                        <span>{t.editor.menuMoveNotebook}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void onDuplicatePaper(paper);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                      >
                        <Copy className="h-3.5 w-3.5" style={{ color: effectiveTheme.muted }} />
                        <span>{t.editor.menuDuplicate}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setSnapshotsOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                      >
                        <History className="h-3.5 w-3.5" style={{ color: effectiveTheme.muted }} />
                        <span>{t.editor.menuSnapshots}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="editor-menu-share-export"
                        onClick={() => {
                          setMenuOpen(false);
                          const sel = window.getSelection()?.toString().trim() || '';
                          setSelectedQuote(sel);
                          setExportOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                      >
                        <Share2 className="h-3.5 w-3.5" style={{ color: effectiveTheme.muted }} />
                        <span>{t.editor.menuShareExport}</span>
                      </button>

                      <div className="my-1 h-px" style={{ backgroundColor: effectiveTheme.hairline }} />

                      {/* Section 3: Security & Danger */}
                      <div className="px-2.5 py-1 text-[10px]" style={{ color: effectiveTheme.muted }}>
                        {t.editor.menuSecurityDanger}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          const nextLock = !paper.readOnlyLock;
                          if (nextLock) setIsEditing(false);
                          void onSavePaper({ ...paper, readOnlyLock: nextLock });
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                      >
                        {paper.readOnlyLock ? (
                          <Unlock className="h-3.5 w-3.5" style={{ color: effectiveTheme.muted }} />
                        ) : (
                          <Lock className="h-3.5 w-3.5" style={{ color: effectiveTheme.muted }} />
                        )}
                        <span>
                          {paper.readOnlyLock
                            ? t.editor.menuUnlockEdit
                            : t.editor.menuReadOnlyLock}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          if (paper.pinHash || paper.pinCode) {
                            void onSavePaper({
                              ...paper,
                              pinCode: undefined,
                              pinHash: undefined,
                              pinSalt: undefined,
                            });
                          } else {
                            setSetPinModalOpen(true);
                          }
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start hover:opacity-80"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" style={{ color: effectiveTheme.muted }} />
                        <span>
                          {paper.pinHash || paper.pinCode
                            ? t.editor.menuRemovePin
                            : t.editor.menuPinLock}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          if (isNewUnsavedDraft && !currentPaperHasContent) {
                            (onDiscardDraft || onBack)();
                            return;
                          }
                          void onTrashPaper(paper);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-start text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.editor.menuTrash}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Ultra-thin 2px Sapphire Word Goal Hairline */}
          {paper.wordGoal && paper.wordGoal > 0 && (
            <div className="h-[2px] w-full" style={{ backgroundColor: effectiveTheme.hairline }}>
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${goalPct}%`, backgroundColor: '#2563EB' }}
              />
            </div>
          )}
        </header>
      )}

      {/* Focus Mode Exit Pill */}
      {focusMode && (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          className="fixed top-4 end-4 z-40 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium q-glass shadow-lg"
          style={{
            backgroundColor: effectiveTheme.dockBg,
            border: `1px solid ${effectiveTheme.border}`,
            color: effectiveTheme.ink,
          }}
        >
          <Minimize2 className="h-3.5 w-3.5" />
          <span>{t.editor.exitFocus}</span>
        </button>
      )}

      {/* Non-Blocking Find & Replace Bar (anchored right beneath top header) */}
      {findOpen && (
        <div
          className="shrink-0 relative z-20 mx-auto mt-2 w-[calc(100%-24px)] max-w-2xl rounded-2xl p-3 shadow-xl space-y-2"
          style={{
            backgroundColor: effectiveTheme.elevated,
            border: `1px solid ${effectiveTheme.border}`,
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex flex-1 min-w-[160px] items-center gap-2 rounded-xl px-3 py-1.5"
              style={{ backgroundColor: effectiveTheme.bg }}
            >
              <Search className="h-3.5 w-3.5 text-[#3B82F6] shrink-0" />
              <input
                ref={findInputRef}
                type="text"
                autoFocus
                {...ANTI_AUTOFILL_INPUT_PROPS}
                value={findQuery}
                onChange={(e) => {
                  setFindQuery(e.target.value);
                  setActiveMatchIdx(0);
                }}
                placeholder={t.editor.findPlaceholder}
                className="w-full bg-transparent text-xs outline-none"
                style={{ color: effectiveTheme.ink }}
              />
              <span className="text-[11px] tabular-nums shrink-0" style={{ color: effectiveTheme.muted }}>
                {totalMatches > 0 ? `${activeMatchIdx + 1} / ${totalMatches}` : '0 / 0'}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepMatch(-1)}
                aria-label="Previous match"
                className="flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ backgroundColor: effectiveTheme.bg }}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => stepMatch(1)}
                aria-label="Next match"
                className="flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ backgroundColor: effectiveTheme.bg }}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setArabicSmartMatch((v) => !v)}
                className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap"
                style={{
                  backgroundColor: arabicSmartMatch ? 'rgba(37, 99, 235, 0.16)' : effectiveTheme.bg,
                  color: arabicSmartMatch ? '#3B82F6' : effectiveTheme.muted,
                  border: arabicSmartMatch ? '1px solid #2563EB' : `1px solid ${effectiveTheme.border}`,
                }}
              >
                {t.editor.arabicSmartMatch}
              </button>
              {!paper.readOnlyLock && (
                <button
                  type="button"
                  onClick={() => setReplaceExpanded((v) => !v)}
                  className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
                  style={{ backgroundColor: effectiveTheme.bg, color: effectiveTheme.ink }}
                >
                  {t.editor.replaceOne}
                </button>
              )}
              <button
                type="button"
                onClick={() => setFindOpen(false)}
                aria-label={t.editor.close}
                className="flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ color: effectiveTheme.muted }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {replaceExpanded && !paper.readOnlyLock && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                {...ANTI_AUTOFILL_INPUT_PROPS}
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder={t.editor.replacePlaceholder}
                className="flex-1 min-w-[150px] rounded-xl px-3 py-1.5 text-xs outline-none"
                style={{ backgroundColor: effectiveTheme.bg, color: effectiveTheme.ink }}
              />
              <button
                type="button"
                onClick={replaceActiveMatch}
                className="rounded-xl px-3 py-1.5 text-xs font-medium text-white"
                style={{ backgroundColor: '#2563EB' }}
              >
                {t.editor.replaceOne}
              </button>
              <button
                type="button"
                onClick={replaceAllMatches}
                className="rounded-xl px-3 py-1.5 text-xs font-medium"
                style={{
                  backgroundColor: effectiveTheme.bg,
                  border: `1px solid ${effectiveTheme.border}`,
                }}
              >
                {t.editor.replaceAll}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Scrollable Inner Writing Container + Unified Floating Word-Count Pill */}
      <div className="relative flex-1 flex flex-col overflow-hidden">
        {!focusMode && (
          <button
            type="button"
            data-testid="editor-floating-word-count"
            onClick={() => setStatsOpen(true)}
            aria-label={t.editor.statsTitle}
            className="absolute top-2.5 end-3 sm:end-5 z-20 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums q-glass transition-opacity opacity-85 hover:opacity-100"
            style={{
              backgroundColor: effectiveTheme.dockBg,
              border: `1px solid ${effectiveTheme.border}`,
              color: effectiveTheme.muted,
            }}
          >
            <span>
              {liveWordCount} {liveWordCount === 1 ? t.wordUnit : t.wordsUnit}
            </span>
            <MivraPixelBurst active={goalBurst} />
          </button>
        )}

        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overflow-x-auto overscroll-contain px-safe"
        >
          <div
            data-testid="editor-paper-sheet"
            data-paper-size={activePaperSize}
            className={`${activePaperSizeSpec.sheetClass} pb-28 pt-10 sm:pt-8 min-h-full transition-[max-width] duration-150`}
            style={{
              paddingInline: `${effectiveAppearance.pageMargin}px`,
              contain: 'layout style',
              overflowAnchor: 'auto',
              ...getPaperPatternStyle(
                effectiveAppearance.pattern,
                effectiveAppearance.patternOpacity,
                effectiveTheme.isDark
              ),
            }}
          >
          {/* Title Input / Interactive Reading Title + 40% Translucent Divider */}
          <div
            className={`mb-4 pb-3 border-b ${
              effectiveTheme.isDark ? 'border-white/40' : 'border-black/25'
            }`}
          >
            {!isEditing || paper.readOnlyLock ? (
              <button
                type="button"
                data-testid="reading-mode-title"
                onClick={() => {
                  if (paper.readOnlyLock) {
                    setStatsOpen(true);
                    return;
                  }
                  if (titleTapTimerRef.current) {
                    window.clearTimeout(titleTapTimerRef.current);
                    titleTapTimerRef.current = null;
                    setIsEditing(true);
                    requestAnimationFrame(() => {
                      titleInputRef.current?.focus();
                    });
                  } else {
                    titleTapTimerRef.current = window.setTimeout(() => {
                      titleTapTimerRef.current = null;
                      setStatsOpen(true);
                    }, 240);
                  }
                }}
                className="w-full text-start text-2xl sm:text-3xl font-bold leading-snug transition-opacity hover:opacity-80 active:opacity-70 cursor-pointer"
                style={{
                  fontFamily: effectiveAppearance.fontFamily,
                  color: title.trim() ? effectiveTheme.ink : effectiveTheme.muted,
                  opacity: title.trim() ? 1 : 0.7,
                  textAlign:
                    effectiveAppearance.align === 'right' && effectiveAppearance.direction === 'auto'
                      ? 'start'
                      : effectiveAppearance.align,
                }}
                aria-label={t.editor.statsTitle}
              >
                {title.trim()
                  ? title
                  : getSmartPaperTitle(title, bodyPreviewSnippet, t.editor.titlePlaceholder).displayTitle}
              </button>
            ) : (
              <input
                ref={titleInputRef}
                type="text"
                {...ANTI_AUTOFILL_INPUT_PROPS}
                data-testid="editing-mode-title-input"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder={t.editor.titlePlaceholder}
                dir={title ? 'auto' : lang === 'ar' ? 'rtl' : 'ltr'}
                className="w-full bg-transparent text-2xl sm:text-3xl font-bold outline-none placeholder:opacity-55"
                style={{
                  fontFamily: effectiveAppearance.fontFamily,
                  color: effectiveTheme.ink,
                  textAlign:
                    effectiveAppearance.align === 'right' && effectiveAppearance.direction === 'auto'
                      ? 'start'
                      : effectiveAppearance.align,
                }}
              />
            )}
          </div>

          {/* Selected Image Inline Width Slider */}
          {selectedImg && isEditing && (
            <div
              className="mb-4 flex items-center gap-3 rounded-xl px-4 py-2 text-xs"
              style={{
                backgroundColor: effectiveTheme.elevated,
                border: `1px solid ${effectiveTheme.border}`,
              }}
            >
              <span style={{ color: effectiveTheme.muted }}>{t.editor.imageWidth}</span>
              <input
                type="range"
                min={25}
                max={100}
                step={5}
                value={selectedImgWidth}
                onChange={(e) => {
                  const w = Number(e.target.value);
                  setSelectedImgWidth(w);
                  selectedImg.style.width = `${w}%`;
                  handleEditorInput();
                }}
                className="flex-1 accent-[#2563EB]"
              />
              <span className="tabular-nums font-medium">{selectedImgWidth}%</span>
            </div>
          )}

          {/* Body Prose Canvas with Reliable O(1) Empty Placeholder */}
          <div className="relative">
            {isBodyEmpty && (
              <div
                aria-hidden="true"
                dir={
                  effectiveAppearance.direction === 'auto'
                    ? lang === 'ar'
                      ? 'rtl'
                      : 'ltr'
                    : effectiveAppearance.direction
                }
                className="pointer-events-none select-none absolute top-0 inset-x-0"
                style={{
                  fontFamily: effectiveAppearance.fontFamily,
                  fontSize: `${effectiveAppearance.fontSize}px`,
                  lineHeight: effectiveAppearance.lineHeight,
                  color: effectiveTheme.muted,
                  opacity: 0.55,
                  textAlign:
                    effectiveAppearance.align === 'right' && effectiveAppearance.direction === 'auto'
                      ? 'start'
                      : effectiveAppearance.align,
                }}
              >
                {t.editor.bodyPlaceholder}
              </div>
            )}
            <div
              ref={editorRef}
              data-testid="qalami-prose-editor"
              contentEditable={isEditing && !paper.readOnlyLock}
              suppressContentEditableWarning
              onInput={handleEditorInput}
              onPaste={handlePaste}
              onKeyUp={captureSelection}
              onMouseUp={captureSelection}
              onClick={handleEditorClick}
              onDoubleClick={(e) => {
                if (!isEditing && !paper.readOnlyLock) {
                  enterEditAtPoint(e.clientX, e.clientY);
                }
              }}
              onTouchEnd={(e) => {
                if (isEditing || paper.readOnlyLock || e.changedTouches.length !== 1) return;
                const touch = e.changedTouches[0];
                const target = e.target as HTMLElement;
                if (target.closest('li[data-checked]')) return;
                const now = Date.now();
                const prev = bodyLastTouchRef.current;
                if (
                  prev &&
                  now - prev.time < 300 &&
                  Math.hypot(touch.clientX - prev.x, touch.clientY - prev.y) < 32
                ) {
                  bodyLastTouchRef.current = null;
                  e.preventDefault();
                  enterEditAtPoint(touch.clientX, touch.clientY);
                } else {
                  bodyLastTouchRef.current = { time: now, x: touch.clientX, y: touch.clientY };
                }
              }}
              dir={effectiveAppearance.direction}
              className="qalami-prose min-h-[55vh]"
              style={{
                fontFamily: effectiveAppearance.fontFamily,
                fontSize: `${effectiveAppearance.fontSize}px`,
                lineHeight: effectiveAppearance.lineHeight,
                textAlign:
                  effectiveAppearance.align === 'right' && effectiveAppearance.direction === 'auto'
                    ? 'start'
                    : effectiveAppearance.align,
              }}
            />
          </div>
          </div>
        </div>
      </div>

      {/* Editing Mode Bottom Toolbar Dock (Customizer pinned strictly on the RIGHT edge in RTL; writing tools to its left) */}
      {!focusMode && isEditing && (
        <div className="shrink-0 relative z-30" data-testid="editor-bottom-toolbar-dock">
          <ToolbarCustomizerSheet
            open={customizerOpen}
            onClose={() => setCustomizerOpen(false)}
            activeTools={settings.toolbarTools}
            onChangeTools={(next) => void onUpdateSettings({ ...settings, toolbarTools: next })}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            lang={lang}
          />

          <div
            className="q-glass pb-safe px-safe"
            style={{
              backgroundColor: effectiveTheme.dockBg,
              borderTop: `1px solid ${effectiveTheme.border}`,
            }}
          >
            <div className="max-w-3xl mx-auto flex items-center h-13 q-landscape-compact-bar px-2 gap-1.5">
              {/* Pinned Customizer Button ONLY — first fixed element on RIGHT in RTL */}
              <button
                type="button"
                data-testid="editor-toolbar-customizer-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setCustomizerOpen((v) => !v)}
                aria-label={t.editor.customizerTitle}
                title={t.editor.customizerTitle}
                aria-expanded={customizerOpen}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#3B82F6] transition-colors"
                style={{
                  backgroundColor: customizerOpen ? 'rgba(37, 99, 235, 0.14)' : 'transparent',
                }}
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>

              {/* Thin 1px Vertical Divider */}
              <span
                className="h-6 w-px shrink-0"
                style={{ backgroundColor: effectiveTheme.border }}
                aria-hidden="true"
              />

              {/* Horizontally Scrollable Writing Tools Container (~85-90% width) with Subtle Edge Fade Mask */}
              <div
                data-testid="editor-scrollable-tools"
                className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar pe-3"
                style={{
                  maskImage:
                    lang === 'ar'
                      ? 'linear-gradient(to right, transparent 0px, black 18px)'
                      : 'linear-gradient(to left, transparent 0px, black 18px)',
                  WebkitMaskImage:
                    lang === 'ar'
                      ? 'linear-gradient(to right, transparent 0px, black 18px)'
                      : 'linear-gradient(to left, transparent 0px, black 18px)',
                }}
              >
                {isWriterNotebook && (
                  <button
                    type="button"
                    data-testid="editor-world-peek-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setWorldPeekOpen(true)}
                    aria-label={t.world.quickPeekBtn}
                    title={t.world.quickPeekTitle}
                    className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors hover:opacity-85"
                    style={{
                      backgroundColor: worldPeekOpen ? 'rgba(37, 99, 235, 0.16)' : 'rgba(37, 99, 235, 0.08)',
                      color: '#3B82F6',
                      border: '1px solid rgba(37, 99, 235, 0.25)',
                    }}
                  >
                    <Globe2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap">{t.world.quickPeekBtn}</span>
                  </button>
                )}
                {settings.toolbarTools.map((toolId) => {
                  const Icon = getToolIcon(toolId);
                  return (
                    <button
                      key={toolId}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleToolbarClick(toolId)}
                      aria-label={t.tools[toolId]}
                      title={t.tools[toolId]}
                      className="flex h-10 min-w-[38px] sm:min-w-[40px] items-center justify-center rounded-xl px-2 transition-colors shrink-0 hover:opacity-85"
                      style={{
                        color:
                          toolId === 'findReplace' && findOpen
                            ? '#3B82F6'
                            : effectiveTheme.ink,
                      }}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hidden File Input for Image Insertion */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleImagePicked}
        className="hidden"
      />

      {/* Smart Brackets Quick Popover (anchored above bottom toolbar) */}
      {bracketsOpen && (
        <div
          className="fixed bottom-16 inset-x-0 z-40 mx-auto w-fit flex items-center gap-2 rounded-2xl p-2 shadow-xl"
          style={{
            backgroundColor: effectiveTheme.elevated,
            border: `1px solid ${effectiveTheme.border}`,
          }}
        >
          {[
            { open: '«', close: '»', label: '« »' },
            { open: '(', close: ')', label: '( )' },
            { open: '"', close: '"', label: '" "' },
          ].map((pair) => (
            <button
              key={pair.label}
              type="button"
              onClick={() => insertSmartBrackets(pair.open, pair.close)}
              className="min-h-[38px] rounded-xl px-4 text-sm font-semibold"
              style={{ backgroundColor: effectiveTheme.bg, color: effectiveTheme.ink }}
            >
              {pair.label}
            </button>
          ))}
        </div>
      )}

      {/* Reading Mode Frosted-Glass Bottom Dock (strictly 5 controls) */}
      {!focusMode && !isEditing && (
        <div
          className="fixed inset-x-0 z-30 flex justify-center px-4 pointer-events-none"
          style={{ bottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <div
            className="pointer-events-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 q-glass shadow-xl"
            style={{
              backgroundColor: effectiveTheme.dockBg,
              border: `1px solid ${effectiveTheme.border}`,
            }}
          >
                {!paper.readOnlyLock && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(true);
                      setTimeout(() => editorRef.current?.focus(), 40);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-medium text-white"
                    style={{ backgroundColor: '#2563EB' }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{t.editor.dockEdit}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setOutlineOpen(true)}
                  aria-label={t.editor.dockOutline}
                  title={t.editor.dockOutline}
                  className="flex h-10 w-10 items-center justify-center rounded-full hover:opacity-80"
                  style={{ color: effectiveTheme.ink }}
                >
                  <ListTree className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setAppearanceOpen(true)}
                  aria-label={t.editor.dockAppearance}
                  title={t.editor.dockAppearance}
                  className="flex h-10 w-10 items-center justify-center rounded-full hover:opacity-80"
                  style={{ color: effectiveTheme.ink }}
                >
                  <Palette className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setFocusMode(true)}
                  aria-label={t.editor.dockFocus}
                  title={t.editor.dockFocus}
                  className="flex h-10 w-10 items-center justify-center rounded-full hover:opacity-80"
                  style={{ color: effectiveTheme.ink }}
                >
                  <Maximize2 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  data-testid="reading-dock-soundscape"
                  onClick={openMixer}
                  aria-label={t.soundscapes.openMixer}
                  title={t.soundscapes.openMixer}
                  className="flex h-10 w-10 items-center justify-center rounded-full hover:opacity-80"
                  style={{
                    backgroundColor: isSoundscapePlaying
                      ? 'rgba(37, 99, 235, 0.16)'
                      : 'transparent',
                    color: isSoundscapePlaying ? '#3B82F6' : effectiveTheme.ink,
                  }}
                >
                  {isSoundscapePlaying ? (
                    <EqualizerBars active />
                  ) : (
                    <AudioLines className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
      )}

      {pasteToast && (
        <div
          role="status"
          data-testid="editor-paste-toast"
          className="fixed inset-x-0 z-40 flex justify-center px-4 pointer-events-none q-sheet-enter"
          style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <div
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium shadow-xl q-glass"
            style={{
              backgroundColor: 'var(--q-elevated)',
              color: 'var(--q-ink)',
              border: '1px solid rgba(37, 99, 235, 0.45)',
            }}
          >
            <Check className="h-3.5 w-3.5 text-[#3B82F6]" />
            <span>{pasteToast}</span>
          </div>
        </div>
      )}

      {/* Popovers, Drawers & Sheets */}
      <ColorHighlightPopover
        open={colorPopoverOpen}
        onClose={() => setColorPopoverOpen(false)}
        themeId={effectiveThemeId}
        recentColors={settings.recentColors}
        onApplySemanticColor={handleApplySemanticColor}
        onApplyCustomHex={handleApplyCustomHex}
        onResetFormat={handleResetColorFormat}
        lang={lang}
      />

      <PaperAppearanceSheet
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
        scope={appearanceScope}
        onChangeScope={setAppearanceScope}
        appearance={effectiveAppearance}
        activeTheme={effectiveThemeId}
        customFonts={customFonts}
        onChangeAppearance={handleUpdateAppearance}
        onChangeTheme={handleChangeThemeFromSheet}
        onReset={handleResetAppearance}
        lang={lang}
      />

      <DocumentStatsSheet
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        paper={
          statsOpen
            ? (() => {
                const liveHtml = removeFindMarksFromHtml(
                  editorRef.current?.innerHTML ?? latestHtmlRef.current
                );
                const plain = stripHtmlToText(liveHtml);
                return {
                  ...paper,
                  title,
                  contentHtml: liveHtml,
                  plainText: plain,
                  wordCount: countWordsFast(plain),
                };
              })()
            : paper
        }
        notebook={currentNotebook}
        notebooks={notebooks}
        onUpdatePaperMeta={(patch) => {
          if (patch.readOnlyLock) setIsEditing(false);
          void onSavePaper({ ...paper, ...patch, updatedAt: Date.now() });
        }}
        lang={lang}
      />

      <AutoOutlineSidebar
        open={outlineOpen}
        onClose={() => setOutlineOpen(false)}
        html={
          outlineOpen
            ? editorRef.current?.innerHTML ?? latestHtmlRef.current
            : ''
        }
        onJumpToHeading={handleJumpToHeading}
        lang={lang}
      />

      <PaperLinkedTasksDrawer
        open={tasksOpen}
        onClose={() => setTasksOpen(false)}
        paperId={paper.id}
        tasks={tasks}
        onSaveTask={onSaveTask}
        onDeleteTask={onDeleteTask}
        lang={lang}
      />

      <SnapshotsModal
        open={snapshotsOpen}
        onClose={() => setSnapshotsOpen(false)}
        snapshots={snapshots}
        onCreateSnapshot={() => {
          const liveHtml = removeFindMarksFromHtml(
            editorRef.current?.innerHTML ?? latestHtmlRef.current
          );
          const plain = stripHtmlToText(liveHtml);
          return onCreateSnapshot({
            ...paper,
            title,
            contentHtml: liveHtml,
            plainText: plain,
            wordCount: countWordsFast(plain),
          });
        }}
        onRestoreSnapshot={async (snap) => {
          const safeHtml = sanitizeRichHtml(snap.contentHtml);
          const plain = stripHtmlToText(safeHtml);
          const words = countWordsFast(plain);
          latestTitleRef.current = snap.title;
          latestHtmlRef.current = safeHtml;
          dirtyRef.current = false;
          setTitle(snap.title);
          setLiveWordCount(words);
          const nextEmpty = !plain.trim() && !/<img\b/i.test(safeHtml);
          isBodyEmptyRef.current = nextEmpty;
          setIsBodyEmpty(nextEmpty);
          setBodyPreviewSnippet(plain.slice(0, 220));
          if (editorRef.current) {
            editorRef.current.innerHTML = safeHtml;
          }
          await onRestoreSnapshot({ ...snap, contentHtml: safeHtml });
        }}
        lang={lang}
      />

      <ExportQuoteModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        paper={
          exportOpen
            ? (() => {
                const liveHtml = removeFindMarksFromHtml(
                  editorRef.current?.innerHTML ?? latestHtmlRef.current
                );
                const plain = stripHtmlToText(liveHtml);
                return {
                  ...paper,
                  title,
                  contentHtml: liveHtml,
                  plainText: plain,
                  wordCount: countWordsFast(plain),
                };
              })()
            : paper
        }
        initialQuote={selectedQuote}
        themeId={effectiveThemeId}
        fontFamily={effectiveAppearance.fontFamily}
        fontSize={effectiveAppearance.fontSize}
        lineHeight={effectiveAppearance.lineHeight}
        direction={effectiveAppearance.direction}
        paperSize={activePaperSize}
        lang={lang}
      />

      <ShortcutsReferenceModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        lang={lang}
      />

      <PinPromptModal
        open={setPinModalOpen}
        mode="set"
        onSuccess={({ pinHash, pinSalt }) => {
          setSetPinModalOpen(false);
          void onSavePaper({ ...paper, pinCode: undefined, pinHash, pinSalt });
        }}
        onCancel={() => setSetPinModalOpen(false)}
        lang={lang}
      />

      {isWriterNotebook && currentNotebook && (
        <WorldQuickPeekDrawer
          open={worldPeekOpen}
          notebook={currentNotebook}
          lang={lang}
          onClose={() => setWorldPeekOpen(false)}
        />
      )}

      {/* Move to Notebook Modal */}
      {moveNotebookOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => setMoveNotebookOpen(false)}
          >
            <div
              className="w-full sm:max-w-sm max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3 q-sheet-enter"
              style={{
                backgroundColor: effectiveTheme.elevated,
                color: effectiveTheme.ink,
                border: `1px solid ${effectiveTheme.border}`,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">{t.editor.menuMoveNotebook}</h2>
                <button
                  type="button"
                  onClick={() => setMoveNotebookOpen(false)}
                  aria-label={t.editor.close}
                  className="flex h-8 w-8 items-center justify-center rounded-lg"
                  style={{ color: effectiveTheme.muted }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {notebooks.map((nb) => {
                  const active = nb.id === paper.notebookId;
                  return (
                    <button
                      key={nb.id}
                      type="button"
                      onClick={() => {
                        void onSavePaper({
                          ...paper,
                          notebookId: nb.id,
                          subSection: undefined,
                          updatedAt: Date.now(),
                        });
                        setMoveNotebookOpen(false);
                      }}
                      className="w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-start"
                      style={{
                        backgroundColor: active ? 'rgba(37, 99, 235, 0.14)' : effectiveTheme.bg,
                        border: active ? '1px solid #2563EB' : `1px solid ${effectiveTheme.border}`,
                      }}
                    >
                      <span>{nb.id === 'free' ? t.freePapers : nb.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
