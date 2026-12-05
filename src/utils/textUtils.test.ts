import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countWords,
  getSmartPaperTitle,
  findSmartMatches,
  normalizeArabicForSearch,
  extractHeadingsFromHtml,
  computeWritingStreak,
  getLast7DaysStats,
  htmlToMarkdown,
} from './textUtils';

test('countWords handles mixed Arabic and English prose cleanly', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   '), 0);
  assert.equal(countWords('مرحباً بكم في قلمي'), 4);
  assert.equal(countWords('Hello world من MIVRA — 2026'), 5);
});

test('getSmartPaperTitle avoids untitled clutter by using first ~6 words', () => {
  const explicit = getSmartPaperTitle('الفصل الأول', 'نص طويل هنا', 'ورقة فارغة');
  assert.equal(explicit.displayTitle, 'الفصل الأول');
  assert.equal(explicit.isAutoPreview, false);

  const auto = getSmartPaperTitle(
    '',
    'كان المساء هادئاً فوق أسطح المدينة القديمة حين بدأ يكتب',
    'ورقة فارغة'
  );
  assert.equal(auto.displayTitle, 'كان المساء هادئاً فوق أسطح المدينة…');
  assert.equal(auto.isAutoPreview, true);

  const empty = getSmartPaperTitle('', '   ', 'ورقة جديدة');
  assert.equal(empty.displayTitle, 'ورقة جديدة');
  assert.equal(empty.isAutoPreview, true);
});

test('normalizeArabicForSearch and findSmartMatches ignore tashkeel and normalize hamza/taa/yaa', () => {
  assert.equal(normalizeArabicForSearch('أَحْمَدُ إِلَى مَدْرَسَةٍ كُبْرَى'), 'احمد الي مدرسه كبري');

  const text = 'ذَهَبَ أَحْمَدُ إِلَى الْمَكْتَبَةِ الكُبْرَى في المساء.';
  const matches = findSmartMatches(text, 'احمد الى المكتبه الكبري', true);
  assert.equal(matches.length, 1);
  assert.equal(text.slice(matches[0].start, matches[0].end), 'أَحْمَدُ إِلَى الْمَكْتَبَةِ الكُبْرَى');

  const exactOnly = findSmartMatches(text, 'احمد', false);
  assert.equal(exactOnly.length, 0);
});

test('extractHeadingsFromHtml builds outline from H1-H3', () => {
  const html = '<h1>البداية</h1><p>فقرة</p><h2>الفصل الثاني</h2><h3>مشهد</h3>';
  const outline = extractHeadingsFromHtml(html);
  assert.equal(outline.length, 3);
  assert.deepEqual(
    outline.map((o) => ({ level: o.level, text: o.text })),
    [
      { level: 1, text: 'البداية' },
      { level: 2, text: 'الفصل الثاني' },
      { level: 3, text: 'مشهد' },
    ]
  );
});

test('computeWritingStreak and getLast7DaysStats compute daily streak accurately', () => {
  const logs = {
    '2026-12-02': 320,
    '2026-12-01': 150,
    '2026-11-30': 410,
    '2026-11-28': 200,
  };
  assert.equal(computeWritingStreak(logs, '2026-12-02'), 3);
  const week = getLast7DaysStats(logs, '2026-12-02');
  assert.equal(week.length, 7);
  assert.equal(week[6].date, '2026-12-02');
  assert.equal(week[6].words, 320);
  assert.equal(week[3].words, 0);
});

test('htmlToMarkdown converts headings, bold, and checklists', () => {
  const md = htmlToMarkdown('<h1>مقدمة</h1><p>نص <strong>مهم</strong></p><ul><li data-checked="true">مراجعة</li></ul>');
  assert.match(md, /# مقدمة/);
  assert.match(md, /\*\*مهم\*\*/);
  assert.match(md, /- \[x\] مراجعة/);
});
