import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAPER_BODY_MIGRATION_FLAG,
  PAPER_META_LOCALSTORAGE_KEY,
  PAPER_SIZE_SPECS,
  migrateLegacyLocalStorageBodies,
  resolvePaperSize,
  saveLightPaperMetaIndex,
  type PaperBodySavePayload,
  type StorageLike,
} from './paperStorage';
import { countWordsFast, stripHtmlToText } from './textUtils';

class MockStorage implements StorageLike {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

test('resolvePaperSize strictly defaults to A4 and maps authentic specs', () => {
  assert.equal(resolvePaperSize(undefined), 'A4');
  assert.equal(resolvePaperSize({}), 'A4');
  assert.equal(resolvePaperSize({ paperSize: 'A3' }), 'A3');
  assert.equal(resolvePaperSize({ paperSize: 'A5' }), 'A5');

  assert.equal(PAPER_SIZE_SPECS.A4.maxWidthPx, 794);
  assert.equal(PAPER_SIZE_SPECS.A5.maxWidthPx, 559);
  assert.equal(PAPER_SIZE_SPECS.A3.maxWidthPx, 1123);
  assert.equal(PAPER_SIZE_SPECS.A4.pageCssSize, 'A4');
  assert.equal(PAPER_SIZE_SPECS.A5.pageCssSize, 'A5');
  assert.equal(PAPER_SIZE_SPECS.A3.pageCssSize, 'A3');
});

test('countWordsFast accurately counts 25,000 Arabic & English words under 50ms', () => {
  const samplePara = 'كَتَبَ الراوي فصلاً طويلاً في Qalami — 2026، ثم توقّف قليلاً! ';
  const paraWords = countWordsFast(samplePara);
  assert.equal(paraWords, 10); // punctuation-only '—' ignored cleanly

  const repeats = 2500; // 25,000 words total
  const massiveText = samplePara.repeat(repeats);

  const t0 = performance.now();
  const total = countWordsFast(massiveText);
  const elapsedMs = performance.now() - t0;

  assert.equal(total, 25000);
  assert.ok(elapsedMs < 50, `Expected < 50ms for 25k words, got ${elapsedMs.toFixed(2)}ms`);

  // Ensure plain text fast-path on stripHtmlToText skips regex overhead safely
  assert.equal(stripHtmlToText('  نص صافي بدون وسوم  '), 'نص صافي بدون وسوم');
});

test('migrateLegacyLocalStorageBodies moves legacy bodies to async store without data loss', async () => {
  const storage = new MockStorage();
  storage.setItem(
    'qalami_paper_body_p1',
    JSON.stringify({ contentHtml: '<p>محتوى قديم طويل</p>', plainText: 'محتوى قديم طويل' })
  );
  storage.setItem('qalami_draft_p2', 'مسودة نصية كاملة');
  storage.setItem('qalami_sound_master_vol', '0.65');

  const saved = new Map<string, PaperBodySavePayload>();
  const migrated = await migrateLegacyLocalStorageBodies(storage, async (id, payload) => {
    saved.set(id, payload);
  });

  assert.equal(migrated, 2);
  assert.equal(saved.get('p1')?.plainText, 'محتوى قديم طويل');
  assert.equal(saved.get('p2')?.plainText, 'مسودة نصية كاملة');
  assert.equal(storage.getItem('qalami_paper_body_p1'), null);
  assert.equal(storage.getItem('qalami_draft_p2'), null);
  assert.equal(storage.getItem('qalami_sound_master_vol'), '0.65');
  assert.equal(storage.getItem(PAPER_BODY_MIGRATION_FLAG), 'true');

  // Re-running migration after flag is a safe no-op
  const secondRun = await migrateLegacyLocalStorageBodies(storage, async () => {
    throw new Error('Should not re-migrate');
  });
  assert.equal(secondRun, 0);
});

test('saveLightPaperMetaIndex stores only lightweight metadata without paper bodies', () => {
  const storage = new MockStorage();
  saveLightPaperMetaIndex(
    [
      {
        id: 'heavy-paper',
        title: 'ملحمة الفجر',
        wordCount: 45000,
        updatedAt: 1700000000000,
        appearanceOverride: { paperSize: 'A3' },
      },
    ],
    storage
  );

  const raw = storage.getItem(PAPER_META_LOCALSTORAGE_KEY);
  assert.ok(raw);
  const parsed = JSON.parse(raw);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 'heavy-paper');
  assert.equal(parsed[0].paperSize, 'A3');
  assert.equal(parsed[0].wordCount, 45000);
  assert.equal('contentHtml' in parsed[0], false);
  assert.equal('plainText' in parsed[0], false);
});
