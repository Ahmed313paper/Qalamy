export type ThemeId = 'oled' | 'night' | 'sepia' | 'white' | 'sage';
export type Language = 'ar' | 'en';
export type NotebookMode = 'author' | 'study';
export type NotebookType = 'student' | 'writer';
export type NotebookAccent =
  | 'sapphire'
  | 'emerald'
  | 'gold'
  | 'crimson'
  | 'bronze'
  | 'slate'
  | 'violet'
  | 'indigo'
  | 'teal'
  | 'cyan'
  | 'sage'
  | 'moss'
  | 'terracotta'
  | 'amber'
  | 'rose'
  | 'plum'
  | 'orchid'
  | 'wine'
  | 'steel'
  | 'graphite'
  | 'charcoal'
  | 'sand';
export type PaperPattern = 'plain' | 'lined' | 'dotted' | 'grid';
export type PaperSize = 'A3' | 'A4' | 'A5';
export type PaperDirection = 'auto' | 'rtl' | 'ltr';
export type TextAlign = 'right' | 'justify' | 'center' | 'left';
export type TaskPriority = 'high' | 'medium' | 'normal';

export type CharacterRole = 'main' | 'secondary' | 'villain';
export type CharacterStatus = 'alive' | 'dead' | 'unknown';
export type PlaceEntityType = 'kingdom' | 'empire' | 'country' | 'freeLand' | 'region';

export interface WorldCustomDate {
  year: number;
  monthIndex: number; // 0-based index into calendarConfig.months
  day: number; // 1-based day within month
  isPreEra?: boolean;
}

export interface WorldParentRef {
  characterId?: string;
  text?: string;
}

export interface WorldCharacter {
  id: string;
  name: string;
  portraitDataUrl?: string;
  role?: CharacterRole;
  status: CharacterStatus;
  birthDate?: WorldCustomDate;
  deathDate?: WorldCustomDate;
  father?: WorldParentRef;
  mother?: WorldParentRef;
  familyName?: string;
  titles: string[];
  homelandPlaceId?: string;
  homelandCityId?: string;
  homelandText?: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface WorldPlaceContinent {
  id: string;
  name: string;
}

export interface WorldPlaceCity {
  id: string;
  name: string;
  description: string;
}

export interface WorldPlaceCountry {
  id: string;
  name: string;
  entityType: PlaceEntityType;
  continentId?: string;
  overview: string;
  loreNotes: string;
  cities: WorldPlaceCity[];
  createdAt: number;
  updatedAt: number;
}

export interface WorldPlacesData {
  worldName: string;
  continents: WorldPlaceContinent[];
  countries: WorldPlaceCountry[];
}

export interface WorldCalendarMonth {
  id: string;
  name: string;
  days: number;
}

export interface WorldCalendarConfig {
  configured: boolean;
  months: WorldCalendarMonth[];
  eraAbbreviation: string;
  enablePreEra: boolean;
  preEraAbbreviation: string;
  startYear: number;
  currentStoryYear: number;
}

export interface WorldHistoryEvent {
  id: string;
  title: string;
  description: string;
  date: WorldCustomDate;
  createdAt: number;
  updatedAt: number;
}

export interface NotebookWorldData {
  characters: WorldCharacter[];
  places: WorldPlacesData;
  calendarConfig: WorldCalendarConfig;
  events: WorldHistoryEvent[];
}

export type ToolbarToolId =
  | 'findReplace'
  | 'undo'
  | 'redo'
  | 'cursorLeft'
  | 'cursorRight'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'colorHighlight'
  | 'bulletList'
  | 'orderedList'
  | 'checklist'
  | 'blockquote'
  | 'smartBrackets'
  | 'jumpTop'
  | 'jumpBottom'
  | 'clearFormat'
  | 'insertImage'
  | 'focusMode';

export interface PaperAppearance {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  pageMargin: number;
  align: TextAlign;
  direction: PaperDirection;
  theme?: ThemeId;
  pattern: PaperPattern;
  patternOpacity: number;
  paperSize?: PaperSize;
}

export interface Paper {
  id: string;
  title: string;
  contentHtml: string;
  plainText: string;
  notebookId: string;
  subSection?: string;
  tags: string[];
  wordCount: number;
  wordGoal?: number;
  pinned: boolean;
  readOnlyLock: boolean;
  pinCode?: string;
  pinHash?: string;
  pinSalt?: string;
  orderIndex: number;
  appearanceOverride?: Partial<PaperAppearance>;
  createdAt: number;
  updatedAt: number;
}

export interface TrashedPaper extends Paper {
  deletedAt: number;
}

export interface Notebook {
  id: string;
  name: string;
  mode: NotebookMode;
  notebookType?: NotebookType;
  worldData?: NotebookWorldData;
  accent: NotebookAccent;
  wordGoal?: number;
  subSections: string[];
  createdAt: number;
  updatedAt: number;
}

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  dueDate?: string;
  priority: TaskPriority;
  paperId?: string;
  createdAt: number;
  completedAt?: number;
}

export interface PaperSnapshot {
  id: string;
  paperId: string;
  title: string;
  contentHtml: string;
  plainText: string;
  wordCount: number;
  createdAt: number;
  note?: string;
}

export type BuiltInSoundId =
  | 'softRain'
  | 'fireplace'
  | 'thunder'
  | 'nightWind'
  | 'oceanWaves'
  | 'quietLibrary'
  | 'brownNoise'
  | 'ambientPad';

export type SleepTimerMinutes = 0 | 15 | 30 | 60;

export interface SoundLayerState {
  enabled: boolean;
  volume: number;
}

export interface AudioTrackRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  duration?: number;
  data: ArrayBuffer;
  volume: number;
  loop: boolean;
  enabled: boolean;
  createdAt: number;
}

export interface MoodProfile {
  id: string;
  name: string;
  isStarter?: boolean;
  builtInLayers: Partial<Record<BuiltInSoundId, SoundLayerState>>;
  trackSettings: Record<string, { enabled: boolean; volume: number; loop?: boolean }>;
  createdAt: number;
  updatedAt: number;
}

export type FontLanguageCategory = 'ar' | 'en';

export interface CustomFontRecord {
  id: string;
  name: string;
  family: string;
  format: 'ttf' | 'otf' | 'woff' | 'woff2';
  category?: FontLanguageCategory;
  data: ArrayBuffer;
  createdAt: number;
}

export type WritingDailyLog = Record<string, number>;

export interface AppSettings {
  id: string;
  language: Language;
  theme: ThemeId;
  globalAppearance: PaperAppearance;
  toolbarTools: ToolbarToolId[];
  recentColors: string[];
  lastBackupAt?: number;
  dailyLogs: WritingDailyLog;
  initialized: boolean;
  soundProfilesSeeded?: boolean;
  soundMasterVolume?: number;
}

export interface QalamiBackupFile {
  app: 'Qalami';
  version: string;
  exportedAt: number;
  papers: Paper[];
  notebooks: Notebook[];
  tasks: TaskItem[];
  snapshots: PaperSnapshot[];
  trash: TrashedPaper[];
  settings: AppSettings;
}

export type MainTab = 'papers' | 'notebooks' | 'tasks' | 'studio';
export type TaskFilter = 'today' | 'upcoming' | 'linked' | 'high';
