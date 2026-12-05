import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPin,
  sanitizeRichHtml,
  validateBackupFile,
  validateCustomFontUpload,
  verifyPin,
} from './security';

test('sanitizeRichHtml strips script, iframe, inline handlers, and javascript/html URIs while keeping safe prose', () => {
  const dirty = `
    <p dir="rtl">مرحباً <strong>قلمي</strong></p>
    <script>alert('xss')</script>
    <iframe src="javascript:alert(1)"></iframe>
    <img src="x" onerror="alert(2)" />
    <img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+" />
    <img src="data:image/png;base64,iVBORw0KGgo=" alt="ok" style="width: 50%;" />
    <span onclick="steal()" data-qcolor="sapphire" style="color: expression(alert(1));">نص</span>
  `;
  const clean = sanitizeRichHtml(dirty);

  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('<iframe'), false);
  assert.equal(clean.includes('onerror'), false);
  assert.equal(clean.includes('onclick'), false);
  assert.equal(clean.includes('javascript:'), false);
  assert.equal(clean.includes('image/svg+xml'), false);
  assert.equal(clean.includes('expression('), false);

  assert.equal(clean.includes('<strong>قلمي</strong>'), true);
  assert.equal(clean.includes('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(clean.includes('data-qcolor="sapphire"'), true);
});

test('validateCustomFontUpload checks magic headers, extensions, and 10MB limit', () => {
  const validWoff2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;
  assert.equal(validateCustomFontUpload('MyFont.woff2', validWoff2).valid, true);

  const validOtf = new Uint8Array([0x4f, 0x54, 0x54, 0x4f, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;
  assert.equal(validateCustomFontUpload('MyFont.otf', validOtf).valid, true);

  const validTtf = new Uint8Array([0x00, 0x01, 0x00, 0x00, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;
  assert.equal(validateCustomFontUpload('MyFont.ttf', validTtf).valid, true);

  const fakeWoff2 = new Uint8Array([0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0, 0, 0, 0, 0]).buffer;
  assert.equal(validateCustomFontUpload('evil.woff2', fakeWoff2).valid, false);
  assert.equal(validateCustomFontUpload('evil.exe', validWoff2).valid, false);
});

test('validateBackupFile validates schema and sanitizes imported paper HTML', () => {
  const payload = JSON.parse(
    '{"app":"Qalami","version":"1.0.0","exportedAt":1700000000,"__proto__":{"polluted":true},"papers":[{"id":"p1","title":"Test","contentHtml":"<p>Safe</p><script>evil()</script>","plainText":"Safe","notebookId":"nb1","tags":[],"wordCount":1,"pinned":false,"readOnlyLock":false,"orderIndex":0,"createdAt":1,"updatedAt":1}],"notebooks":[{"id":"nb1","name":"Story","mode":"author","notebookType":"writer","accent":"sapphire","subSections":[],"createdAt":1,"updatedAt":1,"worldData":{"characters":[{"id":"c1","name":"طارق","status":"alive","portraitDataUrl":"javascript:alert(1)","titles":["فارس"],"notes":"ملاحظة","createdAt":1,"updatedAt":1},{"id":"c2","name":"ليلى","status":"dead","portraitDataUrl":"data:image/webp;base64,UklGRh4=","titles":[],"notes":"","createdAt":1,"updatedAt":1}],"places":{"worldName":"أرض النور","continents":[],"countries":[]},"calendarConfig":{"configured":true,"months":[{"id":"m1","name":"يناير","days":31}],"eraAbbreviation":"م","enablePreEra":true,"preEraAbbreviation":"ق.م","startYear":1,"currentStoryYear":1050},"events":[]}}],"tasks":[],"snapshots":[],"trash":[]}'
  );

  const res = validateBackupFile(payload, 512);
  assert.equal(res.valid, true);
  assert.ok(res.data);
  assert.equal(res.data.papers[0].contentHtml.includes('<script'), false);
  assert.equal(res.data.papers[0].contentHtml.includes('<p>Safe</p>'), true);
  assert.equal(res.data.notebooks[0].notebookType, 'writer');
  assert.equal(res.data.notebooks[0].worldData?.characters[0].portraitDataUrl, undefined);
  assert.equal(
    res.data.notebooks[0].worldData?.characters[1].portraitDataUrl,
    'data:image/webp;base64,UklGRh4='
  );
  assert.equal(validateBackupFile({ app: 'Other', papers: [] }, 100).valid, false);
});

test('hashPin and verifyPin hash and verify using salted Web Crypto SHA-256', async () => {
  const { pinHash, pinSalt } = await hashPin('4829');
  assert.equal(pinHash.length, 64);
  assert.notEqual(pinHash, '4829');

  const ok = await verifyPin('4829', { pinHash, pinSalt });
  const bad = await verifyPin('0000', { pinHash, pinSalt });
  assert.equal(ok, true);
  assert.equal(bad, false);
});
