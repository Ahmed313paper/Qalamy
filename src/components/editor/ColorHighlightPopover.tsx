import React, { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { Language, ThemeId } from '../../types/qalami';
import { TRANSLATIONS } from '../../utils/i18n';
import { CURATED_THEMES, SEMANTIC_EDITOR_COLORS } from '../../utils/themes';

interface ColorHighlightPopoverProps {
  open: boolean;
  onClose: () => void;
  themeId: ThemeId;
  recentColors: string[];
  onApplySemanticColor: (mode: 'text' | 'highlight', tokenId: string) => void;
  onApplyCustomHex: (mode: 'text' | 'highlight', hex: string) => void;
  onResetFormat: (mode: 'text' | 'highlight') => void;
  lang: Language;
}

export const ColorHighlightPopover: React.FC<ColorHighlightPopoverProps> = ({
  open,
  onClose,
  themeId,
  recentColors,
  onApplySemanticColor,
  onApplyCustomHex,
  onResetFormat,
  lang,
}) => {
  const [tab, setTab] = useState<'text' | 'highlight'>('highlight');
  const [customHex, setCustomHex] = useState('#2563EB');

  if (!open) return null;
  const t = TRANSLATIONS[lang];
  const isDark = CURATED_THEMES[themeId].isDark;

  return (
    <div
      className="fixed inset-x-0 bottom-16 z-40 mx-auto w-[calc(100%-24px)] max-w-sm rounded-2xl p-4 shadow-xl space-y-3.5"
      style={{
        backgroundColor: 'var(--q-elevated)',
        color: 'var(--q-ink)',
        border: '1px solid var(--q-border)',
      }}
      role="dialog"
      aria-label={t.tools.colorHighlight}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1 p-1 rounded-xl flex-1"
          style={{ backgroundColor: 'var(--q-bg)' }}
        >
          <button
            type="button"
            onClick={() => setTab('text')}
            className="flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor: tab === 'text' ? '#2563EB' : 'transparent',
              color: tab === 'text' ? '#FFFFFF' : 'var(--q-muted)',
            }}
          >
            {t.editor.colorTab}
          </button>
          <button
            type="button"
            onClick={() => setTab('highlight')}
            className="flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor: tab === 'highlight' ? '#2563EB' : 'transparent',
              color: tab === 'highlight' ? '#FFFFFF' : 'var(--q-muted)',
            }}
          >
            {t.editor.highlightTab}
          </button>
        </div>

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

      {/* 8 Curated Theme-Aware Semantic Colors */}
      <div className="grid grid-cols-4 gap-2">
        {SEMANTIC_EDITOR_COLORS.map((c) => {
          const swatch =
            tab === 'text'
              ? isDark
                ? c.darkText
                : c.lightText
              : isDark
                ? c.darkHighlight
                : c.lightHighlight;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onApplySemanticColor(tab, c.id);
                onClose();
              }}
              title={lang === 'ar' ? c.labelAr : c.labelEn}
              aria-label={lang === 'ar' ? c.labelAr : c.labelEn}
              className="flex h-10 items-center justify-center rounded-xl transition-transform active:scale-95"
              style={{
                backgroundColor: swatch,
                border: '1px solid var(--q-border)',
              }}
            >
              {tab === 'text' && (
                <span className="text-xs font-bold" style={{ color: isDark ? '#0B0C10' : '#FFFFFF' }}>
                  أ
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Recently Used Colors Row */}
      {recentColors.length > 0 && (
        <div className="space-y-1.5">
          <span className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
            {t.editor.recentColors}
          </span>
          <div className="flex items-center gap-2">
            {recentColors.slice(0, 6).map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => {
                  onApplyCustomHex(tab, hex);
                  onClose();
                }}
                aria-label={hex}
                className="h-7 w-7 rounded-full"
                style={{
                  backgroundColor: hex,
                  border: '1px solid var(--q-border)',
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Custom HEX Picker + Reset */}
      <div
        className="pt-2.5 flex items-center justify-between gap-2"
        style={{ borderTop: '1px solid var(--q-hairline)' }}
      >
        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input
            type="color"
            value={customHex}
            onChange={(e) => {
              setCustomHex(e.target.value);
              onApplyCustomHex(tab, e.target.value);
            }}
            className="h-8 w-8 rounded-lg cursor-pointer bg-transparent border-0"
          />
          <span style={{ color: 'var(--q-muted)' }}>{t.editor.customHex}</span>
        </label>

        <button
          type="button"
          onClick={() => {
            onResetFormat(tab);
            onClose();
          }}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium"
          style={{
            backgroundColor: 'var(--q-bg)',
            border: '1px solid var(--q-border)',
            color: 'var(--q-ink)',
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t.editor.resetColor}</span>
        </button>
      </div>
    </div>
  );
};
