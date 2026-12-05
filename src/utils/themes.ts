import type { FontLanguageCategory, NotebookAccent, ThemeId } from '../types/qalami';

export interface ThemeSpec {
  id: ThemeId;
  isDark: boolean;
  bg: string;
  card: string;
  cardHover: string;
  elevated: string;
  ink: string;
  muted: string;
  border: string;
  hairline: string;
  foldCorner: string;
  swatch: string;
  dockBg: string;
}

export const CURATED_THEMES: Record<ThemeId, ThemeSpec> = {
  oled: {
    id: 'oled',
    isDark: true,
    bg: '#000000',
    card: '#0E0E11',
    cardHover: '#141419',
    elevated: '#16161C',
    ink: '#F4F4F6',
    muted: '#9496A1',
    border: 'rgba(255, 255, 255, 0.08)',
    hairline: 'rgba(255, 255, 255, 0.06)',
    foldCorner: '#1B1B22',
    swatch: '#000000',
    dockBg: 'rgba(14, 14, 17, 0.86)',
  },
  night: {
    id: 'night',
    isDark: true,
    bg: '#121418',
    card: '#1A1D24',
    cardHover: '#20242C',
    elevated: '#222630',
    ink: '#ECEEF2',
    muted: '#969DA9',
    border: 'rgba(255, 255, 255, 0.08)',
    hairline: 'rgba(255, 255, 255, 0.06)',
    foldCorner: '#252A34',
    swatch: '#121418',
    dockBg: 'rgba(26, 29, 36, 0.86)',
  },
  sepia: {
    id: 'sepia',
    isDark: false,
    bg: '#F5EFE6',
    card: '#EFE6D8',
    cardHover: '#E8DEC9',
    elevated: '#FAF6EE',
    ink: '#2C241B',
    muted: '#736454',
    border: 'rgba(44, 36, 27, 0.10)',
    hairline: 'rgba(44, 36, 27, 0.07)',
    foldCorner: '#DFD2BE',
    swatch: '#F5EFE6',
    dockBg: 'rgba(239, 230, 216, 0.90)',
  },
  white: {
    id: 'white',
    isDark: false,
    bg: '#FFFFFF',
    card: '#F7F8FA',
    cardHover: '#EFF1F5',
    elevated: '#FFFFFF',
    ink: '#12151C',
    muted: '#646C7A',
    border: 'rgba(18, 21, 28, 0.09)',
    hairline: 'rgba(18, 21, 28, 0.06)',
    foldCorner: '#E5E8EF',
    swatch: '#FFFFFF',
    dockBg: 'rgba(247, 248, 250, 0.90)',
  },
  sage: {
    id: 'sage',
    isDark: false,
    bg: '#EEF3EE',
    card: '#E4ECE4',
    cardHover: '#DBE5DB',
    elevated: '#F5F9F5',
    ink: '#1E2B22',
    muted: '#586A5D',
    border: 'rgba(30, 43, 34, 0.10)',
    hairline: 'rgba(30, 43, 34, 0.07)',
    foldCorner: '#D0DDD0',
    swatch: '#EEF3EE',
    dockBg: 'rgba(228, 236, 228, 0.90)',
  },
};

export interface NotebookAccentToken {
  bar: string;
  softBg: string;
  dot: string;
}

export interface NotebookColorOption extends NotebookAccentToken {
  id: NotebookAccent;
  hex: string;
}

function makeAccentToken(hex: string, bgAlpha = 0.14): NotebookAccentToken {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return {
    bar: hex,
    softBg: `rgba(${r}, ${g}, ${b}, ${bgAlpha})`,
    dot: hex,
  };
}

export const NOTEBOOK_COLORS: NotebookColorOption[] = [
  { id: 'sapphire', hex: '#2563EB', ...makeAccentToken('#2563EB', 0.12) },
  { id: 'emerald', hex: '#00B87C', ...makeAccentToken('#00B87C', 0.13) },
  { id: 'gold', hex: '#FFB800', ...makeAccentToken('#FFB800', 0.13) },
  { id: 'crimson', hex: '#E60026', ...makeAccentToken('#E60026', 0.13) },
  { id: 'bronze', hex: '#B08954', ...makeAccentToken('#B08954') },
  { id: 'slate', hex: '#64748B', ...makeAccentToken('#64748B') },
  { id: 'violet', hex: '#8B5CF6', ...makeAccentToken('#8B5CF6') },
  { id: 'indigo', hex: '#4F46E5', ...makeAccentToken('#4F46E5') },
  { id: 'teal', hex: '#0D9488', ...makeAccentToken('#0D9488') },
  { id: 'cyan', hex: '#0284C7', ...makeAccentToken('#0284C7') },
  { id: 'sage', hex: '#3B8258', ...makeAccentToken('#3B8258') },
  { id: 'moss', hex: '#65A30D', ...makeAccentToken('#65A30D') },
  { id: 'terracotta', hex: '#EA580C', ...makeAccentToken('#EA580C') },
  { id: 'amber', hex: '#D97706', ...makeAccentToken('#D97706') },
  { id: 'rose', hex: '#E11D48', ...makeAccentToken('#E11D48') },
  { id: 'plum', hex: '#C026D3', ...makeAccentToken('#C026D3') },
  { id: 'orchid', hex: '#A855F7', ...makeAccentToken('#A855F7') },
  { id: 'wine', hex: '#9F1239', ...makeAccentToken('#9F1239') },
  { id: 'steel', hex: '#3B82F6', ...makeAccentToken('#3B82F6') },
  { id: 'graphite', hex: '#71717A', ...makeAccentToken('#71717A') },
];

export const NOTEBOOK_ACCENTS: Record<NotebookAccent, NotebookAccentToken> = {
  sapphire: NOTEBOOK_COLORS[0],
  emerald: NOTEBOOK_COLORS[1],
  gold: NOTEBOOK_COLORS[2],
  crimson: NOTEBOOK_COLORS[3],
  bronze: NOTEBOOK_COLORS[4],
  slate: NOTEBOOK_COLORS[5],
  violet: NOTEBOOK_COLORS[6],
  indigo: NOTEBOOK_COLORS[7],
  teal: NOTEBOOK_COLORS[8],
  cyan: NOTEBOOK_COLORS[9],
  sage: NOTEBOOK_COLORS[10],
  moss: NOTEBOOK_COLORS[11],
  terracotta: NOTEBOOK_COLORS[12],
  amber: NOTEBOOK_COLORS[13],
  rose: NOTEBOOK_COLORS[14],
  plum: NOTEBOOK_COLORS[15],
  orchid: NOTEBOOK_COLORS[16],
  wine: NOTEBOOK_COLORS[17],
  steel: NOTEBOOK_COLORS[18],
  graphite: NOTEBOOK_COLORS[19],
  // Legacy keys preserved for existing saved notebooks
  charcoal: makeAccentToken('#5A6270'),
  sand: makeAccentToken('#A88255'),
};

export function resolveNotebookAccent(accent?: string | null): NotebookAccentToken {
  if (accent && accent in NOTEBOOK_ACCENTS) {
    return NOTEBOOK_ACCENTS[accent as NotebookAccent];
  }
  return NOTEBOOK_ACCENTS.sapphire;
}

export function getInlineNotebookColors(
  selectedAccent: NotebookAccent
): NotebookColorOption[] {
  const baseFour = NOTEBOOK_COLORS.slice(0, 4);
  if (baseFour.some((c) => c.id === selectedAccent)) {
    return baseFour;
  }
  const paletteMatch = NOTEBOOK_COLORS.find((c) => c.id === selectedAccent);
  if (paletteMatch) {
    return [...NOTEBOOK_COLORS.slice(0, 3), paletteMatch];
  }
  const legacyToken = resolveNotebookAccent(selectedAccent);
  return [
    ...NOTEBOOK_COLORS.slice(0, 3),
    {
      id: selectedAccent,
      hex: legacyToken.bar,
      ...legacyToken,
    },
  ];
}

export interface SemanticColorToken {
  id: string;
  labelAr: string;
  labelEn: string;
  lightText: string;
  darkText: string;
  lightHighlight: string;
  darkHighlight: string;
}

export const SEMANTIC_EDITOR_COLORS: SemanticColorToken[] = [
  {
    id: 'sapphire',
    labelAr: 'أزرق ياقوتي',
    labelEn: 'Sapphire',
    lightText: '#1D4ED8',
    darkText: '#60A5FA',
    lightHighlight: 'rgba(37, 99, 235, 0.16)',
    darkHighlight: 'rgba(59, 130, 246, 0.28)',
  },
  {
    id: 'emerald',
    labelAr: 'زمردي هادئ',
    labelEn: 'Emerald',
    lightText: '#1F6A4C',
    darkText: '#5CC99A',
    lightHighlight: 'rgba(46, 125, 91, 0.17)',
    darkHighlight: 'rgba(92, 201, 154, 0.25)',
  },
  {
    id: 'amber',
    labelAr: 'كهرماني دافئ',
    labelEn: 'Warm Amber',
    lightText: '#9A5B13',
    darkText: '#F0B45A',
    lightHighlight: 'rgba(217, 146, 43, 0.22)',
    darkHighlight: 'rgba(240, 180, 90, 0.25)',
  },
  {
    id: 'crimson',
    labelAr: 'قرمزي نبيذي',
    labelEn: 'Crimson',
    lightText: '#9E2A3B',
    darkText: '#F07D8D',
    lightHighlight: 'rgba(166, 58, 69, 0.17)',
    darkHighlight: 'rgba(240, 125, 141, 0.25)',
  },
  {
    id: 'plum',
    labelAr: 'برقوقي داكن',
    labelEn: 'Plum',
    lightText: '#6D3B8E',
    darkText: '#C59CE4',
    lightHighlight: 'rgba(109, 59, 142, 0.16)',
    darkHighlight: 'rgba(197, 156, 228, 0.24)',
  },
  {
    id: 'slate',
    labelAr: 'رمادي صخري',
    labelEn: 'Slate',
    lightText: '#475569',
    darkText: '#A8B3C5',
    lightHighlight: 'rgba(100, 116, 139, 0.18)',
    darkHighlight: 'rgba(148, 163, 184, 0.24)',
  },
  {
    id: 'teal',
    labelAr: 'أزرق بحري',
    labelEn: 'Teal',
    lightText: '#0F6B75',
    darkText: '#58C4CF',
    lightHighlight: 'rgba(15, 107, 117, 0.16)',
    darkHighlight: 'rgba(88, 196, 207, 0.24)',
  },
  {
    id: 'sand',
    labelAr: 'رملي كلاسيكي',
    labelEn: 'Warm Sand',
    lightText: '#7D5C34',
    darkText: '#D9B684',
    lightHighlight: 'rgba(186, 144, 86, 0.22)',
    darkHighlight: 'rgba(217, 182, 132, 0.24)',
  },
];

export interface BuiltInFont {
  id: string;
  nameAr: string;
  nameEn: string;
  family: string;
  category: FontLanguageCategory;
  roleAr: string;
  roleEn: string;
}

export const BUILTIN_FONTS: BuiltInFont[] = [
  {
    id: 'ibm-plex-arabic',
    nameAr: 'IBM Plex Sans Arabic',
    nameEn: 'IBM Plex Sans Arabic',
    family: '"IBM Plex Sans Arabic", sans-serif',
    category: 'ar',
    roleAr: 'الخط القياسي المتوازن للعربية والإنجليزية',
    roleEn: 'Crisp default bilingual UI & prose face',
  },
  {
    id: 'amiri',
    nameAr: 'أميري (Amiri)',
    nameEn: 'Amiri',
    family: '"Amiri", serif',
    category: 'ar',
    roleAr: 'أدبي كلاسيكي للروايات والشعر',
    roleEn: 'Literary serif for novels & poetry',
  },
  {
    id: 'cairo',
    nameAr: 'القاهرة (Cairo)',
    nameEn: 'Cairo',
    family: '"Cairo", sans-serif',
    category: 'ar',
    roleAr: 'حديث وهندسي للعناوين والمحاضرات',
    roleEn: 'Modern geometric face for notes',
  },
  {
    id: 'tajawal',
    nameAr: 'تجوال (Tajawal)',
    nameEn: 'Tajawal',
    family: '"Tajawal", sans-serif',
    category: 'ar',
    roleAr: 'مريح وسلس للمذاكرة الطويلة',
    roleEn: 'Soft, approachable study face',
  },
  {
    id: 'noto-naskh',
    nameAr: 'نوتو نسخ (Noto Naskh)',
    nameEn: 'Noto Naskh Arabic',
    family: '"Noto Naskh Arabic", serif',
    category: 'ar',
    roleAr: 'نسخ واضح للقراءة الممتدة',
    roleEn: 'Traditional Naskh for long reading',
  },
  {
    id: 'inter',
    nameAr: 'Inter',
    nameEn: 'Inter',
    family: '"Inter", sans-serif',
    category: 'en',
    roleAr: 'واضح وحديث للنصوص الإنكليزية والملاحظات',
    roleEn: 'Clean modern sans-serif for English prose',
  },
  {
    id: 'merriweather',
    nameAr: 'Merriweather',
    nameEn: 'Merriweather',
    family: '"Merriweather", serif',
    category: 'en',
    roleAr: 'أدبي كلاسيكي مريح للقراءة الإنكليزية',
    roleEn: 'Classic editorial serif for long-form reading',
  },
  {
    id: 'ibm-plex-mono',
    nameAr: 'IBM Plex Mono',
    nameEn: 'IBM Plex Mono',
    family: '"IBM Plex Mono", monospace',
    category: 'en',
    roleAr: 'أحادي العرض للملاحظات التقنية',
    roleEn: 'Monospace for technical notes',
  },
];
