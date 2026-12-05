import type { WritingDailyLog } from '../types/qalami';

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const ARABIC_TATWEEL_REGEX = /\u0640/g;

export function stripHtmlToText(html: string): string {
  if (!html) return '';
  if (html.indexOf('<') === -1 && html.indexOf('&') === -1) {
    return html.replace(/\n{3,}/g, '\n\n').trim();
  }
  return html
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/blockquote)[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isWhitespaceOrZeroWidthCode(code: number): boolean {
  return (
    code === 32 ||
    code === 9 ||
    code === 10 ||
    code === 13 ||
    code === 11 ||
    code === 12 ||
    code === 0x00a0 ||
    code === 0x1680 ||
    (code >= 0x2000 && code <= 0x200d) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x202f ||
    code === 0x205f ||
    code === 0x3000 ||
    code === 0xfeff
  );
}

// Matches punctuation stripped in legacy countWords: [.,;:!?؟،؛«»"'()[\]{}<>—–-]
function isEdgePunctCode(code: number): boolean {
  switch (code) {
    case 46: // .
    case 44: // ,
    case 59: // ;
    case 58: // :
    case 33: // !
    case 63: // ?
    case 0x061f: // ؟
    case 0x060c: // ،
    case 0x061b: // ؛
    case 0x00ab: // «
    case 0x00bb: // »
    case 34: // "
    case 39: // '
    case 40: // (
    case 41: // )
    case 91: // [
    case 93: // ]
    case 123: // {
    case 125: // }
    case 60: // <
    case 62: // >
    case 0x2014: // —
    case 0x2013: // –
    case 45: // -
      return true;
    default:
      return false;
  }
}

export function countWordsFast(text: string): number {
  if (!text) return 0;
  let words = 0;
  let tokenHasNonPunct = false;
  const len = text.length;

  for (let i = 0; i < len; i++) {
    const code = text.charCodeAt(i);
    if (isWhitespaceOrZeroWidthCode(code)) {
      if (tokenHasNonPunct) {
        words++;
        tokenHasNonPunct = false;
      }
    } else if (!tokenHasNonPunct && !isEdgePunctCode(code)) {
      tokenHasNonPunct = true;
    }
  }

  if (tokenHasNonPunct) {
    words++;
  }
  return words;
}

export function countWords(text: string): number {
  return countWordsFast(text);
}

export function countChars(text: string, includeSpaces: boolean): number {
  if (!text) return 0;
  if (includeSpaces) return text.length;
  return text.replace(/\s+/g, '').length;
}

export function countParagraphs(html: string, plainText: string): number {
  if (!plainText.trim()) return 0;
  if (html && /<(p|div|h[1-6]|li|blockquote)/i.test(html)) {
    const blocks = html
      .split(/<\/(?:p|div|h[1-6]|li|blockquote)>/i)
      .map((s) => stripHtmlToText(s).trim())
      .filter(Boolean);
    if (blocks.length > 0) return blocks.length;
  }
  return plainText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean).length;
}

export function estimateReadingTimeMinutes(wordCount: number): number {
  if (wordCount <= 0) return 0;
  return Math.max(1, Math.ceil(wordCount / 180));
}

export function getSmartPaperTitle(
  explicitTitle: string,
  plainText: string,
  emptyFallback: string
): { displayTitle: string; isAutoPreview: boolean } {
  const trimmedTitle = explicitTitle.trim();
  if (trimmedTitle) {
    return { displayTitle: trimmedTitle, isAutoPreview: false };
  }
  const firstLine = plainText
    .split(/\n+/)
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!firstLine) {
    return { displayTitle: emptyFallback, isAutoPreview: true };
  }
  const words = firstLine.split(/\s+/).filter(Boolean);
  const previewWords = words.slice(0, 6).join(' ');
  const suffix = words.length > 6 ? '…' : '';
  return { displayTitle: `${previewWords}${suffix}`, isAutoPreview: true };
}

export function getPaperExcerpt(plainText: string, explicitTitle: string): string {
  const lines = plainText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return '';
  if (!explicitTitle.trim()) {
    const firstLineWords = lines[0].split(/\s+/).filter(Boolean);
    if (firstLineWords.length <= 6 && lines.length > 1) {
      return lines.slice(1).join(' ').slice(0, 160);
    }
    if (firstLineWords.length > 6) {
      return [firstLineWords.slice(6).join(' '), ...lines.slice(1)]
        .filter(Boolean)
        .join(' ')
        .slice(0, 160);
    }
    return '';
  }
  return lines.join(' ').slice(0, 160);
}

export function normalizeArabicChar(ch: string): string {
  if (ch === 'أ' || ch === 'إ' || ch === 'آ' || ch === 'ٱ') return 'ا';
  if (ch === 'ة') return 'ه';
  if (ch === 'ى') return 'ي';
  if (ch === 'ؤ') return 'و';
  if (ch === 'ئ') return 'ي';
  return ch;
}

export function normalizeArabicForSearch(input: string): string {
  let out = '';
  for (const ch of input) {
    if (ARABIC_DIACRITICS_REGEX.test(ch) || ARABIC_TATWEEL_REGEX.test(ch)) {
      ARABIC_DIACRITICS_REGEX.lastIndex = 0;
      ARABIC_TATWEEL_REGEX.lastIndex = 0;
      continue;
    }
    ARABIC_DIACRITICS_REGEX.lastIndex = 0;
    ARABIC_TATWEEL_REGEX.lastIndex = 0;
    out += normalizeArabicChar(ch).toLowerCase();
  }
  return out;
}

export interface TextMatchRange {
  start: number;
  end: number;
}

/**
 * Finds all match ranges in `haystack` corresponding to `needle`.
 * When `arabicSmartMatch` is true, normalizes tashkeel, tatweel, أ/إ/آ/ا, ة/ه, ى/ي
 * while mapping match positions cleanly back to the original string indices.
 */
export function findSmartMatches(
  haystack: string,
  needle: string,
  arabicSmartMatch: boolean
): TextMatchRange[] {
  if (!haystack || !needle) return [];

  if (!arabicSmartMatch) {
    const lowerHay = haystack.toLowerCase();
    const lowerNeedle = needle.toLowerCase();
    const ranges: TextMatchRange[] = [];
    let idx = 0;
    while (idx <= lowerHay.length - lowerNeedle.length) {
      const found = lowerHay.indexOf(lowerNeedle, idx);
      if (found === -1) break;
      ranges.push({ start: found, end: found + needle.length });
      idx = found + Math.max(1, needle.length);
    }
    return ranges;
  }

  const normNeedle = normalizeArabicForSearch(needle);
  if (!normNeedle) return [];

  const normChars: string[] = [];
  const origIndexMap: number[] = [];

  for (let i = 0; i < haystack.length; i++) {
    const ch = haystack[i];
    const isIgnorable =
      (ch >= '\u064B' && ch <= '\u065F') ||
      ch === '\u0670' ||
      (ch >= '\u06D6' && ch <= '\u06ED') ||
      ch === '\u0640';
    if (isIgnorable) continue;
    normChars.push(normalizeArabicChar(ch).toLowerCase());
    origIndexMap.push(i);
  }

  const normHay = normChars.join('');
  const ranges: TextMatchRange[] = [];
  let pos = 0;
  while (pos <= normHay.length - normNeedle.length) {
    const found = normHay.indexOf(normNeedle, pos);
    if (found === -1) break;
    const origStart = origIndexMap[found];
    const lastNormIdx = found + normNeedle.length - 1;
    let origEnd = origIndexMap[lastNormIdx] + 1;
    // Include any trailing diacritics attached to the last matched letter
    while (origEnd < haystack.length) {
      const nextCh = haystack[origEnd];
      const isTrailingMark =
        (nextCh >= '\u064B' && nextCh <= '\u065F') ||
        nextCh === '\u0670' ||
        (nextCh >= '\u06D6' && nextCh <= '\u06ED');
      if (!isTrailingMark) break;
      origEnd++;
    }
    ranges.push({ start: origStart, end: origEnd });
    pos = found + Math.max(1, normNeedle.length);
  }
  return ranges;
}

export interface HeadingOutlineItem {
  id: string;
  level: 1 | 2 | 3;
  text: string;
  index: number;
}

export function extractHeadingsFromHtml(html: string): HeadingOutlineItem[] {
  if (!html) return [];
  const results: HeadingOutlineItem[] = [];
  const regex = /<h([1-3])(?:\s+[^>]*)?>([\s\S]*?)<\/h\1>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = regex.exec(html)) !== null) {
    const level = Number(match[1]) as 1 | 2 | 3;
    const text = stripHtmlToText(match[2]).trim();
    if (text) {
      results.push({
        id: `heading-${idx}`,
        level,
        text,
        index: idx,
      });
      idx++;
    }
  }
  return results;
}

export function htmlToMarkdown(html: string, title?: string): string {
  let md = html || '';
  md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, t) => `# ${stripHtmlToText(t)}\n\n`);
  md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, t) => `## ${stripHtmlToText(t)}\n\n`);
  md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, t) => `### ${stripHtmlToText(t)}\n\n`);
  md = md.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, t) => {
    const lines = stripHtmlToText(t).split('\n');
    return lines.map((l) => `> ${l}`).join('\n') + '\n\n';
  });
  md = md.replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**');
  md = md.replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**');
  md = md.replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*');
  md = md.replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*');
  md = md.replace(/<del[^>]*>([\s\S]*?)<\/del>/gi, '~~$1~~');
  md = md.replace(/<s[^>]*>([\s\S]*?)<\/s>/gi, '~~$1~~');
  md = md.replace(/<li[^>]*data-checked="true"[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `- [x] ${stripHtmlToText(t)}\n`);
  md = md.replace(/<li[^>]*data-checked="false"[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `- [ ] ${stripHtmlToText(t)}\n`);
  md = md.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `- ${stripHtmlToText(t)}\n`);
  md = md.replace(/<br\s*\/?>/gi, '\n');
  md = md.replace(/<\/(p|div|ul|ol)>/gi, '\n\n');
  md = stripHtmlToText(md);
  if (title && title.trim()) {
    return `# ${title.trim()}\n\n${md}`.trim() + '\n';
  }
  return md.trim() + '\n';
}

export function getDateKey(timestamp = Date.now()): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function computeWritingStreak(
  dailyLogs: WritingDailyLog,
  todayKey = getDateKey()
): number {
  const baseDate = new Date(`${todayKey}T00:00:00`);
  let streak = 0;

  // Check if user wrote today; if not, check yesterday as active streak grace
  const todayWords = dailyLogs[todayKey] || 0;
  let offset = todayWords > 0 ? 0 : 1;

  while (offset < 3650) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() - offset);
    const key = getDateKey(d.getTime());
    if ((dailyLogs[key] || 0) > 0) {
      streak++;
      offset++;
    } else {
      break;
    }
  }
  return streak;
}

export function getLast7DaysStats(
  dailyLogs: WritingDailyLog,
  todayKey = getDateKey()
): Array<{ date: string; words: number }> {
  const baseDate = new Date(`${todayKey}T00:00:00`);
  const result: Array<{ date: string; words: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() - i);
    const key = getDateKey(d.getTime());
    result.push({ date: key, words: dailyLogs[key] || 0 });
  }
  return result;
}
