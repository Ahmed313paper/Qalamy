import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Edit3,
  Feather,
  Globe2,
  GraduationCap,
  Lock,
  MoreVertical,
  Pin,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Language,
  Notebook,
  NotebookAccent,
  NotebookMode,
  NotebookType,
  NotebookWorldData,
  Paper,
  TaskItem,
} from '../types/qalami';
import { TRANSLATIONS, formatRelativeTime } from '../utils/i18n';
import {
  NOTEBOOK_COLORS,
  getInlineNotebookColors,
  resolveNotebookAccent,
} from '../utils/themes';
import {
  ANTI_AUTOFILL_INPUT_PROPS,
  NUMERIC_ANTI_AUTOFILL_PROPS,
} from '../utils/autofillGuard';
import { getSmartPaperTitle } from '../utils/textUtils';
import { getOrderedSelectedPapers } from '../utils/batchExport';
import { ensureWorldData, getNotebookType } from '../utils/worldBible';
import { useLongPressSelection } from '../hooks/useLongPressSelection';
import { useBackLayer } from '../hooks/useAndroidBackGuard';
import { PullToRefresh } from './PullToRefresh';
import { PaperQuickActionsMenu, type AnchorRect } from './PaperQuickActionsMenu';
import { SelectionHeader } from './SelectionHeader';
import { BatchActionsMenu } from './BatchActionsMenu';
import { WorldDetailsHub, type WorldSubSection } from './world/WorldDetailsHub';
import { WorldCharactersView } from './world/WorldCharactersView';
import { WorldPlacesView } from './world/WorldPlacesView';
import { WorldHistoryCalendarView } from './world/WorldHistoryCalendarView';

interface NotebooksViewProps {
  notebooks: Notebook[];
  papers: Paper[];
  tasks: TaskItem[];
  lang: Language;
  onSaveNotebook: (nb: Notebook) => Promise<void>;
  onDeleteNotebook: (id: string) => Promise<void>;
  onReorderPapers: (orderedPapers: Paper[]) => Promise<void>;
  onOpenPaper: (paperId: string) => void;
  onNewPaper: (notebookId: string, subSection?: string) => void;
  onSyncRefresh?: () => Promise<void>;
  onTogglePin: (paper: Paper) => Promise<void>;
  onMoveToNotebook: (paper: Paper, notebookId: string) => Promise<void>;
  onDuplicatePaper: (paper: Paper) => Promise<void>;
  onToggleLock: (paper: Paper) => Promise<void>;
  onQuickExport: (paper: Paper) => void;
  onTrashPaper: (paper: Paper) => Promise<void>;
  onBatchTogglePin: (papers: Paper[], pinValue: boolean) => Promise<void>;
  onBatchMoveToNotebook: (papers: Paper[], notebookId: string) => Promise<void>;
  onBatchDuplicate: (papers: Paper[]) => Promise<void>;
  onBatchToggleLock: (papers: Paper[], lockValue: boolean) => Promise<void>;
  onBatchExport: (papers: Paper[], archiveBaseName?: string) => void;
  onBatchTrashPapers: (papers: Paper[]) => Promise<void>;
}

export const NotebooksView: React.FC<NotebooksViewProps> = ({
  notebooks,
  papers,
  tasks,
  lang,
  onSaveNotebook,
  onDeleteNotebook,
  onReorderPapers,
  onOpenPaper,
  onNewPaper,
  onSyncRefresh,
  onTogglePin,
  onMoveToNotebook,
  onDuplicatePaper,
  onToggleLock,
  onQuickExport,
  onTrashPaper,
  onBatchTogglePin,
  onBatchMoveToNotebook,
  onBatchDuplicate,
  onBatchToggleLock,
  onBatchExport,
  onBatchTrashPapers,
}) => {
  const t = TRANSLATIONS[lang];
  const [activeNotebookId, setActiveNotebookId] = useState<string | null>(null);
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] = useState<Notebook | null>(null);
  const [draggedPaperId, setDraggedPaperId] = useState<string | null>(null);
  const [quickMenuTarget, setQuickMenuTarget] = useState<{
    paper: Paper;
    anchorRect: AnchorRect;
  } | null>(null);
  const [batchMenuState, setBatchMenuState] = useState<{
    open: boolean;
    anchorRect: AnchorRect | null;
  }>({ open: false, anchorRect: null });

  // Writer Notebook & World Details Navigation State
  const [activeCapsule, setActiveCapsule] = useState<'papers' | 'world'>('papers');
  const [worldSubSection, setWorldSubSection] = useState<WorldSubSection>('hub');
  const [createCharTrigger, setCreateCharTrigger] = useState(0);
  const [createPlaceTrigger, setCreatePlaceTrigger] = useState(0);
  const [createEventTrigger, setCreateEventTrigger] = useState(0);

  // Notebook ⋮ Options Menu State
  const [notebookMenuTarget, setNotebookMenuTarget] = useState<{
    notebook: Notebook;
    anchorRect: AnchorRect;
  } | null>(null);

  // Modal Form State
  const [nameInput, setNameInput] = useState('');
  const [typeInput, setTypeInput] = useState<NotebookType>('student');
  const [modeInput, setModeInput] = useState<NotebookMode>('study');
  const [accentInput, setAccentInput] = useState<NotebookAccent>('sapphire');
  const [wordGoalInput, setWordGoalInput] = useState('');
  const [subSectionsInput, setSubSectionsInput] = useState('');
  const [colorPaletteOpen, setColorPaletteOpen] = useState(false);

  const activeNotebook = useMemo(
    () => notebooks.find((n) => n.id === activeNotebookId) || null,
    [notebooks, activeNotebookId]
  );

  const openCreateModal = () => {
    setEditingNotebook(null);
    setNameInput('');
    setTypeInput('student');
    setModeInput('study');
    setAccentInput('sapphire');
    setWordGoalInput('');
    setSubSectionsInput('');
    setColorPaletteOpen(false);
    setModalOpen(true);
  };

  const openEditModal = (nb: Notebook) => {
    setEditingNotebook(nb);
    setNameInput(nb.id === 'free' ? t.freePapers : nb.name);
    setTypeInput(getNotebookType(nb));
    setModeInput(nb.mode);
    setAccentInput(nb.accent);
    setWordGoalInput(nb.wordGoal ? String(nb.wordGoal) : '');
    setSubSectionsInput(nb.subSections.join('، '));
    setColorPaletteOpen(false);
    setModalOpen(true);
  };

  const handleSelectNotebookType = (nextType: NotebookType) => {
    setTypeInput(nextType);
    if (!editingNotebook) {
      setModeInput(nextType === 'writer' ? 'author' : 'study');
    }
  };

  const handleToggleNotebookType = async (nb: Notebook) => {
    const currentType = getNotebookType(nb);
    const nextType: NotebookType = currentType === 'writer' ? 'student' : 'writer';
    await onSaveNotebook({
      ...nb,
      notebookType: nextType,
      updatedAt: Date.now(),
    });
    if (activeNotebookId === nb.id && nextType === 'student') {
      setActiveCapsule('papers');
      setWorldSubSection('hub');
    }
  };

  const handleUpdateActiveWorldData = async (
    updater: (prev: NotebookWorldData) => NotebookWorldData
  ) => {
    if (!activeNotebook) return;
    const currentWorld = ensureWorldData(activeNotebook);
    const nextWorld = updater(currentWorld);
    await onSaveNotebook({
      ...activeNotebook,
      worldData: nextWorld,
      updatedAt: Date.now(),
    });
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    if (!trimmedName) return;

    const sections =
      typeInput === 'writer'
        ? subSectionsInput
            .split(/[,،]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const parsedGoal = typeInput === 'writer' ? Number(wordGoalInput) : 0;
    const finalMode: NotebookMode = typeInput === 'writer' ? modeInput : 'study';
    const now = Date.now();

    const notebook: Notebook = {
      id: editingNotebook ? editingNotebook.id : `nb-${now}`,
      name: editingNotebook?.id === 'free' ? 'أوراق حرة' : trimmedName,
      mode: finalMode,
      notebookType: typeInput,
      worldData: editingNotebook?.worldData,
      accent: accentInput,
      wordGoal: parsedGoal > 0 ? parsedGoal : undefined,
      subSections: sections,
      createdAt: editingNotebook ? editingNotebook.createdAt : now,
      updatedAt: now,
    };

    await onSaveNotebook(notebook);
    if (activeNotebookId === notebook.id && typeInput === 'student') {
      setActiveCapsule('papers');
      setWorldSubSection('hub');
    }
    setColorPaletteOpen(false);
    setModalOpen(false);
  };

  const getNotebookStats = (nb: Notebook) => {
    const nbPapers = papers.filter((p) => p.notebookId === nb.id);
    const totalWords = nbPapers.reduce((acc, p) => acc + p.wordCount, 0);
    const paperIds = new Set(nbPapers.map((p) => p.id));
    const linkedTasks = tasks.filter((tk) => tk.paperId && paperIds.has(tk.paperId));
    const completedTasks = linkedTasks.filter((tk) => tk.completed).length;

    let progressRatio: number | null = null;
    if (nb.wordGoal && nb.wordGoal > 0) {
      progressRatio = Math.min(1, totalWords / nb.wordGoal);
    } else if (linkedTasks.length > 0) {
      progressRatio = completedTasks / linkedTasks.length;
    }

    return {
      paperCount: nbPapers.length,
      totalWords,
      progressRatio,
      linkedTasksCount: linkedTasks.length,
      completedTasks,
    };
  };

  const detailPapers = useMemo(() => {
    if (!activeNotebook) return [];
    let list = papers
      .filter((p) => p.notebookId === activeNotebook.id)
      .sort((a, b) => a.orderIndex - b.orderIndex || b.updatedAt - a.updatedAt);

    if (selectedSection !== 'all') {
      list = list.filter((p) => p.subSection === selectedSection);
    }
    if (selectedTag !== 'all') {
      list = list.filter((p) => p.tags.includes(selectedTag));
    }
    return list;
  }, [activeNotebook, papers, selectedSection, selectedTag]);

  const visibleDetailIds = useMemo(() => detailPapers.map((p) => p.id), [detailPapers]);
  const {
    selectedIds,
    selectedCount,
    isSelectionMode,
    allSelected,
    clearSelection,
    toggleSelectAll,
    getLongPressCardProps,
    handleCardActivate,
  } = useLongPressSelection(visibleDetailIds);

  const selectedOrderedPapers = useMemo(
    () => getOrderedSelectedPapers(detailPapers, selectedIds, papers),
    [detailPapers, selectedIds, papers]
  );

  useEffect(() => {
    if (isSelectionMode) {
      setQuickMenuTarget(null);
    } else {
      setBatchMenuState({ open: false, anchorRect: null });
    }
  }, [isSelectionMode]);

  useBackLayer({
    id: 'notebooks-color-palette',
    tier: 'overlay',
    priority: 85,
    active: colorPaletteOpen,
    onBack: () => setColorPaletteOpen(false),
  });

  useBackLayer({
    id: 'notebooks-create-edit-modal',
    tier: 'overlay',
    priority: 65,
    active: modalOpen,
    onBack: () => setModalOpen(false),
  });

  useBackLayer({
    id: 'notebooks-options-menu',
    tier: 'overlay',
    priority: 60,
    active: Boolean(notebookMenuTarget),
    onBack: () => setNotebookMenuTarget(null),
  });

  useBackLayer({
    id: 'notebooks-batch-menu',
    tier: 'overlay',
    priority: 60,
    active: batchMenuState.open,
    onBack: () => setBatchMenuState({ open: false, anchorRect: null }),
  });

  useBackLayer({
    id: 'notebooks-quick-menu',
    tier: 'overlay',
    priority: 60,
    active: Boolean(quickMenuTarget),
    onBack: () => setQuickMenuTarget(null),
  });

  useBackLayer({
    id: 'notebooks-selection-mode',
    tier: 'overlay',
    priority: 40,
    active: isSelectionMode,
    onBack: clearSelection,
  });

  useBackLayer({
    id: 'notebooks-world-subsection',
    tier: 'subview',
    priority: 20,
    active: Boolean(
      activeNotebook &&
        getNotebookType(activeNotebook) === 'writer' &&
        activeCapsule === 'world' &&
        worldSubSection !== 'hub'
    ),
    onBack: () => setWorldSubSection('hub'),
  });

  useBackLayer({
    id: 'notebooks-detail-view',
    tier: 'subview',
    priority: 10,
    active: Boolean(activeNotebook),
    onBack: () => {
      clearSelection();
      setActiveNotebookId(null);
      setSelectedSection('all');
      setSelectedTag('all');
      setActiveCapsule('papers');
      setWorldSubSection('hub');
    },
  });

  const availableTags = useMemo(() => {
    if (!activeNotebook) return [];
    const set = new Set<string>(['#محاضرة', '#ملخص', '#مهم']);
    papers
      .filter((p) => p.notebookId === activeNotebook.id)
      .forEach((p) => p.tags.forEach((tg) => set.add(tg)));
    return Array.from(set);
  }, [activeNotebook, papers]);

  const movePaperOrder = async (paperId: string, delta: -1 | 1) => {
    if (!activeNotebook) return;
    const allInNb = papers
      .filter((p) => p.notebookId === activeNotebook.id)
      .sort((a, b) => a.orderIndex - b.orderIndex || b.updatedAt - a.updatedAt);
    const idx = allInNb.findIndex((p) => p.id === paperId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= allInNb.length) return;

    const copy = [...allInNb];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    const reindexed = copy.map((p, i) => ({ ...p, orderIndex: i }));
    await onReorderPapers(reindexed);
  };

  const handleDropOnPaper = async (targetPaperId: string) => {
    if (!activeNotebook || !draggedPaperId || draggedPaperId === targetPaperId) {
      setDraggedPaperId(null);
      return;
    }
    const allInNb = papers
      .filter((p) => p.notebookId === activeNotebook.id)
      .sort((a, b) => a.orderIndex - b.orderIndex || b.updatedAt - a.updatedAt);
    const fromIdx = allInNb.findIndex((p) => p.id === draggedPaperId);
    const toIdx = allInNb.findIndex((p) => p.id === targetPaperId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedPaperId(null);
      return;
    }
    const copy = [...allInNb];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    const reindexed = copy.map((p, i) => ({ ...p, orderIndex: i }));
    setDraggedPaperId(null);
    await onReorderPapers(reindexed);
  };

  const inlineColors = getInlineNotebookColors(accentInput);

  const notebookModal =
    modalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            data-testid="notebook-modal-backdrop"
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => {
              setColorPaletteOpen(false);
              setModalOpen(false);
            }}
          >
            <form
              data-testid="notebook-modal-form"
              onSubmit={handleSubmitModal}
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-form-type="other"
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
              style={{
                backgroundColor: 'var(--q-elevated)',
                color: 'var(--q-ink)',
                border: '1px solid var(--q-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[#3B82F6]" />
                  <h2 className="text-base font-semibold">
                    {editingNotebook ? t.notebooks.editNotebook : t.notebooks.newNotebook}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setColorPaletteOpen(false);
                    setModalOpen(false);
                  }}
                  aria-label={t.editor.close}
                  className="flex h-9 w-9 items-center justify-center rounded-lg"
                  style={{ color: 'var(--q-muted)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.notebooks.nameLabel}
                </label>
                <input
                  type="text"
                  required
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  data-testid="notebook-name-input"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={t.notebooks.namePlaceholder}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.notebooks.typeLabel}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(['student', 'writer'] as NotebookType[]).map((nbType) => {
                    const active = typeInput === nbType;
                    return (
                      <button
                        key={nbType}
                        type="button"
                        data-testid={`notebook-type-option-${nbType}`}
                        onClick={() => handleSelectNotebookType(nbType)}
                        className="rounded-xl p-3.5 text-start transition-colors"
                        style={{
                          backgroundColor: active ? 'rgba(37, 99, 235, 0.14)' : 'var(--q-bg)',
                          border: active
                            ? '1.5px solid #2563EB'
                            : '1px solid var(--q-border)',
                        }}
                      >
                        <div className="flex items-center gap-2 text-xs font-bold">
                          {nbType === 'writer' ? (
                            <Globe2 className="h-4 w-4 text-[#3B82F6] shrink-0" />
                          ) : (
                            <GraduationCap className="h-4 w-4 text-[#3B82F6] shrink-0" />
                          )}
                          <span>
                            {nbType === 'writer'
                              ? t.notebooks.typeWriterTitle
                              : t.notebooks.typeStudentTitle}
                          </span>
                        </div>
                        <p
                          className="mt-1.5 text-[11px] leading-snug"
                          style={{ color: 'var(--q-muted)' }}
                        >
                          {nbType === 'writer'
                            ? t.notebooks.typeWriterDesc
                            : t.notebooks.typeStudentDesc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {typeInput === 'writer' && (
                <div className="space-y-1.5 q-accordion-enter">
                  <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                    {t.notebooks.modeLabel}
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['author', 'study'] as NotebookMode[]).map((mode) => {
                      const active = modeInput === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setModeInput(mode)}
                          className="rounded-xl p-3 text-start transition-colors"
                          style={{
                            backgroundColor: active ? 'rgba(37, 99, 235, 0.12)' : 'var(--q-bg)',
                            border: active
                              ? '1px solid #2563EB'
                              : '1px solid var(--q-border)',
                          }}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            {mode === 'author' ? (
                              <Feather className="h-3.5 w-3.5 text-[#3B82F6]" />
                            ) : (
                              <GraduationCap className="h-3.5 w-3.5 text-[#3B82F6]" />
                            )}
                            <span>
                              {mode === 'author'
                                ? t.notebooks.authorMode
                                : t.notebooks.studyMode}
                            </span>
                          </div>
                          <p
                            className="mt-1 text-[11px] leading-snug"
                            style={{ color: 'var(--q-muted)' }}
                          >
                            {mode === 'author'
                              ? t.notebooks.authorDesc
                              : t.notebooks.studyDesc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.notebooks.accentLabel}
                </span>
                <div className="flex items-center gap-3">
                  {inlineColors.map((colorObj) => {
                    const isSelected = accentInput === colorObj.id;
                    return (
                      <button
                        key={colorObj.id}
                        type="button"
                        data-testid={`notebook-inline-color-${colorObj.id}`}
                        onClick={() => setAccentInput(colorObj.id)}
                        aria-label={t.accents[colorObj.id] || colorObj.id}
                        className="flex h-10 w-10 items-center justify-center rounded-full transition-transform active:scale-95"
                        style={{
                          backgroundColor: colorObj.bar,
                          outline: isSelected
                            ? '2px solid #FFFFFF'
                            : '2px solid transparent',
                          outlineOffset: '2px',
                        }}
                      >
                        {isSelected && <Check className="h-4 w-4 text-white drop-shadow" />}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    data-testid="notebook-colors-more-btn"
                    onClick={() => setColorPaletteOpen(true)}
                    aria-label={t.notebooks.moreColors}
                    title={t.notebooks.moreColors}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 border border-white/15 transition-colors hover:bg-white/10 active:scale-95"
                    style={{ color: 'var(--q-ink)' }}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {typeInput === 'writer' && modeInput === 'author' && (
                <div className="space-y-1.5 q-accordion-enter">
                  <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                    {t.notebooks.wordGoalLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    {...NUMERIC_ANTI_AUTOFILL_PROPS}
                    value={wordGoalInput}
                    onChange={(e) => setWordGoalInput(e.target.value)}
                    placeholder="10000"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none tabular-nums"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                      color: 'var(--q-ink)',
                    }}
                  />
                </div>
              )}

              {typeInput === 'writer' && (
                <div data-testid="notebook-subsections-field" className="space-y-1.5 q-accordion-enter">
                  <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                    {t.notebooks.subSectionsLabel}
                  </label>
                  <input
                    type="text"
                    {...ANTI_AUTOFILL_INPUT_PROPS}
                    data-testid="notebook-subsections-input"
                    value={subSectionsInput}
                    onChange={(e) => setSubSectionsInput(e.target.value)}
                    placeholder={t.notebooks.subSectionsPlaceholder}
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                      color: 'var(--q-ink)',
                    }}
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setColorPaletteOpen(false);
                    setModalOpen(false);
                  }}
                  className="min-h-[42px] rounded-xl px-4 text-sm font-medium"
                  style={{ color: 'var(--q-muted)' }}
                >
                  {t.editor.cancel}
                </button>
                <button
                  type="submit"
                  data-testid="notebook-modal-save-btn"
                  className="min-h-[42px] rounded-xl px-5 text-sm font-medium text-white"
                  style={{ backgroundColor: '#2563EB' }}
                >
                  {t.editor.save}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )
      : null;

  const colorPaletteModal =
    colorPaletteOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            data-testid="notebook-colors-palette-backdrop"
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => setColorPaletteOpen(false)}
          >
            <div
              data-testid="notebook-colors-palette-modal"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs sm:max-w-sm rounded-2xl shadow-2xl overflow-hidden q-sheet-enter"
              style={{
                backgroundColor: 'var(--q-elevated)',
                color: 'var(--q-ink)',
                border: '1px solid var(--q-border)',
              }}
            >
              <div
                className="flex items-center justify-between px-4 py-3"
                style={{ borderBottom: '1px solid var(--q-hairline)' }}
              >
                <h3 className="text-sm font-bold">{t.notebooks.chooseColorTitle}</h3>
                <button
                  type="button"
                  data-testid="notebook-colors-palette-close"
                  onClick={() => setColorPaletteOpen(false)}
                  aria-label={t.editor.close}
                  className="flex h-8 w-8 items-center justify-center rounded-lg"
                  style={{ color: 'var(--q-muted)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-5 gap-3.5 p-4 place-items-center">
                {NOTEBOOK_COLORS.map((colorObj) => {
                  const isSelected = accentInput === colorObj.id;
                  return (
                    <button
                      key={colorObj.id}
                      type="button"
                      data-testid={`notebook-palette-color-${colorObj.id}`}
                      onClick={() => {
                        setAccentInput(colorObj.id);
                        setColorPaletteOpen(false);
                      }}
                      aria-label={t.accents[colorObj.id] || colorObj.id}
                      title={t.accents[colorObj.id] || colorObj.id}
                      className="flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95"
                      style={{
                        backgroundColor: colorObj.bar,
                        outline: isSelected
                          ? '2px solid #FFFFFF'
                          : '2px solid transparent',
                        outlineOffset: '2px',
                      }}
                    >
                      {isSelected && <Check className="h-4 w-4 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  const notebookOptionsMenu =
    notebookMenuTarget && typeof document !== 'undefined'
      ? createPortal(
          <>
            <div
              className="fixed inset-0 z-[95]"
              onClick={() => setNotebookMenuTarget(null)}
            />
            <div
              data-testid="notebook-options-dropdown"
              role="menu"
              className="fixed z-[100] w-56 rounded-2xl p-1.5 shadow-2xl space-y-1 text-xs font-medium q-sheet-enter"
              style={{
                top: Math.min(
                  notebookMenuTarget.anchorRect.bottom + 6,
                  window.innerHeight - 170
                ),
                insetInlineEnd: Math.max(
                  12,
                  lang === 'ar'
                    ? notebookMenuTarget.anchorRect.left
                    : window.innerWidth - notebookMenuTarget.anchorRect.right
                ),
                backgroundColor: 'var(--q-elevated)',
                color: 'var(--q-ink)',
                border: '1px solid var(--q-border)',
              }}
            >
              <button
                type="button"
                data-testid="notebook-menu-toggle-type"
                onClick={async () => {
                  const nb = notebookMenuTarget.notebook;
                  setNotebookMenuTarget(null);
                  await handleToggleNotebookType(nb);
                }}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-start transition-colors hover:bg-white/5"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#3B82F6] shrink-0" />
                <span>
                  {getNotebookType(notebookMenuTarget.notebook) === 'writer'
                    ? t.notebooks.switchToStudent
                    : t.notebooks.switchToWriter}
                </span>
              </button>

              {notebookMenuTarget.notebook.id !== 'free' && (
                <>
                  <button
                    type="button"
                    data-testid="notebook-menu-edit"
                    onClick={() => {
                      const nb = notebookMenuTarget.notebook;
                      setNotebookMenuTarget(null);
                      openEditModal(nb);
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-start transition-colors hover:bg-white/5"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-[#3B82F6] shrink-0" />
                    <span>{t.notebooks.editNotebook}</span>
                  </button>

                  <div className="my-1 h-px" style={{ backgroundColor: 'var(--q-hairline)' }} />

                  <button
                    type="button"
                    data-testid="notebook-menu-delete"
                    onClick={async () => {
                      const nb = notebookMenuTarget.notebook;
                      setNotebookMenuTarget(null);
                      clearSelection();
                      await onDeleteNotebook(nb.id);
                      if (activeNotebookId === nb.id) {
                        setActiveNotebookId(null);
                      }
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-rose-400 transition-colors hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{t.notebooks.deleteNotebook}</span>
                  </button>
                </>
              )}
            </div>
          </>,
          document.body
        )
      : null;

  // Detail View inside a Notebook
  if (activeNotebook) {
    const accent = resolveNotebookAccent(activeNotebook.accent);
    const stats = getNotebookStats(activeNotebook);
    const displayName =
      activeNotebook.id === 'free' ? t.freePapers : activeNotebook.name;
    const isWriterNotebook = getNotebookType(activeNotebook) === 'writer';
    const currentCapsule = isWriterNotebook ? activeCapsule : 'papers';
    const worldData = ensureWorldData(activeNotebook);

    let primaryButtonLabel = t.notebooks.addPaperHere;
    let primaryButtonTestId = 'notebook-primary-add-paper';
    let handlePrimaryAction = () =>
      onNewPaper(
        activeNotebook.id,
        selectedSection !== 'all' ? selectedSection : undefined
      );

    if (currentCapsule === 'world') {
      if (worldSubSection === 'characters') {
        primaryButtonLabel = t.notebooks.addCharacterBtn;
        primaryButtonTestId = 'notebook-primary-add-character';
        handlePrimaryAction = () => setCreateCharTrigger((n) => n + 1);
      } else if (worldSubSection === 'places') {
        primaryButtonLabel = t.notebooks.addPlaceBtn;
        primaryButtonTestId = 'notebook-primary-add-place';
        handlePrimaryAction = () => setCreatePlaceTrigger((n) => n + 1);
      } else if (worldSubSection === 'history') {
        primaryButtonLabel = t.notebooks.addEventBtn;
        primaryButtonTestId = 'notebook-primary-add-event';
        handlePrimaryAction = () => setCreateEventTrigger((n) => n + 1);
      }
    }

    return (
      <div>
        <header
          className="sticky top-0 lg:top-16 z-30 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 pb-3"
          style={{
            backgroundColor: 'var(--q-bg)',
            borderBottom: '1px solid var(--q-hairline)',
            paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
          }}
        >
          {isSelectionMode ? (
            <SelectionHeader
              lang={lang}
              selectedCount={selectedCount}
              allSelected={allSelected}
              onExitSelection={clearSelection}
              onToggleSelectAll={toggleSelectAll}
              onOpenBatchMenu={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setBatchMenuState({
                  open: true,
                  anchorRect: {
                    top: r.top,
                    bottom: r.bottom,
                    left: r.left,
                    right: r.right,
                  },
                });
              }}
            />
          ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              clearSelection();
              setActiveNotebookId(null);
              setSelectedSection('all');
              setSelectedTag('all');
              setActiveCapsule('papers');
              setWorldSubSection('hub');
            }}
            className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium transition-opacity hover:opacity-80"
            style={{ color: '#3B82F6' }}
          >
            {lang === 'ar' ? (
              <ArrowRight className="h-4 w-4" />
            ) : (
              <ArrowLeft className="h-4 w-4" />
            )}
            <span>{t.notebooks.backToNotebooks}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="notebook-detail-menu-btn"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setNotebookMenuTarget({
                  notebook: activeNotebook,
                  anchorRect: {
                    top: r.top,
                    bottom: r.bottom,
                    left: r.left,
                    right: r.right,
                  },
                });
              }}
              aria-label={`${t.notebooks.optionsMenu}: ${displayName}`}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--q-card)',
                border: '1px solid var(--q-border)',
                color: 'var(--q-ink)',
              }}
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            <button
              type="button"
              data-testid={primaryButtonTestId}
              onClick={handlePrimaryAction}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-medium text-white"
              style={{ backgroundColor: '#2563EB' }}
            >
              <Plus className="h-4 w-4" />
              <span>{primaryButtonLabel}</span>
            </button>
          </div>
          </div>
          )}
        </header>

        <PullToRefresh onRefresh={onSyncRefresh} lang={lang}>
          <div className="space-y-6 pt-4">

        {/* Notebook Header Card */}
        <div
          className="origami-card rounded-2xl p-5 sm:p-6 space-y-4"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <span className="origami-corner" aria-hidden="true" />
          <div className="h-1 w-14 rounded-full" style={{ backgroundColor: accent.bar }} />
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div
                className="flex items-center gap-2 text-xs font-medium"
                style={{ color: 'var(--q-muted)' }}
              >
                {isWriterNotebook ? (
                  <Globe2 className="h-3.5 w-3.5" style={{ color: accent.bar }} />
                ) : activeNotebook.mode === 'author' ? (
                  <Feather className="h-3.5 w-3.5" style={{ color: accent.bar }} />
                ) : (
                  <GraduationCap className="h-3.5 w-3.5" style={{ color: accent.bar }} />
                )}
                <span>
                  {isWriterNotebook
                    ? t.notebooks.typeWriterTitle
                    : t.notebooks.typeStudentTitle}
                </span>
              </div>
              <h1 className="mt-1 text-2xl font-bold" style={{ color: 'var(--q-ink)' }}>
                {displayName}
              </h1>
            </div>

            <div className="text-xs sm:text-sm tabular-nums" style={{ color: 'var(--q-muted)' }}>
              {stats.paperCount} {t.notebooks.papersCount} · {stats.totalWords}{' '}
              {t.wordUnit}
              {activeNotebook.wordGoal ? ` / ${activeNotebook.wordGoal}` : ''}
            </div>
          </div>

          {stats.progressRatio !== null && (
            <div className="space-y-1.5">
              <div
                className="h-2 w-full rounded-full overflow-hidden"
                style={{ backgroundColor: 'var(--q-bg)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.round(stats.progressRatio * 100)}%`,
                    backgroundColor: accent.bar,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* 2-Capsule Segmented Bar for Writer Notebooks (Right: Papers | Left: World Details in RTL) */}
        {isWriterNotebook && (
          <div
            data-testid="writer-notebook-capsule-bar"
            className="grid grid-cols-2 gap-1.5 rounded-full p-1.5"
            style={{
              backgroundColor: 'var(--q-card)',
              border: '1px solid var(--q-border)',
            }}
          >
            <button
              type="button"
              data-testid="writer-capsule-papers"
              onClick={() => {
                setActiveCapsule('papers');
                setWorldSubSection('hub');
              }}
              className="flex min-h-[42px] items-center justify-center gap-2 rounded-full px-4 text-xs sm:text-sm font-semibold transition-colors"
              style={{
                backgroundColor: currentCapsule === 'papers' ? '#2563EB' : 'transparent',
                color: currentCapsule === 'papers' ? '#FFFFFF' : 'var(--q-muted)',
              }}
            >
              <BookOpen className="h-4 w-4 shrink-0" />
              <span>{t.notebooks.papersCapsule}</span>
            </button>
            <button
              type="button"
              data-testid="writer-capsule-world"
              onClick={() => {
                clearSelection();
                setActiveCapsule('world');
                setWorldSubSection('hub');
              }}
              className="flex min-h-[42px] items-center justify-center gap-2 rounded-full px-4 text-xs sm:text-sm font-semibold transition-colors"
              style={{
                backgroundColor: currentCapsule === 'world' ? '#2563EB' : 'transparent',
                color: currentCapsule === 'world' ? '#FFFFFF' : 'var(--q-muted)',
              }}
            >
              <Globe2 className="h-4 w-4 shrink-0" />
              <span>{t.notebooks.worldCapsule}</span>
            </button>
          </div>
        )}

        {currentCapsule === 'world' ? (
          worldSubSection === 'hub' ? (
            <WorldDetailsHub
              worldData={worldData}
              lang={lang}
              onOpenSection={(sec) => setWorldSubSection(sec)}
            />
          ) : worldSubSection === 'characters' ? (
            <WorldCharactersView
              worldData={worldData}
              lang={lang}
              createTrigger={createCharTrigger}
              onUpdateWorldData={handleUpdateActiveWorldData}
              onBackToHub={() => setWorldSubSection('hub')}
            />
          ) : worldSubSection === 'places' ? (
            <WorldPlacesView
              worldData={worldData}
              lang={lang}
              createTrigger={createPlaceTrigger}
              onUpdateWorldData={handleUpdateActiveWorldData}
              onBackToHub={() => setWorldSubSection('hub')}
            />
          ) : (
            <WorldHistoryCalendarView
              worldData={worldData}
              lang={lang}
              createTrigger={createEventTrigger}
              onUpdateWorldData={handleUpdateActiveWorldData}
              onBackToHub={() => setWorldSubSection('hub')}
            />
          )
        ) : (
          <>
        {/* Sub-sections filter */}
        {activeNotebook.subSections.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedSection('all')}
              className="min-h-[36px] rounded-full px-3.5 text-xs font-medium whitespace-nowrap"
              style={{
                backgroundColor: selectedSection === 'all' ? '#2563EB' : 'var(--q-card)',
                color: selectedSection === 'all' ? '#FFFFFF' : 'var(--q-muted)',
                border: '1px solid var(--q-border)',
              }}
            >
              {t.notebooks.allSections}
            </button>
            {activeNotebook.subSections.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setSelectedSection(sec)}
                className="min-h-[36px] rounded-full px-3.5 text-xs font-medium whitespace-nowrap"
                style={{
                  backgroundColor: selectedSection === sec ? '#2563EB' : 'var(--q-card)',
                  color: selectedSection === sec ? '#FFFFFF' : 'var(--q-ink)',
                  border: '1px solid var(--q-border)',
                }}
              >
                {sec}
              </button>
            ))}
          </div>
        )}

        {/* Study Mode Tags Filter */}
        {activeNotebook.mode === 'study' && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedTag('all')}
              className="min-h-[34px] rounded-full px-3 text-xs font-medium whitespace-nowrap"
              style={{
                backgroundColor: selectedTag === 'all' ? '#2563EB' : 'var(--q-card)',
                color: selectedTag === 'all' ? '#FFFFFF' : 'var(--q-muted)',
                border: '1px solid var(--q-border)',
              }}
            >
              {t.notebooks.allTags}
            </button>
            {availableTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className="min-h-[34px] rounded-full px-3 text-xs font-medium whitespace-nowrap"
                style={{
                  backgroundColor: selectedTag === tag ? '#2563EB' : 'var(--q-card)',
                  color: selectedTag === tag ? '#FFFFFF' : 'var(--q-ink)',
                  border: '1px solid var(--q-border)',
                }}
              >
                {tag}
              </button>
            ))}
          </div>
        )}

        {/* Papers inside this Notebook */}
        {detailPapers.length === 0 ? (
          <div
            className="rounded-2xl p-8 text-center text-sm"
            style={{
              backgroundColor: 'var(--q-card)',
              border: '1px solid var(--q-border)',
              color: 'var(--q-muted)',
            }}
          >
            {t.emptyPapersBody}
          </div>
        ) : (
          <div className="space-y-2.5">
            {detailPapers.map((p, index) => {
              const { displayTitle } = getSmartPaperTitle(
                p.title,
                p.plainText,
                t.autoEmptyPaper
              );
              const isSelected = selectedIds.has(p.id);
              return (
                <div
                  key={p.id}
                  data-testid={`notebook-paper-card-${p.id}`}
                  data-selected={isSelected ? 'true' : 'false'}
                  draggable={!isSelectionMode && activeNotebook.mode === 'author'}
                  onDragStart={() => setDraggedPaperId(p.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnPaper(p.id)}
                  {...getLongPressCardProps(p.id)}
                  className="relative flex items-center justify-between gap-2 rounded-2xl px-4 py-3.5 pe-12 transition-colors select-none"
                  style={{
                    backgroundColor: isSelected ? 'rgba(37, 99, 235, 0.10)' : 'var(--q-card)',
                    border: isSelected
                      ? '1.5px solid rgba(37, 99, 235, 0.75)'
                      : '1px solid var(--q-border)',
                  }}
                >
                  <button
                    type="button"
                    aria-pressed={isSelectionMode ? isSelected : undefined}
                    onClick={() => handleCardActivate(p.id, onOpenPaper)}
                    className="flex-1 text-start min-w-0"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {activeNotebook.mode === 'author' && (
                        <span
                          className="text-xs font-mono tabular-nums shrink-0"
                          style={{ color: 'var(--q-muted)' }}
                        >
                          {String(index + 1).padStart(2, '0')}.
                        </span>
                      )}
                      <span
                        className="text-sm sm:text-base font-medium truncate"
                        style={{ color: 'var(--q-ink)' }}
                      >
                        {displayTitle}
                      </span>
                      {p.pinned && (
                        <Pin
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: '#3B82F6' }}
                          aria-label={t.pinned}
                        />
                      )}
                      {(p.readOnlyLock || p.pinHash || p.pinCode) && (
                        <Lock
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: p.pinHash || p.pinCode ? '#3B82F6' : 'var(--q-muted)' }}
                          aria-label={p.pinHash || p.pinCode ? t.locked : t.readOnly}
                        />
                      )}
                    </div>
                    <div
                      className="mt-1 flex flex-wrap items-center gap-2 text-xs tabular-nums"
                      style={{ color: 'var(--q-muted)' }}
                    >
                      <span>
                        {p.wordCount} {t.wordUnit}
                      </span>
                      {p.subSection && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{p.subSection}</span>
                        </>
                      )}
                      {p.tags.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{p.tags.join(' ')}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(p.updatedAt, lang)}</span>
                    </div>
                  </button>

                  {!isSelectionMode && activeNotebook.mode === 'author' && detailPapers.length > 1 && (
                    <div className="flex items-center gap-1 shrink-0" data-ignore-longpress="true">
                      <button
                        type="button"
                        onClick={() => movePaperOrder(p.id, -1)}
                        disabled={index === 0}
                        aria-label={t.notebooks.moveUp}
                        className="flex h-9 w-9 items-center justify-center rounded-lg disabled:opacity-30"
                        style={{ color: 'var(--q-muted)' }}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePaperOrder(p.id, 1)}
                        disabled={index === detailPapers.length - 1}
                        aria-label={t.notebooks.moveDown}
                        className="flex h-9 w-9 items-center justify-center rounded-lg disabled:opacity-30"
                        style={{ color: 'var(--q-muted)' }}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {isSelectionMode ? (
                    <span
                      data-testid={`notebook-paper-select-badge-${p.id}`}
                      aria-hidden="true"
                      className="pointer-events-none absolute top-3.5 end-3 z-10 flex h-6 w-6 items-center justify-center rounded-full transition-all"
                      style={{
                        backgroundColor: isSelected ? '#2563EB' : 'transparent',
                        border: isSelected ? '1.5px solid #2563EB' : '1.5px solid var(--q-border)',
                        color: '#FFFFFF',
                      }}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5 stroke-[2.75]" />}
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-ignore-longpress="true"
                      data-testid={`notebook-paper-actions-${p.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        const r = e.currentTarget.getBoundingClientRect();
                        setQuickMenuTarget({
                          paper: p,
                          anchorRect: {
                            top: r.top,
                            bottom: r.bottom,
                            left: r.left,
                            right: r.right,
                          },
                        });
                      }}
                      aria-label={`${t.quickActions.openMenu}: ${displayTitle}`}
                      className="absolute top-2.5 end-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-xl transition-colors hover:bg-white/5"
                      style={{ color: 'var(--q-muted)' }}
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
          </div>
        </PullToRefresh>

        <PaperQuickActionsMenu
          paper={quickMenuTarget?.paper || null}
          anchorRect={quickMenuTarget?.anchorRect || null}
          notebooks={notebooks}
          lang={lang}
          onClose={() => setQuickMenuTarget(null)}
          onTogglePin={onTogglePin}
          onMoveToNotebook={onMoveToNotebook}
          onDuplicate={onDuplicatePaper}
          onToggleLock={onToggleLock}
          onQuickExport={onQuickExport}
          onMoveToTrash={onTrashPaper}
        />

        <BatchActionsMenu
          open={batchMenuState.open}
          selectedPapers={selectedOrderedPapers}
          anchorRect={batchMenuState.anchorRect}
          notebooks={notebooks}
          lang={lang}
          onClose={() => setBatchMenuState({ open: false, anchorRect: null })}
          onBatchTogglePin={async (list, val) => {
            await onBatchTogglePin(list, val);
            clearSelection();
          }}
          onBatchMoveToNotebook={async (list, nbId) => {
            await onBatchMoveToNotebook(list, nbId);
            clearSelection();
          }}
          onBatchDuplicate={async (list) => {
            await onBatchDuplicate(list);
            clearSelection();
          }}
          onBatchToggleLock={async (list, val) => {
            await onBatchToggleLock(list, val);
            clearSelection();
          }}
          onBatchExport={(list) => {
            onBatchExport(list, displayName);
          }}
          onBatchMoveToTrash={async (list) => {
            await onBatchTrashPapers(list);
            clearSelection();
          }}
        />
        {notebookModal}
        {colorPaletteModal}
        {notebookOptionsMenu}
      </div>
    );
  }

  return (
    <div>
      {/* Strictly Pinned Sticky Top Header */}
      <header
        className="sticky top-0 lg:top-16 z-30 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 pb-3"
        style={{
          backgroundColor: 'var(--q-bg)',
          borderBottom: '1px solid var(--q-hairline)',
          paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
        }}
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: 'var(--q-ink)' }}>
              {t.notebooks.title}
            </h1>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--q-muted)' }}>
              {t.notebooks.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-medium text-white shrink-0"
            style={{ backgroundColor: '#2563EB' }}
          >
            <Plus className="h-4 w-4" />
            <span>{t.notebooks.newNotebook}</span>
          </button>
        </div>
      </header>

      <PullToRefresh onRefresh={onSyncRefresh} lang={lang}>
        <div className="space-y-6 pt-4">

      {/* Origami Cards Grid: 2 columns on mobile, 3 on tablets, 4 on wide desktops */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-5">
        {notebooks.map((nb) => {
          const accent = resolveNotebookAccent(nb.accent);
          const stats = getNotebookStats(nb);
          const displayName = nb.id === 'free' ? t.freePapers : nb.name;
          const nbType = getNotebookType(nb);

          return (
            <div
              key={nb.id}
              data-testid={`notebook-card-${nb.id}`}
              className="origami-card relative rounded-2xl transition-colors"
              style={{
                backgroundColor: 'var(--q-card)',
                border: '1px solid var(--q-border)',
                minHeight: '164px',
              }}
            >
              <span className="origami-corner" aria-hidden="true" />

              <button
                type="button"
                data-testid={`notebook-card-open-${nb.id}`}
                onClick={() => {
                  setActiveCapsule('papers');
                  setWorldSubSection('hub');
                  setActiveNotebookId(nb.id);
                }}
                className="q-press flex h-full w-full flex-col justify-between p-4 sm:p-5 text-start"
              >
                <div className="space-y-3 w-full pe-7">
                  {/* Muted refined color accent bar */}
                  <div
                    className="h-1 w-10 rounded-full"
                    style={{ backgroundColor: accent.bar }}
                  />

                  <div>
                    <h2
                      className="text-sm sm:text-base font-semibold leading-snug line-clamp-2"
                      style={{ color: 'var(--q-ink)' }}
                    >
                      {displayName}
                    </h2>
                    <div
                      className="mt-1.5 flex items-center gap-1.5 text-[11px] sm:text-xs"
                      style={{ color: 'var(--q-muted)' }}
                    >
                      {nbType === 'writer' ? (
                        <Globe2 className="h-3 w-3 shrink-0" style={{ color: accent.bar }} />
                      ) : (
                        <GraduationCap className="h-3 w-3 shrink-0" style={{ color: accent.bar }} />
                      )}
                      <span className="truncate">
                        {nbType === 'writer'
                          ? t.notebooks.typeWriterTitle
                          : t.notebooks.typeStudentTitle}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5 w-full">
                  <div
                    className="flex items-center justify-between text-[11px] sm:text-xs tabular-nums"
                    style={{ color: 'var(--q-muted)' }}
                  >
                    <span>
                      {stats.paperCount} {t.notebooks.papersCount}
                    </span>
                    <span>
                      {stats.totalWords} {t.wordUnit}
                    </span>
                  </div>

                  {/* Inner rounded progress bar matching MIVRA aesthetic */}
                  <div
                    className="h-1.5 w-full rounded-full overflow-hidden"
                    style={{ backgroundColor: 'var(--q-bg)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${
                          stats.progressRatio !== null
                            ? Math.max(8, Math.round(stats.progressRatio * 100))
                            : stats.paperCount > 0
                              ? 28
                              : 0
                        }%`,
                        backgroundColor: accent.bar,
                        opacity: stats.progressRatio !== null ? 1 : 0.45,
                      }}
                    />
                  </div>
                </div>
              </button>

              <button
                type="button"
                data-testid={`notebook-card-menu-${nb.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  const r = e.currentTarget.getBoundingClientRect();
                  setNotebookMenuTarget({
                    notebook: nb,
                    anchorRect: {
                      top: r.top,
                      bottom: r.bottom,
                      left: r.left,
                      right: r.right,
                    },
                  });
                }}
                aria-label={`${t.notebooks.optionsMenu}: ${displayName}`}
                className="absolute top-3 end-3 z-10 flex h-8 w-8 items-center justify-center rounded-xl transition-colors hover:bg-white/5"
                style={{ color: 'var(--q-muted)' }}
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
        </div>
      </PullToRefresh>

      {/* Create / Edit Notebook Modal */}
      {notebookModal}
      {colorPaletteModal}
      {notebookOptionsMenu}
    </div>
  );
};
