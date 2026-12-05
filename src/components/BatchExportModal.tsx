import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  FileArchive,
  FileText,
  Files,
  Printer,
  X,
} from 'lucide-react';
import type { Language, Paper, PaperSize } from '../types/qalami';
import { TRANSLATIONS } from '../utils/i18n';
import {
  buildMergedPlainText,
  buildMergedPrintHtml,
  buildZipEntriesForPapers,
  sanitizeBatchFilename,
  type BatchZipFormat,
} from '../utils/batchExport';
import { buildZipArchive, formatZipByteSize } from '../utils/zipBuilder';
import {
  downloadBlobFile,
  downloadTextFile,
  printHtmlDocument,
} from '../utils/exportUtils';

interface BatchExportModalProps {
  open: boolean;
  papers: Paper[];
  archiveBaseName?: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  direction: 'auto' | 'rtl' | 'ltr';
  paperSize?: PaperSize;
  lang: Language;
  onClose: () => void;
}

export const BatchExportModal: React.FC<BatchExportModalProps> = ({
  open,
  papers,
  archiveBaseName,
  fontFamily,
  fontSize,
  lineHeight,
  direction,
  paperSize,
  lang,
  onClose,
}) => {
  const t = TRANSLATIONS[lang];
  const be = t.batchExport;

  const [pageBreakBetweenPapers, setPageBreakBetweenPapers] = useState(true);
  const [zipFormat, setZipFormat] = useState<BatchZipFormat>('txt');
  const [downloadedFeedback, setDownloadedFeedback] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDownloadedFeedback(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [open, onClose]);

  const resolvedBaseName = useMemo(() => {
    const candidate = archiveBaseName?.trim() || be.defaultArchiveName;
    return sanitizeBatchFilename(candidate, 'qalami-export');
  }, [archiveBaseName, be.defaultArchiveName]);

  const zipBundle = useMemo(() => {
    if (!open || papers.length === 0) {
      return { filename: `${resolvedBaseName}.zip`, bytes: new Uint8Array(0), sizeLabel: '' };
    }
    const entries = buildZipEntriesForPapers(papers, zipFormat, t.autoEmptyPaper);
    const bytes = buildZipArchive(entries);
    return {
      filename: `${resolvedBaseName}.zip`,
      bytes,
      sizeLabel: formatZipByteSize(bytes.byteLength, lang),
    };
  }, [open, papers, zipFormat, t.autoEmptyPaper, resolvedBaseName, lang]);

  if (!open || papers.length === 0 || typeof document === 'undefined') return null;

  const handleMergedTxt = () => {
    const content = buildMergedPlainText(papers, t.autoEmptyPaper);
    downloadTextFile(`${resolvedBaseName}.txt`, content, 'text/plain;charset=utf-8');
  };

  const handleMergedPdf = () => {
    const html = buildMergedPrintHtml({
      papers,
      emptyFallback: t.autoEmptyPaper,
      archiveTitle: resolvedBaseName,
      fontFamily,
      fontSize,
      lineHeight,
      direction,
      paperSize,
      lang,
      pageBreakBetweenPapers,
    });
    printHtmlDocument(html);
  };

  const handleDownloadZip = () => {
    const copy = new Uint8Array(zipBundle.bytes.byteLength);
    copy.set(zipBundle.bytes);
    const blob = new Blob([copy.buffer], { type: 'application/zip' });
    downloadBlobFile(zipBundle.filename, blob);
    setDownloadedFeedback(true);
    window.setTimeout(() => setDownloadedFeedback(false), 2600);
  };

  const countSubtitle =
    papers.length === 1
      ? be.subtitleSingle
      : `${papers.length} ${be.subtitleSuffix}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label={be.title}
      onClick={onClose}
    >
      <div
        data-testid="batch-export-modal"
        className="w-full sm:max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5 shadow-2xl q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          border: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto h-1 w-10 rounded-full opacity-35 sm:hidden"
          style={{ backgroundColor: 'var(--q-muted)' }}
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'rgba(37, 99, 235, 0.14)',
                color: '#3B82F6',
                border: '1px solid rgba(37, 99, 235, 0.28)',
              }}
            >
              <Files className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold truncate">{be.title}</h2>
              <p className="text-xs truncate tabular-nums" style={{ color: 'var(--q-muted)' }}>
                {countSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="batch-export-close-btn"
            onClick={onClose}
            aria-label={t.editor.close}
            className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0"
            style={{ color: 'var(--q-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode A: Merged Single Document */}
        <section
          className="rounded-2xl p-4 space-y-3.5"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">{be.modeMergedTitle}</h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--q-muted)' }}>
              {be.modeMergedDesc}
            </p>
          </div>

          {/* Page break toggle for Print-Ready PDF */}
          <button
            type="button"
            role="switch"
            aria-checked={pageBreakBetweenPapers}
            data-testid="batch-export-pagebreak-toggle"
            onClick={() => setPageBreakBetweenPapers((v) => !v)}
            className="w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor: 'var(--q-bg)',
              border: '1px solid var(--q-border)',
            }}
          >
            <span>{be.pageBreakLabel}</span>
            <span
              className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
              style={{
                backgroundColor: pageBreakBetweenPapers ? '#2563EB' : 'var(--q-border)',
              }}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                  pageBreakBetweenPapers
                    ? lang === 'ar'
                      ? '-translate-x-[18px]'
                      : 'translate-x-[18px]'
                    : lang === 'ar'
                      ? '-translate-x-[3px]'
                      : 'translate-x-[3px]'
                }`}
              />
            </span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="batch-export-merged-txt-btn"
              onClick={handleMergedTxt}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium transition-colors hover:bg-white/5"
              style={{
                backgroundColor: 'var(--q-bg)',
                border: '1px solid var(--q-border)',
                color: 'var(--q-ink)',
              }}
            >
              <FileText className="h-4 w-4 shrink-0 text-[#3B82F6]" />
              <span>{be.exportMergedTxt}</span>
            </button>

            <button
              type="button"
              data-testid="batch-export-merged-pdf-btn"
              onClick={handleMergedPdf}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium transition-colors hover:bg-white/5"
              style={{
                backgroundColor: 'var(--q-bg)',
                border: '1px solid var(--q-border)',
                color: 'var(--q-ink)',
              }}
            >
              <Printer className="h-4 w-4 shrink-0 text-[#3B82F6]" />
              <span>{be.exportMergedPdf}</span>
            </button>
          </div>
        </section>

        {/* Mode B: Individual Files inside UTF-8 ZIP Archive */}
        <section
          className="rounded-2xl p-4 space-y-3.5"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
          }}
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">{be.modeZipTitle}</h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--q-muted)' }}>
              {be.modeZipDesc}
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium" style={{ color: 'var(--q-muted)' }}>
              {be.zipFormatLabel}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['txt', 'md'] as BatchZipFormat[]).map((fmt) => {
                const active = zipFormat === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    data-testid={`batch-export-zip-format-${fmt}`}
                    onClick={() => setZipFormat(fmt)}
                    className="min-h-[40px] rounded-xl px-3 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? 'rgba(37, 99, 235, 0.14)' : 'var(--q-bg)',
                      color: active ? '#3B82F6' : 'var(--q-ink)',
                      border: active ? '1px solid #2563EB' : '1px solid var(--q-border)',
                    }}
                  >
                    {fmt === 'txt' ? be.formatTxt : be.formatMd}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ready-to-Download MIVRA Download Card */}
          <div
            data-testid="batch-export-zip-card"
            className="rounded-xl p-3.5 space-y-3"
            style={{
              backgroundColor: 'var(--q-bg)',
              border: '1px solid rgba(37, 99, 235, 0.32)',
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: '#2563EB', color: '#FFFFFF' }}
                >
                  <FileArchive className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium" style={{ color: '#3B82F6' }}>
                    {be.readyTitle}
                  </p>
                  <p
                    data-testid="batch-export-zip-filename"
                    className="text-xs sm:text-sm font-semibold truncate"
                    dir="auto"
                    style={{ color: 'var(--q-ink)' }}
                  >
                    {zipBundle.filename}
                  </p>
                </div>
              </div>

              <div
                data-testid="batch-export-zip-meta"
                className="text-[11px] sm:text-xs font-medium tabular-nums text-end shrink-0"
                style={{ color: 'var(--q-muted)' }}
              >
                <div>
                  {papers.length} {be.filesCountUnit}
                </div>
                <div>{zipBundle.sizeLabel}</div>
              </div>
            </div>

            <button
              type="button"
              data-testid="batch-export-zip-download-btn"
              onClick={handleDownloadZip}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-95"
              style={{ backgroundColor: '#2563EB' }}
            >
              {downloadedFeedback ? (
                <>
                  <Check className="h-4 w-4 shrink-0" />
                  <span>{be.downloadedToast}</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 shrink-0" />
                  <span>{be.downloadZipBtn}</span>
                </>
              )}
            </button>
          </div>
        </section>
      </div>
    </div>,
    document.body
  );
};
