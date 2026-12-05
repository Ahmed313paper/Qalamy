import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Compass,
  Edit3,
  Globe2,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Language,
  NotebookWorldData,
  PlaceEntityType,
  WorldPlaceCity,
  WorldPlaceCountry,
} from '../../types/qalami';
import { TRANSLATIONS } from '../../utils/i18n';
import { ANTI_AUTOFILL_INPUT_PROPS } from '../../utils/autofillGuard';
import { filterWorldPlaces, getEntityTypeLabel } from '../../utils/worldBible';
import { useBackLayer } from '../../hooks/useAndroidBackGuard';

interface WorldPlacesViewProps {
  worldData: NotebookWorldData;
  lang: Language;
  createTrigger?: number;
  onUpdateWorldData: (updater: (prev: NotebookWorldData) => NotebookWorldData) => Promise<void>;
  onBackToHub: () => void;
}

const ENTITY_TYPES: PlaceEntityType[] = [
  'kingdom',
  'empire',
  'country',
  'freeLand',
  'region',
];

export const WorldPlacesView: React.FC<WorldPlacesViewProps> = ({
  worldData,
  lang,
  createTrigger = 0,
  onUpdateWorldData,
  onBackToHub,
}) => {
  const t = TRANSLATIONS[lang];
  const { places } = worldData;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedContinentId, setSelectedContinentId] = useState<string>('all');
  const [activeCountryId, setActiveCountryId] = useState<string | null>(null);

  // World Name Inline Edit
  const [editingWorldName, setEditingWorldName] = useState(false);
  const [worldNameDraft, setWorldNameDraft] = useState(places.worldName);

  // Continents Manager Modal
  const [continentsModalOpen, setContinentsModalOpen] = useState(false);
  const [newContinentName, setNewContinentName] = useState('');

  // Country Add/Edit Modal
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [editingCountry, setEditingCountry] = useState<WorldPlaceCountry | null>(null);
  const [countryNameInput, setCountryNameInput] = useState('');
  const [entityTypeInput, setEntityTypeInput] = useState<PlaceEntityType>('kingdom');
  const [continentIdInput, setContinentIdInput] = useState('');
  const [overviewInput, setOverviewInput] = useState('');
  const [loreNotesInput, setLoreNotesInput] = useState('');

  // City Add/Edit Modal
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [editingCity, setEditingCity] = useState<WorldPlaceCity | null>(null);
  const [cityNameInput, setCityNameInput] = useState('');
  const [cityDescInput, setCityDescInput] = useState('');

  const lastCreateTriggerRef = useRef(createTrigger);

  useEffect(() => {
    setWorldNameDraft(places.worldName);
  }, [places.worldName]);

  const activeCountry = useMemo(
    () => places.countries.find((c) => c.id === activeCountryId) || null,
    [places.countries, activeCountryId]
  );

  useBackLayer({
    id: 'world-places-city-modal',
    tier: 'overlay',
    priority: 75,
    active: cityModalOpen,
    onBack: () => setCityModalOpen(false),
  });

  useBackLayer({
    id: 'world-places-country-modal',
    tier: 'overlay',
    priority: 70,
    active: countryModalOpen,
    onBack: () => setCountryModalOpen(false),
  });

  useBackLayer({
    id: 'world-places-continents-modal',
    tier: 'overlay',
    priority: 70,
    active: continentsModalOpen,
    onBack: () => setContinentsModalOpen(false),
  });

  useBackLayer({
    id: 'world-places-country-detail',
    tier: 'subview',
    priority: 25,
    active: Boolean(activeCountry),
    onBack: () => setActiveCountryId(null),
  });

  const openCreateCountryModal = () => {
    setEditingCountry(null);
    setCountryNameInput('');
    setEntityTypeInput('kingdom');
    setContinentIdInput(
      selectedContinentId !== 'all' ? selectedContinentId : ''
    );
    setOverviewInput('');
    setLoreNotesInput('');
    setCountryModalOpen(true);
  };

  const openEditCountryModal = (country: WorldPlaceCountry) => {
    setEditingCountry(country);
    setCountryNameInput(country.name);
    setEntityTypeInput(country.entityType);
    setContinentIdInput(country.continentId || '');
    setOverviewInput(country.overview);
    setLoreNotesInput(country.loreNotes);
    setCountryModalOpen(true);
  };

  const openCreateCityModal = () => {
    setEditingCity(null);
    setCityNameInput('');
    setCityDescInput('');
    setCityModalOpen(true);
  };

  const openEditCityModal = (city: WorldPlaceCity) => {
    setEditingCity(city);
    setCityNameInput(city.name);
    setCityDescInput(city.description);
    setCityModalOpen(true);
  };

  useEffect(() => {
    if (createTrigger > lastCreateTriggerRef.current) {
      lastCreateTriggerRef.current = createTrigger;
      openCreateCountryModal();
    }
  }, [createTrigger]);

  const handleSaveWorldName = async () => {
    setEditingWorldName(false);
    const cleaned = worldNameDraft.trim();
    if (cleaned === places.worldName) return;
    await onUpdateWorldData((prev) => ({
      ...prev,
      places: { ...prev.places, worldName: cleaned },
    }));
  };

  const handleAddContinent = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newContinentName.trim();
    if (!clean) return;
    const item = { id: `cont-${Date.now()}`, name: clean };
    await onUpdateWorldData((prev) => ({
      ...prev,
      places: {
        ...prev.places,
        continents: [...prev.places.continents, item],
      },
    }));
    setNewContinentName('');
  };

  const handleDeleteContinent = async (continentId: string) => {
    await onUpdateWorldData((prev) => ({
      ...prev,
      places: {
        ...prev.places,
        continents: prev.places.continents.filter((c) => c.id !== continentId),
        countries: prev.places.countries.map((co) =>
          co.continentId === continentId ? { ...co, continentId: undefined } : co
        ),
      },
    }));
    if (selectedContinentId === continentId) {
      setSelectedContinentId('all');
    }
  };

  const handleSaveCountry = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = countryNameInput.trim();
    if (!clean) return;
    const now = Date.now();
    const record: WorldPlaceCountry = {
      id: editingCountry
        ? editingCountry.id
        : `place-${now}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      entityType: entityTypeInput,
      continentId: continentIdInput || undefined,
      overview: overviewInput.trim(),
      loreNotes: loreNotesInput.trim(),
      cities: editingCountry ? editingCountry.cities : [],
      createdAt: editingCountry ? editingCountry.createdAt : now,
      updatedAt: now,
    };

    await onUpdateWorldData((prev) => {
      const exists = prev.places.countries.some((c) => c.id === record.id);
      return {
        ...prev,
        places: {
          ...prev.places,
          countries: exists
            ? prev.places.countries.map((c) => (c.id === record.id ? record : c))
            : [record, ...prev.places.countries],
        },
      };
    });
    setCountryModalOpen(false);
  };

  const handleDeleteCountry = async (countryId: string) => {
    await onUpdateWorldData((prev) => ({
      ...prev,
      places: {
        ...prev.places,
        countries: prev.places.countries.filter((c) => c.id !== countryId),
      },
    }));
    setCountryModalOpen(false);
    if (activeCountryId === countryId) {
      setActiveCountryId(null);
    }
  };

  const handleSaveCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCountry) return;
    const clean = cityNameInput.trim();
    if (!clean) return;
    const record: WorldPlaceCity = {
      id: editingCity ? editingCity.id : `city-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: clean,
      description: cityDescInput.trim(),
    };

    await onUpdateWorldData((prev) => ({
      ...prev,
      places: {
        ...prev.places,
        countries: prev.places.countries.map((co) => {
          if (co.id !== activeCountry.id) return co;
          const exists = co.cities.some((ct) => ct.id === record.id);
          return {
            ...co,
            updatedAt: Date.now(),
            cities: exists
              ? co.cities.map((ct) => (ct.id === record.id ? record : ct))
              : [...co.cities, record],
          };
        }),
      },
    }));
    setCityModalOpen(false);
  };

  const handleDeleteCity = async (cityId: string) => {
    if (!activeCountry) return;
    await onUpdateWorldData((prev) => ({
      ...prev,
      places: {
        ...prev.places,
        countries: prev.places.countries.map((co) =>
          co.id === activeCountry.id
            ? {
                ...co,
                updatedAt: Date.now(),
                cities: co.cities.filter((ct) => ct.id !== cityId),
              }
            : co
        ),
      },
    }));
  };

  const filteredMatches = useMemo(
    () => filterWorldPlaces(places.countries, searchQuery, selectedContinentId),
    [places.countries, searchQuery, selectedContinentId]
  );

  const continentMap = useMemo(
    () => new Map(places.continents.map((c) => [c.id, c.name])),
    [places.continents]
  );

  const continentsModal =
    continentsModalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => setContinentsModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
              style={{
                backgroundColor: 'var(--q-elevated)',
                color: 'var(--q-ink)',
                border: '1px solid var(--q-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">{t.world.continentsTitle}</h2>
                <button
                  type="button"
                  onClick={() => setContinentsModalOpen(false)}
                  aria-label={t.editor.close}
                  className="flex h-9 w-9 items-center justify-center rounded-lg"
                  style={{ color: 'var(--q-muted)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleAddContinent} autoComplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" className="flex items-center gap-2">
                <input
                  type="text"
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  data-testid="world-continent-input"
                  value={newContinentName}
                  onChange={(e) => setNewContinentName(e.target.value)}
                  placeholder={t.world.addContinentPlaceholder}
                  className="flex-1 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                />
                <button
                  type="submit"
                  data-testid="world-continent-add-btn"
                  className="min-h-[42px] rounded-xl px-4 text-xs font-semibold text-white shrink-0"
                  style={{ backgroundColor: '#2563EB' }}
                >
                  {t.world.addContinentBtn}
                </button>
              </form>

              {places.continents.length > 0 && (
                <div className="space-y-2">
                  {places.continents.map((cont) => (
                    <div
                      key={cont.id}
                      className="flex items-center justify-between rounded-xl px-3.5 py-2.5"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                      }}
                    >
                      <span className="text-sm font-medium">{cont.name}</span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteContinent(cont.id)}
                        aria-label={`${lang === 'ar' ? 'حذف' : 'Delete'} ${cont.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  const countryModal =
    countryModalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            data-testid="world-country-modal-backdrop"
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => setCountryModalOpen(false)}
          >
            <form
              data-testid="world-country-modal-form"
              onSubmit={handleSaveCountry}
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-form-type="other"
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
              style={{
                backgroundColor: 'var(--q-elevated)',
                color: 'var(--q-ink)',
                border: '1px solid var(--q-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">
                  {editingCountry ? t.world.editCountry : t.world.addCountry}
                </h2>
                <div className="flex items-center gap-1">
                  {editingCountry && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteCountry(editingCountry.id)}
                      aria-label={t.world.deleteCountry}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCountryModalOpen(false)}
                    aria-label={t.editor.close}
                    className="flex h-9 w-9 items-center justify-center rounded-lg"
                    style={{ color: 'var(--q-muted)' }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.countryNameLabel} *
                </label>
                <input
                  type="text"
                  required
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  data-testid="world-country-name-input"
                  value={countryNameInput}
                  onChange={(e) => setCountryNameInput(e.target.value)}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.entityTypeLabel}
                </span>
                <div className="flex flex-wrap gap-2">
                  {ENTITY_TYPES.map((et) => {
                    const active = entityTypeInput === et;
                    return (
                      <button
                        key={et}
                        type="button"
                        onClick={() => setEntityTypeInput(et)}
                        className="min-h-[36px] rounded-xl px-3 text-xs font-medium transition-colors"
                        style={{
                          backgroundColor: active ? '#2563EB' : 'var(--q-bg)',
                          color: active ? '#FFFFFF' : 'var(--q-ink)',
                          border: active ? '1px solid #2563EB' : '1px solid var(--q-border)',
                        }}
                      >
                        {getEntityTypeLabel(et, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {places.continents.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                    {t.world.continentLabel}
                  </label>
                  <select
                    value={continentIdInput}
                    onChange={(e) => setContinentIdInput(e.target.value)}
                    className="w-full rounded-xl px-3.5 py-2.5 text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                      color: 'var(--q-ink)',
                    }}
                  >
                    <option value="">{t.world.noContinent}</option>
                    {places.continents.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.countryOverviewLabel}
                </label>
                <input
                  type="text"
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  value={overviewInput}
                  onChange={(e) => setOverviewInput(e.target.value)}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.countryLoreLabel}
                </label>
                <textarea
                  rows={3}
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  value={loreNotesInput}
                  onChange={(e) => setLoreNotesInput(e.target.value)}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none resize-y"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCountryModalOpen(false)}
                  className="min-h-[42px] rounded-xl px-4 text-sm font-medium"
                  style={{ color: 'var(--q-muted)' }}
                >
                  {t.editor.cancel}
                </button>
                <button
                  type="submit"
                  data-testid="world-country-save-btn"
                  className="min-h-[42px] rounded-xl px-5 text-sm font-medium text-white"
                  style={{ backgroundColor: '#2563EB' }}
                >
                  {t.editor.save}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )
      : null;

  const cityModal =
    cityModalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => setCityModalOpen(false)}
          >
            <form
              onSubmit={handleSaveCity}
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-form-type="other"
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
              style={{
                backgroundColor: 'var(--q-elevated)',
                color: 'var(--q-ink)',
                border: '1px solid var(--q-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">{t.world.addCity}</h2>
                <button
                  type="button"
                  onClick={() => setCityModalOpen(false)}
                  aria-label={t.editor.close}
                  className="flex h-9 w-9 items-center justify-center rounded-lg"
                  style={{ color: 'var(--q-muted)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.cityNameLabel} *
                </label>
                <input
                  type="text"
                  required
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  data-testid="world-city-name-input"
                  value={cityNameInput}
                  onChange={(e) => setCityNameInput(e.target.value)}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.cityDescLabel}
                </label>
                <textarea
                  rows={3}
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  value={cityDescInput}
                  onChange={(e) => setCityDescInput(e.target.value)}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none resize-y"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCityModalOpen(false)}
                  className="min-h-[42px] rounded-xl px-4 text-sm font-medium"
                  style={{ color: 'var(--q-muted)' }}
                >
                  {t.editor.cancel}
                </button>
                <button
                  type="submit"
                  data-testid="world-city-save-btn"
                  className="min-h-[42px] rounded-xl px-5 text-sm font-medium text-white"
                  style={{ backgroundColor: '#2563EB' }}
                >
                  {t.editor.save}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )
      : null;

  // Country Detail View
  if (activeCountry) {
    const continentName = activeCountry.continentId
      ? continentMap.get(activeCountry.continentId)
      : undefined;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveCountryId(null)}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-[#3B82F6] hover:opacity-80"
          >
            {lang === 'ar' ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            <span>{t.world.backToPlaces}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEditCountryModal(activeCountry)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--q-card)',
                border: '1px solid var(--q-border)',
                color: 'var(--q-ink)',
              }}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{t.world.editCountry}</span>
            </button>
            <button
              type="button"
              onClick={openCreateCityModal}
              data-testid="world-add-city-btn"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-white"
              style={{ backgroundColor: '#2563EB' }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.world.addCity}</span>
            </button>
          </div>
        </div>

        {/* Country Header Lore Card */}
        <div
          className="origami-card rounded-2xl p-5 space-y-3"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <span className="origami-corner" aria-hidden="true" />
          <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--q-muted)' }}>
            <span className="font-semibold text-[#3B82F6]">
              {getEntityTypeLabel(activeCountry.entityType, lang)}
            </span>
            {continentName && (
              <>
                <span aria-hidden="true">·</span>
                <span>{continentName}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {activeCountry.cities.length === 1
                ? lang === 'ar'
                  ? '1 مدينة / معلم'
                  : '1 city'
                : `${activeCountry.cities.length} ${t.world.citiesUnit}`}
            </span>
          </div>
          <h2 className="text-xl font-bold" style={{ color: 'var(--q-ink)' }}>
            {activeCountry.name}
          </h2>
          {activeCountry.overview && (
            <p className="text-sm font-medium" style={{ color: 'var(--q-ink)' }}>
              {activeCountry.overview}
            </p>
          )}
          {activeCountry.loreNotes && (
            <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--q-muted)' }}>
              {activeCountry.loreNotes}
            </p>
          )}
        </div>

        {/* Cities & Landmarks List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--q-ink)' }}>
              <Building2 className="h-4 w-4 text-[#3B82F6]" />
              <span>{t.world.citiesTitle}</span>
            </h3>
          </div>

          {activeCountry.cities.length === 0 ? (
            <div
              className="rounded-2xl p-6 text-center text-xs sm:text-sm"
              style={{
                backgroundColor: 'var(--q-card)',
                border: '1px solid var(--q-border)',
                color: 'var(--q-muted)',
              }}
            >
              {t.world.emptyCities}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeCountry.cities.map((city) => (
                <div
                  key={city.id}
                  data-testid={`world-city-card-${city.id}`}
                  className="rounded-2xl p-4 flex items-start justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--q-card)',
                    border: '1px solid var(--q-border)',
                  }}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#3B82F6] shrink-0" />
                      <h4 className="text-sm font-bold truncate" style={{ color: 'var(--q-ink)' }}>
                        {city.name}
                      </h4>
                    </div>
                    {city.description && (
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                        {city.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditCityModal(city)}
                      aria-label={`${t.editor.dockEdit} ${city.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg"
                      style={{ color: 'var(--q-muted)' }}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCity(city.id)}
                      aria-label={`${t.editor.close} ${city.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {countryModal}
        {cityModal}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToHub}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-[#3B82F6] hover:opacity-80"
        >
          {lang === 'ar' ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
          <span>{t.world.backToHub}</span>
          <span style={{ color: 'var(--q-muted)' }}>/</span>
          <span style={{ color: 'var(--q-ink)' }}>{t.world.placesTitle}</span>
        </button>

        <button
          type="button"
          data-testid="world-manage-continents-btn"
          onClick={() => setContinentsModalOpen(true)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
            color: 'var(--q-ink)',
          }}
        >
          <Compass className="h-3.5 w-3.5 text-[#3B82F6]" />
          <span>{t.world.manageContinents}</span>
        </button>
      </div>

      {/* Editable World Name Header Banner */}
      <div
        className="origami-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--q-card)',
          border: '1px solid var(--q-border)',
        }}
      >
        <span className="origami-corner" aria-hidden="true" />
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0"
            style={{
              backgroundColor: 'rgba(37, 99, 235, 0.14)',
              color: '#3B82F6',
            }}
          >
            <Globe2 className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="block text-[11px] font-medium" style={{ color: 'var(--q-muted)' }}>
              {t.world.worldNameLabel}
            </span>
            {editingWorldName ? (
              <input
                type="text"
                autoFocus
                {...ANTI_AUTOFILL_INPUT_PROPS}
                data-testid="world-name-input"
                value={worldNameDraft}
                onChange={(e) => setWorldNameDraft(e.target.value)}
                onBlur={() => void handleSaveWorldName()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveWorldName();
                  }
                }}
                placeholder={t.world.worldNamePlaceholder}
                className="mt-0.5 w-full rounded-lg px-2.5 py-1 text-base font-bold outline-none"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid #2563EB',
                  color: 'var(--q-ink)',
                }}
              />
            ) : (
              <button
                type="button"
                data-testid="world-name-banner-btn"
                onClick={() => setEditingWorldName(true)}
                className="text-start text-base sm:text-lg font-bold truncate w-full hover:opacity-80"
                style={{ color: places.worldName ? 'var(--q-ink)' : 'var(--q-muted)' }}
              >
                {places.worldName || t.world.worldNamePlaceholder}
              </button>
            )}
          </div>
        </div>
        {!editingWorldName && (
          <button
            type="button"
            onClick={() => setEditingWorldName(true)}
            aria-label={t.world.worldNameLabel}
            className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0"
            style={{ color: 'var(--q-muted)' }}
          >
            <Edit3 className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Instant Search Bar across Countries & Nested Cities */}
      <div
        className="flex items-center gap-2 rounded-2xl px-3.5 py-2.5"
        style={{
          backgroundColor: 'var(--q-card)',
          border: '1px solid var(--q-border)',
        }}
      >
        <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
        <input
          type="text"
          {...ANTI_AUTOFILL_INPUT_PROPS}
          data-testid="world-places-search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.world.searchPlaces}
          className="flex-1 bg-transparent text-sm outline-none"
          style={{ color: 'var(--q-ink)' }}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label={t.editor.close}
            style={{ color: 'var(--q-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Conditional Continents Filter Bar (rendered ONLY if continents exist) */}
      {places.continents.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedContinentId('all')}
            className="min-h-[36px] rounded-full px-3.5 text-xs font-medium whitespace-nowrap"
            style={{
              backgroundColor: selectedContinentId === 'all' ? '#2563EB' : 'var(--q-card)',
              color: selectedContinentId === 'all' ? '#FFFFFF' : 'var(--q-ink)',
              border:
                selectedContinentId === 'all'
                  ? '1px solid #2563EB'
                  : '1px solid var(--q-border)',
            }}
          >
            {t.world.allContinents}
          </button>
          {places.continents.map((cont) => (
            <button
              key={cont.id}
              type="button"
              onClick={() => setSelectedContinentId(cont.id)}
              className="min-h-[36px] rounded-full px-3.5 text-xs font-medium whitespace-nowrap"
              style={{
                backgroundColor: selectedContinentId === cont.id ? '#2563EB' : 'var(--q-card)',
                color: selectedContinentId === cont.id ? '#FFFFFF' : 'var(--q-ink)',
                border:
                  selectedContinentId === cont.id
                    ? '1px solid #2563EB'
                    : '1px solid var(--q-border)',
              }}
            >
              {cont.name}
            </button>
          ))}
        </div>
      )}

      {/* Countries / Kingdoms Grid */}
      {filteredMatches.length === 0 ? (
        <div
          className="rounded-2xl p-8 text-center space-y-2"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <Globe2 className="h-8 w-8 mx-auto opacity-50" style={{ color: 'var(--q-muted)' }} />
          <p className="text-sm" style={{ color: 'var(--q-muted)' }}>
            {places.countries.length === 0 ? t.world.emptyPlaces : t.searchNoResults}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredMatches.map(({ country, matchedCities }) => {
            const continentName = country.continentId
              ? continentMap.get(country.continentId)
              : undefined;
            return (
              <button
                key={country.id}
                type="button"
                data-testid={`world-country-card-${country.id}`}
                onClick={() => setActiveCountryId(country.id)}
                className="origami-card q-press rounded-2xl p-4 sm:p-5 text-start space-y-2.5 transition-colors hover:border-[#2563EB]/60"
                style={{
                  backgroundColor: 'var(--q-card)',
                  border: '1px solid var(--q-border)',
                }}
              >
                <span className="origami-corner" aria-hidden="true" />
                <div className="flex items-center justify-between gap-2 pe-6 text-xs" style={{ color: 'var(--q-muted)' }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-[#3B82F6] shrink-0">
                      {getEntityTypeLabel(country.entityType, lang)}
                    </span>
                    {continentName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{continentName}</span>
                      </>
                    )}
                  </div>
                  <span className="tabular-nums shrink-0">
                    {country.cities.length === 1
                      ? lang === 'ar'
                        ? '1 مدينة / معلم'
                        : '1 city'
                      : `${country.cities.length} ${t.world.citiesUnit}`}
                  </span>
                </div>

                <h3 className="text-base font-bold" style={{ color: 'var(--q-ink)' }}>
                  {country.name}
                </h3>

                {country.overview && (
                  <p className="text-xs line-clamp-2 leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                    {country.overview}
                  </p>
                )}

                {searchQuery.trim() && matchedCities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {matchedCities.map((ct) => (
                      <span
                        key={ct.id}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] text-[#3B82F6]"
                        style={{
                          backgroundColor: 'rgba(37, 99, 235, 0.12)',
                        }}
                      >
                        <MapPin className="h-3 w-3" />
                        <span>{ct.name}</span>
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {continentsModal}
      {countryModal}
    </div>
  );
};
