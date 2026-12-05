import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarClock,
  Globe2,
  MapPin,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { Language, Notebook } from '../../types/qalami';
import { TRANSLATIONS } from '../../utils/i18n';
import { ANTI_AUTOFILL_INPUT_PROPS } from '../../utils/autofillGuard';
import {
  calculateCharacterAge,
  ensureWorldData,
  filterAndSortEvents,
  filterCharacters,
  filterWorldPlaces,
  formatWorldDate,
  formatWorldYear,
  getCharacterInitials,
  getEntityTypeLabel,
  getRoleLabel,
  getStatusLabel,
} from '../../utils/worldBible';

interface WorldQuickPeekDrawerProps {
  open: boolean;
  notebook: Notebook;
  lang: Language;
  onClose: () => void;
}

export const WorldQuickPeekDrawer: React.FC<WorldQuickPeekDrawerProps> = ({
  open,
  notebook,
  lang,
  onClose,
}) => {
  const t = TRANSLATIONS[lang];
  const worldData = useMemo(() => ensureWorldData(notebook), [notebook]);
  const [activeTab, setActiveTab] = useState<'characters' | 'places' | 'history'>('characters');
  const [query, setQuery] = useState('');
  const [focusedCharId, setFocusedCharId] = useState<string | null>(null);

  const charMap = useMemo(
    () => new Map(worldData.characters.map((c) => [c.id, c])),
    [worldData.characters]
  );

  const filteredChars = useMemo(
    () => filterCharacters(worldData.characters, query, 'all'),
    [worldData.characters, query]
  );

  const filteredPlaces = useMemo(
    () => filterWorldPlaces(worldData.places.countries, query, 'all'),
    [worldData.places.countries, query]
  );

  const filteredEvents = useMemo(
    () => filterAndSortEvents(worldData.events, query, worldData.calendarConfig),
    [worldData.events, query, worldData.calendarConfig]
  );

  if (!open || typeof document === 'undefined') return null;

  const focusedChar = focusedCharId ? charMap.get(focusedCharId) || null : null;

  return createPortal(
    <div
      data-testid="world-quick-peek-backdrop"
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-end bg-black/60 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        data-testid="world-quick-peek-drawer"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:w-[440px] h-[82dvh] sm:h-full max-h-[88dvh] sm:max-h-full flex flex-col rounded-t-3xl sm:rounded-none p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          borderInlineStart: '1px solid var(--q-border)',
        }}
      >
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold truncate">{t.world.quickPeekTitle}</h2>
            <p className="text-xs truncate" style={{ color: 'var(--q-muted)' }}>
              {worldData.places.worldName || notebook.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.editor.close}
            className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0"
            style={{ color: 'var(--q-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3 Segmented Tabs */}
        <div
          className="grid grid-cols-3 gap-1 rounded-xl p-1 shrink-0"
          style={{
            backgroundColor: 'var(--q-bg)',
            border: '1px solid var(--q-border)',
          }}
        >
          {[
            { id: 'characters' as const, label: t.world.charactersTitle, icon: Users },
            { id: 'places' as const, label: t.world.placesTitle, icon: Globe2 },
            { id: 'history' as const, label: t.world.historyTitle, icon: CalendarClock },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`world-peek-tab-${tab.id}`}
                onClick={() => {
                  setActiveTab(tab.id);
                  setFocusedCharId(null);
                }}
                className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? '#2563EB' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--q-muted)',
                }}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div
          className="flex items-center gap-2 rounded-xl px-3 py-2 shrink-0"
          style={{
            backgroundColor: 'var(--q-bg)',
            border: '1px solid var(--q-border)',
          }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
          <input
            type="text"
            {...ANTI_AUTOFILL_INPUT_PROPS}
            data-testid="world-peek-search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setFocusedCharId(null);
            }}
            placeholder={
              activeTab === 'characters'
                ? t.world.searchCharacters
                : activeTab === 'places'
                  ? t.world.searchPlaces
                  : t.world.searchEvents
            }
            className="flex-1 bg-transparent text-xs sm:text-sm outline-none"
            style={{ color: 'var(--q-ink)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t.editor.close}
              style={{ color: 'var(--q-muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Scrollable Read-Only Content */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pe-0.5">
          {activeTab === 'characters' && (
            <>
              {focusedChar ? (
                <div
                  className="rounded-2xl p-4 space-y-3"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setFocusedCharId(null)}
                    className="text-xs font-semibold text-[#3B82F6]"
                  >
                    ← {t.world.charactersTitle}
                  </button>
                  <div className="flex items-center gap-3">
                    {focusedChar.portraitDataUrl ? (
                      <img
                        src={focusedChar.portraitDataUrl}
                        alt={focusedChar.name}
                        className="h-12 w-12 rounded-xl object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-xl text-sm font-bold"
                        style={{
                          backgroundColor: 'rgba(37, 99, 235, 0.14)',
                          color: '#3B82F6',
                        }}
                      >
                        {getCharacterInitials(focusedChar.name)}
                      </div>
                    )}
                    <div>
                      <h3 className="text-sm font-bold">
                        {focusedChar.name} {focusedChar.familyName || ''}
                      </h3>
                      <p className="text-xs" style={{ color: 'var(--q-muted)' }}>
                        {getStatusLabel(focusedChar.status, lang)}
                        {focusedChar.role ? ` · ${getRoleLabel(focusedChar.role, lang)}` : ''}
                      </p>
                    </div>
                  </div>
                  {focusedChar.notes && (
                    <p className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--q-muted)' }}>
                      {focusedChar.notes}
                    </p>
                  )}
                </div>
              ) : filteredChars.length === 0 ? (
                <p className="text-xs text-center py-8" style={{ color: 'var(--q-muted)' }}>
                  {worldData.characters.length === 0 ? t.world.emptyCharacters : t.searchNoResults}
                </p>
              ) : (
                filteredChars.map((ch) => {
                  const age = calculateCharacterAge(ch, worldData.calendarConfig, lang);
                  const father = ch.father?.characterId ? charMap.get(ch.father.characterId) : null;
                  const mother = ch.mother?.characterId ? charMap.get(ch.mother.characterId) : null;
                  return (
                    <div
                      key={ch.id}
                      className="rounded-xl p-3.5 space-y-1.5"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold">
                          {ch.name} {ch.familyName || ''}
                        </span>
                        <span className="text-[11px] font-medium text-[#3B82F6] tabular-nums">
                          {age.label || getStatusLabel(ch.status, lang)}
                        </span>
                      </div>
                      {ch.titles.length > 0 && (
                        <p className="text-[11px]" style={{ color: 'var(--q-muted)' }}>
                          {ch.titles.join(' · ')}
                        </p>
                      )}
                      {(father || mother) && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {father && (
                            <button
                              type="button"
                              onClick={() => setFocusedCharId(father.id)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[#3B82F6]"
                              style={{ backgroundColor: 'rgba(37, 99, 235, 0.12)' }}
                            >
                              <UserCheck className="h-3 w-3" />
                              <span>{father.name}</span>
                            </button>
                          )}
                          {mother && (
                            <button
                              type="button"
                              onClick={() => setFocusedCharId(mother.id)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[#3B82F6]"
                              style={{ backgroundColor: 'rgba(37, 99, 235, 0.12)' }}
                            >
                              <UserCheck className="h-3 w-3" />
                              <span>{mother.name}</span>
                            </button>
                          )}
                        </div>
                      )}
                      {ch.notes && (
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                          {ch.notes}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </>
          )}

          {activeTab === 'places' && (
            <>
              {filteredPlaces.length === 0 ? (
                <p className="text-xs text-center py-8" style={{ color: 'var(--q-muted)' }}>
                  {worldData.places.countries.length === 0 ? t.world.emptyPlaces : t.searchNoResults}
                </p>
              ) : (
                filteredPlaces.map(({ country, matchedCities }) => (
                  <div
                    key={country.id}
                    className="rounded-xl p-3.5 space-y-2"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">{country.name}</span>
                      <span className="text-[11px] font-semibold text-[#3B82F6]">
                        {getEntityTypeLabel(country.entityType, lang)}
                      </span>
                    </div>
                    {country.overview && (
                      <p className="text-xs" style={{ color: 'var(--q-muted)' }}>
                        {country.overview}
                      </p>
                    )}
                    {matchedCities.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {matchedCities.map((ct) => (
                          <div
                            key={ct.id}
                            className="flex items-start gap-1.5 text-xs"
                            style={{ color: 'var(--q-ink)' }}
                          >
                            <MapPin className="h-3.5 w-3.5 text-[#3B82F6] shrink-0 mt-0.5" />
                            <div>
                              <span className="font-semibold">{ct.name}</span>
                              {ct.description && (
                                <span style={{ color: 'var(--q-muted)' }}> — {ct.description}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </>
          )}

          {activeTab === 'history' && (
            <>
              <div
                className="rounded-xl px-3 py-2 text-xs font-semibold text-[#3B82F6] tabular-nums"
                style={{
                  backgroundColor: 'rgba(37, 99, 235, 0.12)',
                  border: '1px solid rgba(37, 99, 235, 0.28)',
                }}
              >
                {t.world.presentMarkerPrefix}:{' '}
                {formatWorldYear(
                  worldData.calendarConfig.currentStoryYear,
                  false,
                  worldData.calendarConfig
                )}
              </div>
              {filteredEvents.length === 0 ? (
                <p className="text-xs text-center py-8" style={{ color: 'var(--q-muted)' }}>
                  {worldData.events.length === 0 ? t.world.noEventsYet : t.searchNoResults}
                </p>
              ) : (
                filteredEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl p-3.5 space-y-1"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                    }}
                  >
                    <div className="text-[11px] font-semibold text-[#3B82F6] tabular-nums">
                      {formatWorldDate(ev.date, worldData.calendarConfig)}
                    </div>
                    <h4 className="text-sm font-bold">{ev.title}</h4>
                    {ev.description && (
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                        {ev.description}
                      </p>
                    )}
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
