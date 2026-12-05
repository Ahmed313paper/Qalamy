import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Download,
  Laptop,
  RefreshCw,
  Share,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language } from '../types/qalami';
import { TRANSLATIONS } from '../utils/i18n';
import { usePWAInstall } from '../hooks/usePWA';
import { QALAMI_APK_URL, refreshQalamiAppCaches } from '../utils/platform';

interface SmartDownloadModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
}

export const SmartDownloadModal: React.FC<SmartDownloadModalProps> = ({
  open,
  onClose,
  lang,
}) => {
  const { isInstallable, isStandalone, detectedOS, install } = usePWAInstall();
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateDone, setUpdateDone] = useState(false);
  const [pwaHintVisible, setPwaHintVisible] = useState(false);

  if (!open || typeof document === 'undefined') return null;

  const t = TRANSLATIONS[lang];
  const dc = t.downloadCenter;

  const isMobileApkOS = detectedOS === 'Android' || detectedOS === 'HarmonyOS';
  const isAppleMobileOS = detectedOS === 'iOS' || detectedOS === 'iPadOS';

  const handleInstallPwa = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) setPwaHintVisible(true);
    } else {
      setPwaHintVisible((prev) => !prev);
    }
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdates(true);
    setUpdateDone(false);
    await refreshQalamiAppCaches();
    setTimeout(() => {
      setCheckingUpdates(false);
      setUpdateDone(true);
    }, 350);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label={dc.title}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xl pb-[calc(1.25rem+env(safe-area-inset-bottom))] q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-bg)',
          color: 'var(--q-ink)',
          border: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Card 1: App Identity + Live OS Status Pill */}
        <section
          className="rounded-2xl p-4 space-y-3"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/qalami-icon.png"
                alt={t.appName}
                className="h-12 w-12 rounded-xl object-cover shrink-0"
              />
              <div className="min-w-0">
                <h2 className="text-base font-bold leading-snug">{dc.title}</h2>
                <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                  {dc.subtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.editor.close}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors hover:opacity-80"
              style={{
                backgroundColor: 'var(--q-elevated)',
                color: 'var(--q-muted)',
                border: '1px solid var(--q-border)',
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div
              className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: 'rgba(37, 99, 235, 0.14)',
                color: '#3B82F6',
                border: '1px solid rgba(37, 99, 235, 0.28)',
              }}
            >
              {isMobileApkOS || isAppleMobileOS ? (
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Laptop className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                {dc.deviceLabel} <strong dir="ltr">{detectedOS}</strong>
              </span>
            </div>

            <span
              dir="ltr"
              className="inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold"
              style={{
                backgroundColor: 'var(--q-elevated)',
                color: '#2563EB',
                border: '1px solid var(--q-border)',
              }}
            >
              {dc.versionBadge}
            </span>
          </div>
        </section>

        {/* Card 2: OS-Tailored Install Options + Cache-Safe Update Check */}
        <section
          className="rounded-2xl p-4 space-y-3"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          {isStandalone && (
            <div
              className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium"
              style={{
                backgroundColor: 'rgba(37, 99, 235, 0.12)',
                color: '#3B82F6',
                border: '1px solid rgba(37, 99, 235, 0.25)',
              }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{dc.installedBadge}</span>
            </div>
          )}

          {isMobileApkOS && (
            <div className="space-y-2.5">
              <a
                href={QALAMI_APK_URL}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold text-white transition-opacity hover:opacity-95"
                style={{ backgroundColor: '#2563EB' }}
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>{dc.downloadApk}</span>
              </a>
              <p className="text-[11px] text-center" style={{ color: 'var(--q-muted)' }}>
                {dc.apkNote}
              </p>

              {!isStandalone && (
                <button
                  type="button"
                  onClick={() => void handleInstallPwa()}
                  className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium transition-colors"
                  style={{
                    backgroundColor: 'var(--q-elevated)',
                    color: 'var(--q-ink)',
                    border: '1px solid var(--q-border)',
                  }}
                >
                  <Smartphone className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span>{dc.installPwaInstant}</span>
                </button>
              )}

              {pwaHintVisible && (
                <p
                  className="rounded-xl px-3 py-2 text-xs leading-relaxed"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    color: 'var(--q-muted)',
                    border: '1px solid var(--q-border)',
                  }}
                >
                  {dc.pwaMobileHint}
                </p>
              )}
            </div>
          )}

          {isAppleMobileOS && (
            <div
              className="rounded-xl p-3.5 space-y-2 text-xs leading-relaxed"
              style={{
                backgroundColor: 'var(--q-bg)',
                border: '1px solid var(--q-border)',
              }}
            >
              <div className="flex items-center gap-2 font-semibold" style={{ color: '#3B82F6' }}>
                <Share className="h-3.5 w-3.5 shrink-0" />
                <span>{t.studio.installAppIOS}</span>
              </div>
              <p style={{ color: 'var(--q-ink)' }}>{dc.iosStep1}</p>
              <p style={{ color: 'var(--q-ink)' }}>{dc.iosStep2}</p>
              <p style={{ color: 'var(--q-ink)' }}>{dc.iosStep3}</p>
            </div>
          )}

          {!isMobileApkOS && !isAppleMobileOS && (
            <div className="space-y-2.5">
              {!isStandalone && (
                <button
                  type="button"
                  onClick={() => void handleInstallPwa()}
                  className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold text-white transition-opacity hover:opacity-95"
                  style={{ backgroundColor: '#2563EB' }}
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>{dc.installPwaDesktop}</span>
                </button>
              )}
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--q-muted)' }}>
                {dc.pwaDesktopHint}
              </p>
            </div>
          )}

          <div className="pt-1" style={{ borderTop: '1px solid var(--q-hairline)' }}>
            <button
              type="button"
              onClick={() => void handleCheckUpdates()}
              disabled={checkingUpdates}
              className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-70"
              style={{
                backgroundColor: 'rgba(37, 99, 235, 0.12)',
                color: '#3B82F6',
                border: '1px solid rgba(37, 99, 235, 0.28)',
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdates ? 'animate-spin' : ''}`} />
              <span>{checkingUpdates ? dc.checkingUpdates : dc.checkUpdatesNow}</span>
            </button>

            {updateDone && (
              <p
                className="mt-2 rounded-xl px-3 py-2 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'rgba(37, 99, 235, 0.1)',
                  color: '#3B82F6',
                  border: '1px solid rgba(37, 99, 235, 0.22)',
                }}
              >
                {dc.updatesRefreshed}
              </p>
            )}
          </div>
        </section>

        {/* Card 3: What's New in This Release */}
        <section
          className="rounded-2xl p-4 space-y-2.5"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-[#2563EB] shrink-0" />
            <span>{dc.whatsNewTitle}</span>
          </div>

          <ul className="space-y-2">
            {dc.whatsNewItems.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed">
                <span
                  className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: '#2563EB' }}
                  aria-hidden="true"
                />
                <span style={{ color: 'var(--q-muted)' }}>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>,
    document.body
  );
};
