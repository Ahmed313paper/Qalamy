import test from 'node:test';
import assert from 'node:assert/strict';
import type { Paper } from '../types/qalami';
import {
  areAllVisibleSelected,
  buildMergedPlainText,
  buildMergedPrintHtml,
  buildZipEntriesForPapers,
  computeAreAllLocked,
  computeAreAllPinned,
  deduplicateBatchFilenames,
  getOrderedSelectedPapers,
  sanitizeBatchFilename,
  toggleSelectionSet,
} from './batchExport';

const makePaper = (overrides: Partial<Paper>): Paper => ({
  id: 'p1',
  title: 'عنوان',
  contentHtml: '<p>محتوى</p>',
  plainText: 'محتوى',
  notebookId: 'free',
  tags: [],
  wordCount: 1,
  pinned: false,
  readOnlyLock: false,
  orderIndex: 0,
  createdAt: 1000,
  updatedAt: 2000,
  ...overrides,
});

test('deduplicateBatchFilenames appends numeric suffixes for duplicate titles', () => {
  const result = deduplicateBatchFilenames(['ورقة', 'ورقة', 'الفصل', 'ورقة'], 'txt');
  assert.deepEqual(result, ['ورقة.txt', 'ورقة (2).txt', 'الفصل.txt', 'ورقة (3).txt']);
});

test('sanitizeBatchFilename strips forbidden path characters and trims', () => {
  assert.equal(sanitizeBatchFilename('  فصل: 1 / "جديد"? ', 'fallback'), 'فصل- 1 - -جديد');
  assert.equal(sanitizeBatchFilename('///...', 'ورقة'), 'ورقة');
});

test('buildMergedPlainText combines selected papers in display order with dividers', () => {
  const p1 = makePaper({ id: 'p1', title: 'الفصل الأول', contentHtml: '<p>بداية القصة</p>' });
  const p2 = makePaper({ id: 'p2', title: '', contentHtml: '<p>السطر التلقائي الأول</p>', plainText: 'السطر التلقائي الأول' });
  const merged = buildMergedPlainText([p1, p2], 'ورقة فارغة');

  const idx1 = merged.indexOf('الفصل الأول');
  const idxDivider = merged.indexOf('———');
  const idx2 = merged.indexOf('السطر التلقائي الأول');
  assert.ok(idx1 >= 0 && idxDivider > idx1 && idx2 > idxDivider);
});

test('buildMergedPrintHtml escapes dangerous tags and injects page breaks only when enabled', () => {
  const p1 = makePaper({ id: 'p1', title: 'ورقة <script>bad</script>', contentHtml: '<p>أول</p><script>alert(1)</script>' });
  const p2 = makePaper({ id: 'p2', title: 'ثانية', contentHtml: '<p>ثاني</p>' });

  const withBreak = buildMergedPrintHtml({
    papers: [p1, p2],
    emptyFallback: 'ورقة فارغة',
    archiveTitle: 'مجموعة',
    fontFamily: '"IBM Plex Sans Arabic", sans-serif',
    fontSize: 18,
    lineHeight: 1.8,
    direction: 'rtl',
    lang: 'ar',
    pageBreakBetweenPapers: true,
  });

  assert.equal(withBreak.includes('<script>alert(1)</script>'), false);
  assert.equal(withBreak.includes('&lt;script&gt;bad&lt;/script&gt;'), true);
  assert.equal(withBreak.includes('class="paper-section page-break"'), true);

  const withoutBreak = buildMergedPrintHtml({
    papers: [p1, p2],
    emptyFallback: 'ورقة فارغة',
    archiveTitle: 'مجموعة',
    fontFamily: '"IBM Plex Sans Arabic", sans-serif',
    fontSize: 18,
    lineHeight: 1.8,
    direction: 'rtl',
    lang: 'ar',
    pageBreakBetweenPapers: false,
  });

  assert.equal(withoutBreak.includes('class="paper-section page-break"'), false);
});

test('buildZipEntriesForPapers emits deduplicated txt or md files', () => {
  const p1 = makePaper({ id: 'p1', title: 'مسودة', contentHtml: '<p>أهلاً <strong>بالعالم</strong></p>' });
  const p2 = makePaper({ id: 'p2', title: 'مسودة', contentHtml: '<p>النص الثاني</p>' });

  const mdEntries = buildZipEntriesForPapers([p1, p2], 'md', 'ورقة فارغة');
  assert.deepEqual(mdEntries.map((e) => e.name), ['مسودة.md', 'مسودة (2).md']);
  assert.equal(typeof mdEntries[0].content === 'string' && mdEntries[0].content.includes('**بالعالم**'), true);
});

test('selection set helpers track toggling, select-all, and ordered selection', () => {
  let set = new Set<string>();
  set = toggleSelectionSet(set, 'a');
  set = toggleSelectionSet(set, 'b');
  assert.equal(areAllVisibleSelected(['a', 'b'], set), true);
  assert.equal(areAllVisibleSelected(['a', 'b', 'c'], set), false);

  const papers = [
    makePaper({ id: 'b', pinned: true, readOnlyLock: false }),
    makePaper({ id: 'a', pinned: true, readOnlyLock: true }),
    makePaper({ id: 'c', pinned: false, readOnlyLock: true }),
  ];
  const ordered = getOrderedSelectedPapers(papers, set);
  assert.deepEqual(ordered.map((p) => p.id), ['b', 'a']);
  assert.equal(computeAreAllPinned(ordered), true);
  assert.equal(computeAreAllLocked(ordered), false);
});
