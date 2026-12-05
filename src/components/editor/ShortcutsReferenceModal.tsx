import React from 'react';
import { createPortal } from 'react-dom';
import { Keyboard, X } from 'lucide-react';
import type { Language } from '../../types/qalami';
import { TRANSLATIONS } from '../../utils/i18n';
import {
  EDITOR_SHORTCUTS,
  type ShortcutGroup,
  formatShortcutCombo,
  isMacLikePlatform,
} from '../../utils/shortcuts';

export const ShortcutsReferenceModal: React.FC<{
  open: boolean;
  onClose: () => void;
  lang: Language;
}> = ({ open, onClose, lang }) => {
  if (!open || typeof document === 'undefined') return null;

  const t = TRANSLATIONS[lang];
  const isMac = isMacLikePlatform();
  const groups: ShortcutGroup[] = ['editing', 'navigation', 'soundscapes'];

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label={t.shortcuts.title}
      data-testid="shortcuts-reference-modal"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          border: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between gap-3 px-5 py-4 shrink-0"
          style={{ borderBottom: '1px solid var(--q-hairline)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0"
              style={{
                backgroundColor: 'rgba(37, 99, 235, 0.14)',
                color: '#3B82F6',
              }}
            >
              <Keyboard className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">{t.shortcuts.title}</h2>
              <p className="text-xs truncate" style={{ color: 'var(--q-muted)' }}>
                {t.shortcuts.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.editor.close}
            className="flex h-9 w-9 items-center justify-center rounded-xl"
            style={{ color: 'var(--q-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5">
          {groups.map((group) => {
            const items = EDITOR_SHORTCUTS.filter((s) => s.group === group);
            return (
              <section key={group} className="space-y-2">
                <h3 className="text-xs font-semibold" style={{ color: '#3B82F6' }}>
                  {t.shortcuts.groups[group]}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                      }}
                    >
                      <span className="text-xs font-medium truncate">
                        {t.shortcuts.items[item.id]}
                      </span>
                      <kbd
                        dir="ltr"
                        className="shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-mono font-semibold"
                        style={{
                          backgroundColor: 'var(--q-elevated)',
                          border: '1px solid var(--q-border)',
                          color: '#3B82F6',
                        }}
                      >
                        {formatShortcutCombo(item.comboTemplate, isMac)}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
};
