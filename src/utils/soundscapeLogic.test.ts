import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMoodProfileToLayers,
  buildMoodProfileFromMix,
  clampVolume,
  createDefaultLayerMap,
  formatSleepCountdown,
  getActiveSoundBadgeLabel,
  getStarterMoodProfiles,
  hasAnyActiveSound,
} from './soundscapeLogic';
import { TRANSLATIONS } from './i18n';

test('starter mood profiles seed 3 curated bilingual profiles cleanly', () => {
  const starters = getStarterMoodProfiles(1000);
  assert.equal(starters.length, 3);
  assert.deepEqual(
    starters.map((s) => s.name),
    ['ليلة شتوية', 'تركيز المذاكرة', 'أجواء ملحمية']
  );
  assert.equal(starters[0].builtInLayers.softRain?.enabled, true);
  assert.equal(starters[0].builtInLayers.fireplace?.enabled, true);
  assert.equal(starters[1].builtInLayers.quietLibrary?.enabled, true);
  assert.equal(starters[1].builtInLayers.brownNoise?.enabled, true);
  assert.equal(starters[2].builtInLayers.nightWind?.enabled, true);
  assert.equal(starters[2].builtInLayers.thunder?.enabled, true);
});

test('applyMoodProfileToLayers resets inactive layers and enables only profile layers', () => {
  const starters = getStarterMoodProfiles(1000);
  const layers = applyMoodProfileToLayers(starters[0]);
  assert.equal(layers.softRain.enabled, true);
  assert.equal(layers.fireplace.enabled, true);
  assert.equal(layers.thunder.enabled, false);
  assert.equal(layers.oceanWaves.enabled, false);
});

test('hasAnyActiveSound detects built-in layers and imported tracks', () => {
  const layers = createDefaultLayerMap();
  assert.equal(hasAnyActiveSound(layers, []), false);

  layers.oceanWaves.enabled = true;
  assert.equal(hasAnyActiveSound(layers, []), true);

  layers.oceanWaves.enabled = false;
  assert.equal(hasAnyActiveSound(layers, [{ enabled: true }]), true);
});

test('buildMoodProfileFromMix snapshots active built-in and local track layers', () => {
  const layers = createDefaultLayerMap();
  layers.ambientPad = { enabled: true, volume: 0.72 };
  layers.softRain = { enabled: true, volume: 0.44 };

  const profile = buildMoodProfileFromMix({
    name: 'جلسة الفجر',
    layers,
    tracks: [
      {
        id: 'trk-1',
        name: 'piano',
        mimeType: 'audio/wav',
        size: 100,
        data: new ArrayBuffer(16),
        volume: 0.8,
        loop: true,
        enabled: true,
        createdAt: 10,
      },
    ],
    now: 5000,
  });

  assert.equal(profile.name, 'جلسة الفجر');
  assert.equal(profile.builtInLayers.ambientPad?.volume, 0.72);
  assert.equal(profile.builtInLayers.softRain?.volume, 0.44);
  assert.equal(profile.builtInLayers.thunder, undefined);
  assert.equal(profile.trackSettings['trk-1']?.volume, 0.8);
});

test('clampVolume, formatSleepCountdown, and active badge label behave deterministically', () => {
  assert.equal(clampVolume(1.5), 1);
  assert.equal(clampVolume(-0.2), 0);
  assert.equal(formatSleepCountdown(905), '15:05');

  const layers = createDefaultLayerMap();
  layers.softRain.enabled = true;
  assert.equal(
    getActiveSoundBadgeLabel({
      lang: 'ar',
      activeProfileName: 'ليلة شتوية',
      layers,
      tracks: [],
      soundLabels: TRANSLATIONS.ar.soundscapes.sounds,
    }),
    'ليلة شتوية'
  );

  layers.fireplace.enabled = true;
  assert.equal(
    getActiveSoundBadgeLabel({
      lang: 'en',
      activeProfileName: null,
      layers,
      tracks: [],
      soundLabels: TRANSLATIONS.en.soundscapes.sounds,
    }),
    'Mix (2)'
  );
});
