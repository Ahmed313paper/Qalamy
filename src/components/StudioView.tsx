import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Flame,
  Info,
  Palette,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CustomFontRecord,
  Language,
  Paper,
  QalamiBackupFile,
  ThemeId,
  TrashedPaper,
} from '../types/qalami';
import { TRANSLATIONS, formatRelativeTime } from '../utils/i18n';
import { BUILTIN_FONTS, CURATED_THEMES } from '../utils/themes';
import {
  computeWritingStreak,
  getLast7DaysStats,
  getSmartPaperTitle,
} from '../utils/textUtils';
import { PWAInstallButton } from './PWAInstallButton';
import { useBackLayer } from '../hooks/useAndroidBackGuard';

type AccordionKey = 'appearance' | 'analytics' | 'backup' | 'updates';

interface StudioViewProps {
  settings: AppSettings;
  papers: Paper[];
  trash: TrashedPaper[];
  customFonts: CustomFontRecord[];
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onOpenFontsManager: () => void;
  onRestoreTrash: (trashed: TrashedPaper) => Promise<void>;
  onPermanentDeleteTrash: (id: string) => Promise<void>;
  onExportBackup: () => Promise<QalamiBackupFile>;
  onImportBackup: (file: File) => Promise<boolean>;
  onOpenDownloadCenter: () => void;
}

export const StudioView: React.FC<StudioViewProps> = ({
  settings,
  papers,
  trash,
  customFonts,
  onUpdateSettings,
  onOpenFontsManager,
  onRestoreTrash,
  onPermanentDeleteTrash,
  onExportBackup,
  onImportBackup,
  onOpenDownloadCenter,
}) => {
  const lang = settings.language;
  const t = TRANSLATIONS[lang];
  const backupInputRef = useRef<HTMLInputElement>(null);

  // All collapsible accordions collapsed by default
  const [openSection, setOpenSection] = useState<AccordionKey | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);

  useBackLayer({
    id: 'studio-trash-modal',
    tier: 'overlay',
    priority: 65,
    active: trashOpen,
    onBack: () => setTrashOpen(false),
  });
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'done'>('idle');

  const toggleSection = (key: AccordionKey) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  const totalWords = useMemo(
    () => papers.reduce((sum, p) => sum + p.wordCount, 0),
    [papers]
  );

  const streak = useMemo(
    () => computeWritingStreak(settings.dailyLogs || {}),
    [settings.dailyLogs]
  );

  const weekStats = useMemo(
    () => getLast7DaysStats(settings.dailyLogs || {}),
    [settings.dailyLogs]
  );

  const weeklyWords = useMemo(
    () => weekStats.reduce((sum, d) => sum + d.words, 0),
    [weekStats]
  );

  const maxWeekWords = Math.max(100, ...weekStats.map((d) => d.words));

  const activeFontLabel = useMemo(() => {
    const builtin = BUILTIN_FONTS.find(
      (f) => f.family === settings.globalAppearance.fontFamily
    );
    if (builtin) return lang === 'ar' ? builtin.nameAr : builtin.nameEn;
    const custom = customFonts.find(
      (cf) => `"${cf.family}", sans-serif` === settings.globalAppearance.fontFamily
    );
    return custom ? custom.name : 'IBM Plex Sans Arabic';
  }, [settings.globalAppearance.fontFamily, customFonts, lang]);

  const handleLanguageChange = async (nextLang: Language) => {
    await onUpdateSettings({ ...settings, language: nextLang });
  };

  const handleThemeChange = async (theme: ThemeId) => {
    await onUpdateSettings({ ...settings, theme });
  };

  const handleExportClick = async () => {
    const data = await onExportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qalami-backup-${new Date().toISOString().slice(0, 10)}.qalami.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await onImportBackup(file);
    setBackupFeedback(ok ? t.studio.backupSuccess : t.studio.backupError);
    setTimeout(() => setBackupFeedback(null), 4000);
    e.target.value = '';
  };

  const totalFontsCount = BUILTIN_FONTS.length + customFonts.length;
  const EntryChevron = lang === 'ar' ? ChevronLeft : ChevronRight;

  const handleCheckUpdates = async () => {
    setUpdateStatus('checking');
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
      }
    } catch {
      // Ignore environments without CacheStorage/SW
    }
    setTimeout(() => {
      setUpdateStatus('done');
    }, 400);
  };

  const formattedTotalWords = totalWords.toLocaleString(
    lang === 'ar' ? 'ar-u-nu-latn' : 'en-US'
  );
  const isDarkTheme = CURATED_THEMES[settings.theme].isDark;

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {/* Compact Top Brand Banner + 3-Stat Pill Strip */}
      <section className="space-y-3">
        <div
          className="origami-card rounded-2xl px-5 py-4 flex items-center justify-between gap-4"
          style={{
            backgroundColor: '#2563EB',
            color: '#FFFFFF',
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/qalami-icon.png"
              alt={t.appName}
              className="h-12 w-12 rounded-xl object-cover shrink-0 border border-white/25"
            />
            <div className="min-w-0">
              <img
                src={lang === 'ar' ? '/qalami-logo-ar.png' : '/qalami-logo-en.png'}
                alt={t.appName}
                className="h-9 sm:h-10 w-auto object-contain"
              />
              <p className="mt-0.5 text-[11px] sm:text-xs text-white/85 truncate">
                {t.studio.versionSubtitle}
              </p>
            </div>
          </div>

          <span className="text-xs font-medium text-white/90 shrink-0 hidden sm:inline">
            {t.studio.title}
          </span>
        </div>

        {/* Sleek 3-Stat Pill Strip */}
        <div
          className="grid grid-cols-3 rounded-2xl py-2.5 px-2"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <div className="px-3 text-center">
            <span className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
              {t.studio.totalWords}
            </span>
            <span className="text-sm sm:text-base font-bold tabular-nums" style={{ color: 'var(--q-ink)' }}>
              {formattedTotalWords}
            </span>
          </div>

          <div className="px-3 text-center border-s" style={{ borderColor: 'var(--q-hairline)' }}>
            <span className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
              {t.studio.totalPapers}
            </span>
            <span className="text-sm sm:text-base font-bold tabular-nums" style={{ color: 'var(--q-ink)' }}>
              {papers.length}
            </span>
          </div>

          <div className="px-3 text-center border-s" style={{ borderColor: 'var(--q-hairline)' }}>
            <span className="block text-[11px]" style={{ color: 'var(--q-muted)' }}>
              {t.studio.dailyStreak}
            </span>
            <span className="inline-flex items-center justify-center gap-1 text-sm sm:text-base font-bold tabular-nums text-[#3B82F6]">
              <Flame className="h-3.5 w-3.5" />
              <span>
                {streak} {lang === 'en' && streak === 1 ? 'day' : t.studio.daysUnit}
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* 5 Clean Collapsible Accordion Cards (collapsed by default) */}
      <div className="space-y-2.5">
        {/* 1. Appearance & Language */}
        <div
          className="rounded-2xl overflow-hidden transition-colors"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <button
            type="button"
            onClick={() => toggleSection('appearance')}
            aria-expanded={openSection === 'appearance'}
            className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-start min-h-[60px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'rgba(37, 99, 235, 0.14)', color: '#3B82F6' }}
              >
                <Palette className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-semibold" style={{ color: 'var(--q-ink)' }}>
                  {t.studio.accAppearance}
                </span>
                <span className="block text-xs truncate" style={{ color: 'var(--q-muted)' }}>
                  {t.themes[settings.theme]} • {lang === 'ar' ? 'العربية' : 'English'}
                </span>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                openSection === 'appearance' ? 'rotate-180' : ''
              }`}
              style={{ color: 'var(--q-muted)' }}
            />
          </button>

          {openSection === 'appearance' && (
            <div
              className="px-4 pb-4 pt-3 space-y-4 q-accordion-enter"
              style={{ borderTop: '1px solid var(--q-hairline)' }}
            >
              {/* Language Switcher with High-Contrast Sapphire Fill */}
              <div className="space-y-2">
                <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.studio.languageTitle}
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleLanguageChange('ar')}
                    className="min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors"
                    style={{
                      backgroundColor: lang === 'ar' ? '#2563EB' : 'var(--q-bg)',
                      color: lang === 'ar' ? '#FFFFFF' : 'var(--q-ink)',
                      border: lang === 'ar' ? '1px solid #2563EB' : '1px solid var(--q-border)',
                    }}
                  >
                    العربية (RTL)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageChange('en')}
                    className="min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors"
                    style={{
                      backgroundColor: lang === 'en' ? '#2563EB' : 'var(--q-bg)',
                      color: lang === 'en' ? '#FFFFFF' : 'var(--q-ink)',
                      border: lang === 'en' ? '1px solid #2563EB' : '1px solid var(--q-border)',
                    }}
                  >
                    English (LTR)
                  </button>
                </div>
              </div>

              {/* 5 Curated Themes in Uniform 2-Column Grid with Dual-Tone Swatches */}
              <div className="space-y-2">
                <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
                  {t.studio.themeTitle}
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {(Object.keys(CURATED_THEMES) as ThemeId[]).map((tid) => {
                    const spec = CURATED_THEMES[tid];
                    const active = settings.theme === tid;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => handleThemeChange(tid)}
                        className="flex items-center gap-2 rounded-xl px-2.5 sm:px-3 py-2.5 text-[11px] sm:text-xs font-medium transition-colors text-start min-h-[44px]"
                        style={{
                          backgroundColor: active ? 'rgba(37, 99, 235, 0.14)' : 'var(--q-bg)',
                          border: active ? '1px solid #2563EB' : '1px solid var(--q-border)',
                          color: 'var(--q-ink)',
                        }}
                      >
                        {/* Circular Dual-Tone Background / Ink Swatch */}
                        <span
                          className="h-5 w-5 rounded-full shrink-0 overflow-hidden"
                          style={{
                            background: `linear-gradient(135deg, ${spec.bg} 50%, ${spec.ink} 50%)`,
                            border: '1px solid rgba(128,128,128,0.45)',
                          }}
                          aria-hidden="true"
                        />
                        <span className="leading-tight">{t.themes[tid]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 2. Text Fonts Entry Card -> Opens Full-Page FontsManagerPage */}
        <div
          className="rounded-2xl overflow-hidden transition-colors"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <button
            type="button"
            data-testid="settings-fonts-card"
            onClick={onOpenFontsManager}
            className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-start min-h-[60px] hover:opacity-95 transition-opacity"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold"
                style={{
                  backgroundColor: 'rgba(37, 99, 235, 0.16)',
                  color: '#2563EB',
                  border: '1px solid rgba(37, 99, 235, 0.28)',
                }}
                aria-hidden="true"
              >
                T
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-semibold" style={{ color: 'var(--q-ink)' }}>
                  {t.studio.accFonts}
                </span>
                <span className="block text-xs truncate" style={{ color: 'var(--q-muted)' }}>
                  {activeFontLabel}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                data-testid="settings-fonts-count-badge"
                className="rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums"
                style={{
                  backgroundColor: 'rgba(37, 99, 235, 0.14)',
                  color: '#3B82F6',
                }}
              >
                {totalFontsCount}
              </span>
              <EntryChevron className="h-4 w-4 shrink-0" style={{ color: 'var(--q-muted)' }} />
            </div>
          </button>
        </div>

        {/* 3. Writing Analytics */}
        <div
          className="rounded-2xl overflow-hidden transition-colors"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <button
            type="button"
            onClick={() => toggleSection('analytics')}
            aria-expanded={openSection === 'analytics'}
            className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-start min-h-[60px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'rgba(37, 99, 235, 0.14)', color: '#3B82F6' }}
              >
                <BarChart3 className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-semibold" style={{ color: 'var(--q-ink)' }}>
                  {t.studio.accAnalytics}
                </span>
                <span className="block text-xs truncate tabular-nums" style={{ color: 'var(--q-muted)' }}>
                  {streak} {lang === 'en' && streak === 1 ? 'day' : t.studio.daysUnit} • {weeklyWords} {t.studio.weeklyWordsLabel}
                </span>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                openSection === 'analytics' ? 'rotate-180' : ''
              }`}
              style={{ color: 'var(--q-muted)' }}
            />
          </button>

          {openSection === 'analytics' && (
            <div
              className="px-4 pb-4 pt-3 space-y-4 q-accordion-enter"
              style={{ borderTop: '1px solid var(--q-hairline)' }}
            >
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--q-muted)' }}>
                <span>{t.studio.last7Days}</span>
                <span className="tabular-nums font-medium" style={{ color: 'var(--q-ink)' }}>
                  {weeklyWords} {t.wordUnit}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-2 items-end h-28">
                {weekStats.map((day) => {
                  const heightPct =
                    day.words > 0
                      ? Math.max(10, Math.round((day.words / maxWeekWords) * 100))
                      : 4;
                  const label = new Date(`${day.date}T00:00:00`).toLocaleDateString(
                    lang === 'ar' ? 'ar-EG' : 'en-US',
                    { weekday: 'short' }
                  );
                  return (
                    <div
                      key={day.date}
                      className="flex flex-col items-center justify-end h-full gap-1.5"
                    >
                      <span className="text-[10px] tabular-nums" style={{ color: 'var(--q-muted)' }}>
                        {day.words > 0 ? day.words : ''}
                      </span>
                      <div
                        className="w-full max-w-[28px] rounded-t-md transition-all duration-300"
                        style={{
                          height: `${heightPct}%`,
                          backgroundColor: day.words > 0 ? '#2563EB' : 'var(--q-hairline)',
                        }}
                        title={`${day.date}: ${day.words} ${t.wordUnit}`}
                      />
                      <span className="text-[11px] whitespace-nowrap" style={{ color: 'var(--q-muted)' }}>
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 4. Backup & Trash */}
        <div
          className="rounded-2xl overflow-hidden transition-colors"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <button
            type="button"
            onClick={() => toggleSection('backup')}
            aria-expanded={openSection === 'backup'}
            className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-start min-h-[60px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'rgba(37, 99, 235, 0.14)', color: '#3B82F6' }}
              >
                <Database className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-semibold" style={{ color: 'var(--q-ink)' }}>
                  {t.studio.accBackupTrash}
                </span>
                <span className="block text-xs truncate" style={{ color: 'var(--q-muted)' }}>
                  {t.studio.localStorageSubtitle}
                  {trash.length > 0 ? ` • ${t.studio.trashBtn}: ${trash.length}` : ''}
                </span>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                openSection === 'backup' ? 'rotate-180' : ''
              }`}
              style={{ color: 'var(--q-muted)' }}
            />
          </button>

          {openSection === 'backup' && (
            <div
              className="px-4 pb-4 pt-3 space-y-3 q-accordion-enter"
              style={{ borderTop: '1px solid var(--q-hairline)' }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleExportClick}
                  className="flex items-center justify-between rounded-xl px-4 py-3 text-xs sm:text-sm font-medium"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <Download className="h-4 w-4 text-[#3B82F6]" />
                    <span>{t.studio.exportBackup}</span>
                  </span>
                </button>

                <input
                  ref={backupInputRef}
                  type="file"
                  accept=".json,.qalami.json"
                  onChange={handleBackupFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="flex items-center justify-between rounded-xl px-4 py-3 text-xs sm:text-sm font-medium"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-ink)',
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <Upload className="h-4 w-4 text-[#3B82F6]" />
                    <span>{t.studio.importBackup}</span>
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setTrashOpen(true)}
                className="w-full flex items-center justify-between rounded-xl px-4 py-3 text-xs sm:text-sm font-medium"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                  color: 'var(--q-ink)',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <Trash2 className="h-4 w-4 text-rose-400" />
                  <span>{t.studio.trashBtn}</span>
                </span>
                <span className="text-xs tabular-nums" style={{ color: 'var(--q-muted)' }}>
                  {trash.length}
                </span>
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--q-muted)' }}>
                <span>
                  {t.studio.lastBackup}{' '}
                  {settings.lastBackupAt
                    ? formatRelativeTime(settings.lastBackupAt, lang)
                    : t.studio.neverBackedUp}
                </span>
                {backupFeedback && <span style={{ color: '#3B82F6' }}>{backupFeedback}</span>}
              </div>
            </div>
          )}
        </div>

        {/* 5. Updates & About Qalami */}
        <div
          className="rounded-2xl overflow-hidden transition-colors"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <button
            type="button"
            onClick={() => toggleSection('updates')}
            aria-expanded={openSection === 'updates'}
            className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-start min-h-[60px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'rgba(37, 99, 235, 0.14)', color: '#3B82F6' }}
              >
                <Info className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-semibold" style={{ color: 'var(--q-ink)' }}>
                  {t.studio.accUpdatesAbout}
                </span>
                <span className="block text-xs truncate" style={{ color: 'var(--q-muted)' }}>
                  {t.studio.versionSubtitle}
                </span>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                openSection === 'updates' ? 'rotate-180' : ''
              }`}
              style={{ color: 'var(--q-muted)' }}
            />
          </button>

          {openSection === 'updates' && (
            <div
              className="px-4 pb-4 pt-3 space-y-3 q-accordion-enter"
              style={{ borderTop: '1px solid var(--q-hairline)' }}
            >
              <button
                type="button"
                onClick={handleCheckUpdates}
                disabled={updateStatus === 'checking'}
                className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold text-white transition-opacity disabled:opacity-70"
                style={{ backgroundColor: '#2563EB' }}
              >
                <RefreshCw
                  className={`h-4 w-4 ${updateStatus === 'checking' ? 'animate-spin' : ''}`}
                />
                <span>
                  {updateStatus === 'checking'
                    ? t.studio.checkingUpdates
                    : t.studio.checkUpdates}
                </span>
              </button>

              {updateStatus === 'done' && (
                <p
                  className="rounded-xl px-3.5 py-2.5 text-xs leading-relaxed"
                  style={{
                    backgroundColor: 'rgba(37, 99, 235, 0.12)',
                    color: '#3B82F6',
                    border: '1px solid rgba(37, 99, 235, 0.25)',
                  }}
                >
                  {t.studio.updatesDone}
                </p>
              )}

              <button
                type="button"
                onClick={onOpenDownloadCenter}
                className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold transition-colors"
                style={{
                  backgroundColor: 'rgba(37, 99, 235, 0.12)',
                  color: '#3B82F6',
                  border: '1px solid rgba(37, 99, 235, 0.28)',
                }}
              >
                <Download className="h-4 w-4" />
                <span>{t.downloadCenter.openCenterBtn}</span>
              </button>

              <PWAInstallButton lang={lang} variant="card" />

              <p className="text-xs leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                {t.studio.privacyStatement}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Official MIVRA Developer Footer Card */}
      <footer
        className="rounded-2xl p-5"
        style={{
          backgroundColor: 'var(--q-elevated)',
          border: '1px solid var(--q-border)',
        }}
      >
        <div className="flex items-center gap-3.5">
          <img
            src="/qalami-icon.png"
            alt={t.appName}
            className="h-12 w-12 rounded-xl object-cover shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1 text-start">
            <p>
              <span
                dir="ltr"
                className="inline-flex items-center gap-1.5 text-sm sm:text-base font-bold"
              >
                <span style={{ color: 'var(--q-ink)' }}>Qalami</span>
                <span style={{ color: '#2563EB' }}>V1.5</span>
              </span>
            </p>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--q-muted)' }}>
              {t.studio.developerDesc}
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-center">
          <img
            src="/mivra-logo-blue.png"
            alt="MIVRA"
            className="h-16 w-auto object-contain select-none"
            style={{
              filter: isDarkTheme ? 'none' : 'invert(1) hue-rotate(180deg)',
            }}
          />
        </div>
      </footer>

      {/* Trash Modal */}
      {trashOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
            role="dialog"
            aria-modal="true"
            onClick={() => setTrashOpen(false)}
          >
            <div
              className="w-full sm:max-w-lg max-h-[88dvh] overflow-y-auto flex flex-col rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 q-sheet-enter"
              style={{
                backgroundColor: 'var(--q-elevated)',
                color: 'var(--q-ink)',
                border: '1px solid var(--q-border)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">{t.studio.trashBtn}</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--q-muted)' }}>
                  {t.studio.trashDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrashOpen(false)}
                aria-label={t.editor.close}
                className="flex h-9 w-9 items-center justify-center rounded-lg"
                style={{ color: 'var(--q-muted)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5">
              {trash.length === 0 ? (
                <p className="py-8 text-center text-sm" style={{ color: 'var(--q-muted)' }}>
                  {t.studio.emptyTrash}
                </p>
              ) : (
                trash.map((item) => {
                  const { displayTitle } = getSmartPaperTitle(
                    item.title,
                    item.plainText,
                    t.autoEmptyPaper
                  );
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid var(--q-border)',
                      }}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{displayTitle}</p>
                        <p className="text-xs tabular-nums" style={{ color: 'var(--q-muted)' }}>
                          {item.wordCount} {t.wordUnit} · {formatRelativeTime(item.deletedAt, lang)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRestoreTrash(item)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-white"
                          style={{ backgroundColor: '#2563EB' }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>{t.studio.restorePaper}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPermanentDeleteTrash(item.id)}
                          aria-label={t.studio.deleteForever}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          </div>,
          document.body
        )}
    </div>
  );
};
