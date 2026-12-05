import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AudioTrackRecord,
  BuiltInSoundId,
  Language,
  MoodProfile,
  SleepTimerMinutes,
} from '../types/qalami';
import {
  deleteAudioTrack,
  deleteSoundProfile,
  getAllAudioTracks,
  getAllSoundProfiles,
  saveAudioTrack,
  saveSoundProfile,
} from '../db/qalamiDb';
import { ambientAudio } from '../utils/ambientAudio';
import { validateAudioUpload } from '../utils/security';
import {
  BUILT_IN_SOUND_IDS,
  type BuiltInLayerMap,
  applyMoodProfileToLayers,
  buildMoodProfileFromMix,
  clampVolume,
  createDefaultLayerMap,
  getActiveSoundBadgeLabel,
  getStarterMoodProfiles,
  hasAnyActiveSound,
} from '../utils/soundscapeLogic';
import { TRANSLATIONS } from '../utils/i18n';

interface SoundscapeContextValue {
  layers: BuiltInLayerMap;
  tracks: AudioTrackRecord[];
  profiles: MoodProfile[];
  activeProfileId: string | null;
  activeProfile: MoodProfile | null;
  masterVolume: number;
  isPaused: boolean;
  isPlaying: boolean;
  sleepTimerMinutes: SleepTimerMinutes;
  sleepTimerRemainingSec: number;
  isMixerOpen: boolean;
  openMixer: () => void;
  closeMixer: () => void;
  toggleMixer: () => void;
  toggleBuiltInSound: (id: BuiltInSoundId) => void;
  setBuiltInVolume: (id: BuiltInSoundId, volume: number) => void;
  setMasterVolume: (volume: number) => void;
  importAudioFile: (file: File) => Promise<{ ok: boolean; error?: string }>;
  toggleLocalTrack: (id: string) => void;
  setLocalTrackVolume: (id: string, volume: number) => void;
  toggleLocalTrackLoop: (id: string) => void;
  removeLocalTrack: (id: string) => Promise<void>;
  selectMoodProfile: (profileId: string) => void;
  createMoodProfile: (name: string) => Promise<MoodProfile | null>;
  renameMoodProfile: (id: string, nextName: string) => Promise<void>;
  updateMoodProfileFromCurrent: (id: string) => Promise<void>;
  removeMoodProfile: (id: string) => Promise<void>;
  setSleepTimer: (minutes: SleepTimerMinutes) => void;
  toggleQuickPlayPause: () => void;
  stopAllSounds: () => void;
  reloadSoundscapeData: () => Promise<void>;
  getBadgeLabel: (lang: Language) => string;
}

const SoundscapeContext = createContext<SoundscapeContextValue | null>(null);

export const SoundscapeProvider: React.FC<{
  children: React.ReactNode;
  initialMasterVolume?: number;
  onMasterVolumeChange?: (vol: number) => void;
}> = ({ children, initialMasterVolume = 0.65, onMasterVolumeChange }) => {
  const [layers, setLayers] = useState<BuiltInLayerMap>(() => createDefaultLayerMap());
  const [tracks, setTracks] = useState<AudioTrackRecord[]>([]);
  const [profiles, setProfiles] = useState<MoodProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [masterVolume, setMasterVolumeState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('qalami_sound_master_vol');
      if (saved !== null) return clampVolume(Number(saved));
    } catch {
      // Ignore storage access errors
    }
    return clampVolume(initialMasterVolume);
  });
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<SleepTimerMinutes>(0);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState<number>(0);
  const [isMixerOpen, setIsMixerOpen] = useState<boolean>(false);

  const layersRef = useRef(layers);
  layersRef.current = layers;
  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;
  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;

  const reloadSoundscapeData = useCallback(async () => {
    try {
      const [loadedTracks, loadedProfiles] = await Promise.all([
        getAllAudioTracks(),
        getAllSoundProfiles(),
      ]);
      setTracks(loadedTracks);
      if (loadedProfiles.length === 0) {
        const starters = getStarterMoodProfiles();
        for (const p of starters) {
          await saveSoundProfile(p);
        }
        setProfiles(starters);
      } else {
        setProfiles(loadedProfiles);
      }
    } catch {
      // Fallback gracefully if IndexedDB is temporarily unavailable
    }
  }, []);

  useEffect(() => {
    void reloadSoundscapeData();
  }, [reloadSoundscapeData]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('qalami_sound_master_vol');
      if (saved !== null) return;
    } catch {
      // Ignore storage access errors
    }
    setMasterVolumeState(clampVolume(initialMasterVolume));
  }, [initialMasterVolume]);

  const anyActive = useMemo(() => hasAnyActiveSound(layers, tracks), [layers, tracks]);
  const isPlaying = !isPaused && anyActive;

  // Sync procedural & local track engines cleanly
  useEffect(() => {
    ambientAudio.setMasterVolume(masterVolume);
  }, [masterVolume]);

  useEffect(() => {
    ambientAudio.syncBuiltInLayers(layers, isPaused);
    ambientAudio.syncLocalTracks(tracks, isPaused);
  }, [layers, tracks, isPaused]);

  // Sleep / Focus countdown timer
  useEffect(() => {
    if (sleepTimerRemainingSec <= 0 || !isPlaying) return;
    const timer = window.setInterval(() => {
      setSleepTimerRemainingSec((prev) => {
        if (prev <= 1) {
          setIsPaused(true);
          setSleepTimerMinutes(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sleepTimerRemainingSec, isPlaying]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || null,
    [profiles, activeProfileId]
  );

  const setMasterVolume = useCallback(
    (vol: number) => {
      const clamped = clampVolume(vol);
      setMasterVolumeState(clamped);
      ambientAudio.setMasterVolume(clamped);
      try {
        localStorage.setItem('qalami_sound_master_vol', String(clamped));
      } catch {
        // Ignore storage errors
      }
      onMasterVolumeChange?.(clamped);
    },
    [onMasterVolumeChange]
  );

  const toggleBuiltInSound = useCallback((id: BuiltInSoundId) => {
    setIsPaused(false);
    setActiveProfileId(null);
    setLayers((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        enabled: !prev[id].enabled,
      },
    }));
  }, []);

  const setBuiltInVolume = useCallback((id: BuiltInSoundId, volume: number) => {
    const clamped = clampVolume(volume);
    setLayers((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        volume: clamped,
      },
    }));
  }, []);

  const importAudioFile = useCallback(
    async (file: File): Promise<{ ok: boolean; error?: string }> => {
      try {
        const buffer = await file.arrayBuffer();
        const check = validateAudioUpload(file.name, file.type, buffer);
        if (!check.valid || !check.mimeType || !check.cleanName) {
          return { ok: false, error: check.error };
        }
        const now = Date.now();
        const track: AudioTrackRecord = {
          id: `track-${now}-${Math.random().toString(36).slice(2, 6)}`,
          name: check.cleanName,
          mimeType: check.mimeType,
          size: buffer.byteLength,
          data: buffer,
          volume: 0.7,
          loop: true,
          enabled: true,
          createdAt: now,
        };
        await saveAudioTrack(track);
        setIsPaused(false);
        setActiveProfileId(null);
        setTracks((prev) => [...prev, track]);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Failed to read audio file' };
      }
    },
    []
  );

  const toggleLocalTrack = useCallback((id: string) => {
    setIsPaused(false);
    setActiveProfileId(null);
    setTracks((prev) =>
      prev.map((tr) => {
        if (tr.id !== id) return tr;
        const updated = { ...tr, enabled: !tr.enabled };
        void saveAudioTrack(updated);
        return updated;
      })
    );
  }, []);

  const setLocalTrackVolume = useCallback((id: string, volume: number) => {
    const clamped = clampVolume(volume);
    setTracks((prev) =>
      prev.map((tr) => {
        if (tr.id !== id) return tr;
        const updated = { ...tr, volume: clamped };
        void saveAudioTrack(updated);
        return updated;
      })
    );
  }, []);

  const toggleLocalTrackLoop = useCallback((id: string) => {
    setTracks((prev) =>
      prev.map((tr) => {
        if (tr.id !== id) return tr;
        const updated = { ...tr, loop: !tr.loop };
        void saveAudioTrack(updated);
        return updated;
      })
    );
  }, []);

  const removeLocalTrack = useCallback(async (id: string) => {
    await deleteAudioTrack(id);
    setTracks((prev) => prev.filter((tr) => tr.id !== id));
  }, []);

  const selectMoodProfile = useCallback((profileId: string) => {
    const target = profilesRef.current.find((p) => p.id === profileId);
    if (!target) return;
    setIsPaused(false);
    setActiveProfileId(target.id);
    setLayers(applyMoodProfileToLayers(target));
    setTracks((prev) =>
      prev.map((tr) => {
        const cfg = target.trackSettings?.[tr.id];
        const nextTrack: AudioTrackRecord = cfg
          ? {
              ...tr,
              enabled: cfg.enabled,
              volume: clampVolume(cfg.volume),
              loop: cfg.loop ?? tr.loop,
            }
          : { ...tr, enabled: false };
        void saveAudioTrack(nextTrack);
        return nextTrack;
      })
    );
  }, []);

  const createMoodProfile = useCallback(async (name: string): Promise<MoodProfile | null> => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const profile = buildMoodProfileFromMix({
      name: trimmed,
      layers: layersRef.current,
      tracks: tracksRef.current,
    });
    await saveSoundProfile(profile);
    setProfiles((prev) => [...prev, profile]);
    setActiveProfileId(profile.id);
    return profile;
  }, []);

  const renameMoodProfile = useCallback(async (id: string, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    const existing = profilesRef.current.find((p) => p.id === id);
    if (!existing) return;
    const updated: MoodProfile = {
      ...existing,
      name: trimmed.slice(0, 60),
      updatedAt: Date.now(),
    };
    await saveSoundProfile(updated);
    setProfiles((prev) => prev.map((p) => (p.id === id ? updated : p)));
  }, []);

  const updateMoodProfileFromCurrent = useCallback(async (id: string) => {
    const existing = profilesRef.current.find((p) => p.id === id);
    if (!existing) return;
    const updated = buildMoodProfileFromMix({
      id: existing.id,
      name: existing.name,
      isStarter: existing.isStarter,
      existingCreatedAt: existing.createdAt,
      layers: layersRef.current,
      tracks: tracksRef.current,
    });
    await saveSoundProfile(updated);
    setProfiles((prev) => prev.map((p) => (p.id === id ? updated : p)));
    setActiveProfileId(updated.id);
  }, []);

  const removeMoodProfile = useCallback(
    async (id: string) => {
      await deleteSoundProfile(id);
      setProfiles((prev) => prev.filter((p) => p.id !== id));
      setActiveProfileId((prev) => (prev === id ? null : prev));
    },
    []
  );

  const setSleepTimer = useCallback((minutes: SleepTimerMinutes) => {
    setSleepTimerMinutes(minutes);
    setSleepTimerRemainingSec(minutes > 0 ? minutes * 60 : 0);
  }, []);

  const toggleQuickPlayPause = useCallback(() => {
    if (hasAnyActiveSound(layersRef.current, tracksRef.current)) {
      setIsPaused((prev) => !prev);
      return;
    }
    // If nothing is active yet, start the first starter Mood Profile immediately
    const first = profilesRef.current[0];
    if (first) {
      selectMoodProfile(first.id);
    } else {
      setIsPaused(false);
      setLayers((prev) => ({
        ...prev,
        softRain: { ...prev.softRain, enabled: true },
      }));
    }
  }, [selectMoodProfile]);

  const stopAllSounds = useCallback(() => {
    setIsPaused(true);
    setSleepTimerMinutes(0);
    setSleepTimerRemainingSec(0);
    setActiveProfileId(null);
    setLayers((prev) => {
      const next = { ...prev };
      for (const id of BUILT_IN_SOUND_IDS) {
        next[id] = { ...next[id], enabled: false };
      }
      return next;
    });
    setTracks((prev) =>
      prev.map((tr) => {
        const next = { ...tr, enabled: false };
        void saveAudioTrack(next);
        return next;
      })
    );
    ambientAudio.stopAll();
  }, []);

  const getBadgeLabel = useCallback(
    (lang: Language) =>
      getActiveSoundBadgeLabel({
        lang,
        activeProfileName: activeProfile?.name || null,
        layers,
        tracks,
        soundLabels: TRANSLATIONS[lang].soundscapes.sounds,
      }),
    [activeProfile?.name, layers, tracks]
  );

  const value = useMemo<SoundscapeContextValue>(
    () => ({
      layers,
      tracks,
      profiles,
      activeProfileId,
      activeProfile,
      masterVolume,
      isPaused,
      isPlaying,
      sleepTimerMinutes,
      sleepTimerRemainingSec,
      isMixerOpen,
      openMixer: () => setIsMixerOpen(true),
      closeMixer: () => setIsMixerOpen(false),
      toggleMixer: () => setIsMixerOpen((v) => !v),
      toggleBuiltInSound,
      setBuiltInVolume,
      setMasterVolume,
      importAudioFile,
      toggleLocalTrack,
      setLocalTrackVolume,
      toggleLocalTrackLoop,
      removeLocalTrack,
      selectMoodProfile,
      createMoodProfile,
      renameMoodProfile,
      updateMoodProfileFromCurrent,
      removeMoodProfile,
      setSleepTimer,
      toggleQuickPlayPause,
      stopAllSounds,
      reloadSoundscapeData,
      getBadgeLabel,
    }),
    [
      layers,
      tracks,
      profiles,
      activeProfileId,
      activeProfile,
      masterVolume,
      isPaused,
      isPlaying,
      sleepTimerMinutes,
      sleepTimerRemainingSec,
      isMixerOpen,
      toggleBuiltInSound,
      setBuiltInVolume,
      setMasterVolume,
      importAudioFile,
      toggleLocalTrack,
      setLocalTrackVolume,
      toggleLocalTrackLoop,
      removeLocalTrack,
      selectMoodProfile,
      createMoodProfile,
      renameMoodProfile,
      updateMoodProfileFromCurrent,
      removeMoodProfile,
      setSleepTimer,
      toggleQuickPlayPause,
      stopAllSounds,
      reloadSoundscapeData,
      getBadgeLabel,
    ]
  );

  return (
    <SoundscapeContext.Provider value={value}>
      {children}
    </SoundscapeContext.Provider>
  );
};

export function useSoundscape(): SoundscapeContextValue {
  const ctx = useContext(SoundscapeContext);
  if (!ctx) {
    throw new Error('useSoundscape must be used inside a SoundscapeProvider');
  }
  return ctx;
}
