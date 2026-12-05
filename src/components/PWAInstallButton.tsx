import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWA';
import type { Language } from '../types/qalami';
import { TRANSLATIONS } from '../utils/i18n';

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang, variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = TRANSLATIONS[lang];

  if (isInstalled) return null;

  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={handleClick}
          className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition-colors"
          style={{
            backgroundColor: 'rgba(37, 99, 235, 0.12)',
            color: '#3B82F6',
            border: '1px solid rgba(37, 99, 235, 0.28)',
          }}
        >
          <span className="flex items-center gap-2.5">
            {isIOS ? <Smartphone className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            <span>{isIOS ? t.studio.installAppIOS : t.studio.installApp}</span>
          </span>
          <span className="text-xs opacity-80">PWA</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          style={{ backgroundColor: '#2563EB' }}
        >
          <Download className="h-3.5 w-3.5" />
          <span>{isIOS ? 'iOS' : 'PWA'}</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm q-backdrop-enter"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-2xl p-6 q-sheet-enter"
            style={{
              backgroundColor: 'var(--q-elevated)',
              color: 'var(--q-ink)',
              border: '1px solid var(--q-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">{t.studio.installAppIOS}</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={t.editor.close}
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:opacity-80"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--q-muted)' }}>
              {lang === 'ar'
                ? '١. اضغط على زر المشاركة (Share) في شريط Safari.\n٢. اختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen).'
                : '1. Tap the Share button in Safari.\n2. Scroll down and tap Add to Home Screen.'}
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-xl py-2.5 text-sm font-medium text-white"
              style={{ backgroundColor: '#2563EB' }}
            >
              {t.editor.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
