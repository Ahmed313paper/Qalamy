import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  MapPin,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  CharacterRole,
  CharacterStatus,
  Language,
  NotebookWorldData,
  WorldCalendarConfig,
  WorldCharacter,
  WorldCustomDate,
  WorldParentRef,
} from '../../types/qalami';
import { TRANSLATIONS } from '../../utils/i18n';
import {
  ANTI_AUTOFILL_INPUT_PROPS,
  NUMERIC_ANTI_AUTOFILL_PROPS,
} from '../../utils/autofillGuard';
import {
  calculateCharacterAge,
  compressPortraitImage,
  filterCharacters,
  formatWorldDate,
  getCharacterInitials,
  getRoleLabel,
  getStatusLabel,
} from '../../utils/worldBible';
import { useBackLayer } from '../../hooks/useAndroidBackGuard';

interface WorldCharactersViewProps {
  worldData: NotebookWorldData;
  lang: Language;
  createTrigger?: number;
  onUpdateWorldData: (updater: (prev: NotebookWorldData) => NotebookWorldData) => Promise<void>;
  onBackToHub: () => void;
}

const STATUS_DOT_COLOR: Record<CharacterStatus, string> = {
  alive: '#10B981',
  dead: '#EF4444',
  unknown: '#F59E0B',
};

interface DateEditorRowProps {
  label: string;
  value?: WorldCustomDate;
  config: WorldCalendarConfig;
  lang: Language;
  onChange: (next?: WorldCustomDate) => void;
}

const CustomDateSelector: React.FC<DateEditorRowProps> = ({
  label,
  value,
  config,
  lang,
  onChange,
}) => {
  const t = TRANSLATIONS[lang];
  const months = config.months;
  const activeMonthIdx = value ? Math.max(0, Math.min(months.length - 1, value.monthIndex)) : 0;
  const maxDays = months[activeMonthIdx]?.days || 30;

  const enableDate = () => {
    onChange({
      year: config.currentStoryYear,
      monthIndex: 0,
      day: 1,
      isPreEra: false,
    });
  };

  return (
    <div
      className="rounded-xl p-3 space-y-2.5"
      style={{
        backgroundColor: 'var(--q-bg)',
        border: '1px solid var(--q-border)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--q-ink)' }}>
          <Calendar className="h-3.5 w-3.5 text-[#3B82F6]" />
          <span>{label}</span>
        </span>
        {value ? (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="text-xs font-medium text-rose-400 hover:opacity-80"
          >
            {t.world.clearDate}
          </button>
        ) : (
          <button
            type="button"
            onClick={enableDate}
            className="text-xs font-medium text-[#3B82F6] hover:opacity-80"
          >
            + {t.world.setDate}
          </button>
        )}
      </div>

      {value && (
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <label className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
              {t.world.yearLabel}
            </label>
            <input
              type="number"
              min={1}
              {...NUMERIC_ANTI_AUTOFILL_PROPS}
              value={value.year}
              onChange={(e) =>
                onChange({
                  ...value,
                  year: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                })
              }
              className="w-full rounded-lg px-2.5 py-2 text-xs tabular-nums outline-none"
              style={{
                backgroundColor: 'var(--q-card)',
                border: '1px solid var(--q-border)',
                color: 'var(--q-ink)',
              }}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
              {t.world.monthLabel}
            </label>
            <select
              value={activeMonthIdx}
              onChange={(e) => {
                const nextIdx = Number(e.target.value);
                const nextMax = months[nextIdx]?.days || 30;
                onChange({
                  ...value,
                  monthIndex: nextIdx,
                  day: Math.min(value.day, nextMax),
                });
              }}
              className="w-full rounded-lg px-2 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--q-card)',
                border: '1px solid var(--q-border)',
                color: 'var(--q-ink)',
              }}
            >
              {months.map((m, idx) => (
                <option key={m.id} value={idx}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
              {t.world.dayLabel}
            </label>
            <input
              type="number"
              min={1}
              max={maxDays}
              {...NUMERIC_ANTI_AUTOFILL_PROPS}
              value={value.day}
              onChange={(e) =>
                onChange({
                  ...value,
                  day: Math.max(1, Math.min(maxDays, Math.floor(Number(e.target.value) || 1))),
                })
              }
              className="w-full rounded-lg px-2.5 py-2 text-xs tabular-nums outline-none"
              style={{
                backgroundColor: 'var(--q-card)',
                border: '1px solid var(--q-border)',
                color: 'var(--q-ink)',
              }}
            />
          </div>

          {config.enablePreEra && (
            <label className="col-span-3 flex items-center gap-2 text-xs pt-0.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(value.isPreEra)}
                onChange={(e) => onChange({ ...value, isPreEra: e.target.checked })}
                className="accent-[#2563EB] h-3.5 w-3.5"
              />
              <span style={{ color: 'var(--q-muted)' }}>
                {t.world.preEraLabel} ({config.preEraAbbreviation})
              </span>
            </label>
          )}
        </div>
      )}
    </div>
  );
};

export const WorldCharactersView: React.FC<WorldCharactersViewProps> = ({
  worldData,
  lang,
  createTrigger = 0,
  onUpdateWorldData,
  onBackToHub,
}) => {
  const t = TRANSLATIONS[lang];
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | CharacterRole>('all');
  const [modalOpen, setModalOpen] = useState(false);

  useBackLayer({
    id: 'world-character-modal',
    tier: 'overlay',
    priority: 70,
    active: modalOpen,
    onBack: () => setModalOpen(false),
  });
  const [editingChar, setEditingChar] = useState<WorldCharacter | null>(null);

  // Form state
  const [nameInput, setNameInput] = useState('');
  const [portraitInput, setPortraitInput] = useState<string | undefined>(undefined);
  const [roleInput, setRoleInput] = useState<CharacterRole | undefined>(undefined);
  const [statusInput, setStatusInput] = useState<CharacterStatus>('alive');
  const [birthDateInput, setBirthDateInput] = useState<WorldCustomDate | undefined>(undefined);
  const [deathDateInput, setDeathDateInput] = useState<WorldCustomDate | undefined>(undefined);
  const [fatherMode, setFatherMode] = useState<'pick' | 'text'>('pick');
  const [fatherCharId, setFatherCharId] = useState('');
  const [fatherText, setFatherText] = useState('');
  const [motherMode, setMotherMode] = useState<'pick' | 'text'>('pick');
  const [motherCharId, setMotherCharId] = useState('');
  const [motherText, setMotherText] = useState('');
  const [familyNameInput, setFamilyNameInput] = useState('');
  const [titlesInput, setTitlesInput] = useState('');
  const [homelandMode, setHomelandMode] = useState<'none' | 'place' | 'custom'>('none');
  const [homelandPlaceKey, setHomelandPlaceKey] = useState('');
  const [homelandTextInput, setHomelandTextInput] = useState('');
  const [notesInput, setNotesInput] = useState('');

  const portraitFileRef = useRef<HTMLInputElement>(null);
  const lastCreateTriggerRef = useRef(createTrigger);

  const openCreateModal = () => {
    setEditingChar(null);
    setNameInput('');
    setPortraitInput(undefined);
    setRoleInput(undefined);
    setStatusInput('alive');
    setBirthDateInput(undefined);
    setDeathDateInput(undefined);
    setFatherMode('pick');
    setFatherCharId('');
    setFatherText('');
    setMotherMode('pick');
    setMotherCharId('');
    setMotherText('');
    setFamilyNameInput('');
    setTitlesInput('');
    setHomelandMode('none');
    setHomelandPlaceKey('');
    setHomelandTextInput('');
    setNotesInput('');
    setModalOpen(true);
  };

  const openEditModal = (ch: WorldCharacter) => {
    setEditingChar(ch);
    setNameInput(ch.name);
    setPortraitInput(ch.portraitDataUrl);
    setRoleInput(ch.role);
    setStatusInput(ch.status);
    setBirthDateInput(ch.birthDate);
    setDeathDateInput(ch.deathDate);

    if (ch.father?.text && !ch.father.characterId) {
      setFatherMode('text');
      setFatherText(ch.father.text);
      setFatherCharId('');
    } else {
      setFatherMode('pick');
      setFatherCharId(ch.father?.characterId || '');
      setFatherText('');
    }

    if (ch.mother?.text && !ch.mother.characterId) {
      setMotherMode('text');
      setMotherText(ch.mother.text);
      setMotherCharId('');
    } else {
      setMotherMode('pick');
      setMotherCharId(ch.mother?.characterId || '');
      setMotherText('');
    }

    setFamilyNameInput(ch.familyName || '');
    setTitlesInput((ch.titles || []).join('، '));

    if (ch.homelandPlaceId) {
      setHomelandMode('place');
      setHomelandPlaceKey(
        ch.homelandCityId
          ? `city:${ch.homelandPlaceId}:${ch.homelandCityId}`
          : `country:${ch.homelandPlaceId}`
      );
      setHomelandTextInput('');
    } else if (ch.homelandText) {
      setHomelandMode('custom');
      setHomelandPlaceKey('');
      setHomelandTextInput(ch.homelandText);
    } else {
      setHomelandMode('none');
      setHomelandPlaceKey('');
      setHomelandTextInput('');
    }

    setNotesInput(ch.notes || '');
    setModalOpen(true);
  };

  useEffect(() => {
    if (createTrigger > lastCreateTriggerRef.current) {
      lastCreateTriggerRef.current = createTrigger;
      openCreateModal();
    }
  }, [createTrigger]);

  const filteredCharacters = useMemo(
    () => filterCharacters(worldData.characters, searchQuery, roleFilter),
    [worldData.characters, searchQuery, roleFilter]
  );

  const charById = useMemo(
    () => new Map(worldData.characters.map((c) => [c.id, c])),
    [worldData.characters]
  );

  const homelandOptions = useMemo(() => {
    const opts: Array<{ key: string; label: string }> = [];
    for (const country of worldData.places.countries) {
      opts.push({ key: `country:${country.id}`, label: country.name });
      for (const city of country.cities) {
        opts.push({
          key: `city:${country.id}:${city.id}`,
          label: `${city.name} — ${country.name}`,
        });
      }
    }
    return opts;
  }, [worldData.places.countries]);

  const resolveHomelandDisplay = (ch: WorldCharacter): string => {
    if (ch.homelandPlaceId) {
      const country = worldData.places.countries.find((c) => c.id === ch.homelandPlaceId);
      if (country) {
        if (ch.homelandCityId) {
          const city = country.cities.find((ct) => ct.id === ch.homelandCityId);
          if (city) return `${city.name}، ${country.name}`;
        }
        return country.name;
      }
    }
    return ch.homelandText || '';
  };

  const handlePortraitPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressPortraitImage(file);
      setPortraitInput(compressed);
    } catch {
      // Ignore invalid portrait file
    }
  };

  const handleSaveCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    if (!cleanName) return;

    const father: WorldParentRef | undefined =
      fatherMode === 'pick'
        ? fatherCharId
          ? { characterId: fatherCharId }
          : undefined
        : fatherText.trim()
          ? { text: fatherText.trim() }
          : undefined;

    const mother: WorldParentRef | undefined =
      motherMode === 'pick'
        ? motherCharId
          ? { characterId: motherCharId }
          : undefined
        : motherText.trim()
          ? { text: motherText.trim() }
          : undefined;

    let homelandPlaceId: string | undefined;
    let homelandCityId: string | undefined;
    let homelandText: string | undefined;
    if (homelandMode === 'place' && homelandPlaceKey) {
      const parts = homelandPlaceKey.split(':');
      if (parts[0] === 'country') {
        homelandPlaceId = parts[1];
      } else if (parts[0] === 'city') {
        homelandPlaceId = parts[1];
        homelandCityId = parts[2];
      }
    } else if (homelandMode === 'custom' && homelandTextInput.trim()) {
      homelandText = homelandTextInput.trim();
    }

    const titles = titlesInput
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const now = Date.now();
    const record: WorldCharacter = {
      id: editingChar ? editingChar.id : `char-${now}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      portraitDataUrl: portraitInput,
      role: roleInput,
      status: statusInput,
      birthDate: birthDateInput,
      deathDate: statusInput === 'dead' ? deathDateInput : undefined,
      father,
      mother,
      familyName: familyNameInput.trim() || undefined,
      titles,
      homelandPlaceId,
      homelandCityId,
      homelandText,
      notes: notesInput.trim(),
      createdAt: editingChar ? editingChar.createdAt : now,
      updatedAt: now,
    };

    await onUpdateWorldData((prev) => {
      const exists = prev.characters.some((c) => c.id === record.id);
      return {
        ...prev,
        characters: exists
          ? prev.characters.map((c) => (c.id === record.id ? record : c))
          : [record, ...prev.characters],
      };
    });
    setModalOpen(false);
  };

  const handleDeleteCharacter = async (id: string) => {
    await onUpdateWorldData((prev) => ({
      ...prev,
      characters: prev.characters.filter((c) => c.id !== id),
    }));
    setModalOpen(false);
  };

  const livePreviewAge = useMemo(
    () =>
      calculateCharacterAge(
        {
          status: statusInput,
          birthDate: birthDateInput,
          deathDate: statusInput === 'dead' ? deathDateInput : undefined,
        },
        worldData.calendarConfig,
        lang
      ),
    [statusInput, birthDateInput, deathDateInput, worldData.calendarConfig, lang]
  );

  const otherCharacters = useMemo(
    () => worldData.characters.filter((c) => c.id !== editingChar?.id),
    [worldData.characters, editingChar]
  );

  const renderParentBadge = (label: string, ref?: WorldParentRef) => {
    if (!ref) return null;
    if (ref.characterId) {
      const parent = charById.get(ref.characterId);
      if (!parent) return null;
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openEditModal(parent);
          }}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#3B82F6] transition-colors hover:bg-[#2563EB]/15"
          style={{
            backgroundColor: 'rgba(37, 99, 235, 0.10)',
            border: '1px solid rgba(37, 99, 235, 0.28)',
          }}
        >
          <UserCheck className="h-3 w-3 shrink-0" />
          <span>
            {label}: {parent.name}
          </span>
        </button>
      );
    }
    if (ref.text) {
      return (
        <span
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]"
          style={{
            backgroundColor: 'var(--q-bg)',
            color: 'var(--q-muted)',
            border: '1px solid var(--q-border)',
          }}
        >
          {label}: {ref.text}
        </span>
      );
    }
    return null;
  };

  const characterModal =
    modalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            data-testid="world-character-modal-backdrop"
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => setModalOpen(false)}
          >
            <form
              data-testid="world-character-modal-form"
              onSubmit={handleSaveCharacter}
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
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">
                  {editingChar ? t.world.editCharacter : t.world.addCharacter}
                </h2>
                <div className="flex items-center gap-1">
                  {editingChar && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteCharacter(editingChar.id)}
                      aria-label={t.world.deleteCharacter}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    aria-label={t.editor.close}
                    className="flex h-9 w-9 items-center justify-center rounded-lg"
                    style={{ color: 'var(--q-muted)' }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Portrait + Name Row */}
              <div className="flex items-center gap-4">
                <div className="shrink-0 flex flex-col items-center gap-1.5">
                  {portraitInput ? (
                    <img
                      src={portraitInput}
                      alt={nameInput || t.world.charName}
                      className="h-16 w-16 rounded-2xl object-cover"
                      style={{ border: '1px solid var(--q-border)' }}
                    />
                  ) : (
                    <div
                      className="flex h-16 w-16 items-center justify-center rounded-2xl text-lg font-bold"
                      style={{
                        backgroundColor: 'rgba(37, 99, 235, 0.14)',
                        color: '#3B82F6',
                        border: '1px solid rgba(37, 99, 235, 0.30)',
                      }}
                    >
                      {getCharacterInitials(nameInput)}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => portraitFileRef.current?.click()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3B82F6]"
                    >
                      <Upload className="h-3 w-3" />
                      <span>{t.world.uploadPortrait}</span>
                    </button>
                    {portraitInput && (
                      <button
                        type="button"
                        onClick={() => setPortraitInput(undefined)}
                        className="text-[11px] text-rose-400"
                      >
                        {t.world.removePortrait}
                      </button>
                    )}
                  </div>
                  <input
                    ref={portraitFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePortraitPick}
                    className="hidden"
                  />
                </div>

                <div className="flex-1 space-y-2.5">
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--q-muted)' }}>
                      {t.world.charName} *
                    </label>
                    <input
                      type="text"
                      required
                      {...ANTI_AUTOFILL_INPUT_PROPS}
                      data-testid="world-char-name-input"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder={t.world.charNamePlaceholder}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                        color: 'var(--q-ink)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--q-muted)' }}>
                      {t.world.familyNameLabel}
                    </label>
                    <input
                      type="text"
                      {...ANTI_AUTOFILL_INPUT_PROPS}
                      value={familyNameInput}
                      onChange={(e) => setFamilyNameInput(e.target.value)}
                      placeholder={t.world.familyNamePlaceholder}
                      className="w-full rounded-xl px-3 py-2 text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                        color: 'var(--q-ink)',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Status Pills (Strictly Selectable Pills) */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.statusLabel}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['alive', 'dead', 'unknown'] as CharacterStatus[]).map((st) => {
                    const active = statusInput === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        data-testid={`world-char-status-${st}`}
                        onClick={() => setStatusInput(st)}
                        className="flex min-h-[40px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors"
                        style={{
                          backgroundColor: active ? 'rgba(37, 99, 235, 0.14)' : 'var(--q-bg)',
                          border: active ? '1.5px solid #2563EB' : '1px solid var(--q-border)',
                          color: 'var(--q-ink)',
                        }}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: STATUS_DOT_COLOR[st] }}
                        />
                        <span>{getStatusLabel(st, lang)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Role Selector (Optional) */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.charRole}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['main', 'secondary', 'villain'] as CharacterRole[]).map((role) => {
                    const active = roleInput === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        data-testid={`world-char-role-${role}`}
                        onClick={() => setRoleInput(active ? undefined : role)}
                        className="min-h-[38px] rounded-xl px-3 text-xs font-medium transition-colors"
                        style={{
                          backgroundColor: active ? '#2563EB' : 'var(--q-bg)',
                          border: active ? '1px solid #2563EB' : '1px solid var(--q-border)',
                          color: active ? '#FFFFFF' : 'var(--q-ink)',
                        }}
                      >
                        {getRoleLabel(role, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Birth & Conditional Death Dates + Live Smart Age Preview */}
              <div className="space-y-2.5">
                <CustomDateSelector
                  label={t.world.charBirthDate}
                  value={birthDateInput}
                  config={worldData.calendarConfig}
                  lang={lang}
                  onChange={setBirthDateInput}
                />

                {statusInput === 'dead' && (
                  <CustomDateSelector
                    label={t.world.charDeathDate}
                    value={deathDateInput}
                    config={worldData.calendarConfig}
                    lang={lang}
                    onChange={setDeathDateInput}
                  />
                )}

                {livePreviewAge.label && (
                  <div
                    data-testid="world-char-age-preview"
                    className="flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-medium tabular-nums"
                    style={{
                      backgroundColor: 'rgba(37, 99, 235, 0.10)',
                      border: '1px solid rgba(37, 99, 235, 0.25)',
                      color: '#3B82F6',
                    }}
                  >
                    <span>
                      {t.world.ageLabel} ({t.world.yearPrefix} {worldData.calendarConfig.currentStoryYear})
                    </span>
                    <span className="font-bold">{livePreviewAge.label}</span>
                  </div>
                )}
              </div>

              {/* Hybrid Parents: Father & Mother */}
              <div className="space-y-2.5">
                <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.parentsTitle}
                </span>
                {[
                  {
                    key: 'father',
                    label: t.world.fatherLabel,
                    mode: fatherMode,
                    setMode: setFatherMode,
                    charId: fatherCharId,
                    setCharId: setFatherCharId,
                    textVal: fatherText,
                    setTextVal: setFatherText,
                  },
                  {
                    key: 'mother',
                    label: t.world.motherLabel,
                    mode: motherMode,
                    setMode: setMotherMode,
                    charId: motherCharId,
                    setCharId: setMotherCharId,
                    textVal: motherText,
                    setTextVal: setMotherText,
                  },
                ].map((parent) => {
                  const linkedTarget =
                    parent.mode === 'pick' && parent.charId
                      ? charById.get(parent.charId)
                      : undefined;
                  return (
                    <div
                      key={parent.key}
                      className="rounded-xl p-3 space-y-2"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{parent.label}</span>
                        <div className="flex items-center gap-1 rounded-lg p-0.5" style={{ backgroundColor: 'var(--q-card)' }}>
                          <button
                            type="button"
                            onClick={() => parent.setMode('pick')}
                            className="rounded-md px-2 py-1 text-[11px] font-medium"
                            style={{
                              backgroundColor: parent.mode === 'pick' ? '#2563EB' : 'transparent',
                              color: parent.mode === 'pick' ? '#FFFFFF' : 'var(--q-muted)',
                            }}
                          >
                            {t.world.pickCharacterMode}
                          </button>
                          <button
                            type="button"
                            onClick={() => parent.setMode('text')}
                            className="rounded-md px-2 py-1 text-[11px] font-medium"
                            style={{
                              backgroundColor: parent.mode === 'text' ? '#2563EB' : 'transparent',
                              color: parent.mode === 'text' ? '#FFFFFF' : 'var(--q-muted)',
                            }}
                          >
                            {t.world.freeTextMode}
                          </button>
                        </div>
                      </div>

                      {parent.mode === 'pick' ? (
                        <div className="flex items-center gap-2">
                          <select
                            value={parent.charId}
                            onChange={(e) => parent.setCharId(e.target.value)}
                            className="flex-1 rounded-lg px-2.5 py-2 text-xs outline-none"
                            style={{
                              backgroundColor: 'var(--q-card)',
                              border: '1px solid var(--q-border)',
                              color: 'var(--q-ink)',
                            }}
                          >
                            <option value="">{t.world.selectParentPlaceholder}</option>
                            {otherCharacters.map((oc) => (
                              <option key={oc.id} value={oc.id}>
                                {oc.name}
                                {oc.familyName ? ` (${oc.familyName})` : ''}
                              </option>
                            ))}
                          </select>
                          {linkedTarget && (
                            <button
                              type="button"
                              onClick={() => openEditModal(linkedTarget)}
                              className="shrink-0 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-[#3B82F6]"
                              style={{ backgroundColor: 'rgba(37, 99, 235, 0.14)' }}
                            >
                              {linkedTarget.name}
                            </button>
                          )}
                        </div>
                      ) : (
                        <input
                          type="text"
                          {...ANTI_AUTOFILL_INPUT_PROPS}
                          value={parent.textVal}
                          onChange={(e) => parent.setTextVal(e.target.value)}
                          placeholder={t.world.typeParentPlaceholder}
                          className="w-full rounded-lg px-3 py-2 text-xs outline-none"
                          style={{
                            backgroundColor: 'var(--q-card)',
                            border: '1px solid var(--q-border)',
                            color: 'var(--q-ink)',
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Titles */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.titlesLabel}
                </label>
                <input
                  type="text"
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  value={titlesInput}
                  onChange={(e) => setTitlesInput(e.target.value)}
                  placeholder={t.world.titlesPlaceholder}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                />
              </div>

              {/* Homeland */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.homelandLabel}
                </span>
                <select
                  value={homelandMode === 'place' ? homelandPlaceKey : homelandMode}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'none') {
                      setHomelandMode('none');
                      setHomelandPlaceKey('');
                    } else if (val === 'custom') {
                      setHomelandMode('custom');
                      setHomelandPlaceKey('');
                    } else {
                      setHomelandMode('place');
                      setHomelandPlaceKey(val);
                    }
                  }}
                  className="w-full rounded-xl px-3 py-2.5 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                >
                  <option value="none">{t.world.homelandNone}</option>
                  {homelandOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                  <option value="custom">{t.world.homelandCustom}</option>
                </select>
                {homelandMode === 'custom' && (
                  <input
                    type="text"
                    {...ANTI_AUTOFILL_INPUT_PROPS}
                    value={homelandTextInput}
                    onChange={(e) => setHomelandTextInput(e.target.value)}
                    placeholder={t.world.homelandCustom}
                    className="w-full rounded-xl px-3.5 py-2 text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                      color: 'var(--q-ink)',
                    }}
                  />
                )}
              </div>

              {/* Lightweight Quick Notes */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.notesLabel}
                </label>
                <textarea
                  rows={3}
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder={t.world.notesPlaceholder}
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
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] rounded-xl px-4 text-sm font-medium"
                  style={{ color: 'var(--q-muted)' }}
                >
                  {t.editor.cancel}
                </button>
                <button
                  type="submit"
                  data-testid="world-character-save-btn"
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

  return (
    <div className="space-y-4">
      {/* Sub-section Header + Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToHub}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-[#3B82F6] hover:opacity-80"
        >
          {lang === 'ar' ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
          <span>{t.world.backToHub}</span>
          <span style={{ color: 'var(--q-muted)' }}>/</span>
          <span style={{ color: 'var(--q-ink)' }}>{t.world.charactersTitle}</span>
        </button>
      </div>

      {/* Instant Search Bar */}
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
          data-testid="world-characters-search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.world.searchCharacters}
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

      {/* Role Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {(['all', 'main', 'secondary', 'villain'] as const).map((rf) => {
          const active = roleFilter === rf;
          const label =
            rf === 'all' ? t.world.filterAll : getRoleLabel(rf, lang);
          return (
            <button
              key={rf}
              type="button"
              onClick={() => setRoleFilter(rf)}
              className="min-h-[36px] rounded-full px-3.5 text-xs font-medium whitespace-nowrap transition-colors"
              style={{
                backgroundColor: active ? '#2563EB' : 'var(--q-card)',
                color: active ? '#FFFFFF' : 'var(--q-ink)',
                border: active ? '1px solid #2563EB' : '1px solid var(--q-border)',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Characters List */}
      {filteredCharacters.length === 0 ? (
        <div
          className="rounded-2xl p-8 text-center space-y-2"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <Users className="h-8 w-8 mx-auto opacity-50" style={{ color: 'var(--q-muted)' }} />
          <p className="text-sm" style={{ color: 'var(--q-muted)' }}>
            {worldData.characters.length === 0 ? t.world.emptyCharacters : t.searchNoResults}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredCharacters.map((ch) => {
            const ageInfo = calculateCharacterAge(ch, worldData.calendarConfig, lang);
            const homeland = resolveHomelandDisplay(ch);
            return (
              <article
                key={ch.id}
                data-testid={`world-character-card-${ch.id}`}
                className="origami-card rounded-2xl p-4 space-y-3 text-start transition-colors hover:border-[#2563EB]/60"
                style={{
                  backgroundColor: 'var(--q-card)',
                  border: '1px solid var(--q-border)',
                }}
              >
                <span className="origami-corner" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => openEditModal(ch)}
                  className="w-full text-start space-y-2.5 cursor-pointer"
                >
                  <div className="flex items-start gap-3.5">
                    {ch.portraitDataUrl ? (
                      <img
                        src={ch.portraitDataUrl}
                        alt={ch.name}
                        className="h-14 w-14 rounded-2xl object-cover shrink-0"
                        style={{ border: '1px solid var(--q-border)' }}
                      />
                    ) : (
                      <div
                        className="flex h-14 w-14 items-center justify-center rounded-2xl text-base font-bold shrink-0"
                        style={{
                          backgroundColor: 'rgba(37, 99, 235, 0.14)',
                          color: '#3B82F6',
                          border: '1px solid rgba(37, 99, 235, 0.28)',
                        }}
                      >
                        {getCharacterInitials(ch.name)}
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-1 pe-6">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold truncate" style={{ color: 'var(--q-ink)' }}>
                          {ch.name}
                          {ch.familyName ? ` ${ch.familyName}` : ''}
                        </h3>
                        <span
                          className="inline-flex items-center gap-1.5 text-xs font-medium shrink-0"
                          style={{ color: 'var(--q-ink)' }}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: STATUS_DOT_COLOR[ch.status] }}
                          />
                          <span>{getStatusLabel(ch.status, lang)}</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--q-muted)' }}>
                        {ch.role && <span>{getRoleLabel(ch.role, lang)}</span>}
                        {ch.role && ageInfo.label && <span aria-hidden="true">·</span>}
                        {ageInfo.label && (
                          <span className="tabular-nums font-medium" style={{ color: '#3B82F6' }}>
                            {ageInfo.label}
                          </span>
                        )}
                        {ch.birthDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatWorldDate(ch.birthDate, worldData.calendarConfig)}
                            </span>
                          </>
                        )}
                      </div>

                      {ch.titles.length > 0 && (
                        <p className="text-xs truncate" style={{ color: 'var(--q-muted)' }}>
                          {ch.titles.join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  {ch.notes && (
                    <p className="text-xs line-clamp-2 leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                      {ch.notes}
                    </p>
                  )}
                </button>

                {(homeland || ch.father || ch.mother) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {homeland && (
                      <span
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]"
                        style={{
                          backgroundColor: 'var(--q-bg)',
                          color: 'var(--q-muted)',
                          border: '1px solid var(--q-border)',
                        }}
                      >
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span>{homeland}</span>
                      </span>
                    )}
                    {renderParentBadge(t.world.fatherLabel, ch.father)}
                    {renderParentBadge(t.world.motherLabel, ch.mother)}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {characterModal}
    </div>
  );
};
