import type {
  AudioTrackRecord,
  BuiltInSoundId,
  Language,
  MoodProfile,
  SoundLayerState,
} from '../types/qalami';

export const BUILT_IN_SOUND_IDS: BuiltInSoundId[] = [
  'softRain',
  'fireplace',
  'thunder',
  'nightWind',
  'oceanWaves',
  'quietLibrary',
  'brownNoise',
  'ambientPad',
];

export type BuiltInLayerMap = Record<BuiltInSoundId, SoundLayerState>;

export function createDefaultLayerMap(): BuiltInLayerMap {
  return {
    softRain: { enabled: false, volume: 0.65 },
    fireplace: { enabled: false, volume: 0.55 },
    thunder: { enabled: false, volume: 0.45 },
    nightWind: { enabled: false, volume: 0.5 },
    oceanWaves: { enabled: false, volume: 0.55 },
    quietLibrary: { enabled: false, volume: 0.5 },
    brownNoise: { enabled: false, volume: 0.45 },
    ambientPad: { enabled: false, volume: 0.45 },
  };
}

export function getStarterMoodProfiles(now = Date.now()): MoodProfile[] {
  return [
    {
      id: 'starter-winter-night',
      name: 'ليلة شتوية',
      isStarter: true,
      builtInLayers: {
        softRain: { enabled: true, volume: 0.68 },
        fireplace: { enabled: true, volume: 0.56 },
      },
      trackSettings: {},
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'starter-study-focus',
      name: 'تركيز المذاكرة',
      isStarter: true,
      builtInLayers: {
        quietLibrary: { enabled: true, volume: 0.6 },
        brownNoise: { enabled: true, volume: 0.48 },
      },
      trackSettings: {},
      createdAt: now + 1,
      updatedAt: now + 1,
    },
    {
      id: 'starter-epic-atmosphere',
      name: 'أجواء ملحمية',
      isStarter: true,
      builtInLayers: {
        nightWind: { enabled: true, volume: 0.64 },
        thunder: { enabled: true, volume: 0.52 },
      },
      trackSettings: {},
      createdAt: now + 2,
      updatedAt: now + 2,
    },
  ];
}

export function applyMoodProfileToLayers(profile: MoodProfile): BuiltInLayerMap {
  const next = createDefaultLayerMap();
  for (const id of BUILT_IN_SOUND_IDS) {
    const override = profile.builtInLayers?.[id];
    if (override) {
      next[id] = {
        enabled: Boolean(override.enabled),
        volume: clampVolume(override.volume),
      };
    }
  }
  return next;
}

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(1, Number(value.toFixed(2))));
}

export function hasAnyActiveSound(
  layers: BuiltInLayerMap,
  tracks: Pick<AudioTrackRecord, 'enabled'>[]
): boolean {
  for (const id of BUILT_IN_SOUND_IDS) {
    if (layers[id]?.enabled) return true;
  }
  return tracks.some((tr) => tr.enabled);
}

export function buildMoodProfileFromMix(params: {
  id?: string;
  name: string;
  layers: BuiltInLayerMap;
  tracks: AudioTrackRecord[];
  isStarter?: boolean;
  existingCreatedAt?: number;
  now?: number;
}): MoodProfile {
  const ts = params.now ?? Date.now();
  const builtInLayers: Partial<Record<BuiltInSoundId, SoundLayerState>> = {};
  for (const id of BUILT_IN_SOUND_IDS) {
    if (params.layers[id]?.enabled) {
      builtInLayers[id] = {
        enabled: true,
        volume: clampVolume(params.layers[id].volume),
      };
    }
  }
  const trackSettings: Record<string, { enabled: boolean; volume: number; loop?: boolean }> = {};
  for (const tr of params.tracks) {
    if (tr.enabled) {
      trackSettings[tr.id] = {
        enabled: true,
        volume: clampVolume(tr.volume),
        loop: tr.loop,
      };
    }
  }
  return {
    id: params.id || `mood-${ts}-${Math.random().toString(36).slice(2, 6)}`,
    name: params.name.trim().slice(0, 60),
    isStarter: params.isStarter,
    builtInLayers,
    trackSettings,
    createdAt: params.existingCreatedAt ?? ts,
    updatedAt: ts,
  };
}

export function formatSleepCountdown(secondsRemaining: number): string {
  const safe = Math.max(0, Math.floor(secondsRemaining));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getActiveSoundBadgeLabel(params: {
  lang: Language;
  activeProfileName?: string | null;
  layers: BuiltInLayerMap;
  tracks: Pick<AudioTrackRecord, 'name' | 'enabled'>[];
  soundLabels: Record<BuiltInSoundId, string>;
}): string {
  if (params.activeProfileName && params.activeProfileName.trim()) {
    return params.activeProfileName.trim();
  }
  const enabledBuiltIn = BUILT_IN_SOUND_IDS.filter((id) => params.layers[id]?.enabled);
  const enabledTracks = params.tracks.filter((tr) => tr.enabled);
  const totalCount = enabledBuiltIn.length + enabledTracks.length;
  if (totalCount === 1) {
    if (enabledBuiltIn.length === 1) {
      return params.soundLabels[enabledBuiltIn[0]];
    }
    return enabledTracks[0].name;
  }
  if (totalCount > 1) {
    return params.lang === 'ar' ? `مزيج (${totalCount})` : `Mix (${totalCount})`;
  }
  return params.lang === 'ar' ? 'الأجواء الصوتية' : 'Soundscapes';
}
