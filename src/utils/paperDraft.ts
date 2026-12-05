import type { Paper } from '../types/qalami';
import { stripHtmlToText } from './textUtils';

export function createEphemeralDraft(
  notebookId = 'free',
  subSection?: string,
  maxOrder = -1
): Paper {
  const now = Date.now();
  return {
    id: `paper-${now}`,
    title: '',
    contentHtml: '<p dir="auto"><br></p>',
    plainText: '',
    notebookId,
    subSection,
    tags: [],
    wordCount: 0,
    pinned: false,
    readOnlyLock: false,
    orderIndex: maxOrder + 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function hasMeaningfulPaperContent(input: {
  title: string;
  contentHtml: string;
  plainText?: string;
  linkedTaskCount?: number;
}): boolean {
  if (input.title.trim().length > 0) return true;
  const plain =
    input.plainText !== undefined
      ? input.plainText
      : stripHtmlToText(input.contentHtml);
  if (plain.trim().length > 0) return true;
  if (/<img\b/i.test(input.contentHtml)) return true;
  if ((input.linkedTaskCount ?? 0) > 0) return true;
  return false;
}
