import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlignCenter,
  AlignJustify,
  AlignRight,
  Minus,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import type {
  CustomFontRecord,
  Language,
  PaperAppearance,
  PaperDirection,
  PaperPattern,
  PaperSize,
  TextAlign,
  ThemeId,
} from '../../types/qalami';
import { TRANSLATIONS } from '../../utils/i18n';
import { BUILTIN_FONTS, CURATED_THEMES } from '../../utils/themes';
import { resolvePaperSize } from '../../utils/paperStorage';

interface PaperAppearanceSheetProps {
  open: boolean;
  onClose: () => void;
  scope: 'global' | 'paper';
  onChangeScope: (scope: 'global' | 'paper') => void;
  appearance: PaperAppearance;
  activeTheme: ThemeId;
  customFonts: CustomFontRecord[];
  onChangeAppearance: (patch: Partial<PaperAppearance>) => void;
  onChangeTheme: (theme: ThemeId) => void;
  onReset: () => void;
  lang: Language;
}

export const PaperAppearanceSheet: React.FC<PaperAppearanceSheetProps> = ({
  open,
  onClose,
  scope,
  onChangeScope,
  appearance,
  activeTheme,
  customFonts,
  onChangeAppearance,
  onChangeTheme,
  onReset,
  lang,
}) => {
  const [tab, setTab] = useState<'typography' | 'paper'>('typography');

  if (!open || typeof document === 'undefined') return null;
  const t = TRANSLATIONS[lang];
  const activeSize = resolvePaperSize(appearance);

  const allFonts = [
    ...BUILTIN_FONTS.map((f) => ({
      id: f.id,
      label: lang === 'ar' ? f.nameAr : f.nameEn,
      family: f.family,
    })),
    ...customFonts.map((cf) => ({
      id: cf.id,
      label: cf.name,
      family: `"${cf.family}", sans-serif`,
    })),
  ];

  return createPortal(
    <div
      data-testid="paper-appearance-sheet"
      className="fixed inset-0 z-[100] flex items-end justify-center pointer-events-auto q-backdrop-enter"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.05)' }}
      role="dialog"
      aria-modal="true"
      aria-label={t.editor.appearanceTitle}
      onClick={onClose}
    >
      {/* Half-height bottom sheet keeping upper half of text visible for live preview */}
      <div
        className="w-full max-w-2xl h-[52vh] min-h-[340px] max-h-[88dvh] flex flex-col rounded-t-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl space-y-3.5 q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          borderTop: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Scope Toggle + Reset + Close */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex items-center gap-1 p-1 rounded-xl"
            style={{ backgroundColor: 'var(--q-bg)' }}
          >
            <button
              type="button"
              onClick={() => onChangeScope('paper')}
              className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
              style={{
                backgroundColor: scope === 'paper' ? '#2563EB' : 'transparent',
                color: scope === 'paper' ? '#FFFFFF' : 'var(--q-muted)',
              }}
            >
              {t.editor.thisPaperOnly}
            </button>
            <button
              type="button"
              onClick={() => onChangeScope('global')}
              className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
              style={{
                backgroundColor: scope === 'global' ? '#2563EB' : 'transparent',
                color: scope === 'global' ? '#FFFFFF' : 'var(--q-muted)',
              }}
            >
              {t.editor.applyGlobally}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--q-bg)',
                color: 'var(--q-muted)',
                border: '1px solid var(--q-border)',
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.editor.resetAppearance}</span>
            </button>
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
        </div>

        {/* 2 Clean Tabs */}
        <div
          className="grid grid-cols-2 gap-1 p-1 rounded-xl"
          style={{ backgroundColor: 'var(--q-bg)' }}
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'typography'}
            onClick={() => setTab('typography')}
            className="rounded-lg py-1.5 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: tab === 'typography' ? 'var(--q-card)' : 'transparent',
              color: tab === 'typography' ? '#3B82F6' : 'var(--q-muted)',
            }}
          >
            {t.editor.tabTypography}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'paper'}
            onClick={() => setTab('paper')}
            className="rounded-lg py-1.5 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: tab === 'paper' ? 'var(--q-card)' : 'transparent',
              color: tab === 'paper' ? '#3B82F6' : 'var(--q-muted)',
            }}
          >
            {t.editor.tabPaperTheme}
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto space-y-4 pe-1">
          {tab === 'typography' ? (
            <>
              {/* Horizontal Font Preview Cards */}
              <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {allFonts.map((f) => {
                  const active = appearance.fontFamily === f.family;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChangeAppearance({ fontFamily: f.family })}
                      className="shrink-0 rounded-xl px-4 py-2.5 text-start transition-colors min-w-[138px]"
                      style={{
                        backgroundColor: active ? 'rgba(37, 99, 235, 0.14)' : 'var(--q-bg)',
                        border: active ? '1px solid #2563EB' : '1px solid var(--q-border)',
                      }}
                    >
                      <span
                        className="block text-base font-semibold"
                        style={{ fontFamily: f.family }}
                      >
                        أبجد Aa
                      </span>
                      <span
                        className="block mt-0.5 text-[11px] truncate max-w-[120px]"
                        style={{ color: 'var(--q-muted)' }}
                      >
                        {f.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 3 Full-width Precision Sliders with Stepper Buttons */}
              <div className="space-y-3">
                {/* Font Size */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span style={{ color: 'var(--q-muted)' }}>{t.editor.fontSize}</span>
                    <span>{appearance.fontSize}px</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAppearance({
                          fontSize: Math.max(13, appearance.fontSize - 1),
                        })
                      }
                      aria-label="Decrease font size"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="range"
                      min={13}
                      max={30}
                      step={1}
                      value={appearance.fontSize}
                      onChange={(e) =>
                        onChangeAppearance({ fontSize: Number(e.target.value) })
                      }
                      className="flex-1 accent-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAppearance({
                          fontSize: Math.min(30, appearance.fontSize + 1),
                        })
                      }
                      aria-label="Increase font size"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Line Height */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span style={{ color: 'var(--q-muted)' }}>{t.editor.lineHeight}</span>
                    <span>{appearance.lineHeight.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAppearance({
                          lineHeight: Math.max(1.3, Number((appearance.lineHeight - 0.1).toFixed(2))),
                        })
                      }
                      aria-label="Decrease line height"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="range"
                      min={1.3}
                      max={2.6}
                      step={0.05}
                      value={appearance.lineHeight}
                      onChange={(e) =>
                        onChangeAppearance({ lineHeight: Number(e.target.value) })
                      }
                      className="flex-1 accent-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAppearance({
                          lineHeight: Math.min(2.6, Number((appearance.lineHeight + 0.1).toFixed(2))),
                        })
                      }
                      aria-label="Increase line height"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Page Margins */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span style={{ color: 'var(--q-muted)' }}>{t.editor.pageMargins}</span>
                    <span>{appearance.pageMargin}px</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAppearance({
                          pageMargin: Math.max(12, appearance.pageMargin - 4),
                        })
                      }
                      aria-label="Decrease page margins"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="range"
                      min={12}
                      max={72}
                      step={4}
                      value={appearance.pageMargin}
                      onChange={(e) =>
                        onChangeAppearance({ pageMargin: Number(e.target.value) })
                      }
                      className="flex-1 accent-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAppearance({
                          pageMargin: Math.min(72, appearance.pageMargin + 4),
                        })
                      }
                      aria-label="Increase page margins"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Alignment & Direction */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <span className="block text-xs" style={{ color: 'var(--q-muted)' }}>
                    {t.editor.alignment}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'right', label: t.editor.alignRight, Icon: AlignRight },
                        { id: 'justify', label: t.editor.alignJustify, Icon: AlignJustify },
                        { id: 'center', label: t.editor.alignCenter, Icon: AlignCenter },
                      ] as Array<{ id: TextAlign; label: string; Icon: React.ComponentType<{ className?: string }> }>
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChangeAppearance({ align: id })}
                        className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium"
                        style={{
                          backgroundColor:
                            appearance.align === id ? '#2563EB' : 'var(--q-bg)',
                          color: appearance.align === id ? '#FFFFFF' : 'var(--q-ink)',
                          border: '1px solid var(--q-border)',
                        }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs" style={{ color: 'var(--q-muted)' }}>
                    {t.editor.direction}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'auto', label: t.editor.dirAuto },
                        { id: 'rtl', label: 'RTL' },
                        { id: 'ltr', label: 'LTR' },
                      ] as Array<{ id: PaperDirection; label: string }>
                    ).map(({ id, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChangeAppearance({ direction: id })}
                        className="rounded-xl py-2 text-xs font-medium"
                        style={{
                          backgroundColor:
                            appearance.direction === id ? '#2563EB' : 'var(--q-bg)',
                          color: appearance.direction === id ? '#FFFFFF' : 'var(--q-ink)',
                          border: '1px solid var(--q-border)',
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Paper Size Selector: A3 | A4 (Default) | A5 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                    {t.editor.paperSize}
                  </span>
                  <span
                    data-testid="paper-size-badge"
                    className="text-[11px] font-medium tabular-nums"
                    style={{ color: '#3B82F6' }}
                  >
                    {t.editor.paperSizeBadges[activeSize]}
                  </span>
                </div>
                <div
                  className="grid grid-cols-3 gap-1.5 p-1 rounded-xl"
                  style={{ backgroundColor: 'var(--q-bg)' }}
                  role="group"
                  aria-label={t.editor.paperSize}
                >
                  {(['A3', 'A4', 'A5'] as PaperSize[]).map((size) => {
                    const isSelected = activeSize === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        data-testid={`paper-size-${size}`}
                        aria-pressed={isSelected}
                        onClick={() => onChangeAppearance({ paperSize: size })}
                        className="rounded-lg py-2 text-xs font-semibold transition-colors"
                        style={{
                          backgroundColor: isSelected ? '#2563EB' : 'transparent',
                          color: isSelected ? '#FFFFFF' : 'var(--q-ink)',
                        }}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5 Curated Themes */}
              <div className="space-y-2">
                <span className="block text-xs" style={{ color: 'var(--q-muted)' }}>
                  {t.studio.themeTitle}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(Object.keys(CURATED_THEMES) as ThemeId[]).map((tid) => {
                    const spec = CURATED_THEMES[tid];
                    const active = activeTheme === tid;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => onChangeTheme(tid)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-start"
                        style={{
                          backgroundColor: active ? 'rgba(37, 99, 235, 0.14)' : 'var(--q-bg)',
                          border: active ? '1px solid #2563EB' : '1px solid var(--q-border)',
                        }}
                      >
                        <span
                          className="h-5 w-5 rounded-full shrink-0"
                          style={{
                            backgroundColor: spec.swatch,
                            border: '1px solid rgba(128,128,128,0.35)',
                          }}
                        />
                        <span className="truncate">{t.themes[tid]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Paper Pattern */}
              <div className="space-y-2">
                <span className="block text-xs" style={{ color: 'var(--q-muted)' }}>
                  {t.editor.paperPattern}
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {(['plain', 'lined', 'dotted', 'grid'] as PaperPattern[]).map((pat) => (
                    <button
                      key={pat}
                      type="button"
                      onClick={() => onChangeAppearance({ pattern: pat })}
                      className="rounded-xl py-2.5 text-xs font-medium"
                      style={{
                        backgroundColor:
                          appearance.pattern === pat ? '#2563EB' : 'var(--q-bg)',
                        color:
                          appearance.pattern === pat ? '#FFFFFF' : 'var(--q-ink)',
                        border: '1px solid var(--q-border)',
                      }}
                    >
                      {t.patterns[pat]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pattern Opacity Slider */}
              {appearance.pattern !== 'plain' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span style={{ color: 'var(--q-muted)' }}>{t.editor.patternOpacity}</span>
                    <span>{Math.round(appearance.patternOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.85}
                    step={0.05}
                    value={appearance.patternOpacity}
                    onChange={(e) =>
                      onChangeAppearance({ patternOpacity: Number(e.target.value) })
                    }
                    className="w-full accent-[#2563EB]"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
