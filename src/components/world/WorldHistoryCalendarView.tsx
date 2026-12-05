import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Cake,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Language,
  NotebookWorldData,
  WorldCalendarConfig,
  WorldCalendarMonth,
  WorldCustomDate,
  WorldHistoryEvent,
} from '../../types/qalami';
import { TRANSLATIONS } from '../../utils/i18n';
import {
  ANTI_AUTOFILL_INPUT_PROPS,
  NUMERIC_ANTI_AUTOFILL_PROPS,
} from '../../utils/autofillGuard';
import {
  FIXED_ARABIC_WEEKDAYS,
  FIXED_ENGLISH_WEEKDAYS,
  compareWorldDates,
  createStandardCalendarMonths,
  filterAndSortEvents,
  formatWorldDate,
  formatWorldYear,
  getMonthStartWeekdayOffset,
  isSameWorldDate,
  resizeCalendarMonths,
  toLinearYear,
} from '../../utils/worldBible';
import { useBackLayer } from '../../hooks/useAndroidBackGuard';

interface WorldHistoryCalendarViewProps {
  worldData: NotebookWorldData;
  lang: Language;
  createTrigger?: number;
  onUpdateWorldData: (updater: (prev: NotebookWorldData) => NotebookWorldData) => Promise<void>;
  onBackToHub: () => void;
}

export const WorldHistoryCalendarView: React.FC<WorldHistoryCalendarViewProps> = ({
  worldData,
  lang,
  createTrigger = 0,
  onUpdateWorldData,
  onBackToHub,
}) => {
  const t = TRANSLATIONS[lang];
  const cfg = worldData.calendarConfig;

  const [viewMode, setViewMode] = useState<'calendar' | 'timeline'>('calendar');
  const [searchQuery, setSearchQuery] = useState('');
  const [wizardOpen, setWizardOpen] = useState(!cfg.configured);

  // Calendar Navigation State
  const [viewYear, setViewYear] = useState(cfg.currentStoryYear);
  const [viewPreEra, setViewPreEra] = useState(false);
  const [viewMonthIdx, setViewMonthIdx] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  // Event Add/Edit Modal State
  const [eventModalOpen, setEventModalOpen] = useState(false);

  useBackLayer({
    id: 'world-history-event-modal',
    tier: 'overlay',
    priority: 75,
    active: eventModalOpen,
    onBack: () => setEventModalOpen(false),
  });

  useBackLayer({
    id: 'world-history-wizard-modal',
    tier: 'overlay',
    priority: 70,
    active: wizardOpen,
    onBack: () => {
      if (cfg.configured) {
        setWizardOpen(false);
      } else {
        onBackToHub();
      }
    },
  });

  useBackLayer({
    id: 'world-history-day-sheet',
    tier: 'overlay',
    priority: 65,
    active: selectedDay !== null,
    onBack: () => setSelectedDay(null),
  });
  const [editingEvent, setEditingEvent] = useState<WorldHistoryEvent | null>(null);
  const [eventTitleInput, setEventTitleInput] = useState('');
  const [eventDescInput, setEventDescInput] = useState('');
  const [eventDateInput, setEventDateInput] = useState<WorldCustomDate>({
    year: cfg.currentStoryYear,
    monthIndex: 0,
    day: 1,
    isPreEra: false,
  });

  // Wizard Draft State
  const [draftMonths, setDraftMonths] = useState<WorldCalendarMonth[]>(cfg.months);
  const [draftEra, setDraftEra] = useState(cfg.eraAbbreviation);
  const [draftEnablePreEra, setDraftEnablePreEra] = useState(cfg.enablePreEra);
  const [draftPreEra, setDraftPreEra] = useState(cfg.preEraAbbreviation);
  const [draftStartYear, setDraftStartYear] = useState(String(cfg.startYear));
  const [draftCurrentYear, setDraftCurrentYear] = useState(String(cfg.currentStoryYear));

  const lastCreateTriggerRef = useRef(createTrigger);

  const openWizard = () => {
    setDraftMonths(cfg.months.map((m) => ({ ...m })));
    setDraftEra(cfg.eraAbbreviation);
    setDraftEnablePreEra(cfg.enablePreEra);
    setDraftPreEra(cfg.preEraAbbreviation);
    setDraftStartYear(String(cfg.startYear));
    setDraftCurrentYear(String(cfg.currentStoryYear));
    setWizardOpen(true);
  };

  useEffect(() => {
    if (!cfg.configured) {
      openWizard();
    }
  }, [cfg.configured]);

  const openCreateEventModal = (prefillDate?: WorldCustomDate) => {
    setEditingEvent(null);
    setEventTitleInput('');
    setEventDescInput('');
    setEventDateInput(
      prefillDate || {
        year: viewYear,
        monthIndex: viewMonthIdx,
        day: selectedDay || 1,
        isPreEra: viewPreEra,
      }
    );
    setEventModalOpen(true);
  };

  const openEditEventModal = (ev: WorldHistoryEvent) => {
    setEditingEvent(ev);
    setEventTitleInput(ev.title);
    setEventDescInput(ev.description);
    setEventDateInput({ ...ev.date });
    setEventModalOpen(true);
  };

  useEffect(() => {
    if (createTrigger > lastCreateTriggerRef.current) {
      lastCreateTriggerRef.current = createTrigger;
      openCreateEventModal();
    }
  }, [createTrigger]);

  const handleApplyStandardPreset = () => {
    setDraftMonths(createStandardCalendarMonths());
    setDraftEra(lang === 'ar' ? 'م' : 'AD');
    setDraftEnablePreEra(true);
    setDraftPreEra(lang === 'ar' ? 'ق.م' : 'BC');
    setDraftStartYear('1');
    setDraftCurrentYear('2025');
  };

  const handleSaveWizard = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedMonths: WorldCalendarMonth[] = draftMonths.map((m, idx) => ({
      id: m.id || `m-${idx + 1}`,
      name: m.name.trim() || `${lang === 'ar' ? 'الشهر' : 'Month'} ${idx + 1}`,
      days: Math.max(1, Math.min(999, Math.floor(Number(m.days) || 30))),
    }));
    const startYear = Math.max(1, Math.floor(Number(draftStartYear) || 1));
    const currentStoryYear = Math.max(1, Math.floor(Number(draftCurrentYear) || 1000));

    const nextCfg: WorldCalendarConfig = {
      configured: true,
      months: cleanedMonths,
      eraAbbreviation: draftEra.trim() || (lang === 'ar' ? 'م' : 'AD'),
      enablePreEra: draftEnablePreEra,
      preEraAbbreviation: draftPreEra.trim() || (lang === 'ar' ? 'ق.م' : 'BC'),
      startYear,
      currentStoryYear,
    };

    await onUpdateWorldData((prev) => ({
      ...prev,
      calendarConfig: nextCfg,
    }));
    setViewYear(currentStoryYear);
    setViewPreEra(false);
    setViewMonthIdx(0);
    setWizardOpen(false);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = eventTitleInput.trim();
    if (!cleanTitle) return;
    const months = cfg.months;
    const clampedMonth = Math.max(0, Math.min(months.length - 1, eventDateInput.monthIndex));
    const maxDay = months[clampedMonth]?.days || 30;
    const cleanDate: WorldCustomDate = {
      year: Math.max(1, Math.floor(Number(eventDateInput.year) || 1)),
      monthIndex: clampedMonth,
      day: Math.max(1, Math.min(maxDay, Math.floor(Number(eventDateInput.day) || 1))),
      isPreEra: cfg.enablePreEra ? Boolean(eventDateInput.isPreEra) : false,
    };

    const now = Date.now();
    const record: WorldHistoryEvent = {
      id: editingEvent ? editingEvent.id : `ev-${now}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      description: eventDescInput.trim(),
      date: cleanDate,
      createdAt: editingEvent ? editingEvent.createdAt : now,
      updatedAt: now,
    };

    await onUpdateWorldData((prev) => {
      const exists = prev.events.some((ev) => ev.id === record.id);
      return {
        ...prev,
        events: exists
          ? prev.events.map((ev) => (ev.id === record.id ? record : ev))
          : [...prev.events, record],
      };
    });
    setEventModalOpen(false);
  };

  const handleDeleteEvent = async (id: string) => {
    await onUpdateWorldData((prev) => ({
      ...prev,
      events: prev.events.filter((ev) => ev.id !== id),
    }));
    setEventModalOpen(false);
  };

  const sortedFilteredEvents = useMemo(
    () => filterAndSortEvents(worldData.events, searchQuery, cfg),
    [worldData.events, searchQuery, cfg]
  );

  // Switch automatically to Timeline or highlight matches if user searches while on Calendar
  const activeMonth = cfg.months[Math.max(0, Math.min(cfg.months.length - 1, viewMonthIdx))];
  const monthDaysCount = activeMonth?.days || 30;
  const startWeekdayOffset = getMonthStartWeekdayOffset(
    viewYear,
    viewMonthIdx,
    viewPreEra,
    cfg
  );

  const weekdays = lang === 'ar' ? FIXED_ARABIC_WEEKDAYS : FIXED_ENGLISH_WEEKDAYS;

  const eventsInViewedMonth = useMemo(() => {
    const byDay = new Map<number, WorldHistoryEvent[]>();
    for (const ev of sortedFilteredEvents) {
      if (
        toLinearYear(ev.date.year, ev.date.isPreEra) === toLinearYear(viewYear, viewPreEra) &&
        ev.date.monthIndex === viewMonthIdx
      ) {
        const list = byDay.get(ev.date.day) || [];
        list.push(ev);
        byDay.set(ev.date.day, list);
      }
    }
    return byDay;
  }, [sortedFilteredEvents, viewYear, viewPreEra, viewMonthIdx]);

  const birthdaysInViewedMonth = useMemo(() => {
    const byDay = new Map<number, typeof worldData.characters>();
    const viewedLinear = toLinearYear(viewYear, viewPreEra);
    for (const ch of worldData.characters) {
      if (!ch.birthDate) continue;
      const birthLinear = toLinearYear(ch.birthDate.year, ch.birthDate.isPreEra);
      if (ch.birthDate.monthIndex === viewMonthIdx && birthLinear <= viewedLinear) {
        const list = byDay.get(ch.birthDate.day) || [];
        list.push(ch);
        byDay.set(ch.birthDate.day, list);
      }
    }
    return byDay;
  }, [worldData.characters, viewYear, viewPreEra, viewMonthIdx]);

  const stepMonth = (delta: -1 | 1) => {
    const nextIdx = viewMonthIdx + delta;
    if (nextIdx >= cfg.months.length) {
      setViewMonthIdx(0);
      if (viewPreEra && viewYear === 1) {
        setViewPreEra(false);
        setViewYear(1);
      } else {
        setViewYear((y) => (viewPreEra ? Math.max(1, y - 1) : y + 1));
      }
    } else if (nextIdx < 0) {
      setViewMonthIdx(cfg.months.length - 1);
      if (!viewPreEra && viewYear === 1 && cfg.enablePreEra) {
        setViewPreEra(true);
        setViewYear(1);
      } else {
        setViewYear((y) => (viewPreEra ? y + 1 : Math.max(1, y - 1)));
      }
    } else {
      setViewMonthIdx(nextIdx);
    }
  };

  // Timeline insertion index for the Present Story Year marker
  const presentLinearYear = toLinearYear(cfg.currentStoryYear, false);
  const timelineSplitIndex = useMemo(() => {
    const idx = sortedFilteredEvents.findIndex(
      (ev) => toLinearYear(ev.date.year, ev.date.isPreEra) > presentLinearYear
    );
    return idx === -1 ? sortedFilteredEvents.length : idx;
  }, [sortedFilteredEvents, presentLinearYear]);

  const daySheetModal =
    selectedDay !== null && typeof document !== 'undefined'
      ? createPortal(
          <div
            data-testid="world-day-sheet-backdrop"
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => setSelectedDay(null)}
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
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold">
                    {formatWorldDate(
                      {
                        year: viewYear,
                        monthIndex: viewMonthIdx,
                        day: selectedDay,
                        isPreEra: viewPreEra,
                      },
                      cfg
                    )}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  aria-label={t.editor.close}
                  className="flex h-9 w-9 items-center justify-center rounded-lg"
                  style={{ color: 'var(--q-muted)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Character Birthdays on this Day */}
              {(birthdaysInViewedMonth.get(selectedDay)?.length || 0) > 0 && (
                <div
                  className="rounded-xl p-3 space-y-2"
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.10)',
                    border: '1px solid rgba(16, 185, 129, 0.28)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                    <Cake className="h-3.5 w-3.5" />
                    <span>{t.world.birthdaysOnDay}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {birthdaysInViewedMonth.get(selectedDay)!.map((ch) => (
                      <span
                        key={ch.id}
                        className="rounded-lg px-2 py-1 text-xs font-medium"
                        style={{
                          backgroundColor: 'var(--q-bg)',
                          color: 'var(--q-ink)',
                        }}
                      >
                        {ch.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Events on this Day */}
              <div className="space-y-2">
                {(eventsInViewedMonth.get(selectedDay)?.length || 0) === 0 ? (
                  <p className="text-xs text-center py-4" style={{ color: 'var(--q-muted)' }}>
                    {t.world.noEventsOnDay}
                  </p>
                ) : (
                  eventsInViewedMonth.get(selectedDay)!.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl p-3.5 flex items-start justify-between gap-2"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                      }}
                    >
                      <div className="min-w-0 space-y-1">
                        <h4 className="text-sm font-bold">{ev.title}</h4>
                        {ev.description && (
                          <p className="text-xs leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                            {ev.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditEventModal(ev)}
                          aria-label={t.world.editEvent}
                          className="flex h-8 w-8 items-center justify-center rounded-lg"
                          style={{ color: 'var(--q-muted)' }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteEvent(ev.id)}
                          aria-label={t.world.deleteEvent}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <button
                type="button"
                data-testid="world-day-add-event-btn"
                onClick={() =>
                  openCreateEventModal({
                    year: viewYear,
                    monthIndex: viewMonthIdx,
                    day: selectedDay,
                    isPreEra: viewPreEra,
                  })
                }
                className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl text-xs font-semibold text-white"
                style={{ backgroundColor: '#2563EB' }}
              >
                <Plus className="h-4 w-4" />
                <span>{t.world.addEvent}</span>
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  const eventModal =
    eventModalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            data-testid="world-event-modal-backdrop"
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => setEventModalOpen(false)}
          >
            <form
              data-testid="world-event-modal-form"
              onSubmit={handleSaveEvent}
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
                  {editingEvent ? t.world.editEvent : t.world.addEvent}
                </h2>
                <div className="flex items-center gap-1">
                  {editingEvent && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteEvent(editingEvent.id)}
                      aria-label={t.world.deleteEvent}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEventModalOpen(false)}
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
                  {t.world.eventTitleLabel} *
                </label>
                <input
                  type="text"
                  required
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  data-testid="world-event-title-input"
                  value={eventTitleInput}
                  onChange={(e) => setEventTitleInput(e.target.value)}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.eventDateLabel}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] mb-1" style={{ color: 'var(--q-muted)' }}>
                      {t.world.yearLabel}
                    </label>
                    <input
                      type="number"
                      min={1}
                      {...NUMERIC_ANTI_AUTOFILL_PROPS}
                      value={eventDateInput.year}
                      onChange={(e) =>
                        setEventDateInput((d) => ({
                          ...d,
                          year: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                        }))
                      }
                      className="w-full rounded-xl px-3 py-2 text-xs tabular-nums outline-none"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                        color: 'var(--q-ink)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] mb-1" style={{ color: 'var(--q-muted)' }}>
                      {t.world.monthLabel}
                    </label>
                    <select
                      value={eventDateInput.monthIndex}
                      onChange={(e) => {
                        const idx = Number(e.target.value);
                        const maxD = cfg.months[idx]?.days || 30;
                        setEventDateInput((d) => ({
                          ...d,
                          monthIndex: idx,
                          day: Math.min(d.day, maxD),
                        }));
                      }}
                      className="w-full rounded-xl px-2.5 py-2 text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                        color: 'var(--q-ink)',
                      }}
                    >
                      {cfg.months.map((m, idx) => (
                        <option key={m.id} value={idx}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] mb-1" style={{ color: 'var(--q-muted)' }}>
                      {t.world.dayLabel}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={cfg.months[eventDateInput.monthIndex]?.days || 30}
                      {...NUMERIC_ANTI_AUTOFILL_PROPS}
                      value={eventDateInput.day}
                      onChange={(e) => {
                        const maxD = cfg.months[eventDateInput.monthIndex]?.days || 30;
                        setEventDateInput((d) => ({
                          ...d,
                          day: Math.max(1, Math.min(maxD, Math.floor(Number(e.target.value) || 1))),
                        }));
                      }}
                      className="w-full rounded-xl px-3 py-2 text-xs tabular-nums outline-none"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                        color: 'var(--q-ink)',
                      }}
                    />
                  </div>
                </div>
                {cfg.enablePreEra && (
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(eventDateInput.isPreEra)}
                      onChange={(e) =>
                        setEventDateInput((d) => ({ ...d, isPreEra: e.target.checked }))
                      }
                      className="accent-[#2563EB] h-3.5 w-3.5"
                    />
                    <span style={{ color: 'var(--q-muted)' }}>
                      {t.world.preEraLabel} ({cfg.preEraAbbreviation})
                    </span>
                  </label>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.world.eventDescLabel}
                </label>
                <textarea
                  rows={3}
                  {...ANTI_AUTOFILL_INPUT_PROPS}
                  value={eventDescInput}
                  onChange={(e) => setEventDescInput(e.target.value)}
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
                  onClick={() => setEventModalOpen(false)}
                  className="min-h-[42px] rounded-xl px-4 text-sm font-medium"
                  style={{ color: 'var(--q-muted)' }}
                >
                  {t.editor.cancel}
                </button>
                <button
                  type="submit"
                  data-testid="world-event-save-btn"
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

  const wizardModal =
    wizardOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            data-testid="world-calendar-wizard-backdrop"
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => {
              if (cfg.configured) setWizardOpen(false);
            }}
          >
            <form
              data-testid="world-calendar-wizard-form"
              onSubmit={handleSaveWizard}
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-form-type="other"
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-xl max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
              style={{
                backgroundColor: 'var(--q-elevated)',
                color: 'var(--q-ink)',
                border: '1px solid var(--q-border)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">{t.world.wizardTitle}</h2>
                  <p className="mt-1 text-xs" style={{ color: 'var(--q-muted)' }}>
                    {t.world.wizardSubtitle}
                  </p>
                </div>
                {cfg.configured && (
                  <button
                    type="button"
                    onClick={() => setWizardOpen(false)}
                    aria-label={t.editor.close}
                    className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0"
                    style={{ color: 'var(--q-muted)' }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                data-testid="world-calendar-standard-preset-btn"
                onClick={handleApplyStandardPreset}
                className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold text-[#3B82F6]"
                style={{
                  backgroundColor: 'rgba(37, 99, 235, 0.12)',
                  border: '1px solid rgba(37, 99, 235, 0.35)',
                }}
              >
                <Sparkles className="h-4 w-4" />
                <span>{t.world.applyStandardPreset}</span>
              </button>

              {/* Anchor Years & Era Config */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium" style={{ color: 'var(--q-muted)' }}>
                    {t.world.monthCountLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={36}
                    {...NUMERIC_ANTI_AUTOFILL_PROPS}
                    value={draftMonths.length}
                    onChange={(e) =>
                      setDraftMonths((prev) =>
                        resizeCalendarMonths(prev, Number(e.target.value) || 1)
                      )
                    }
                    className="w-full rounded-xl px-3 py-2 text-xs tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                      color: 'var(--q-ink)',
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium" style={{ color: 'var(--q-muted)' }}>
                    {t.world.startYearLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    {...NUMERIC_ANTI_AUTOFILL_PROPS}
                    value={draftStartYear}
                    onChange={(e) => setDraftStartYear(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-xs tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                      color: 'var(--q-ink)',
                    }}
                  />
                </div>
                <div className="space-y-1 col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-medium" style={{ color: 'var(--q-muted)' }}>
                    {t.world.currentStoryYearLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    {...NUMERIC_ANTI_AUTOFILL_PROPS}
                    data-testid="world-wizard-current-year-input"
                    value={draftCurrentYear}
                    onChange={(e) => setDraftCurrentYear(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-xs tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                      color: 'var(--q-ink)',
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium" style={{ color: 'var(--q-muted)' }}>
                    {t.world.eraAbbrLabel}
                  </label>
                  <input
                    type="text"
                    {...ANTI_AUTOFILL_INPUT_PROPS}
                    value={draftEra}
                    onChange={(e) => setDraftEra(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                      color: 'var(--q-ink)',
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="flex items-center gap-2 text-[11px] font-medium cursor-pointer" style={{ color: 'var(--q-muted)' }}>
                    <input
                      type="checkbox"
                      checked={draftEnablePreEra}
                      onChange={(e) => setDraftEnablePreEra(e.target.checked)}
                      className="accent-[#2563EB]"
                    />
                    <span>{t.world.enablePreEraLabel}</span>
                  </label>
                  {draftEnablePreEra && (
                    <input
                      type="text"
                      {...ANTI_AUTOFILL_INPUT_PROPS}
                      value={draftPreEra}
                      onChange={(e) => setDraftPreEra(e.target.value)}
                      placeholder={t.world.preEraAbbrLabel}
                      className="w-full rounded-xl px-3 py-2 text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                        color: 'var(--q-ink)',
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Dynamic Months List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold" style={{ color: 'var(--q-muted)' }}>
                    {t.world.monthsConfigLabel}
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--q-muted)' }}>
                    {t.world.fixedWeekdaysHint}
                  </span>
                </div>

                <div className="max-h-56 overflow-y-auto space-y-2 pe-1">
                  {draftMonths.map((m, idx) => (
                    <div key={m.id} className="flex items-center gap-2">
                      <span
                        className="w-6 text-center text-xs tabular-nums shrink-0"
                        style={{ color: 'var(--q-muted)' }}
                      >
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        {...ANTI_AUTOFILL_INPUT_PROPS}
                        value={m.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftMonths((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                          );
                        }}
                        className="flex-1 rounded-xl px-3 py-2 text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--q-bg)',
                          border: '1px solid var(--q-border)',
                          color: 'var(--q-ink)',
                        }}
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          min={1}
                          max={999}
                          {...NUMERIC_ANTI_AUTOFILL_PROPS}
                          value={m.days}
                          onChange={(e) => {
                            const days = Math.max(1, Math.min(999, Math.floor(Number(e.target.value) || 1)));
                            setDraftMonths((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, days } : item))
                            );
                          }}
                          className="w-16 rounded-xl px-2.5 py-2 text-xs tabular-nums text-center outline-none"
                          style={{
                            backgroundColor: 'var(--q-bg)',
                            border: '1px solid var(--q-border)',
                            color: 'var(--q-ink)',
                          }}
                        />
                        <span className="text-[11px]" style={{ color: 'var(--q-muted)' }}>
                          {t.world.daysUnit}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                {cfg.configured && (
                  <button
                    type="button"
                    onClick={() => setWizardOpen(false)}
                    className="min-h-[42px] rounded-xl px-4 text-sm font-medium"
                    style={{ color: 'var(--q-muted)' }}
                  >
                    {t.editor.cancel}
                  </button>
                )}
                <button
                  type="submit"
                  data-testid="world-calendar-wizard-save-btn"
                  className="min-h-[42px] rounded-xl px-5 text-sm font-semibold text-white"
                  style={{ backgroundColor: '#2563EB' }}
                >
                  {t.world.saveCalendarConfig}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )
      : null;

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
          <span style={{ color: 'var(--q-ink)' }}>{t.world.historyTitle}</span>
        </button>

        <button
          type="button"
          data-testid="world-calendar-settings-btn"
          onClick={openWizard}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
            color: 'var(--q-ink)',
          }}
        >
          <Settings className="h-3.5 w-3.5 text-[#3B82F6]" />
          <span>{t.world.calendarSettings}</span>
        </button>
      </div>

      {/* Dual-Mode Segmented Switch + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div
          className="inline-flex rounded-full p-1 shrink-0"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <button
            type="button"
            data-testid="world-history-tab-calendar"
            onClick={() => setViewMode('calendar')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: viewMode === 'calendar' ? '#2563EB' : 'transparent',
              color: viewMode === 'calendar' ? '#FFFFFF' : 'var(--q-muted)',
            }}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>{t.world.calendarTab}</span>
          </button>
          <button
            type="button"
            data-testid="world-history-tab-timeline"
            onClick={() => setViewMode('timeline')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: viewMode === 'timeline' ? '#2563EB' : 'transparent',
              color: viewMode === 'timeline' ? '#FFFFFF' : 'var(--q-muted)',
            }}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{t.world.timelineTab}</span>
          </button>
        </div>

        <div
          className="flex-1 flex items-center gap-2 rounded-2xl px-3.5 py-2"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
          <input
            type="text"
            {...ANTI_AUTOFILL_INPUT_PROPS}
            data-testid="world-events-search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.world.searchEvents}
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
      </div>

      {viewMode === 'calendar' ? (
        <div
          className="rounded-2xl p-4 sm:p-5 space-y-4"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          {/* Year & Month Navigation Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Year Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setViewYear((y) => (viewPreEra ? y + 1 : Math.max(1, y - 1)))
                }
                aria-label="Previous year"
                className="flex h-9 w-9 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                }}
              >
                {lang === 'ar' ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
              </button>

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  {...NUMERIC_ANTI_AUTOFILL_PROPS}
                  aria-label={t.world.yearLabel}
                  value={viewYear}
                  onChange={(e) =>
                    setViewYear(Math.max(1, Math.floor(Number(e.target.value) || 1)))
                  }
                  className="w-20 rounded-xl px-2.5 py-1.5 text-center text-sm font-bold tabular-nums outline-none"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                />
                {cfg.enablePreEra ? (
                  <button
                    type="button"
                    onClick={() => setViewPreEra((v) => !v)}
                    className="rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: viewPreEra ? 'rgba(37, 99, 235, 0.16)' : 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                      color: viewPreEra ? '#3B82F6' : 'var(--q-muted)',
                    }}
                  >
                    {viewPreEra ? cfg.preEraAbbreviation : cfg.eraAbbreviation}
                  </button>
                ) : (
                  <span className="text-xs font-semibold px-1" style={{ color: 'var(--q-muted)' }}>
                    {cfg.eraAbbreviation}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (viewPreEra && viewYear === 1) {
                    setViewPreEra(false);
                    setViewYear(1);
                  } else {
                    setViewYear((y) => (viewPreEra ? Math.max(1, y - 1) : y + 1));
                  }
                }}
                aria-label="Next year"
                className="flex h-9 w-9 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                }}
              >
                {lang === 'ar' ? (
                  <ChevronLeft className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                data-testid="world-calendar-back-current-btn"
                onClick={() => {
                  setViewYear(cfg.currentStoryYear);
                  setViewPreEra(false);
                }}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium text-[#3B82F6]"
                style={{
                  backgroundColor: 'rgba(37, 99, 235, 0.10)',
                }}
              >
                <RotateCcw className="h-3 w-3" />
                <span className="hidden sm:inline">{t.world.backToCurrentYear}</span>
              </button>
            </div>

            {/* Month Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label="Previous month"
                className="flex h-9 w-9 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                }}
              >
                {lang === 'ar' ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
              </button>

              <select
                aria-label={t.world.monthLabel}
                value={viewMonthIdx}
                onChange={(e) => setViewMonthIdx(Number(e.target.value))}
                className="min-h-[36px] rounded-xl px-3 text-xs sm:text-sm font-semibold outline-none"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                  color: 'var(--q-ink)',
                }}
              >
                {cfg.months.map((m, idx) => (
                  <option key={m.id} value={idx}>
                    {m.name} ({m.days})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => stepMonth(1)}
                aria-label="Next month"
                className="flex h-9 w-9 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                }}
              >
                {lang === 'ar' ? (
                  <ChevronLeft className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* 7-Column Fixed Weekdays Header */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {weekdays.map((wd) => (
              <div
                key={wd}
                className="py-1.5 text-[11px] font-semibold truncate"
                style={{ color: 'var(--q-muted)' }}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Day Cells */}
          <div className="grid grid-cols-7 gap-1.5" data-testid="world-calendar-grid">
            {Array.from({ length: startWeekdayOffset }).map((_, i) => (
              <div key={`pad-${i}`} className="h-12 sm:h-14 rounded-xl opacity-0" />
            ))}
            {Array.from({ length: monthDaysCount }).map((_, idx) => {
              const day = idx + 1;
              const dayEvents = eventsInViewedMonth.get(day) || [];
              const dayBirthdays = birthdaysInViewedMonth.get(day) || [];
              const isSelected = selectedDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  data-testid={`world-calendar-day-${day}`}
                  onClick={() => setSelectedDay(day)}
                  className="relative flex h-12 sm:h-14 flex-col items-center justify-center rounded-xl transition-colors"
                  style={{
                    backgroundColor: isSelected
                      ? 'rgba(37, 99, 235, 0.22)'
                      : 'var(--q-bg)',
                    border: isSelected
                      ? '1.5px solid #2563EB'
                      : dayEvents.length > 0
                        ? '1px solid rgba(37, 99, 235, 0.45)'
                        : '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                >
                  <span className="text-xs sm:text-sm font-semibold tabular-nums">
                    {day}
                  </span>
                  {(dayEvents.length > 0 || dayBirthdays.length > 0) && (
                    <span className="mt-1 flex items-center gap-1">
                      {dayEvents.length > 0 && (
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            backgroundColor: '#2563EB',
                            boxShadow: '0 0 6px rgba(37, 99, 235, 0.85)',
                          }}
                        />
                      )}
                      {dayBirthdays.length > 0 && (
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: '#10B981' }}
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Mode 2: Chronological Timeline */
        <div className="space-y-4">
          {sortedFilteredEvents.length === 0 ? (
            <div
              className="rounded-2xl p-8 text-center space-y-3"
              style={{
                backgroundColor: 'var(--q-card)',
                border: '1px solid var(--q-border)',
              }}
            >
              <Clock className="h-8 w-8 mx-auto opacity-50" style={{ color: 'var(--q-muted)' }} />
              <p className="text-sm" style={{ color: 'var(--q-muted)' }}>
                {worldData.events.length === 0 ? t.world.noEventsYet : t.searchNoResults}
              </p>
              {/* Present Story Time Marker even when empty */}
              <div className="pt-2">
                <span
                  data-testid="world-timeline-present-marker"
                  className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold text-white"
                  style={{
                    backgroundColor: '#2563EB',
                    boxShadow: '0 0 18px rgba(37, 99, 235, 0.45)',
                  }}
                >
                  <span>
                    {t.world.presentMarkerPrefix} ({t.world.yearPrefix}{' '}
                    {formatWorldYear(cfg.currentStoryYear, false, cfg)})
                  </span>
                </span>
              </div>
            </div>
          ) : (
            <div className="relative space-y-3 ps-4 sm:ps-6">
              <div
                className="absolute top-2 bottom-2 start-1.5 sm:start-2.5 w-0.5"
                style={{ backgroundColor: 'var(--q-border)' }}
                aria-hidden="true"
              />

              {sortedFilteredEvents.slice(0, timelineSplitIndex).map((ev) => (
                <div key={ev.id} className="relative">
                  <span
                    className="absolute -start-[14px] sm:-start-[18px] top-4 h-3 w-3 rounded-full"
                    style={{
                      backgroundColor: '#2563EB',
                      border: '2px solid var(--q-bg)',
                    }}
                    aria-hidden="true"
                  />
                  <div
                    data-testid={`world-timeline-event-${ev.id}`}
                    className="rounded-2xl p-4 flex items-start justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--q-card)',
                      border: '1px solid var(--q-border)',
                    }}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-semibold tabular-nums text-[#3B82F6]">
                        {formatWorldDate(ev.date, cfg)}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold" style={{ color: 'var(--q-ink)' }}>
                        {ev.title}
                      </h3>
                      {ev.description && (
                        <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                          {ev.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditEventModal(ev)}
                        aria-label={t.world.editEvent}
                        className="flex h-8 w-8 items-center justify-center rounded-lg"
                        style={{ color: 'var(--q-muted)' }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteEvent(ev.id)}
                        aria-label={t.world.deleteEvent}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {/* Prominent Glowing Present Story Year Marker Pill */}
              <div className="relative py-2 flex items-center gap-3">
                <div
                  className="flex-1 h-px"
                  style={{ backgroundColor: 'rgba(37, 99, 235, 0.55)' }}
                  aria-hidden="true"
                />
                <span
                  data-testid="world-timeline-present-marker"
                  className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold text-white tabular-nums shrink-0"
                  style={{
                    backgroundColor: '#2563EB',
                    boxShadow: '0 0 20px rgba(37, 99, 235, 0.55)',
                  }}
                >
                  {t.world.presentMarkerPrefix} ({t.world.yearPrefix}{' '}
                  {formatWorldYear(cfg.currentStoryYear, false, cfg)})
                </span>
                <div
                  className="flex-1 h-px"
                  style={{ backgroundColor: 'rgba(37, 99, 235, 0.55)' }}
                  aria-hidden="true"
                />
              </div>

              {sortedFilteredEvents.slice(timelineSplitIndex).map((ev) => (
                <div key={ev.id} className="relative">
                  <span
                    className="absolute -start-[14px] sm:-start-[18px] top-4 h-3 w-3 rounded-full"
                    style={{
                      backgroundColor: 'var(--q-muted)',
                      border: '2px solid var(--q-bg)',
                    }}
                    aria-hidden="true"
                  />
                  <div
                    data-testid={`world-timeline-event-${ev.id}`}
                    className="rounded-2xl p-4 flex items-start justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--q-card)',
                      border: '1px solid var(--q-border)',
                    }}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-semibold tabular-nums text-[#3B82F6]">
                        {formatWorldDate(ev.date, cfg)}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold" style={{ color: 'var(--q-ink)' }}>
                        {ev.title}
                      </h3>
                      {ev.description && (
                        <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                          {ev.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditEventModal(ev)}
                        aria-label={t.world.editEvent}
                        className="flex h-8 w-8 items-center justify-center rounded-lg"
                        style={{ color: 'var(--q-muted)' }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteEvent(ev.id)}
                        aria-label={t.world.deleteEvent}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {daySheetModal}
      {eventModal}
      {wizardModal}
    </div>
  );
};
