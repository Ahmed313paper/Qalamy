import type { Language, Paper, PaperSize } from '../types/qalami';
import { escapeHtml, sanitizeFontFamilyCss, sanitizeRichHtml } from './security';
import { getSmartPaperTitle, htmlToMarkdown, stripHtmlToText } from './textUtils';
import { PAPER_SIZE_SPECS } from './paperStorage';
import type { ZipEntryInput } from './zipBuilder';

export type BatchZipFormat = 'txt' | 'md';

export function sanitizeBatchFilename(rawName: string, fallback: string): string {
  const cleaned = (rawName || '')
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

export function deduplicateBatchFilenames(
  bases: string[],
  ext: string
): string[] {
  const seen = new Map<string, number>();
  const cleanExt = ext.startsWith('.') ? ext : `.${ext}`;

  return bases.map((base) => {
    const normalizedKey = base.toLowerCase();
    const count = (seen.get(normalizedKey) || 0) + 1;
    seen.set(normalizedKey, count);
    if (count === 1) {
      return `${base}${cleanExt}`;
    }
    return `${base} (${count})${cleanExt}`;
  });
}

export function getResolvedPaperTitle(paper: Paper, emptyFallback: string): string {
  return getSmartPaperTitle(paper.title, paper.plainText, emptyFallback).displayTitle;
}

export function buildMergedPlainText(
  papers: Paper[],
  emptyFallback: string
): string {
  if (papers.length === 0) return '';
  const blocks = papers.map((paper) => {
    const heading = getResolvedPaperTitle(paper, emptyFallback);
    const body = stripHtmlToText(paper.contentHtml) || paper.plainText.trim();
    const divider = '='.repeat(Math.min(44, Math.max(12, heading.length)));
    return body ? `${heading}\n${divider}\n\n${body}` : `${heading}\n${divider}`;
  });
  return `${blocks.join('\n\n———\n\n')}\n`;
}

export function buildMergedPrintHtml(params: {
  papers: Paper[];
  emptyFallback: string;
  archiveTitle: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  direction: 'auto' | 'rtl' | 'ltr';
  paperSize?: PaperSize;
  lang: Language;
  pageBreakBetweenPapers: boolean;
}): string {
  const dirAttr =
    params.direction === 'auto'
      ? params.lang === 'ar'
        ? 'rtl'
        : 'ltr'
      : params.direction;
  const safeFont = sanitizeFontFamilyCss(params.fontFamily);
  const safeDocTitle = escapeHtml(params.archiveTitle || 'Qalami');
  const sizeSpec = PAPER_SIZE_SPECS[params.paperSize || 'A4'];

  const sectionsHtml = params.papers
    .map((paper, idx) => {
      const title = getResolvedPaperTitle(paper, params.emptyFallback);
      const safeTitle = escapeHtml(title);
      const safeBody = sanitizeRichHtml(paper.contentHtml);
      const breakClass =
        params.pageBreakBetweenPapers && idx > 0 ? ' paper-section page-break' : ' paper-section';

      return `<section class="${breakClass.trim()}">
        <h1 class="doc-title">${safeTitle}</h1>
        <article>${safeBody}</article>
      </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="${params.lang}" dir="${dirAttr}">
<head>
  <meta charset="utf-8" />
  <title>${safeDocTitle}</title>
  <link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Cairo:wght@400;600;700&family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Noto+Naskh+Arabic:wght@400;600;700&family=Tajawal:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: ${sizeSpec.pageCssSize}; margin: ${sizeSpec.marginCss}; }
    body {
      font-family: ${safeFont};
      font-size: ${params.fontSize}px;
      line-height: ${params.lineHeight};
      color: #14171F;
      background: #FFFFFF;
      margin: 0;
      padding: 0;
    }
    .paper-section + .paper-section:not(.page-break) {
      margin-top: 2.5em;
      padding-top: 1.75em;
      border-top: 1px dashed #CBD5E1;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
    h1.doc-title {
      font-size: 1.65em;
      font-weight: 700;
      margin: 0 0 0.8em;
      padding-bottom: 0.4em;
      border-bottom: 1px solid #E2E6EE;
    }
    h1 { font-size: 1.5em; margin: 1.1em 0 0.4em; font-weight: 700; }
    h2 { font-size: 1.28em; margin: 1em 0 0.35em; font-weight: 600; }
    h3 { font-size: 1.12em; margin: 0.9em 0 0.3em; font-weight: 600; }
    p { margin: 0 0 0.75em; }
    blockquote {
      margin: 1em 0;
      padding: 0.6em 1em;
      background: #F6F8FB;
      border: 1px solid #E2E6EE;
      border-radius: 8px;
      color: #3B4252;
    }
    ul, ol { padding-inline-start: 1.5em; margin: 0.5em 0 0.9em; }
    img { max-width: 100%; height: auto; border-radius: 8px; }
    .footer-mark {
      margin-top: 2.5em;
      padding-top: 0.8em;
      border-top: 1px solid #E2E6EE;
      font-size: 11px;
      color: #6B7280;
      text-align: center;
    }
  </style>
</head>
<body>
  ${sectionsHtml}
  <div class="footer-mark">Qalami (قلمي) — MIVRA</div>
</body>
</html>`;
}

export function buildZipEntriesForPapers(
  papers: Paper[],
  format: BatchZipFormat,
  emptyFallback: string
): ZipEntryInput[] {
  const baseNames = papers.map((paper, idx) => {
    const resolved = getResolvedPaperTitle(paper, `${emptyFallback} ${idx + 1}`);
    return sanitizeBatchFilename(resolved, `${emptyFallback}-${idx + 1}`);
  });
  const finalNames = deduplicateBatchFilenames(baseNames, format);

  return papers.map((paper, idx) => {
    const title = getResolvedPaperTitle(paper, emptyFallback);
    if (format === 'md') {
      const md = htmlToMarkdown(paper.contentHtml, title);
      return {
        name: finalNames[idx],
        content: md,
        modifiedAt: paper.updatedAt || Date.now(),
      };
    }
    const body = stripHtmlToText(paper.contentHtml) || paper.plainText.trim();
    const divider = '='.repeat(Math.min(40, Math.max(8, title.length)));
    const content = body ? `${title}\n${divider}\n\n${body}\n` : `${title}\n${divider}\n`;
    return {
      name: finalNames[idx],
      content,
      modifiedAt: paper.updatedAt || Date.now(),
    };
  });
}

export function toggleSelectionSet(current: Set<string>, id: string): Set<string> {
  const next = new Set(current);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  return next;
}

export function areAllVisibleSelected(
  visibleIds: string[],
  selectedIds: Set<string>
): boolean {
  if (visibleIds.length === 0) return false;
  return visibleIds.every((id) => selectedIds.has(id));
}

export function computeAreAllPinned(selectedPapers: Paper[]): boolean {
  return selectedPapers.length > 0 && selectedPapers.every((p) => p.pinned);
}

export function computeAreAllLocked(selectedPapers: Paper[]): boolean {
  return selectedPapers.length > 0 && selectedPapers.every((p) => p.readOnlyLock);
}

export function getOrderedSelectedPapers(
  orderedVisiblePapers: Paper[],
  selectedIds: Set<string>,
  allPapers: Paper[] = []
): Paper[] {
  const picked: Paper[] = [];
  const seen = new Set<string>();
  for (const p of orderedVisiblePapers) {
    if (selectedIds.has(p.id)) {
      picked.push(p);
      seen.add(p.id);
    }
  }
  for (const p of allPapers) {
    if (selectedIds.has(p.id) && !seen.has(p.id)) {
      picked.push(p);
      seen.add(p.id);
    }
  }
  return picked;
}
