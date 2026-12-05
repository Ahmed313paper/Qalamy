import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileOutput,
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
import { getSmartPaperTitle } from '../utils/textUtils';

export interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface PaperQuickActionsMenuProps {
  paper: Paper | null;
  anchorRect: AnchorRect | null;
  notebooks: Notebook[];
  lang: Language;
  onClose: () => void;
  onTogglePin: (paper: Paper) => Promise<void>;
  onMoveToNotebook: (paper: Paper, notebookId: string) => Promise<void>;
  onDuplicate: (paper: Paper) => Promise<void>;
  onToggleLock: (paper: Paper) => Promise<void>;
  onQuickExport: (paper: Paper) => void;
  onMoveToTrash: (paper: Paper) => Promise<void>;
}

export const PaperQuickActionsMenu: React.FC<PaperQuickActionsMenuProps> = ({
  paper,
  anchorRect,
  notebooks,
  lang,
  onClose,
  onTogglePin,
  onMoveToNotebook,
  onDuplicate,
  onToggleLock,
  onQuickExport,
  onMoveToTrash,
}) => {
  const [notebookPickerOpen, setNotebookPickerOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false
  );

  useEffect(() => {
    setNotebookPickerOpen(false);
  }, [paper?.id]);

  useEffect(() => {
    if (!paper) return;
    const handleResize = () => setIsDesktop(window.innerWidth >= 768);
    handleResize();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKey);
    };
  }, [paper, onClose]);

  if (!paper) return null;

  const t = TRANSLATIONS[lang];
  const { displayTitle } = getSmartPaperTitle(
    paper.title,
    paper.plainText,
    t.autoEmptyPaper
  );

  const usePopover = isDesktop && anchorRect !== null;

  let popoverStyle: React.CSSProperties = {};
  if (usePopover && anchorRect) {
    const popoverWidth = 288;
    const approxHeight = notebookPickerOpen ? 440 : 340;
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
      {/* 1. Pin / Unpin */}
      <button
        type="button"
        onClick={async () => {
          onClose();
          await onTogglePin(paper);
        }}
        className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors hover:bg-white/5"
      >
        {paper.pinned ? (
          <PinOff className="h-4 w-4 shrink-0 text-[#3B82F6]" />
        ) : (
          <Pin className="h-4 w-4 shrink-0 text-[#3B82F6]" />
        )}
        <span>{paper.pinned ? t.quickActions.unpin : t.quickActions.pin}</span>
      </button>

      {/* 2. Move to Notebook (Expandable Selector) */}
      <div>
        <button
          type="button"
          onClick={() => setNotebookPickerOpen((v) => !v)}
          aria-expanded={notebookPickerOpen}
          className="w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors hover:bg-white/5"
        >
          <span className="flex items-center gap-3 min-w-0">
            <FolderInput className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
            <span className="truncate">{t.quickActions.moveToNotebook}</span>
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
              const isCurrent = paper.notebookId === nb.id;
              const accent = resolveNotebookAccent(nb.accent);
              const label = nb.id === 'free' ? t.freePapers : nb.name;
              return (
                <button
                  key={nb.id}
                  type="button"
                  onClick={async () => {
                    onClose();
                    await onMoveToNotebook(paper, nb.id);
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium text-start transition-colors hover:bg-white/5"
                  style={{
                    color: isCurrent ? '#3B82F6' : 'var(--q-ink)',
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: accent.dot }}
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  {isCurrent && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: '#2563EB' }}
                      aria-label="current"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Duplicate Paper */}
      <button
        type="button"
        onClick={async () => {
          onClose();
          await onDuplicate(paper);
        }}
        className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors hover:bg-white/5"
      >
        <Copy className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
        <span>{t.quickActions.duplicate}</span>
      </button>

      {/* 4. Toggle Edit Lock */}
      <button
        type="button"
        onClick={async () => {
          onClose();
          await onToggleLock(paper);
        }}
        className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors hover:bg-white/5"
      >
        {paper.readOnlyLock ? (
          <Unlock className="h-4 w-4 shrink-0 text-[#3B82F6]" />
        ) : (
          <Lock className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
        )}
        <span>
          {paper.readOnlyLock ? t.quickActions.unlockEdit : t.quickActions.lockEdit}
        </span>
      </button>

      {/* 5. Quick Export */}
      <button
        type="button"
        onClick={() => {
          onClose();
          onQuickExport(paper);
        }}
        className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors hover:bg-white/5"
      >
        <FileOutput className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
        <span>{t.quickActions.quickExport}</span>
      </button>

      <div className="my-1.5 h-px" style={{ backgroundColor: 'var(--q-hairline)' }} />

      {/* 6. Move to Trash */}
      <button
        type="button"
        onClick={async () => {
          onClose();
          await onMoveToTrash(paper);
        }}
        className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-start text-rose-400 transition-colors hover:bg-rose-500/10"
      >
        <Trash2 className="h-4 w-4 shrink-0" />
        <span>{t.quickActions.moveToTrash}</span>
      </button>
    </div>
  );

  if (usePopover) {
    if (typeof document === 'undefined') return null;
    return createPortal(
      <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label={t.quickActions.openMenu}>
        <div className="fixed inset-0 bg-black/25" onClick={onClose} />
        <div
          data-testid="qalami-quick-actions-popover"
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
              {displayTitle}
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

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label={t.quickActions.openMenu}
      onClick={onClose}
    >
      <div
        data-testid="qalami-quick-actions-sheet"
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
          <h2 className="text-sm font-semibold truncate">{displayTitle}</h2>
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
