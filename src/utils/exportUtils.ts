import type { Language, PaperSize, ThemeId } from '../types/qalami';
import { CURATED_THEMES } from './themes';
import { htmlToMarkdown, stripHtmlToText } from './textUtils';
import { escapeHtml, sanitizeFontFamilyCss, sanitizeRichHtml } from './security';
import { PAPER_SIZE_SPECS } from './paperStorage';

export function downloadBlobFile(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  downloadBlobFile(filename, blob);
}

export function printHtmlDocument(htmlDocument: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(htmlDocument);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) document.body.removeChild(iframe);
      }, 1500);
    }
  }, 450);
}

export function exportPaperAsMarkdown(title: string, html: string, fallbackName: string): void {
  const safeName = (title.trim() || fallbackName).replace(/[\\/:*?"<>|]/g, '-');
  const md = htmlToMarkdown(html, title);
  downloadTextFile(`${safeName}.md`, md, 'text/markdown;charset=utf-8');
}

export function exportPaperAsPlainText(title: string, html: string, fallbackName: string): void {
  const safeName = (title.trim() || fallbackName).replace(/[\\/:*?"<>|]/g, '-');
  const text = stripHtmlToText(html);
  const full = title.trim() ? `${title.trim()}\n${'='.repeat(Math.min(40, title.trim().length))}\n\n${text}\n` : `${text}\n`;
  downloadTextFile(`${safeName}.txt`, full, 'text/plain;charset=utf-8');
}

export function printPaperAsPdf(params: {
  title: string;
  html: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  direction: 'auto' | 'rtl' | 'ltr';
  paperSize?: PaperSize;
  lang: Language;
}): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  const dirAttr = params.direction === 'auto' ? (params.lang === 'ar' ? 'rtl' : 'ltr') : params.direction;
  const safeTitle = escapeHtml(params.title.trim());
  const safeHtml = sanitizeRichHtml(params.html);
  const safeFont = sanitizeFontFamilyCss(params.fontFamily);
  const sizeSpec = PAPER_SIZE_SPECS[params.paperSize || 'A4'];

  doc.open();
  doc.write(`<!doctype html>
<html lang="${params.lang}" dir="${dirAttr}">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle || 'Qalami Paper'}</title>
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
    h1.doc-title {
      font-size: 1.75em;
      font-weight: 700;
      margin: 0 0 0.9em;
      padding-bottom: 0.45em;
      border-bottom: 1px solid #E2E6EE;
    }
    h1 { font-size: 1.55em; margin: 1.1em 0 0.4em; font-weight: 700; }
    h2 { font-size: 1.3em; margin: 1em 0 0.35em; font-weight: 600; }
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
  ${safeTitle ? `<h1 class="doc-title">${safeTitle}</h1>` : ''}
  <article>${safeHtml}</article>
  <div class="footer-mark">Qalami (قلمي) — MIVRA</div>
</body>
</html>`);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) document.body.removeChild(iframe);
      }, 1500);
    }
  }, 450);
}

export async function generateQuoteCardPng(params: {
  quote: string;
  paperTitle: string;
  themeId: ThemeId;
  fontFamily: string;
  lang: Language;
}): Promise<string> {
  const theme = CURATED_THEMES[params.themeId];
  const canvas = document.createElement('canvas');
  const width = 1080;
  const height = 1080;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  // Outer architectural card with origami corner fold
  const pad = 76;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  const fold = 56;
  const r = 28;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(pad + cardW - fold, pad);
  ctx.lineTo(pad + cardW, pad + fold);
  ctx.lineTo(pad + cardW, pad + cardH - r);
  ctx.quadraticCurveTo(pad + cardW, pad + cardH, pad + cardW - r, pad + cardH);
  ctx.lineTo(pad + r, pad + cardH);
  ctx.quadraticCurveTo(pad, pad + cardH, pad, pad + cardH - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();
  ctx.fillStyle = theme.card;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.border;
  ctx.stroke();

  // Origami fold flap
  ctx.beginPath();
  ctx.moveTo(pad + cardW - fold, pad);
  ctx.lineTo(pad + cardW - fold, pad + fold);
  ctx.lineTo(pad + cardW, pad + fold);
  ctx.closePath();
  ctx.fillStyle = theme.foldCorner;
  ctx.fill();
  ctx.restore();

  // Sapphire MIVRA 3-pixel accent
  ctx.fillStyle = '#2563EB';
  ctx.fillRect(pad + 56, pad + 56, 14, 14);
  ctx.fillStyle = '#3B82F6';
  ctx.fillRect(pad + 76, pad + 56, 10, 10);
  ctx.fillStyle = '#60A5FA';
  ctx.fillRect(pad + 56, pad + 76, 10, 10);

  // Quote text wrapping
  const isArabic = /[\u0600-\u06FF]/.test(params.quote);
  ctx.direction = isArabic ? 'rtl' : 'ltr';
  ctx.textAlign = isArabic ? 'right' : 'left';
  ctx.fillStyle = theme.ink;
  const cleanFont = params.fontFamily || '"IBM Plex Sans Arabic", sans-serif';
  const quoteFontSize = params.quote.length > 220 ? 34 : params.quote.length > 120 ? 40 : 48;
  ctx.font = `500 ${quoteFontSize}px ${cleanFont}`;

  const maxLineW = cardW - 140;
  const words = params.quote.trim().split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';
  for (const w of words) {
    const testLine = currentLine ? `${currentLine} ${w}` : w;
    if (ctx.measureText(testLine).width > maxLineW && currentLine) {
      lines.push(currentLine);
      currentLine = w;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);

  const maxLines = 9;
  const visibleLines = lines.slice(0, maxLines);
  if (lines.length > maxLines) {
    visibleLines[maxLines - 1] += '…';
  }

  const lineH = quoteFontSize * 1.65;
  const totalTextH = visibleLines.length * lineH;
  const startY = pad + (cardH - totalTextH) / 2 + quoteFontSize * 0.4;
  const xPos = isArabic ? pad + cardW - 70 : pad + 70;

  visibleLines.forEach((line, idx) => {
    ctx.fillText(line, xPos, startY + idx * lineH);
  });

  // Footer attribution + official wordmark badge inside card
  ctx.direction = params.lang === 'ar' ? 'rtl' : 'ltr';
  ctx.textAlign = params.lang === 'ar' ? 'right' : 'left';
  ctx.fillStyle = theme.muted;
  ctx.font = `500 24px "IBM Plex Sans Arabic", sans-serif`;
  const footerX = params.lang === 'ar' ? pad + cardW - 70 : pad + 70;
  const titleLabel = params.paperTitle.trim()
    ? params.paperTitle.trim()
    : params.lang === 'ar'
      ? 'قلمي — MIVRA'
      : 'Qalami — MIVRA';
  ctx.fillText(titleLabel, footerX, pad + cardH - 64);

  // Official Sapphire Blue Wordmark Badge
  try {
    const logoUrl = params.lang === 'ar' ? '/qalami-logo-ar.png' : '/qalami-logo-en.png';
    const logoImg = new Image();
    logoImg.src = logoUrl;
    await new Promise<void>((resolve, reject) => {
      logoImg.onload = () => resolve();
      logoImg.onerror = () => reject(new Error('logo load failed'));
    });
    const badgeH = 62;
    const badgeW = Math.round((logoImg.width / logoImg.height) * badgeH);
    const badgeX = params.lang === 'ar' ? pad + 64 : pad + cardW - 64 - badgeW;
    const badgeY = pad + cardH - 102;
    const br = 14;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(badgeX + br, badgeY);
    ctx.lineTo(badgeX + badgeW - br, badgeY);
    ctx.quadraticCurveTo(badgeX + badgeW, badgeY, badgeX + badgeW, badgeY + br);
    ctx.lineTo(badgeX + badgeW, badgeY + badgeH - br);
    ctx.quadraticCurveTo(badgeX + badgeW, badgeY + badgeH, badgeX + badgeW - br, badgeY + badgeH);
    ctx.lineTo(badgeX + br, badgeY + badgeH);
    ctx.quadraticCurveTo(badgeX, badgeY + badgeH, badgeX, badgeY + badgeH - br);
    ctx.lineTo(badgeX, badgeY + br);
    ctx.quadraticCurveTo(badgeX, badgeY, badgeX + br, badgeY);
    ctx.closePath();
    ctx.fillStyle = '#2563EB';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(logoImg, badgeX + 6, badgeY + 6, badgeW - 12, badgeH - 12);
    ctx.restore();
  } catch {
    // Fallback cleanly if asset load fails
  }

  return canvas.toDataURL('image/png');
}
