import React from 'react';
import { ArrowLeft, ArrowRight, CheckCheck, MoreVertical } from 'lucide-react';
import type { Language } from '../types/qalami';
import { TRANSLATIONS } from '../utils/i18n';

interface SelectionHeaderProps {
  lang: Language;
  selectedCount: number;
  allSelected: boolean;
  onExitSelection: () => void;
  onToggleSelectAll: () => void;
  onOpenBatchMenu: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

export function formatSelectedCountLabel(count: number, lang: Language): string {
  const b = TRANSLATIONS[lang].batchActions;
  if (lang === 'ar') {
    if (count === 1) return b.selectedSingular;
    if (count === 2) return b.selectedDual;
    if (count >= 3 && count <= 10) return `${count} ${b.selectedPluralSuffix}`;
    return `${count} ${b.selectedAltSuffix}`;
  }
  if (count === 1) return b.selectedSingular;
  return `${count} ${b.selectedPluralSuffix}`;
}

export const SelectionHeader: React.FC<SelectionHeaderProps> = ({
  lang,
  selectedCount,
  allSelected,
  onExitSelection,
  onToggleSelectAll,
  onOpenBatchMenu,
}) => {
  const t = TRANSLATIONS[lang];
  const b = t.batchActions;
  const countLabel = formatSelectedCountLabel(selectedCount, lang);

  return (
    <div
      data-testid="contextual-selection-header"
      className="flex items-center justify-between gap-2 min-h-[44px]"
    >
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          data-testid="selection-exit-btn"
          onClick={onExitSelection}
          aria-label={b.exitSelection}
          className="flex h-11 w-11 items-center justify-center rounded-xl shrink-0 transition-colors hover:bg-white/5"
          style={{
            backgroundColor: 'var(--q-card)',
            color: 'var(--q-ink)',
            border: '1px solid var(--q-border)',
          }}
        >
          {lang === 'ar' ? (
            <ArrowRight className="h-4 w-4" />
          ) : (
            <ArrowLeft className="h-4 w-4" />
          )}
        </button>

        <div className="min-w-0">
          <p
            data-testid="selection-count-label"
            className="text-sm sm:text-base font-bold truncate tabular-nums"
            style={{ color: 'var(--q-ink)' }}
          >
            {countLabel}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          data-testid="selection-toggle-all-btn"
          onClick={onToggleSelectAll}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors whitespace-nowrap"
          style={{
            backgroundColor: allSelected ? 'rgba(37, 99, 235, 0.16)' : '#2563EB',
            color: allSelected ? '#3B82F6' : '#FFFFFF',
            border: allSelected
              ? '1px solid rgba(37, 99, 235, 0.45)'
              : '1px solid #2563EB',
          }}
        >
          <CheckCheck className="h-3.5 w-3.5 shrink-0" />
          <span>{allSelected ? b.deselectAll : b.selectAll}</span>
        </button>

        <button
          type="button"
          data-testid="selection-batch-actions-btn"
          onClick={onOpenBatchMenu}
          aria-label={b.moreActions}
          title={b.moreActions}
          className="flex h-11 w-11 items-center justify-center rounded-xl shrink-0 transition-colors hover:bg-white/5"
          style={{
            backgroundColor: 'var(--q-card)',
            color: 'var(--q-ink)',
            border: '1px solid var(--q-border)',
          }}
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
