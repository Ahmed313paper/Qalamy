import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileArchive,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppSettings,
  CustomFontRecord,
  FontLanguageCategory,
} from '../types/qalami';
import { TRANSLATIONS } from '../utils/i18n';
import { BUILTIN_FONTS } from '../utils/themes';
import {
  type FontImportResult,
  inferFontCategory,
} from '../utils/fontStorage';

interface FontsManagerPageProps {
  settings: AppSettings;
  customFonts: CustomFontRecord[];
  onBack: () => void;
  onSelectFont: (fontFamily: string) => Promise<void>;
  onImportBatch: (files: FileList | File[]) => Promise<FontImportResult>;
  onToggleCustomFontCategory: (
    font: CustomFontRecord,
    nextCategory: FontLanguageCategory
  ) => Promise<void>;
  onDeleteCustomFont: (id: string) => Promise<void>;
}

function formatImportToastMessage(
  count: number,
  skippedCount: number,
  lang: 'ar' | 'en'
): { text: string; isError: boolean } {
  const fm = TRANSLATIONS[lang].fontsManager;
  if (count === 0) {
    return { text: fm.importNoneValid, isError: true };
  }
  let base: string;
  if (count === 1) {
    base = fm.importedSingle;
  } else if (count === 2) {
    base = fm.importedDual;
  } else if (count <= 10) {
    base = fm.importedPlural(count);
  } else {
    base = fm.importedAlt(count);
  }
  if (skippedCount > 0) {
    base = `${base} ${fm.skippedSuffix(skippedCount)}`;
  }
  return { text: base, isError: false };
}

export const FontsManagerPage: React.FC<FontsManagerPageProps> = ({
  settings,
  customFonts,
  onBack,
  onSelectFont,
  onImportBatch,
  onToggleCustomFontCategory,
  onDeleteCustomFont,
}) => {
  const lang = settings.language;
  const isRtl = lang === 'ar';
  const fm = TRANSLATIONS[lang].fontsManager;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [activeCategory, setActiveCategory] = useState<FontLanguageCategory>('ar');
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState<{ text: string; isError: boolean } | null>(null);

  const showToast = (msg: { text: string; isError: boolean }) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  };

  const triggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setImporting(true);
    try {
      const result = await onImportBatch(files);
      const feedback = formatImportToastMessage(
        result.imported.length,
        result.skipped.length,
        lang
      );
      showToast(feedback);

      if (result.imported.length > 0) {
        const hasCurrentCategory = result.imported.some(
          (f) => (f.category || 'en') === activeCategory
        );
        if (!hasCurrentCategory && result.imported[0].category) {
          setActiveCategory(result.imported[0].category);
        }
      }
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const resolvedCustomFonts = useMemo(() => {
    return customFonts.map((cf) => ({
      ...cf,
      resolvedCategory:
        cf.category ||
        inferFontCategory({
          name: cf.name,
          buffer: cf.data,
        }),
    }));
  }, [customFonts]);

  const filteredBuiltIns = useMemo(
    () => BUILTIN_FONTS.filter((f) => f.category === activeCategory),
    [activeCategory]
  );

  const filteredCustom = useMemo(
    () => resolvedCustomFonts.filter((cf) => cf.resolvedCategory === activeCategory),
    [resolvedCustomFonts, activeCategory]
  );

  const specimenText = activeCategory === 'ar' ? fm.sampleArabic : fm.sampleEnglish;
  const specimenDir = activeCategory === 'ar' ? 'rtl' : 'ltr';
  const BackIcon = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div
      data-testid="fonts-manager-page"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-[100dvh] bg-[#050507] text-white flex flex-col"
    >
      <input
        ref={fileInputRef}
        data-testid="fonts-batch-input"
        type="file"
        accept=".ttf,.otf,.woff,.woff2,.zip"
        multiple
        onChange={handleFilesSelected}
        className="hidden"
      />

      {/* Sticky OLED Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#050507]/90 backdrop-blur-md border-b border-white/10 pt-[env(safe-area-inset-top)]">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          {/* Start (Right in RTL): Primary Electric Blue + إدراج */}
          <button
            type="button"
            data-testid="fonts-insert-btn"
            onClick={triggerFilePicker}
            disabled={importing}
            className="inline-flex items-center gap-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-60 text-white rounded-xl px-4 py-2 text-sm font-semibold transition-all min-h-[40px]"
          >
            {importing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4 hidden" aria-hidden="true" />
            )}
            <span>{importing ? fm.importingLabel : fm.insertBtn}</span>
          </button>

          {/* Center: Page Title */}
          <h1 className="font-bold text-lg text-white truncate text-center">
            {fm.title}
          </h1>

          {/* End (Left in RTL): Back Button */}
          <button
            type="button"
            data-testid="fonts-back-btn"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-zinc-300 hover:text-white hover:bg-white/5 transition-colors min-h-[40px]"
          >
            <span>{fm.backBtn}</span>
            <BackIcon className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-5 pb-[calc(3rem+env(safe-area-inset-bottom))] space-y-4">
        {/* 2. Font Bundle Info Card (.ZIP) */}
        <section
          data-testid="fonts-zip-bundle-card"
          className="bg-[#141418] rounded-2xl p-4 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="h-11 w-11 shrink-0 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 text-[#2563EB] flex items-center justify-center">
              <FileArchive className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-white">
                {fm.zipTitle}
              </h2>
              <p className="text-xs leading-relaxed text-zinc-400">
                {fm.zipSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="fonts-batch-import-btn"
            onClick={triggerFilePicker}
            disabled={importing}
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold bg-[#2563EB]/15 text-[#60A5FA] hover:bg-[#2563EB]/25 border border-[#2563EB]/30 transition-colors min-h-[40px]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{fm.batchImportBtn}</span>
          </button>
        </section>

        {/* 3. Language Filter Segmented Tabs */}
        <div
          role="tablist"
          aria-label={fm.title}
          className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#141418] border border-white/10"
        >
          <button
            type="button"
            role="tab"
            data-testid="fonts-tab-ar"
            aria-selected={activeCategory === 'ar'}
            onClick={() => setActiveCategory('ar')}
            className={`min-h-[42px] rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
              activeCategory === 'ar'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-[#141418] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {fm.tabArabic}
          </button>
          <button
            type="button"
            role="tab"
            data-testid="fonts-tab-en"
            aria-selected={activeCategory === 'en'}
            onClick={() => setActiveCategory('en')}
            className={`min-h-[42px] rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
              activeCategory === 'en'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-[#141418] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {fm.tabEnglish}
          </button>
        </div>

        {/* 4. Supported Formats Hint Banner */}
        <div className="rounded-xl bg-[#0B0B0E] border border-white/10 px-4 py-2.5 text-xs leading-relaxed text-zinc-400">
          {fm.hintBanner}
        </div>

        {/* 5. Unified Font Preview Cards List */}
        <section className="space-y-3" data-testid="fonts-cards-list">
          {/* Custom User-Imported Fonts first so newly added fonts are immediately prominent */}
          {filteredCustom.map((cf) => {
            const familyCss = `"${cf.family}", sans-serif`;
            const isSelected = settings.globalAppearance.fontFamily === familyCss;
            const targetFlipCategory: FontLanguageCategory =
              cf.resolvedCategory === 'ar' ? 'en' : 'ar';

            return (
              <div
                key={cf.id}
                role="button"
                tabIndex={0}
                data-testid={`font-card-custom-${cf.id}`}
                onClick={() => void onSelectFont(familyCss)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void onSelectFont(familyCss);
                  }
                }}
                className={`w-full text-start bg-[#141418] rounded-2xl p-4 border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#2563EB] ring-1 ring-[#2563EB]/40'
                    : 'border-white/10 hover:border-white/20'
                }`}
              >
                {/* Top Row */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center text-sm font-bold border"
                      style={{
                        backgroundColor: 'rgba(37, 99, 235, 0.16)',
                        color: '#2563EB',
                        borderColor: 'rgba(37, 99, 235, 0.32)',
                      }}
                      aria-hidden="true"
                    >
                      T
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          dir="auto"
                          className="text-sm font-bold text-white truncate max-w-full"
                        >
                          {cf.name}
                        </span>
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#2563EB] px-1.5 py-0.5 text-[10px] font-semibold text-white shrink-0">
                            <Check className="h-2.5 w-2.5" />
                            <span>{fm.activeBadge}</span>
                          </span>
                        )}
                      </div>
                      <span className="block text-[11px] uppercase tracking-wider text-zinc-400 mt-0.5">
                        {cf.format}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid={`font-recategorize-${cf.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        void onToggleCustomFontCategory(cf, targetFlipCategory);
                      }}
                      className="rounded-lg px-2 py-1 text-[11px] font-medium bg-white/5 text-zinc-300 hover:bg-white/10 border border-white/10 transition-colors"
                      title={
                        targetFlipCategory === 'ar' ? fm.tabArabic : fm.tabEnglish
                      }
                    >
                      {targetFlipCategory === 'ar'
                        ? fm.moveCategoryAr
                        : fm.moveCategoryEn}
                    </button>
                    <button
                      type="button"
                      data-testid={`font-delete-${cf.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        void onDeleteCustomFont(cf.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-400 hover:bg-rose-500/15 border border-rose-500/20 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{fm.deleteBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Live Specimen Preview Box */}
                <div className="bg-[#0B0B0E] rounded-xl p-3.5 mt-3 border border-white/5">
                  <p
                    dir={specimenDir}
                    className={`text-base sm:text-lg leading-relaxed text-zinc-100 break-words ${
                      specimenDir === 'ltr' ? 'text-left' : 'text-right'
                    }`}
                    style={{ fontFamily: familyCss }}
                  >
                    {specimenText}
                  </p>
                </div>
              </div>
            );
          })}

          {/* Built-in Default Fonts */}
          {filteredBuiltIns.map((font) => {
            const isSelected = settings.globalAppearance.fontFamily === font.family;
            const displayName = isRtl ? font.nameAr : font.nameEn;

            return (
              <button
                key={font.id}
                type="button"
                data-testid={`font-card-builtin-${font.id}`}
                onClick={() => void onSelectFont(font.family)}
                className={`w-full text-start bg-[#141418] rounded-2xl p-4 border transition-all ${
                  isSelected
                    ? 'border-[#2563EB] ring-1 ring-[#2563EB]/40'
                    : 'border-white/10 hover:border-white/20'
                }`}
              >
                {/* Top Row */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center text-sm font-bold border"
                      style={{
                        backgroundColor: 'rgba(37, 99, 235, 0.16)',
                        color: '#2563EB',
                        borderColor: 'rgba(37, 99, 235, 0.32)',
                      }}
                      aria-hidden="true"
                    >
                      T
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white truncate">
                          {displayName}
                        </span>
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#2563EB] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            <Check className="h-2.5 w-2.5" />
                            <span>{fm.activeBadge}</span>
                          </span>
                        )}
                      </div>
                      <span className="block text-[11px] text-zinc-400 truncate mt-0.5">
                        {isRtl ? font.roleAr : font.roleEn}
                      </span>
                    </div>
                  </div>

                  <span className="shrink-0 rounded-lg bg-white/5 border border-white/10 px-2.5 py-1 text-[11px] font-medium text-zinc-400">
                    {fm.defaultBadge}
                  </span>
                </div>

                {/* Live Specimen Preview Box */}
                <div className="bg-[#0B0B0E] rounded-xl p-3.5 mt-3 border border-white/5">
                  <p
                    dir={specimenDir}
                    className={`text-base sm:text-lg leading-relaxed text-zinc-100 break-words ${
                      specimenDir === 'ltr' ? 'text-left' : 'text-right'
                    }`}
                    style={{ fontFamily: font.family }}
                  >
                    {specimenText}
                  </p>
                </div>
              </button>
            );
          })}

          {filteredBuiltIns.length === 0 && filteredCustom.length === 0 && (
            <div className="rounded-2xl bg-[#141418] border border-white/10 p-8 text-center text-sm text-zinc-400">
              {activeCategory === 'ar' ? fm.emptyArabic : fm.emptyEnglish}
            </div>
          )}
        </section>
      </main>

      {/* Crisp Batch Import Confirmation Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="fonts-import-toast"
          className="fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] z-50 flex justify-center px-4 pointer-events-none q-sheet-enter"
        >
          <div
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-2xl border backdrop-blur-md ${
              toast.isError
                ? 'bg-[#2A1219] text-rose-200 border-rose-500/50'
                : 'bg-[#161B26] text-white border-[#2563EB]'
            }`}
          >
            {!toast.isError && <Check className="h-4 w-4 text-[#3B82F6] shrink-0" />}
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  );
};
