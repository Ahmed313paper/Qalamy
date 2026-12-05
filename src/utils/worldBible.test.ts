import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCharacterAge,
  compareWorldDates,
  createDefaultCalendarConfig,
  filterAndSortEvents,
  filterCharacters,
  filterWorldPlaces,
  formatWorldDate,
  getMonthStartWeekdayOffset,
  getNotebookType,
  resizeCalendarMonths,
  toLinearYear,
} from './worldBible';
import type { WorldCalendarConfig, WorldCharacter, WorldHistoryEvent, WorldPlaceCountry } from '../types/qalami';

test('getNotebookType defaults cleanly to student for legacy notebooks', () => {
  assert.equal(getNotebookType({}), 'student');
  assert.equal(getNotebookType({ notebookType: 'student' }), 'student');
  assert.equal(getNotebookType({ notebookType: 'writer' }), 'writer');
});

test('custom calendar weekday calculation works deterministically across arbitrary month counts and pre-era years', () => {
  const config: WorldCalendarConfig = {
    configured: true,
    months: [
      { id: 'm1', name: 'قمر النور', days: 30 },
      { id: 'm2', name: 'قمر الرماد', days: 35 },
      { id: 'm3', name: 'قمر العاصفة', days: 25 },
    ],
    eraAbbreviation: 'ب.ا',
    enablePreEra: true,
    preEraAbbreviation: 'ق.ت',
    startYear: 1,
    currentStoryYear: 1050,
  };

  // Start year 1, month 0 starts at weekday 0 (Sunday)
  assert.equal(getMonthStartWeekdayOffset(1, 0, false, config), 0);
  // Month 1 starts after 30 days: 30 % 7 = 2 (Tuesday)
  assert.equal(getMonthStartWeekdayOffset(1, 1, false, config), 2);
  // Month 2 starts after 30 + 35 = 65 days: 65 % 7 = 2 (Tuesday)
  assert.equal(getMonthStartWeekdayOffset(1, 2, false, config), 2);
  // Year 2, month 0 starts after 90 days: 90 % 7 = 6 (Saturday)
  assert.equal(getMonthStartWeekdayOffset(2, 0, false, config), 6);
  // Year 1 pre-era is 1 year (90 days) before Year 1: (-90 % 7 + 7) % 7 = 1 (Monday)
  assert.equal(getMonthStartWeekdayOffset(1, 0, true, config), 1);
});

test('toLinearYear and compareWorldDates order pre-era and era dates chronologically', () => {
  assert.equal(toLinearYear(100, true), -99);
  assert.equal(toLinearYear(1, true), 0);
  assert.equal(toLinearYear(1, false), 1);

  const dates = [
    { year: 500, monthIndex: 2, day: 10 },
    { year: 10, monthIndex: 0, day: 5, isPreEra: true },
    { year: 1, monthIndex: 0, day: 1, isPreEra: true },
    { year: 1, monthIndex: 0, day: 1 },
    { year: 100, monthIndex: 0, day: 1, isPreEra: true },
  ];

  const sorted = [...dates].sort(compareWorldDates);
  assert.equal(sorted[0].year, 100);
  assert.equal(sorted[0].isPreEra, true);
  assert.equal(sorted[1].year, 10);
  assert.equal(sorted[1].isPreEra, true);
  assert.equal(sorted[2].year, 1);
  assert.equal(sorted[2].isPreEra, true);
  assert.equal(sorted[3].year, 1);
  assert.equal(Boolean(sorted[3].isPreEra), false);
  assert.equal(sorted[4].year, 500);
});

test('calculateCharacterAge computes live age and freezes deceased age at death', () => {
  const cfg = { ...createDefaultCalendarConfig(true), currentStoryYear: 1050 };

  const aliveChar: Pick<WorldCharacter, 'status' | 'birthDate' | 'deathDate'> = {
    status: 'alive',
    birthDate: { year: 1018, monthIndex: 2, day: 12 },
  };
  const aliveRes = calculateCharacterAge(aliveChar, cfg, 'ar');
  assert.equal(aliveRes.age, 32);
  assert.equal(aliveRes.label, '32 عاماً');

  const deadChar: Pick<WorldCharacter, 'status' | 'birthDate' | 'deathDate'> = {
    status: 'dead',
    birthDate: { year: 980, monthIndex: 5, day: 20 },
    deathDate: { year: 1030, monthIndex: 5, day: 10 }, // 10 days before 50th birthday -> 49
  };
  const deadRes = calculateCharacterAge(deadChar, cfg, 'ar');
  assert.equal(deadRes.age, 49);
  assert.equal(deadRes.isDeceased, true);
  assert.equal(deadRes.label, 'توفي بعمر 49 عاماً');

  const preEraBorn: Pick<WorldCharacter, 'status' | 'birthDate' | 'deathDate'> = {
    status: 'dead',
    birthDate: { year: 10, monthIndex: 0, day: 1, isPreEra: true },
    deathDate: { year: 5, monthIndex: 0, day: 1, isPreEra: false },
  };
  assert.equal(calculateCharacterAge(preEraBorn, cfg, 'ar').age, 14);
});

test('resizeCalendarMonths dynamically resizes preserving existing months', () => {
  const initial = [
    { id: 'm1', name: 'الفجر', days: 32 },
    { id: 'm2', name: 'الظل', days: 28 },
  ];
  const expanded = resizeCalendarMonths(initial, 4);
  assert.equal(expanded.length, 4);
  assert.equal(expanded[0].name, 'الفجر');
  assert.equal(expanded[2].days, 30);

  const shrunk = resizeCalendarMonths(expanded, 1);
  assert.equal(shrunk.length, 1);
  assert.equal(shrunk[0].days, 32);
});

test('Arabic-smart filtering works across Characters, Places (countries + nested cities), and Events', () => {
  const chars: WorldCharacter[] = [
    {
      id: 'c1',
      name: 'أحمد بن طارق',
      role: 'main',
      status: 'alive',
      familyName: 'الهاشمي',
      titles: ['حارس البوابة'],
      notes: '',
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'c2',
      name: 'سلمى',
      role: 'villain',
      status: 'unknown',
      titles: [],
      notes: '',
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  assert.equal(filterCharacters(chars, 'احمد', 'all').length, 1);
  assert.equal(filterCharacters(chars, 'حارس', 'main').length, 1);
  assert.equal(filterCharacters(chars, '', 'villain')[0].id, 'c2');

  const countries: WorldPlaceCountry[] = [
    {
      id: 'pl1',
      name: 'مملكة الأندلس الشمالية',
      entityType: 'kingdom',
      continentId: 'cont1',
      overview: 'أرض القلاع',
      loreNotes: '',
      cities: [{ id: 'ct1', name: 'إشبيلية البيضاء', description: 'ميناء قديم' }],
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  const cityHit = filterWorldPlaces(countries, 'اشبيلية', 'all');
  assert.equal(cityHit.length, 1);
  assert.equal(cityHit[0].matchedCities[0].id, 'ct1');

  const cfg = createDefaultCalendarConfig(true);
  const events: WorldHistoryEvent[] = [
    {
      id: 'e1',
      title: 'معركة السور العظيم',
      description: 'انتصار الحلفاء',
      date: { year: 950, monthIndex: 0, day: 14 },
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  assert.equal(filterAndSortEvents(events, '950', cfg).length, 1);
  assert.equal(formatWorldDate(events[0].date, cfg).includes('950 م'), true);
});
