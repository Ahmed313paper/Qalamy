import React from 'react';
import {
  AlignRight,
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpToLine,
  Bold,
  CheckSquare,
  Eraser,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Minus,
  Plus,
  Quote,
  Redo2,
  Search,
  Strikethrough,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import type { Language, ToolbarToolId } from '../../types/qalami';
import { TRANSLATIONS } from '../../utils/i18n';
import {
  ALL_TOOLBAR_TOOLS,
  AUTHOR_TOOLBAR_PRESET,
  DEFAULT_TOOLBAR_TOOLS,
  STUDENT_TOOLBAR_PRESET,
} from '../../db/qalamiDb';
import { getToolbarToolShortcutHint } from '../../utils/shortcuts';

export function getToolIcon(
  tool: ToolbarToolId
): React.ComponentType<{ className?: string; style?: React.CSSProperties }> {
  switch (tool) {
    case 'findReplace':
      return Search;
    case 'undo':
      return Undo2;
    case 'redo':
      return Redo2;
    case 'cursorLeft':
      return ArrowLeft;
    case 'cursorRight':
      return ArrowRight;
    case 'h1':
      return Heading1;
    case 'h2':
      return Heading2;
    case 'h3':
      return Heading3;
    case 'bold':
      return Bold;
    case 'italic':
      return Italic;
    case 'underline':
      return Underline;
    case 'strike':
      return Strikethrough;
    case 'colorHighlight':
      return Highlighter;
    case 'bulletList':
      return List;
    case 'orderedList':
      return ListOrdered;
    case 'checklist':
      return CheckSquare;
    case 'blockquote':
      return Quote;
    case 'smartBrackets':
      return AlignRight;
    case 'jumpTop':
      return ArrowUpToLine;
    case 'jumpBottom':
      return ArrowDownToLine;
    case 'clearFormat':
      return Eraser;
    case 'insertImage':
      return ImageIcon;
    case 'focusMode':
      return Maximize2;
  }
}

interface ToolbarCustomizerSheetProps {
  open: boolean;
  onClose: () => void;
  activeTools: ToolbarToolId[];
  onChangeTools: (next: ToolbarToolId[]) => void;
  onOpenShortcuts?: () => void;
  lang: Language;
}

export const ToolbarCustomizerSheet: React.FC<ToolbarCustomizerSheetProps> = ({
  open,
  onClose,
  activeTools,
  onChangeTools,
  onOpenShortcuts,
  lang,
}) => {
  if (!open) return null;
  const t = TRANSLATIONS[lang];
  const hiddenTools = ALL_TOOLBAR_TOOLS.filter((id) => !activeTools.includes(id));

  const moveTool = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeTools.length) return;
    const copy = [...activeTools];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onChangeTools(copy);
  };

  const removeTool = (tool: ToolbarToolId) => {
    if (activeTools.length <= 2) return;
    onChangeTools(activeTools.filter((id) => id !== tool));
  };

  const addTool = (tool: ToolbarToolId) => {
    onChangeTools([...activeTools, tool]);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-20 bg-black/35 backdrop-blur-[1px] q-backdrop-enter"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className="absolute bottom-full inset-x-0 z-30 w-full border-t shadow-2xl q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          borderColor: 'var(--q-border)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label={t.editor.customizerTitle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="max-w-4xl mx-auto max-h-[58vh] flex flex-col p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-semibold">{t.editor.customizerTitle}</h2>
            <div className="flex items-center gap-2">
              {onOpenShortcuts && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShortcuts();
                  }}
                  className="hidden md:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: '#3B82F6',
                  }}
                >
                  <span>{t.shortcuts.openModal}</span>
                  <kbd dir="ltr" className="font-mono opacity-80">Ctrl+/</kbd>
                </button>
              )}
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
          </div>

        {/* Presets Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeTools(AUTHOR_TOOLBAR_PRESET)}
            className="min-h-[36px] rounded-full px-3.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor: 'rgba(37, 99, 235, 0.12)',
              color: '#3B82F6',
              border: '1px solid rgba(37, 99, 235, 0.28)',
            }}
          >
            {t.editor.presetAuthor}
          </button>
          <button
            type="button"
            onClick={() => onChangeTools(STUDENT_TOOLBAR_PRESET)}
            className="min-h-[36px] rounded-full px-3.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor: 'rgba(37, 99, 235, 0.12)',
              color: '#3B82F6',
              border: '1px solid rgba(37, 99, 235, 0.28)',
            }}
          >
            {t.editor.presetStudent}
          </button>
          <button
            type="button"
            onClick={() => onChangeTools(DEFAULT_TOOLBAR_TOOLS)}
            className="min-h-[36px] rounded-full px-3.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor: 'var(--q-bg)',
              color: 'var(--q-ink)',
              border: '1px solid var(--q-border)',
            }}
          >
            {t.editor.presetDefault}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-5 pe-1">
          {/* Active Toolbar Section */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold" style={{ color: 'var(--q-muted)' }}>
              {t.editor.activeTools}
            </h3>
            <div className="space-y-1.5">
              {activeTools.map((toolId, idx) => {
                const Icon = getToolIcon(toolId);
                const hint = getToolbarToolShortcutHint(toolId);
                return (
                  <div
                    key={toolId}
                    className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0 text-[#3B82F6]" />
                      <span className="text-xs sm:text-sm font-medium truncate">
                        {t.tools[toolId]}
                      </span>
                      {hint && (
                        <kbd
                          dir="ltr"
                          className="hidden md:inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-mono shrink-0"
                          style={{
                            backgroundColor: 'var(--q-elevated)',
                            border: '1px solid var(--q-border)',
                            color: 'var(--q-muted)',
                          }}
                        >
                          {hint}
                        </kbd>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveTool(idx, -1)}
                        disabled={idx === 0}
                        aria-label={t.notebooks.moveUp}
                        className="flex h-8 w-8 items-center justify-center rounded-lg disabled:opacity-30"
                        style={{ color: 'var(--q-muted)' }}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTool(idx, 1)}
                        disabled={idx === activeTools.length - 1}
                        aria-label={t.notebooks.moveDown}
                        className="flex h-8 w-8 items-center justify-center rounded-lg disabled:opacity-30"
                        style={{ color: 'var(--q-muted)' }}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTool(toolId)}
                        aria-label={`Remove ${t.tools[toolId]}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-400"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Available Tools Section */}
          {hiddenTools.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold" style={{ color: 'var(--q-muted)' }}>
                {t.editor.availableTools}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {hiddenTools.map((toolId) => {
                  const Icon = getToolIcon(toolId);
                  const hint = getToolbarToolShortcutHint(toolId);
                  return (
                    <button
                      key={toolId}
                      type="button"
                      onClick={() => addTool(toolId)}
                      className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-start transition-colors"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                      }}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
                        <span className="text-xs sm:text-sm truncate">{t.tools[toolId]}</span>
                        {hint && (
                          <kbd
                            dir="ltr"
                            className="hidden md:inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-mono shrink-0"
                            style={{
                              backgroundColor: 'var(--q-elevated)',
                              border: '1px solid var(--q-border)',
                              color: 'var(--q-muted)',
                            }}
                          >
                            {hint}
                          </kbd>
                        )}
                      </span>
                      <Plus className="h-4 w-4 shrink-0 text-[#3B82F6]" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </>
  );
};
