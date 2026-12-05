import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  FileArchive,
  FolderInput,
  Lock,
  Pin,
  PinOff,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { Language, Notebook, Paper } from '../types/qalami';
import { TRANSLATIONS } from '../utils/i18n';
import { resolveNotebookAccent } from '../utils/themes';
import { computeAreAllLocked, computeAreAllPinned } from '../utils/batchExport';
import type { AnchorRect } from './PaperQuickActionsMenu';
import { formatSelectedCountLabel } from './SelectionHeader';

interface BatchActionsMenuProps {
  open: boolean;
  selectedPapers: Paper[];
  anchorRect: AnchorRect | null;
  notebooks: Notebook[];
  lang: Language;
  onClose: () => void;
  onBatchTogglePin: (papers: Paper[], pinValue: boolean) => Promise<void>;
  onBatchMoveToNotebook: (papers: Paper[], notebookId: string) => Promise<void>;
  onBatchDuplicate: (papers: Paper[]) => Promise<void>;
  onBatchToggleLock: (papers: Paper[], lockValue: boolean) => Promise<void>;
  onBatchExport: (papers: Paper[]) => void;
  onBatchMoveToTrash: (papers: Paper[]) => Promise<void>;
}

export const BatchActionsMenu: React.FC<BatchActionsMenuProps> = ({
  open,
  selectedPapers,
  anchorRect,
  notebooks,
  lang,
  onClose,
  onBatchTogglePin,
  onBatchMoveToNotebook,
  onBatchDuplicate,
  onBatchToggleLock,
  onBatchExport,
  onBatchMoveToTrash,
}) => {
  const [notebookPickerOpen, setNotebookPickerOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false
  );

  useEffect(() => {
    if (!open) {
      setNotebookPickerOpen(false);
      return;
    }
    const handleResize = () => setIsDesktop(window.innerWidth >= 768);
    handleResize();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKey, { capture: true });
    };
  }, [open, onClose]);

  if (!open || selectedPapers.length === 0) return null;

  const t = TRANSLATIONS[lang];
  const b = t.batchActions;
  const allPinned = computeAreAllPinned(selectedPapers);
  const allLocked = computeAreAllLocked(selectedPapers);
  const headerTitle = formatSelectedCountLabel(selectedPapers.length, lang);

  const usePopover = isDesktop && anchorRect !== null;
  let popoverStyle: React.CSSProperties = {};
  if (usePopover && anchorRect) {
    const popoverWidth = 300;
    const approxHeight = notebookPickerOpen ? 460 : 350;
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;

    const preferredLeft =
      lang === 'ar'
        ? Math.min(viewportW - popoverWidth - 16, Math.max(16, anchorRect.left))
        : Math.min(viewportW - popoverWidth - 16, Math.max(16, anchorRect.right - popoverWidth));

    const fitsBelow = anchorRect.bottom + 8 + approxHeight <= viewportH - 16;
    const topPos = fitsBelow
      ? anchorRect.bottom + 8
      : Math.max(16, anchorRect.top - approxHeight - 8);

    popoverStyle = {
      top: `${topPos}px`,
      left: `${preferredLeft}px`,
      width: `${popoverWidth}px`,
    };
  }

  const menuContent = (
    <div className="space-y-1 text-sm font-medium">
      {/* 1. Pin / Unpin Selected */}
      <button
        type="button"
        data-testid="batch-action-pin"
        onClick={async () => {
          onClose();
          await onBatchTogglePin(selectedPapers, !allPinned);
        }}
        className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors hover:bg-white/5"
      >
        {allPinned ? (
          <PinOff className="h-4 w-4 shrink-0 text-[#3B82F6]" />
        ) : (
          <Pin className="h-4 w-4 shrink-0 text-[#3B82F6]" />
        )}
        <span>{allPinned ? b.unpinSelected : b.pinSelected}</span>
      </button>

      {/* 2. Move Selected to Notebook */}
      <div>
        <button
          type="button"
          data-testid="batch-action-move"
          onClick={() => setNotebookPickerOpen((v) => !v)}
          aria-expanded={notebookPickerOpen}
          className="w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors hover:bg-white/5"
        >
          <span className="flex items-center gap-3 min-w-0">
            <FolderInput className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
            <span className="truncate">{b.moveSelectedToNotebook}</span>
          </span>
          {notebookPickerOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
          )}
        </button>

        {notebookPickerOpen && (
          <div
            className="mt-1 mb-1.5 mx-1 rounded-xl p-1.5 space-y-1 max-h-44 overflow-y-auto q-accordion-enter"
            style={{
              backgroundColor: 'var(--q-bg)',
              border: '1px solid var(--q-border)',
            }}
          >
            {notebooks.map((nb) => {
              const accent = resolveNotebookAccent(nb.accent);
              const label = nb.id === 'free' ? t.freePapers : nb.name;
              return (
                <button
                  key={nb.id}
                  type="button"
                  data-testid={`batch-move-target-${nb.id}`}
                  onClick={async () => {
                    onClose();
                    await onBatchMoveToNotebook(selectedPapers, nb.id);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-start transition-colors hover:bg-white/5"
                  style={{ color: 'var(--q-ink)' }}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: accent.dot }}
                  />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Duplicate Selected */}
      <button
        type="button"
        data-testid="batch-action-duplicate"
        onClick={async () => {
          onClose();
          await onBatchDuplicate(selectedPapers);
        }}
        className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors hover:bg-white/5"
      >
        <Copy className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
        <span>{b.duplicateSelected}</span>
      </button>

      {/* 4. Toggle Edit Lock for Selected */}
      <button
        type="button"
        data-testid="batch-action-lock"
        onClick={async () => {
          onClose();
          await onBatchToggleLock(selectedPapers, !allLocked);
        }}
        className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors hover:bg-white/5"
      >
        {allLocked ? (
          <Unlock className="h-4 w-4 shrink-0 text-[#3B82F6]" />
        ) : (
          <Lock className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
        )}
        <span>{allLocked ? b.unlockSelectedEdit : b.lockSelectedEdit}</span>
      </button>

      {/* 5. Batch Export Selected */}
      <button
        type="button"
        data-testid="batch-action-export"
        onClick={() => {
          onClose();
          onBatchExport(selectedPapers);
        }}
        className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors hover:bg-white/5"
        style={{ color: '#3B82F6' }}
      >
        <FileArchive className="h-4 w-4 shrink-0" />
        <span>{b.exportSelected}</span>
      </button>

      <div className="my-1.5 h-px" style={{ backgroundColor: 'var(--q-hairline)' }} />

      {/* 6. Move Selected to Trash */}
      <button
        type="button"
        data-testid="batch-action-trash"
        onClick={async () => {
          onClose();
          await onBatchMoveToTrash(selectedPapers);
        }}
        className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start text-rose-400 transition-colors hover:bg-rose-500/10"
      >
        <Trash2 className="h-4 w-4 shrink-0" />
        <span>{b.trashSelected}</span>
      </button>
    </div>
  );

  if (typeof document === 'undefined') return null;

  if (usePopover) {
    return createPortal(
      <div
        className="fixed inset-0 z-[100]"
        role="dialog"
        aria-modal="true"
        aria-label={b.moreActions}
      >
        <div className="fixed inset-0 bg-black/25" onClick={onClose} />
        <div
          data-testid="batch-actions-popover"
          className="fixed z-[100] rounded-2xl p-2 shadow-[0_20px_50px_rgba(0,0,0,0.48)] q-accordion-enter max-h-[88dvh] overflow-y-auto"
          style={{
            ...popoverStyle,
            backgroundColor: 'var(--q-elevated)',
            color: 'var(--q-ink)',
            border: '1px solid var(--q-border)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="flex items-center justify-between gap-2 px-3 py-2 mb-1"
            style={{ borderBottom: '1px solid var(--q-hairline)' }}
          >
            <span className="text-xs font-semibold truncate" style={{ color: 'var(--q-muted)' }}>
              {headerTitle}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.editor.close}
              className="flex h-7 w-7 items-center justify-center rounded-lg shrink-0"
              style={{ color: 'var(--q-muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {menuContent}
        </div>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label={b.moreActions}
      onClick={onClose}
    >
      <div
        data-testid="batch-actions-sheet"
        className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3 shadow-2xl q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          borderTop: '1px solid var(--q-border)',
          borderInline: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto h-1 w-10 rounded-full opacity-35"
          style={{ backgroundColor: 'var(--q-muted)' }}
        />

        <div
          className="flex items-center justify-between gap-3 pb-2"
          style={{ borderBottom: '1px solid var(--q-hairline)' }}
        >
          <h2 className="text-sm font-semibold truncate">{headerTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.editor.close}
            className="flex h-8 w-8 items-center justify-center rounded-lg shrink-0"
            style={{ color: 'var(--q-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {menuContent}
      </div>
    </div>,
    document.body
  );
};
