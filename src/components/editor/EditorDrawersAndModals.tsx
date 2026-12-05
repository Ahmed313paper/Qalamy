import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Clock,
  Download,
  FileText,
  History,
  Image as ImageIcon,
  Lock,
  Pin,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  Language,
  Notebook,
  Paper,
  PaperSize,
  PaperSnapshot,
  TaskItem,
  ThemeId,
} from '../../types/qalami';
import { TRANSLATIONS, formatRelativeTime } from '../../utils/i18n';
import {
  countChars,
  countParagraphs,
  estimateReadingTimeMinutes,
  extractHeadingsFromHtml,
  getSmartPaperTitle,
} from '../../utils/textUtils';
import {
  exportPaperAsMarkdown,
  exportPaperAsPlainText,
  generateQuoteCardPng,
  printPaperAsPdf,
} from '../../utils/exportUtils';
import { resolveNotebookAccent } from '../../utils/themes';
import {
  ANTI_AUTOFILL_INPUT_PROPS,
  NUMERIC_ANTI_AUTOFILL_PROPS,
} from '../../utils/autofillGuard';
import { MivraPixelBurst } from '../MivraPixelBurst';
import { hashPin, verifyPin } from '../../utils/security';

/* ========================================================================== */
/* 1. Document Stats & Details Sheet                                          */
/* ========================================================================== */
export const DocumentStatsSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  paper: Paper;
  notebook?: Notebook;
  notebooks?: Notebook[];
  onUpdatePaperMeta: (patch: Partial<Paper>) => void;
  lang: Language;
}> = ({ open, onClose, paper, notebook, notebooks = [], onUpdatePaperMeta, lang }) => {
  if (!open || typeof document === 'undefined') return null;
  const t = TRANSLATIONS[lang];

  const charsWith = countChars(paper.plainText, true);
  const charsWithout = countChars(paper.plainText, false);
  const paragraphs = countParagraphs(paper.contentHtml, paper.plainText);
  const readMins = estimateReadingTimeMinutes(paper.wordCount);

  const { displayTitle } = getSmartPaperTitle(
    paper.title,
    paper.plainText,
    t.autoEmptyPaper
  );

  const activeNotebook =
    notebooks.find((nb) => nb.id === paper.notebookId) || notebook;
  const activeAccent = resolveNotebookAccent(activeNotebook?.accent);

  const goalTarget = paper.wordGoal && paper.wordGoal > 0 ? paper.wordGoal : 0;
  const goalPct =
    goalTarget > 0 ? Math.min(100, Math.round((paper.wordCount / goalTarget) * 100)) : 0;

  const storageBytes = new Blob([paper.title, paper.contentHtml]).size;
  const storageKb = Math.max(0.1, storageBytes / 1024).toFixed(1);

  const locale = lang === 'ar' ? 'ar-u-nu-latn' : 'en-US';

  return createPortal(
    <div
      data-testid="paper-details-sheet"
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label={t.editor.statsTitle}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 overflow-y-auto q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          border: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full opacity-35 shrink-0 sm:hidden" style={{ backgroundColor: 'var(--q-muted)' }} />

        {/* Sheet Header Label + Close */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold" style={{ color: 'var(--q-muted)' }}>
            {t.editor.statsTitle}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.editor.close}
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ color: 'var(--q-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Header & Notebook Switcher (Title shown once cleanly) */}
        <div className="space-y-3">
          <h2 className="text-lg sm:text-xl font-bold leading-snug break-words">
            {displayTitle}
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {/* Instant Notebook Dropdown Badge */}
            <label
              className="inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--q-bg)',
                border: '1px solid var(--q-border)',
                color: 'var(--q-ink)',
              }}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: activeAccent.dot }}
                aria-hidden="true"
              />
              <select
                aria-label={t.editor.notebookLabel}
                value={paper.notebookId}
                onChange={(e) =>
                  onUpdatePaperMeta({
                    notebookId: e.target.value,
                    subSection: undefined,
                  })
                }
                className="bg-transparent outline-none cursor-pointer text-xs font-medium"
                style={{ color: 'var(--q-ink)' }}
              >
                {notebooks.map((nb) => (
                  <option
                    key={nb.id}
                    value={nb.id}
                    style={{ backgroundColor: 'var(--q-elevated)', color: 'var(--q-ink)' }}
                  >
                    {nb.id === 'free' ? t.freePapers : nb.name}
                  </option>
                ))}
              </select>
            </label>

            {/* Pin Status Badge */}
            <button
              type="button"
              onClick={() => onUpdatePaperMeta({ pinned: !paper.pinned })}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors"
              style={{
                backgroundColor: paper.pinned ? 'rgba(37, 99, 235, 0.14)' : 'var(--q-bg)',
                border: paper.pinned
                  ? '1px solid rgba(37, 99, 235, 0.4)'
                  : '1px solid var(--q-border)',
                color: paper.pinned ? '#3B82F6' : 'var(--q-muted)',
              }}
            >
              <Pin className="h-3 w-3" />
              <span>{paper.pinned ? t.editor.pinnedBadge : t.editor.menuPin}</span>
            </button>

            {/* Edit-Lock Status Badge */}
            <button
              type="button"
              onClick={() => onUpdatePaperMeta({ readOnlyLock: !paper.readOnlyLock })}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors"
              style={{
                backgroundColor: paper.readOnlyLock ? 'rgba(37, 99, 235, 0.14)' : 'var(--q-bg)',
                border: paper.readOnlyLock
                  ? '1px solid rgba(37, 99, 235, 0.4)'
                  : '1px solid var(--q-border)',
                color: paper.readOnlyLock ? '#3B82F6' : 'var(--q-muted)',
              }}
            >
              {paper.readOnlyLock ? (
                <Lock className="h-3 w-3" />
              ) : (
                <Unlock className="h-3 w-3" />
              )}
              <span>
                {paper.readOnlyLock ? t.editor.readOnlyBadge : t.editor.editableBadge}
              </span>
            </button>
          </div>

          {activeNotebook && activeNotebook.subSections.length > 0 && (
            <div className="flex items-center gap-2">
              <label className="text-[11px] shrink-0" style={{ color: 'var(--q-muted)' }}>
                {t.editor.subSectionLabel}:
              </label>
              <select
                value={paper.subSection || ''}
                onChange={(e) => onUpdatePaperMeta({ subSection: e.target.value || undefined })}
                className="flex-1 rounded-xl px-3 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                  color: 'var(--q-ink)',
                }}
              >
                <option value="">—</option>
                {activeNotebook.subSections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 2x2 Architectural Metrics Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <div
            className="rounded-xl p-3"
            style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
          >
            <span className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
              {t.editor.words}
            </span>
            <span className="mt-1 block text-lg font-bold tabular-nums">
              {paper.wordCount.toLocaleString(locale)}
            </span>
          </div>

          <div
            className="rounded-xl p-3"
            style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
          >
            <span className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
              {t.editor.characters}
            </span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-lg font-bold tabular-nums">
                {charsWith.toLocaleString(locale)}
              </span>
              {charsWith > 0 && (
                <span className="text-[10px] tabular-nums" style={{ color: 'var(--q-muted)' }}>
                  ({charsWithout.toLocaleString(locale)} {t.editor.charsNoSpaces})
                </span>
              )}
            </div>
          </div>

          <div
            className="rounded-xl p-3"
            style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
          >
            <span className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
              {t.editor.paragraphs}
            </span>
            <span className="mt-1 block text-lg font-bold tabular-nums">
              {paragraphs.toLocaleString(locale)}
            </span>
          </div>

          <div
            className="rounded-xl p-3"
            style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
          >
            <span className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
              {t.editor.readingTime}
            </span>
            <span className="mt-1 block text-lg font-bold tabular-nums">
              {readMins} {t.editor.minutes}
            </span>
          </div>
        </div>

        {/* Interactive Word Goal Card */}
        <div
          className="rounded-xl p-3.5 space-y-2.5"
          style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="paper-word-goal-input" className="text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
              {t.editor.wordGoal}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="paper-word-goal-input"
                type="number"
                min={0}
                {...NUMERIC_ANTI_AUTOFILL_PROPS}
                value={paper.wordGoal || ''}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onUpdatePaperMeta({ wordGoal: v > 0 ? v : undefined });
                }}
                placeholder="500"
                className="w-20 rounded-lg px-2.5 py-1 text-xs text-center font-semibold outline-none tabular-nums"
                style={{
                  backgroundColor: 'var(--q-elevated)',
                  border: '1px solid var(--q-border)',
                  color: 'var(--q-ink)',
                }}
              />
              {goalTarget > 0 && (
                <span className="text-xs font-semibold tabular-nums text-[#3B82F6]">
                  {goalPct}%
                </span>
              )}
            </div>
          </div>

          <div
            className="h-2 w-full rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--q-hairline)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${goalPct}%`,
                backgroundColor: '#2563EB',
              }}
            />
          </div>
        </div>

        {/* Compact Metadata Row */}
        <div
          className="grid grid-cols-3 gap-2 pt-3 text-[11px] tabular-nums"
          style={{ borderTop: '1px solid var(--q-hairline)' }}
        >
          <div>
            <span className="block text-[10px]" style={{ color: 'var(--q-muted)' }}>
              {t.editor.createdAt}
            </span>
            <span className="mt-0.5 block font-medium truncate">
              {new Date(paper.createdAt).toLocaleDateString(locale, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          </div>

          <div>
            <span className="block text-[10px]" style={{ color: 'var(--q-muted)' }}>
              {t.editor.updatedAt}
            </span>
            <span className="mt-0.5 block font-medium truncate">
              {formatRelativeTime(paper.updatedAt, lang)}
            </span>
          </div>

          <div>
            <span className="block text-[10px]" style={{ color: 'var(--q-muted)' }}>
              {t.editor.storageSize}
            </span>
            <span className="mt-0.5 block font-medium truncate">
              {storageKb} KB
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ========================================================================== */
/* 2. Auto-Outline Sidebar                                                    */
/* ========================================================================== */
export const AutoOutlineSidebar: React.FC<{
  open: boolean;
  onClose: () => void;
  html: string;
  onJumpToHeading: (index: number) => void;
  lang: Language;
}> = ({ open, onClose, html, onJumpToHeading, lang }) => {
  if (!open || typeof document === 'undefined') return null;
  const t = TRANSLATIONS[lang];
  const headings = extractHeadingsFromHtml(html);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex justify-end bg-black/45 backdrop-blur-xs q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-72 sm:w-80 h-full p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col space-y-4 shadow-2xl q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          borderInlineStart: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{t.editor.outlineTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.editor.close}
            className="flex h-9 w-9 items-center justify-center rounded-lg"
            style={{ color: 'var(--q-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5">
          {headings.length === 0 ? (
            <p className="text-xs leading-relaxed py-6" style={{ color: 'var(--q-muted)' }}>
              {t.editor.outlineEmpty}
            </p>
          ) : (
            headings.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  onJumpToHeading(h.index);
                  onClose();
                }}
                className="w-full text-start rounded-xl px-3 py-2 text-sm transition-colors hover:opacity-85"
                style={{
                  paddingInlineStart: `${h.level === 1 ? 12 : h.level === 2 ? 22 : 34}px`,
                  backgroundColor: 'var(--q-bg)',
                  fontWeight: h.level === 1 ? 600 : 400,
                }}
              >
                {h.text}
              </button>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ========================================================================== */
/* 3. Embedded Linked-Tasks Drawer                                            */
/* ========================================================================== */
export const PaperLinkedTasksDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  paperId: string;
  tasks: TaskItem[];
  onSaveTask: (task: TaskItem) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  lang: Language;
}> = ({ open, onClose, paperId, tasks, onSaveTask, onDeleteTask, lang }) => {
  const [title, setTitle] = useState('');
  const [burstId, setBurstId] = useState<string | null>(null);
  if (!open || typeof document === 'undefined') return null;
  const t = TRANSLATIONS[lang];
  const paperTasks = tasks.filter((tk) => tk.paperId === paperId);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = Date.now();
    await onSaveTask({
      id: `task-${now}`,
      title: title.trim(),
      completed: false,
      priority: 'normal',
      paperId,
      createdAt: now,
    });
    setTitle('');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto flex flex-col rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          border: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{t.editor.linkedTasksTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.editor.close}
            className="flex h-9 w-9 items-center justify-center rounded-lg"
            style={{ color: 'var(--q-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} autoComplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" className="flex items-center gap-2">
          <input
            type="text"
            {...ANTI_AUTOFILL_INPUT_PROPS}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.tasks.addTaskPlaceholder}
            className="flex-1 rounded-xl px-3.5 py-2 text-sm outline-none"
            style={{
              backgroundColor: 'var(--q-bg)',
              border: '1px solid var(--q-border)',
              color: 'var(--q-ink)',
            }}
          />
          <button
            type="submit"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white shrink-0"
            style={{ backgroundColor: '#2563EB' }}
            aria-label={t.tasks.addTaskBtn}
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>

        <div className="flex-1 overflow-y-auto space-y-2">
          {paperTasks.length === 0 ? (
            <p className="py-6 text-center text-xs" style={{ color: 'var(--q-muted)' }}>
              {t.tasks.emptyTasks}
            </p>
          ) : (
            paperTasks.map((tk) => (
              <div
                key={tk.id}
                className="flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                }}
              >
                <button
                  type="button"
                  onClick={async () => {
                    const next = !tk.completed;
                    if (next) {
                      setBurstId(tk.id);
                      setTimeout(() => setBurstId(null), 600);
                    }
                    await onSaveTask({
                      ...tk,
                      completed: next,
                      completedAt: next ? Date.now() : undefined,
                    });
                  }}
                  className="flex items-center gap-2.5 text-start flex-1 min-w-0"
                >
                  <span
                    className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                    style={{
                      backgroundColor: tk.completed ? '#2563EB' : 'transparent',
                      border: tk.completed ? '1.5px solid #2563EB' : '1.5px solid var(--q-muted)',
                    }}
                  >
                    {tk.completed && <Check className="h-3 w-3 text-white" />}
                    <MivraPixelBurst active={burstId === tk.id} />
                  </span>
                  <span
                    className={`text-sm truncate ${tk.completed ? 'line-through opacity-60' : ''}`}
                  >
                    {tk.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteTask(tk.id)}
                  aria-label={`Delete ${tk.title}`}
                  className="p-1.5 text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ========================================================================== */
/* 4. Version Snapshots Modal                                                 */
/* ========================================================================== */
export const SnapshotsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  snapshots: PaperSnapshot[];
  onCreateSnapshot: () => Promise<void>;
  onRestoreSnapshot: (snap: PaperSnapshot) => Promise<void>;
  lang: Language;
}> = ({ open, onClose, snapshots, onCreateSnapshot, onRestoreSnapshot, lang }) => {
  if (!open || typeof document === 'undefined') return null;
  const t = TRANSLATIONS[lang];

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88dvh] overflow-y-auto flex flex-col rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          border: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#3B82F6]" />
            <h2 className="text-base font-semibold">{t.editor.snapshotsTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.editor.close}
            className="flex h-9 w-9 items-center justify-center rounded-lg"
            style={{ color: 'var(--q-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onCreateSnapshot}
          className="w-full rounded-xl py-2.5 text-xs sm:text-sm font-medium text-white"
          style={{ backgroundColor: '#2563EB' }}
        >
          {t.editor.createSnapshot}
        </button>

        <div className="flex-1 overflow-y-auto space-y-2.5">
          {snapshots.length === 0 ? (
            <p className="py-6 text-center text-xs" style={{ color: 'var(--q-muted)' }}>
              {t.editor.noSnapshots}
            </p>
          ) : (
            snapshots.map((sn) => (
              <div
                key={sn.id}
                className="flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                }}
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium truncate">
                    {getSmartPaperTitle(sn.title, sn.plainText, t.autoEmptyPaper).displayTitle}
                  </p>
                  <p className="text-xs flex items-center gap-2 tabular-nums" style={{ color: 'var(--q-muted)' }}>
                    <Clock className="h-3 w-3" />
                    <span>{formatRelativeTime(sn.createdAt, lang)}</span>
                    <span>·</span>
                    <span>
                      {sn.wordCount} {t.wordUnit}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    await onRestoreSnapshot(sn);
                    onClose();
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-white shrink-0"
                  style={{ backgroundColor: '#2563EB' }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.editor.restoreSnapshot}</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ========================================================================== */
/* 5. Export & Quote Card PNG Studio                                          */
/* ========================================================================== */
export const ExportQuoteModal: React.FC<{
  open: boolean;
  onClose: () => void;
  paper: Paper;
  initialQuote: string;
  themeId: ThemeId;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  direction: 'auto' | 'rtl' | 'ltr';
  paperSize?: PaperSize;
  lang: Language;
}> = ({
  open,
  onClose,
  paper,
  initialQuote,
  themeId,
  fontFamily,
  fontSize,
  lineHeight,
  direction,
  paperSize,
  lang,
}) => {
  const [quoteText, setQuoteText] = useState(initialQuote);
  const [previewUrl, setPreviewUrl] = useState<string>('');

  useEffect(() => {
    if (open) {
      const seed = initialQuote.trim() || paper.plainText.slice(0, 220);
      setQuoteText(seed);
    }
  }, [open, initialQuote, paper.plainText]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void generateQuoteCardPng({
      quote: quoteText || 'قلمي — Qalami',
      paperTitle: paper.title,
      themeId,
      fontFamily,
      lang,
    }).then((url) => {
      if (active) setPreviewUrl(url);
    });
    return () => {
      active = false;
    };
  }, [open, quoteText, paper.title, themeId, fontFamily, lang]);

  if (!open || typeof document === 'undefined') return null;
  const t = TRANSLATIONS[lang];

  const handleDownloadQuote = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `qalami-quote-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88dvh] overflow-y-auto flex flex-col rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          border: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{t.editor.exportTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.editor.close}
            className="flex h-9 w-9 items-center justify-center rounded-lg"
            style={{ color: 'var(--q-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Export Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() =>
              printPaperAsPdf({
                title: paper.title,
                html: paper.contentHtml,
                fontFamily,
                fontSize,
                lineHeight,
                direction,
                paperSize: paperSize || paper.appearanceOverride?.paperSize,
                lang,
              })
            }
            className="flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium text-white"
            style={{ backgroundColor: '#2563EB' }}
          >
            <Printer className="h-4 w-4" />
            <span>{t.editor.exportPdf}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportPaperAsMarkdown(paper.title, paper.contentHtml, t.autoEmptyPaper)
            }
            className="flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--q-bg)',
              border: '1px solid var(--q-border)',
            }}
          >
            <Download className="h-4 w-4" />
            <span>.md</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportPaperAsPlainText(paper.title, paper.contentHtml, t.autoEmptyPaper)
            }
            className="flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--q-bg)',
              border: '1px solid var(--q-border)',
            }}
          >
            <FileText className="h-4 w-4" />
            <span>.txt</span>
          </button>
        </div>

        {/* Quote Card PNG Studio */}
        <div
          className="pt-3 space-y-3 overflow-y-auto"
          style={{ borderTop: '1px solid var(--q-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-[#3B82F6]" />
            <h3 className="text-sm font-semibold">{t.editor.quoteCardTitle}</h3>
          </div>
          <p className="text-xs" style={{ color: 'var(--q-muted)' }}>
            {t.editor.quoteCardHint}
          </p>

          <textarea
            rows={2}
            {...ANTI_AUTOFILL_INPUT_PROPS}
            value={quoteText}
            onChange={(e) => setQuoteText(e.target.value)}
            className="w-full rounded-xl p-3 text-xs outline-none resize-none"
            style={{
              backgroundColor: 'var(--q-bg)',
              border: '1px solid var(--q-border)',
              color: 'var(--q-ink)',
            }}
          />

          {previewUrl && (
            <img
              src={previewUrl}
              alt={t.editor.quoteCardTitle}
              className="w-44 h-44 mx-auto rounded-xl object-contain"
              style={{ border: '1px solid var(--q-border)' }}
            />
          )}

          <button
            type="button"
            onClick={handleDownloadQuote}
            className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-medium"
            style={{
              backgroundColor: 'rgba(37, 99, 235, 0.14)',
              color: '#3B82F6',
              border: '1px solid rgba(37, 99, 235, 0.28)',
            }}
          >
            <Download className="h-4 w-4" />
            <span>{t.editor.downloadQuotePng}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ========================================================================== */
/* 6. PIN Lock Modal                                                          */
/* ========================================================================== */
export const PinPromptModal: React.FC<{
  open: boolean;
  mode: 'unlock' | 'set';
  expectedPin?: string;
  expectedPinHash?: string;
  expectedPinSalt?: string;
  onSuccess: (payload: { pinHash: string; pinSalt: string }) => void;
  onCancel: () => void;
  lang: Language;
}> = ({
  open,
  mode,
  expectedPin,
  expectedPinHash,
  expectedPinSalt,
  onSuccess,
  onCancel,
  lang,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  if (!open || typeof document === 'undefined') return null;
  const t = TRANSLATIONS[lang];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pin.trim();
    if (mode === 'unlock') {
      const ok = await verifyPin(clean, {
        pinHash: expectedPinHash,
        pinSalt: expectedPinSalt,
        pinCode: expectedPin,
      });
      if (ok) {
        const hashed = await hashPin(clean);
        setPin('');
        setError(false);
        onSuccess(hashed);
      } else {
        setError(true);
      }
    } else if (clean.length >= 4) {
      const hashed = await hashPin(clean);
      setPin('');
      setError(false);
      onSuccess(hashed);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        autoComplete="off"
        data-lpignore="true"
        data-1p-ignore="true"
        data-bwignore="true"
        data-form-type="other"
        className="w-full max-w-xs max-h-[88dvh] overflow-y-auto rounded-2xl p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          border: '1px solid var(--q-border)',
        }}
      >
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#3B82F6]" />
          <h2 className="text-base font-semibold">
            {mode === 'unlock' ? t.editor.pinPromptTitle : t.editor.pinSetTitle}
          </h2>
        </div>

        <input
          type="password"
          {...NUMERIC_ANTI_AUTOFILL_PROPS}
          maxLength={8}
          autoFocus
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setError(false);
          }}
          placeholder={t.editor.pinEnter}
          className="w-full rounded-xl px-4 py-3 text-center text-lg tracking-[0.4em] outline-none tabular-nums"
          style={{
            backgroundColor: 'var(--q-bg)',
            border: '1px solid var(--q-border)',
            color: 'var(--q-ink)',
          }}
        />

        {error && <p className="text-xs text-rose-400">{t.editor.pinWrong}</p>}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setPin('');
              setError(false);
              onCancel();
            }}
            className="rounded-xl px-4 py-2 text-xs font-medium"
            style={{ color: 'var(--q-muted)' }}
          >
            {t.editor.cancel}
          </button>
          <button
            type="submit"
            className="rounded-xl px-4 py-2 text-xs font-medium text-white"
            style={{ backgroundColor: '#2563EB' }}
          >
            {mode === 'unlock' ? t.editor.unlockBtn : t.editor.savePinBtn}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};
