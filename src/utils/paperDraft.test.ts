import test from 'node:test';
import assert from 'node:assert/strict';
import { createEphemeralDraft, hasMeaningfulPaperContent } from './paperDraft';

test('createEphemeralDraft builds an empty paper pre-linked to target notebook', () => {
  const draft = createEphemeralDraft('nb-novel', 'الفصل الأول', 4);
  assert.equal(draft.notebookId, 'nb-novel');
  assert.equal(draft.subSection, 'الفصل الأول');
  assert.equal(draft.orderIndex, 5);
  assert.equal(draft.title, '');
  assert.equal(draft.plainText, '');
  assert.equal(draft.wordCount, 0);
  assert.equal(hasMeaningfulPaperContent(draft), false);
});

test('hasMeaningfulPaperContent returns false for empty/whitespace-only drafts', () => {
  assert.equal(
    hasMeaningfulPaperContent({
      title: '   ',
      contentHtml: '<p dir="auto"><br></p><p>   </p>',
      plainText: '   \n ',
      linkedTaskCount: 0,
    }),
    false
  );
});

test('hasMeaningfulPaperContent returns true for title, body text, image, or linked task', () => {
  assert.equal(
    hasMeaningfulPaperContent({
      title: 'ملاحظة',
      contentHtml: '<p><br></p>',
    }),
    true
  );
  assert.equal(
    hasMeaningfulPaperContent({
      title: '',
      contentHtml: '<p>أ</p>',
    }),
    true
  );
  assert.equal(
    hasMeaningfulPaperContent({
      title: '',
      contentHtml: '<p><img src="data:image/png;base64,AAA" /></p>',
    }),
    true
  );
  assert.equal(
    hasMeaningfulPaperContent({
      title: '',
      contentHtml: '<p><br></p>',
      linkedTaskCount: 1,
    }),
    true
  );
});
