import type {
  CharacterRole,
  CharacterStatus,
  Language,
  Notebook,
  NotebookType,
  NotebookWorldData,
  PlaceEntityType,
  WorldCalendarConfig,
  WorldCalendarMonth,
  WorldCharacter,
  WorldCustomDate,
  WorldHistoryEvent,
  WorldPlaceCountry,
} from '../types/qalami';
import { normalizeArabicForSearch } from './textUtils';

export const FIXED_ARABIC_WEEKDAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
] as const;

export const FIXED_ENGLISH_WEEKDAYS = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
] as const;

const STANDARD_MONTHS_AR: Array<{ name: string; days: number }> = [
  { name: 'يناير', days: 31 },
  { name: 'فبراير', days: 28 },
  { name: 'مارس', days: 31 },
  { name: 'أبريل', days: 30 },
  { name: 'مايو', days: 31 },
  { name: 'يونيو', days: 30 },
  { name: 'يوليو', days: 31 },
  { name: 'أغسطس', days: 31 },
  { name: 'سبتمبر', days: 30 },
  { name: 'أكتوبر', days: 31 },
  { name: 'نوفمبر', days: 30 },
  { name: 'ديسمبر', days: 31 },
];

export function getNotebookType(nb: Pick<Notebook, 'notebookType'> | null | undefined): NotebookType {
  return nb?.notebookType === 'writer' ? 'writer' : 'student';
}

export function createStandardCalendarMonths(): WorldCalendarMonth[] {
  return STANDARD_MONTHS_AR.map((m, idx) => ({
    id: `m-${idx + 1}`,
    name: m.name,
    days: m.days,
  }));
}

export function createDefaultCalendarConfig(configured = false): WorldCalendarConfig {
  return {
    configured,
    months: createStandardCalendarMonths(),
    eraAbbreviation: 'م',
    enablePreEra: true,
    preEraAbbreviation: 'ق.م',
    startYear: 1,
    currentStoryYear: 1000,
  };
}

export function createDefaultWorldData(): NotebookWorldData {
  return {
    characters: [],
    places: {
      worldName: '',
      continents: [],
      countries: [],
    },
    calendarConfig: createDefaultCalendarConfig(false),
    events: [],
  };
}

export function ensureWorldData(nb?: Notebook | null): NotebookWorldData {
  const base = createDefaultWorldData();
  const raw = nb?.worldData;
  if (!raw) return base;

  const months =
    Array.isArray(raw.calendarConfig?.months) && raw.calendarConfig.months.length > 0
      ? raw.calendarConfig.months.map((m, idx) => ({
          id: m.id || `m-${idx + 1}`,
          name: (m.name || '').trim() || `الشهر ${idx + 1}`,
          days: Math.max(1, Math.min(999, Math.floor(Number(m.days) || 30))),
        }))
      : base.calendarConfig.months;

  return {
    characters: Array.isArray(raw.characters) ? raw.characters : [],
    places: {
      worldName: typeof raw.places?.worldName === 'string' ? raw.places.worldName : '',
      continents: Array.isArray(raw.places?.continents) ? raw.places.continents : [],
      countries: Array.isArray(raw.places?.countries) ? raw.places.countries : [],
    },
    calendarConfig: {
      configured: Boolean(raw.calendarConfig?.configured),
      months,
      eraAbbreviation:
        typeof raw.calendarConfig?.eraAbbreviation === 'string' &&
        raw.calendarConfig.eraAbbreviation.trim()
          ? raw.calendarConfig.eraAbbreviation.trim()
          : 'م',
      enablePreEra: raw.calendarConfig?.enablePreEra !== false,
      preEraAbbreviation:
        typeof raw.calendarConfig?.preEraAbbreviation === 'string' &&
        raw.calendarConfig.preEraAbbreviation.trim()
          ? raw.calendarConfig.preEraAbbreviation.trim()
          : 'ق.م',
      startYear:
        typeof raw.calendarConfig?.startYear === 'number' &&
        Number.isFinite(raw.calendarConfig.startYear)
          ? Math.floor(raw.calendarConfig.startYear)
          : 1,
      currentStoryYear:
        typeof raw.calendarConfig?.currentStoryYear === 'number' &&
        Number.isFinite(raw.calendarConfig.currentStoryYear)
          ? Math.floor(raw.calendarConfig.currentStoryYear)
          : 1000,
    },
    events: Array.isArray(raw.events) ? raw.events : [],
  };
}

export function resizeCalendarMonths(
  existing: WorldCalendarMonth[],
  targetCount: number
): WorldCalendarMonth[] {
  const clamped = Math.max(1, Math.min(36, Math.floor(targetCount) || 1));
  const next: WorldCalendarMonth[] = [];
  for (let i = 0; i < clamped; i++) {
    const prev = existing[i];
    if (prev) {
      next.push({ ...prev });
    } else {
      next.push({
        id: `m-${i + 1}-${Math.random().toString(36).slice(2, 5)}`,
        name: `الشهر ${i + 1}`,
        days: 30,
      });
    }
  }
  return next;
}

/**
 * Converts a year + pre-era flag into a continuous linear year axis with no Year 0 gap:
 * 1 pre-era -> 0, 2 pre-era -> -1, 1 era -> 1, 1000 era -> 1000.
 */
export function toLinearYear(year: number, isPreEra?: boolean): number {
  const clean = Math.max(1, Math.floor(Math.abs(year || 1)));
  return isPreEra ? 1 - clean : clean;
}

export function getTotalDaysPerYear(config: WorldCalendarConfig): number {
  const months = config.months.length > 0 ? config.months : createStandardCalendarMonths();
  return months.reduce((sum, m) => sum + Math.max(1, m.days), 0);
}

/**
 * Computes the weekday index (0 = Sunday .. 6 = Saturday) for the 1st day of the given custom month/year.
 */
export function getMonthStartWeekdayOffset(
  year: number,
  monthIndex: number,
  isPreEra: boolean,
  config: WorldCalendarConfig
): number {
  const months = config.months.length > 0 ? config.months : createStandardCalendarMonths();
  const safeMonthIdx = Math.max(0, Math.min(months.length - 1, monthIndex));
  const yearDays = getTotalDaysPerYear(config);
  const startLinear = toLinearYear(config.startYear, false);
  const targetLinear = toLinearYear(year, isPreEra);
  const yearDiff = targetLinear - startLinear;

  let daysBeforeMonth = 0;
  for (let i = 0; i < safeMonthIdx; i++) {
    daysBeforeMonth += Math.max(1, months[i].days);
  }

  const totalDaysFromAnchor = yearDiff * yearDays + daysBeforeMonth;
  return ((totalDaysFromAnchor % 7) + 7) % 7;
}

export function compareWorldDates(a: WorldCustomDate, b: WorldCustomDate): number {
  const ya = toLinearYear(a.year, a.isPreEra);
  const yb = toLinearYear(b.year, b.isPreEra);
  if (ya !== yb) return ya - yb;
  if (a.monthIndex !== b.monthIndex) return a.monthIndex - b.monthIndex;
  return a.day - b.day;
}

export function formatWorldYear(
  year: number,
  isPreEra: boolean | undefined,
  config: WorldCalendarConfig
): string {
  const cleanYear = Math.max(1, Math.floor(Math.abs(year)));
  const suffix =
    isPreEra && config.enablePreEra
      ? config.preEraAbbreviation || 'ق.م'
      : config.eraAbbreviation || 'م';
  return `${cleanYear} ${suffix}`.trim();
}

export function formatWorldDate(
  date: WorldCustomDate | undefined,
  config: WorldCalendarConfig
): string {
  if (!date) return '';
  const months = config.months.length > 0 ? config.months : createStandardCalendarMonths();
  const month = months[Math.max(0, Math.min(months.length - 1, date.monthIndex))];
  const yearPart = formatWorldYear(date.year, date.isPreEra, config);
  return `${date.day} ${month?.name || ''} ${yearPart}`.trim();
}

export interface CharacterAgeResult {
  age: number | null;
  isDeceased: boolean;
  notBornYet: boolean;
  label: string;
}

export function calculateCharacterAge(
  character: Pick<WorldCharacter, 'status' | 'birthDate' | 'deathDate'>,
  config: WorldCalendarConfig,
  lang: Language = 'ar'
): CharacterAgeResult {
  if (!character.birthDate || !Number.isFinite(character.birthDate.year)) {
    return { age: null, isDeceased: character.status === 'dead', notBornYet: false, label: '' };
  }

  const birthLinear = toLinearYear(character.birthDate.year, character.birthDate.isPreEra);

  if (character.status === 'dead' && character.deathDate && Number.isFinite(character.deathDate.year)) {
    const deathLinear = toLinearYear(character.deathDate.year, character.deathDate.isPreEra);
    let age = deathLinear - birthLinear;
    if (
      character.deathDate.monthIndex < character.birthDate.monthIndex ||
      (character.deathDate.monthIndex === character.birthDate.monthIndex &&
        character.deathDate.day < character.birthDate.day)
    ) {
      age -= 1;
    }
    const clamped = Math.max(0, age);
    return {
      age: clamped,
      isDeceased: true,
      notBornYet: false,
      label:
        lang === 'ar'
          ? `توفي بعمر ${clamped} عاماً`
          : `Died at age ${clamped}`,
    };
  }

  const currentLinear = toLinearYear(config.currentStoryYear, false);
  const diff = currentLinear - birthLinear;

  if (diff < 0) {
    return {
      age: null,
      isDeceased: character.status === 'dead',
      notBornYet: true,
      label: lang === 'ar' ? 'لم يولد بعد' : 'Not yet born',
    };
  }

  return {
    age: diff,
    isDeceased: character.status === 'dead',
    notBornYet: false,
    label: lang === 'ar' ? `${diff} عاماً` : `${diff} yrs`,
  };
}

export function getCharacterInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] || ''}${parts[1][0] || ''}`;
}

export function filterCharacters(
  characters: WorldCharacter[],
  query: string,
  roleFilter: 'all' | CharacterRole
): WorldCharacter[] {
  const normQ = normalizeArabicForSearch(query.trim());
  return characters.filter((c) => {
    if (roleFilter !== 'all' && c.role !== roleFilter) return false;
    if (!normQ) return true;
    const haystack = [
      c.name,
      c.familyName || '',
      ...(c.titles || []),
      c.homelandText || '',
    ]
      .map((s) => normalizeArabicForSearch(s))
      .join(' ');
    return haystack.includes(normQ);
  });
}

export interface PlaceSearchMatch {
  country: WorldPlaceCountry;
  matchedCities: WorldPlaceCountry['cities'];
  countryMatched: boolean;
}

export function filterWorldPlaces(
  countries: WorldPlaceCountry[],
  query: string,
  continentId: string
): PlaceSearchMatch[] {
  const normQ = normalizeArabicForSearch(query.trim());
  const results: PlaceSearchMatch[] = [];

  for (const country of countries) {
    if (continentId !== 'all' && country.continentId !== continentId) continue;

    if (!normQ) {
      results.push({
        country,
        matchedCities: country.cities,
        countryMatched: true,
      });
      continue;
    }

    const countryText = normalizeArabicForSearch(`${country.name} ${country.overview}`);
    const countryMatched = countryText.includes(normQ);
    const matchedCities = country.cities.filter((city) =>
      normalizeArabicForSearch(`${city.name} ${city.description}`).includes(normQ)
    );

    if (countryMatched || matchedCities.length > 0) {
      results.push({
        country,
        matchedCities: matchedCities.length > 0 ? matchedCities : country.cities,
        countryMatched,
      });
    }
  }

  return results;
}

export function filterAndSortEvents(
  events: WorldHistoryEvent[],
  query: string,
  config: WorldCalendarConfig
): WorldHistoryEvent[] {
  const normQ = normalizeArabicForSearch(query.trim());
  return [...events]
    .filter((ev) => {
      if (!normQ) return true;
      const dateStr = formatWorldDate(ev.date, config);
      const haystack = normalizeArabicForSearch(
        `${ev.title} ${ev.description} ${dateStr} ${ev.date.year}`
      );
      return haystack.includes(normQ);
    })
    .sort((a, b) => compareWorldDates(a.date, b.date));
}

export function isSameWorldDate(a: WorldCustomDate, b: WorldCustomDate): boolean {
  return (
    toLinearYear(a.year, a.isPreEra) === toLinearYear(b.year, b.isPreEra) &&
    a.monthIndex === b.monthIndex &&
    a.day === b.day
  );
}

export function getStatusLabel(status: CharacterStatus, lang: Language): string {
  if (lang === 'ar') {
    if (status === 'alive') return 'حي';
    if (status === 'dead') return 'ميت';
    return 'مجهول';
  }
  if (status === 'alive') return 'Alive';
  if (status === 'dead') return 'Deceased';
  return 'Unknown';
}

export function getRoleLabel(role: CharacterRole, lang: Language): string {
  if (lang === 'ar') {
    if (role === 'main') return 'رئيسي';
    if (role === 'secondary') return 'ثانوي';
    return 'شرير';
  }
  if (role === 'main') return 'Main';
  if (role === 'secondary') return 'Secondary';
  return 'Villain';
}

export function getEntityTypeLabel(type: PlaceEntityType, lang: Language): string {
  if (lang === 'ar') {
    switch (type) {
      case 'kingdom':
        return 'مملكة';
      case 'empire':
        return 'إمبراطورية';
      case 'country':
        return 'دولة';
      case 'freeLand':
        return 'أرض حرة';
      case 'region':
        return 'إقليم';
    }
  }
  switch (type) {
    case 'kingdom':
      return 'Kingdom';
    case 'empire':
      return 'Empire';
    case 'country':
      return 'Country';
    case 'freeLand':
      return 'Free Land';
    case 'region':
      return 'Region';
  }
}

/**
 * Client-side HTML5 Canvas image resize & compression (max 300x300, JPEG/WebP quality 0.75).
 */
export async function compressPortraitImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Invalid image type');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load image'));
    image.src = dataUrl;
  });

  const MAX_DIM = 300;
  let width = img.naturalWidth || img.width || MAX_DIM;
  let height = img.naturalHeight || img.height || MAX_DIM;
  if (width > MAX_DIM || height > MAX_DIM) {
    const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D unavailable');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const webp = canvas.toDataURL('image/webp', 0.75);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', 0.75);
}
