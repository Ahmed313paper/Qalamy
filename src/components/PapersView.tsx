import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpDown,
  AudioLines,
  Check,
  CheckSquare,
  Download,
  FileText,
  Lock,
  MoreVertical,
  Pin,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { Language, Notebook, Paper, TaskItem } from '../types/qalami';
import { TRANSLATIONS, formatRelativeTime } from '../utils/i18n';
import { resolveNotebookAccent } from '../utils/themes';
import { ANTI_AUTOFILL_INPUT_PROPS } from '../utils/autofillGuard';
import { findSmartMatches, getPaperExcerpt, getSmartPaperTitle } from '../utils/textUtils';
import { getOrderedSelectedPapers } from '../utils/batchExport';
import { usePWAInstall } from '../hooks/usePWA';
import { useLongPressSelection } from '../hooks/useLongPressSelection';
import { useVirtualKeyboardOpen } from '../hooks/useVisualViewport';
import { useBackLayer } from '../hooks/useAndroidBackGuard';
import { PullToRefresh } from './PullToRefresh';
import { PaperQuickActionsMenu, type AnchorRect } from './PaperQuickActionsMenu';
import { SelectionHeader } from './SelectionHeader';
import { BatchActionsMenu } from './BatchActionsMenu';
import { useSoundscape } from '../context/SoundscapeContext';
import { EqualizerBars } from './SoundscapeModal';

type SortOption = 'recent' | 'title' | 'words';

interface PapersViewProps {
  papers: Paper[];
  notebooks: Notebook[];
  tasks: TaskItem[];
  lang: Language;
  onOpenPaper: (paperId: string) => void;
  onNewPaper: (notebookId?: string) => void;
  onOpenDownloadCenter: () => void;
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

function renderHighlightedText(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const ranges = findSmartMatches(text, query, true);
  if (ranges.length === 0) return text;
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((r, idx) => {
    if (r.start > cursor) {
      nodes.push(text.slice(cursor, r.start));
    }
    nodes.push(
      <mark
        key={idx}
        className="rounded px-0.5 font-medium"
        style={{ backgroundColor: 'rgba(37, 99, 235, 0.25)', color: 'inherit' }}
      >
        {text.slice(r.start, r.end)}
      </mark>
    );
    cursor = r.end;
  });
  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }
  return nodes;
}

export const PapersView: React.FC<PapersViewProps> = ({
  papers,
  notebooks,
  tasks,
  lang,
  onOpenPaper,
  onNewPaper,
  onOpenDownloadCenter,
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
  const { isStandalone } = usePWAInstall();
  const { isPlaying, openMixer, getBadgeLabel } = useSoundscape();
  const isKeyboardOpen = useVirtualKeyboardOpen();
  const [selectedNotebookId, setSelectedNotebookId] = useState<string>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [isScrolling, setIsScrolling] = useState(false);
  const [quickMenuTarget, setQuickMenuTarget] = useState<{
    paper: Paper;
    anchorRect: AnchorRect;
  } | null>(null);
  const [batchMenuState, setBatchMenuState] = useState<{
    open: boolean;
    anchorRect: AnchorRect | null;
  }>({ open: false, anchorRect: null });
  const scrollIdleTimerRef = useRef<number | null>(null);
  const papersListRef = useRef<HTMLDivElement>(null);

  const handleScrollActivity = useCallback(() => {
    setIsScrolling(true);
    if (scrollIdleTimerRef.current) {
      window.clearTimeout(scrollIdleTimerRef.current);
    }
    scrollIdleTimerRef.current = window.setTimeout(() => {
      setIsScrolling(false);
    }, 400);
  }, []);

  useEffect(() => {
    window.addEventListener('scroll', handleScrollActivity, { passive: true, capture: true });
    return () => {
      window.removeEventListener('scroll', handleScrollActivity, { capture: true });
      if (scrollIdleTimerRef.current) {
        window.clearTimeout(scrollIdleTimerRef.current);
      }
    };
  }, [handleScrollActivity]);

  const notebookMap = useMemo(() => {
    const map = new Map<string, Notebook>();
    notebooks.forEach((nb) => map.set(nb.id, nb));
    return map;
  }, [notebooks]);

  const linkedTaskCountMap = useMemo(() => {
    const map = new Map<string, number>();
    tasks.forEach((tk) => {
      if (tk.paperId && !tk.completed) {
        map.set(tk.paperId, (map.get(tk.paperId) || 0) + 1);
      }
    });
    return map;
  }, [tasks]);

  const heroPaper = useMemo(() => {
    if (papers.length === 0) return null;
    return [...papers].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  }, [papers]);

  const filteredPapers = useMemo(() => {
    const q = searchQuery.trim();
    let list = papers.filter((p) => {
      if (selectedNotebookId !== 'all' && p.notebookId !== selectedNotebookId) {
        return false;
      }
      if (!q) return true;
      const titleHits = findSmartMatches(p.title, q, true);
      const bodyHits = findSmartMatches(p.plainText, q, true);
      return titleHits.length > 0 || bodyHits.length > 0;
    });

    list = [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortBy === 'title') {
        const ta = getSmartPaperTitle(a.title, a.plainText, t.autoEmptyPaper).displayTitle;
        const tb = getSmartPaperTitle(b.title, b.plainText, t.autoEmptyPaper).displayTitle;
        return ta.localeCompare(tb, lang === 'ar' ? 'ar' : 'en');
      }
      if (sortBy === 'words') {
        return b.wordCount - a.wordCount;
      }
      return b.updatedAt - a.updatedAt;
    });
    return list;
  }, [papers, selectedNotebookId, searchQuery, sortBy, lang, t.autoEmptyPaper]);

  const visiblePaperIds = useMemo(() => filteredPapers.map((p) => p.id), [filteredPapers]);
  const {
    selectedIds,
    selectedCount,
    isSelectionMode,
    allSelected,
    clearSelection,
    toggleSelectAll,
    getLongPressCardProps,
    handleCardActivate,
  } = useLongPressSelection(visiblePaperIds);

  const selectedOrderedPapers = useMemo(
    () => getOrderedSelectedPapers(filteredPapers, selectedIds, papers),
    [filteredPapers, selectedIds, papers]
  );

  useEffect(() => {
    if (isSelectionMode) {
      setQuickMenuTarget(null);
    } else {
      setBatchMenuState({ open: false, anchorRect: null });
    }
  }, [isSelectionMode]);

  useBackLayer({
    id: 'papers-batch-menu',
    tier: 'overlay',
    priority: 60,
    active: batchMenuState.open,
    onBack: () => setBatchMenuState({ open: false, anchorRect: null }),
  });

  useBackLayer({
    id: 'papers-quick-menu',
    tier: 'overlay',
    priority: 60,
    active: Boolean(quickMenuTarget),
    onBack: () => setQuickMenuTarget(null),
  });

  useBackLayer({
    id: 'papers-selection-mode',
    tier: 'overlay',
    priority: 40,
    active: isSelectionMode,
    onBack: clearSelection,
  });

  useBackLayer({
    id: 'papers-search-bar',
    tier: 'overlay',
    priority: 35,
    active: searchOpen,
    onBack: () => {
      setSearchOpen(false);
      setSearchQuery('');
    },
  });

  const getNotebookDisplayName = (nbId: string) => {
    if (nbId === 'free') return t.freePapers;
    return notebookMap.get(nbId)?.name || t.freePapers;
  };

  const cycleSort = () => {
    setSortBy((prev) => (prev === 'recent' ? 'title' : prev === 'title' ? 'words' : 'recent'));
  };

  const sortLabel =
    sortBy === 'recent' ? t.sortRecent : sortBy === 'title' ? t.sortTitle : t.sortWords;

  return (
    <div className="pb-28">
      {/* Strictly Pinned Sticky Top Header (Swaps cleanly into Contextual Selection Header) */}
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
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/qalami-icon.png"
              alt={t.appName}
              className="h-9 w-9 rounded-xl object-cover lg:hidden shrink-0"
            />
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: 'var(--q-ink)' }}>
                {t.tabs.papers}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isStandalone && (
              <button
                type="button"
                onClick={onOpenDownloadCenter}
                aria-label={t.downloadCenter.title}
                title={t.downloadCenter.title}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors"
                style={{
                  backgroundColor: 'rgba(37, 99, 235, 0.12)',
                  color: '#3B82F6',
                  border: '1px solid rgba(37, 99, 235, 0.28)',
                }}
              >
                <Download className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              data-testid="papers-soundscape-trigger"
              onClick={openMixer}
              aria-label={t.soundscapes.openMixer}
              title={t.soundscapes.openMixer}
              className={`flex items-center justify-center rounded-xl transition-all ${
                isPlaying
                  ? 'min-h-[44px] gap-2 px-3 bg-[#2563EB]/15 border border-[#2563EB]/40 text-[#3B82F6] max-w-[165px]'
                  : 'min-h-[44px] min-w-[44px]'
              }`}
              style={
                isPlaying
                  ? undefined
                  : {
                      backgroundColor: 'var(--q-card)',
                      color: 'var(--q-ink)',
                      border: '1px solid var(--q-border)',
                    }
              }
            >
              {isPlaying ? (
                <>
                  <EqualizerBars active className="shrink-0" />
                  <span className="text-xs font-medium truncate">
                    {getBadgeLabel(lang)}
                  </span>
                </>
              ) : (
                <AudioLines className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                if (searchOpen) setSearchQuery('');
              }}
              aria-label={t.searchPlaceholder}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors"
              style={{
                backgroundColor: searchOpen ? 'rgba(37, 99, 235, 0.14)' : 'var(--q-card)',
                color: searchOpen ? '#3B82F6' : 'var(--q-ink)',
                border: '1px solid var(--q-border)',
              }}
            >
              {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={cycleSort}
              className="flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap"
              style={{
                backgroundColor: 'var(--q-card)',
                color: 'var(--q-ink)',
                border: '1px solid var(--q-border)',
              }}
            >
              <ArrowUpDown className="h-3.5 w-3.5" style={{ color: 'var(--q-muted)' }} />
              <span>{sortLabel}</span>
            </button>
          </div>
        </div>
        )}
      </header>

      <PullToRefresh onRefresh={onSyncRefresh} lang={lang}>
        <div
          ref={papersListRef}
          onScroll={handleScrollActivity}
          className="space-y-6 pt-4"
        >

      {/* Expandable Global Search Bar */}
      {searchOpen && (
        <div
          className="flex items-center gap-3 rounded-2xl px-4 py-2.5"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid rgba(37, 99, 235, 0.4)',
          }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: '#3B82F6' }} />
          <input
            type="search"
            autoFocus
            {...ANTI_AUTOFILL_INPUT_PROPS}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="w-full bg-transparent text-sm outline-none"
            style={{ color: 'var(--q-ink)' }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t.editor.close}
              className="p-1"
              style={{ color: 'var(--q-muted)' }}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Hero "Continue Writing" Card */}
      {heroPaper && !searchQuery.trim() && (
        <button
          type="button"
          {...getLongPressCardProps(heroPaper.id)}
          disabled={isSelectionMode}
          onClick={() => handleCardActivate(heroPaper.id, onOpenPaper)}
          className={`origami-card q-press w-full text-start rounded-2xl p-5 sm:p-6 select-none transition-all ${
            isSelectionMode ? 'opacity-45 pointer-events-none' : ''
          }`}
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <span className="origami-corner" aria-hidden="true" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium" style={{ color: '#3B82F6' }}>
                <span>{t.continueWriting}</span>
                <span aria-hidden="true">·</span>
                <span style={{ color: 'var(--q-muted)' }}>
                  {getNotebookDisplayName(heroPaper.notebookId)}
                </span>
              </div>
              <h2
                className="text-lg sm:text-xl font-semibold truncate"
                style={{ color: 'var(--q-ink)' }}
              >
                {getSmartPaperTitle(heroPaper.title, heroPaper.plainText, t.autoEmptyPaper).displayTitle}
              </h2>
              {getPaperExcerpt(heroPaper.plainText, heroPaper.title) && (
                <p
                  className="text-sm line-clamp-2 leading-relaxed"
                  style={{ color: 'var(--q-muted)' }}
                >
                  {getPaperExcerpt(heroPaper.plainText, heroPaper.title)}
                </p>
              )}
            </div>

            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pt-2 sm:pt-0">
              <span
                className="text-xs tabular-nums"
                style={{ color: 'var(--q-muted)' }}
              >
                {heroPaper.wordCount} {t.wordUnit} · {formatRelativeTime(heroPaper.updatedAt, lang)}
              </span>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white"
                style={{ backgroundColor: '#2563EB' }}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{t.editor.dockEdit}</span>
              </span>
            </div>
          </div>
        </button>
      )}

      {/* Horizontal Notebook Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={selectedNotebookId === 'all'}
          onClick={() => setSelectedNotebookId('all')}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          style={{
            backgroundColor: selectedNotebookId === 'all' ? '#2563EB' : 'var(--q-card)',
            color: selectedNotebookId === 'all' ? '#FFFFFF' : 'var(--q-muted)',
            border: selectedNotebookId === 'all' ? '1px solid #2563EB' : '1px solid var(--q-border)',
          }}
        >
          <span>{t.allNotebooks}</span>
        </button>

        {notebooks.map((nb) => {
          const isSelected = selectedNotebookId === nb.id;
          const accent = resolveNotebookAccent(nb.accent);
          const label = nb.id === 'free' ? t.freePapers : nb.name;
          return (
            <button
              key={nb.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedNotebookId(nb.id)}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              style={{
                backgroundColor: isSelected ? '#2563EB' : 'var(--q-card)',
                color: isSelected ? '#FFFFFF' : 'var(--q-ink)',
                border: isSelected ? '1px solid #2563EB' : '1px solid var(--q-border)',
              }}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: isSelected ? '#FFFFFF' : accent.dot }}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Papers List / Grid */}
      {filteredPapers.length === 0 ? (
        <div
          className="rounded-2xl p-10 text-center space-y-2"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <p className="text-base font-semibold" style={{ color: 'var(--q-ink)' }}>
            {searchQuery.trim() ? t.searchNoResults : t.emptyPapersTitle}
          </p>
          <p className="text-sm" style={{ color: 'var(--q-muted)' }}>
            {t.emptyPapersBody}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-28">
          {filteredPapers.map((paper) => {
            const { displayTitle } = getSmartPaperTitle(
              paper.title,
              paper.plainText,
              t.autoEmptyPaper
            );
            const excerpt = getPaperExcerpt(paper.plainText, paper.title);
            const linkedCount = linkedTaskCountMap.get(paper.id) || 0;
            const nbName = getNotebookDisplayName(paper.notebookId);
            const accent = resolveNotebookAccent(notebookMap.get(paper.notebookId)?.accent);
            const isPinLocked = Boolean(paper.pinHash || paper.pinCode);
            const isSelected = selectedIds.has(paper.id);

            return (
              <div
                key={paper.id}
                data-testid={`paper-card-${paper.id}`}
                data-selected={isSelected ? 'true' : 'false'}
                {...getLongPressCardProps(paper.id)}
                className="group relative rounded-2xl transition-colors select-none"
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
                  onClick={() => handleCardActivate(paper.id, onOpenPaper)}
                  className="q-press w-full h-full flex flex-col justify-between text-start rounded-2xl p-4 sm:p-5"
                >
                  <div className="space-y-2 w-full">
                    <div className="flex items-center gap-1.5 min-w-0 pe-9">
                      <h3
                        className="text-base font-semibold leading-snug truncate"
                        style={{ color: 'var(--q-ink)' }}
                      >
                        {searchQuery.trim()
                          ? renderHighlightedText(displayTitle, searchQuery)
                          : displayTitle}
                      </h3>
                      {paper.pinned && (
                        <Pin
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: '#3B82F6' }}
                          aria-label={t.pinned}
                        />
                      )}
                      {paper.readOnlyLock && (
                        <Lock
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--q-muted)' }}
                          aria-label={t.readOnly}
                        />
                      )}
                      {isPinLocked && (
                        <Lock
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: '#3B82F6' }}
                          aria-label={t.locked}
                        />
                      )}
                    </div>

                    {isPinLocked ? (
                      <p className="text-xs" style={{ color: 'var(--q-muted)' }}>
                        {t.locked}
                      </p>
                    ) : excerpt ? (
                      <p
                        className="text-xs sm:text-sm leading-relaxed line-clamp-2"
                        style={{ color: 'var(--q-muted)' }}
                      >
                        {searchQuery.trim()
                          ? renderHighlightedText(excerpt, searchQuery)
                          : excerpt}
                      </p>
                    ) : null}
                  </div>

                  {/* Clean unboxed metadata with typographic separators */}
                  <div
                    className="mt-4 pt-3 flex items-center justify-between gap-2 text-[11px] sm:text-xs tabular-nums w-full"
                    style={{
                      borderTop: '1px solid var(--q-hairline)',
                      color: 'var(--q-muted)',
                    }}
                  >
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: accent.dot }}
                      />
                      <span className="truncate">{nbName}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {paper.wordCount} {t.wordUnit}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {linkedCount > 0 && (
                        <span className="inline-flex items-center gap-1" style={{ color: '#3B82F6' }}>
                          <CheckSquare className="h-3 w-3" />
                          <span>{linkedCount}</span>
                        </span>
                      )}
                      <span>{formatRelativeTime(paper.updatedAt, lang)}</span>
                    </div>
                  </div>
                </button>

                {isSelectionMode ? (
                  <span
                    data-testid={`paper-select-badge-${paper.id}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-3 end-3 z-10 flex h-6 w-6 items-center justify-center rounded-full transition-all"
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
                    data-testid={`paper-actions-${paper.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      setQuickMenuTarget({
                        paper,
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
          const archiveLabel =
            selectedNotebookId !== 'all' ? getNotebookDisplayName(selectedNotebookId) : undefined;
          onBatchExport(list, archiveLabel);
        }}
        onBatchMoveToTrash={async (list) => {
          await onBatchTrashPapers(list);
          clearSelection();
        }}
      />

      {/* Permanently Fixed Floating Action Button (Hidden cleanly in Multi-Select Mode or when Keyboard is Open) */}
      {!isSelectionMode &&
        !isKeyboardOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <button
            type="button"
            data-testid="qalami-fab-new-paper"
            onClick={() =>
              onNewPaper(selectedNotebookId !== 'all' ? selectedNotebookId : 'free')
            }
            aria-label={t.newPaper}
            className={`lg:hidden fixed z-30 ${
              lang === 'ar' ? 'left-5' : 'right-5'
            } inline-flex items-center justify-center rounded-full text-white shadow-lg transition-all duration-300 ease-out active:scale-[0.98] ${
              isScrolling ? 'w-12 h-12 px-0 gap-0' : 'h-12 px-5 gap-2'
            }`}
            style={{
              backgroundColor: '#2563EB',
              bottom: 'calc(4.75rem + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <Plus className="h-5 w-5 shrink-0" />
            <span
              className={`text-sm font-medium whitespace-nowrap transition-all duration-300 ease-out overflow-hidden ${
                isScrolling ? 'max-w-0 opacity-0' : 'max-w-[160px] opacity-100'
              }`}
            >
              {t.newPaper}
            </span>
          </button>,
          document.body
        )}
    </div>
  );
};
