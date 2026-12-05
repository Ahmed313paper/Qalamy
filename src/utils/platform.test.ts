import test from 'node:test';
import assert from 'node:assert/strict';
import { detectOSFromSignals } from './platform';

test('detectOSFromSignals distinguishes HarmonyOS before Android fallback', () => {
  const ua =
    'Mozilla/5.0 (Linux; Android 12; HarmonyOS; NOH-AN00) AppleWebKit/537.36 Chrome/99.0 Mobile Safari/537.36';
  assert.equal(detectOSFromSignals(ua, 5, 'Linux armv8l'), 'HarmonyOS');
});

test('detectOSFromSignals detects Android phones and tablets', () => {
  const ua =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125.0 Mobile Safari/537.36';
  assert.equal(detectOSFromSignals(ua, 5, 'Linux armv8l'), 'Android');
});

test('detectOSFromSignals detects iOS and iPadOS via Macintosh touchPoints', () => {
  assert.equal(
    detectOSFromSignals('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)', 5, 'iPhone'),
    'iOS'
  );
  assert.equal(
    detectOSFromSignals('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, 'MacIntel'),
    'iPadOS'
  );
});

test('detectOSFromSignals detects desktop macOS, Windows, and Linux', () => {
  assert.equal(
    detectOSFromSignals('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)', 0, 'MacIntel'),
    'macOS'
  );
  assert.equal(
    detectOSFromSignals('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0, 'Win32'),
    'Windows'
  );
  assert.equal(
    detectOSFromSignals('Mozilla/5.0 (X11; Linux x86_64)', 0, 'Linux x86_64'),
    'Linux'
  );
});
