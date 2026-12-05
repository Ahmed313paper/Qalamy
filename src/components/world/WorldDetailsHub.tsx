import React from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, Globe2, Users } from 'lucide-react';
import type { Language, NotebookWorldData } from '../../types/qalami';
import { TRANSLATIONS } from '../../utils/i18n';

export type WorldSubSection = 'hub' | 'characters' | 'places' | 'history';

interface WorldDetailsHubProps {
  worldData: NotebookWorldData;
  lang: Language;
  onOpenSection: (section: Exclude<WorldSubSection, 'hub'>) => void;
}

export const WorldDetailsHub: React.FC<WorldDetailsHubProps> = ({
  worldData,
  lang,
  onOpenSection,
}) => {
  const t = TRANSLATIONS[lang];
  const ArrowIcon = lang === 'ar' ? ChevronLeft : ChevronRight;

  const cards: Array<{
    id: Exclude<WorldSubSection, 'hub'>;
    title: string;
    subtitle: string;
    count: number;
    extraLabel?: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'characters',
      title: t.world.charactersTitle,
      subtitle: t.world.charactersSubtitle,
      count: worldData.characters.length,
      icon: Users,
    },
    {
      id: 'places',
      title: t.world.placesTitle,
      subtitle: t.world.placesSubtitle,
      count: worldData.places.countries.length,
      extraLabel: worldData.places.worldName.trim() || undefined,
      icon: Globe2,
    },
    {
      id: 'history',
      title: t.world.historyTitle,
      subtitle: t.world.historySubtitle,
      count: worldData.events.length,
      extraLabel: worldData.calendarConfig.configured
        ? `${t.world.yearPrefix} ${worldData.calendarConfig.currentStoryYear} ${worldData.calendarConfig.eraAbbreviation}`
        : undefined,
      icon: CalendarClock,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="px-1">
        <h2 className="text-lg font-bold" style={{ color: 'var(--q-ink)' }}>
          {t.world.hubTitle}
        </h2>
        <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--q-muted)' }}>
          {t.world.hubSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          const unit = card.count === 1 ? t.world.itemSingular : t.world.itemPlural;
          return (
            <button
              key={card.id}
              type="button"
              data-testid={`world-hub-card-${card.id}`}
              onClick={() => onOpenSection(card.id)}
              className="origami-card q-press group flex flex-col justify-between rounded-2xl p-5 text-start transition-colors hover:border-[#2563EB]/60"
              style={{
                backgroundColor: 'var(--q-card)',
                border: '1px solid var(--q-border)',
                minHeight: '154px',
              }}
            >
              <span className="origami-corner" aria-hidden="true" />

              <div className="flex items-start justify-between gap-3 w-full">
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-xl shrink-0"
                  style={{
                    backgroundColor: 'rgba(37, 99, 235, 0.12)',
                    color: '#3B82F6',
                    border: '1px solid rgba(37, 99, 235, 0.28)',
                  }}
                >
                  <Icon className="h-5 w-5" />
                </div>

                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    color: 'var(--q-ink)',
                    border: '1px solid var(--q-border)',
                  }}
                >
                  {card.count} {unit}
                </span>
              </div>

              <div className="mt-4 space-y-1.5 w-full">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold" style={{ color: 'var(--q-ink)' }}>
                    {card.title}
                  </h3>
                  <ArrowIcon
                    className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                    style={{ color: '#3B82F6' }}
                  />
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                  {card.subtitle}
                </p>
                {card.extraLabel && (
                  <p className="pt-1 text-xs font-medium text-[#3B82F6] truncate">
                    {card.extraLabel}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
