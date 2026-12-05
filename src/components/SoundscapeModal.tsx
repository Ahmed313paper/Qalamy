import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AudioLines,
  BookmarkPlus,
  BookOpen,
  Check,
  CloudLightning,
  CloudRain,
  Clock,
  Edit3,
  Flame,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Repeat,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import type { BuiltInSoundId, Language, SleepTimerMinutes } from '../types/qalami';
import { TRANSLATIONS } from '../utils/i18n';
import { ANTI_AUTOFILL_INPUT_PROPS } from '../utils/autofillGuard';
import {
  BUILT_IN_SOUND_IDS,
  formatSleepCountdown,
  hasAnyActiveSound,
} from '../utils/soundscapeLogic';
import { useSoundscape } from '../context/SoundscapeContext';
import { useBackLayer } from '../hooks/useAndroidBackGuard';

export const EqualizerBars: React.FC<{ active?: boolean; className?: string }> = ({
  active = true,
  className = '',
}) => (
  <span
    aria-hidden="true"
    className={`inline-flex items-end gap-[2px] h-3.5 ${className}`}
  >
    <span
      className={active ? 'q-eq-bar q-eq-bar-1' : 'inline-block w-[2.5px] h-2 rounded-full bg-current opacity-60'}
    />
    <span
      className={active ? 'q-eq-bar q-eq-bar-2' : 'inline-block w-[2.5px] h-3 rounded-full bg-current opacity-80'}
    />
    <span
      className={active ? 'q-eq-bar q-eq-bar-3' : 'inline-block w-[2.5px] h-1.5 rounded-full bg-current opacity-60'}
    />
  </span>
);

function getBuiltInSoundIcon(
  id: BuiltInSoundId
): React.ComponentType<{ className?: string; style?: React.CSSProperties }> {
  switch (id) {
    case 'softRain':
      return CloudRain;
    case 'fireplace':
      return Flame;
    case 'thunder':
      return CloudLightning;
    case 'nightWind':
      return Wind;
    case 'oceanWaves':
      return Waves;
    case 'quietLibrary':
      return BookOpen;
    case 'brownNoise':
      return Radio;
    case 'ambientPad':
      return Sparkles;
  }
}

export const SoundscapeModal: React.FC<{ lang: Language }> = ({ lang }) => {
  const {
    layers,
    tracks,
    profiles,
    activeProfileId,
    activeProfile,
    masterVolume,
    isPlaying,
    sleepTimerMinutes,
    sleepTimerRemainingSec,
    isMixerOpen,
    closeMixer,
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
  } = useSoundscape();

  const [newProfileName, setNewProfileName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  useBackLayer({
    id: 'soundscape-mixer',
    tier: 'overlay',
    priority: 75,
    active: isMixerOpen,
    onBack: closeMixer,
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isMixerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !renamingId) {
        closeMixer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMixerOpen, renamingId, closeMixer]);

  if (!isMixerOpen || typeof document === 'undefined') return null;

  const t = TRANSLATIONS[lang];
  const sc = t.soundscapes;
  const anySelected = hasAnyActiveSound(layers, tracks);

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    await createMoodProfile(newProfileName);
    setNewProfileName('');
  };

  const handleRenameSubmit = async (id: string) => {
    if (renameDraft.trim()) {
      await renameMoodProfile(id, renameDraft);
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    const res = await importAudioFile(file);
    if (!res.ok) {
      setUploadError(sc.importTrackError);
    }
  };

  const timerOptions: Array<{ mins: SleepTimerMinutes; label: string }> = [
    { mins: 0, label: sc.timerOff },
    { mins: 15, label: sc.timer15 },
    { mins: 30, label: sc.timer30 },
    { mins: 60, label: sc.timer60 },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm q-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label={sc.title}
      data-testid="mivra-soundscape-modal"
      onClick={closeMixer}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden q-sheet-enter"
        style={{
          backgroundColor: 'var(--q-elevated)',
          color: 'var(--q-ink)',
          border: '1px solid var(--q-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mt-2.5 h-1 w-10 rounded-full opacity-35 shrink-0 sm:hidden"
          style={{ backgroundColor: 'var(--q-muted)' }}
        />

        {/* Modal Header */}
        <div
          className="flex items-center justify-between gap-3 px-5 py-4 shrink-0"
          style={{ borderBottom: '1px solid var(--q-hairline)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0"
              style={{
                backgroundColor: isPlaying ? 'rgba(37, 99, 235, 0.16)' : 'var(--q-bg)',
                border: isPlaying
                  ? '1px solid rgba(37, 99, 235, 0.4)'
                  : '1px solid var(--q-border)',
                color: '#3B82F6',
              }}
            >
              {isPlaying ? <EqualizerBars active /> : <AudioLines className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">{sc.title}</h2>
              <p className="text-xs truncate" style={{ color: 'var(--q-muted)' }}>
                {sc.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {anySelected && (
              <>
                <button
                  type="button"
                  onClick={toggleQuickPlayPause}
                  aria-label={isPlaying ? sc.pauseQuick : sc.resumeAll}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-white"
                  style={{ backgroundColor: '#2563EB' }}
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{isPlaying ? sc.pauseQuick : sc.resumeAll}</span>
                </button>
                <button
                  type="button"
                  onClick={stopAllSounds}
                  aria-label={sc.stopAll}
                  title={sc.stopAll}
                  className="flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: 'var(--q-bg)',
                    border: '1px solid var(--q-border)',
                    color: 'var(--q-muted)',
                  }}
                >
                  <Square className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={closeMixer}
              aria-label={t.editor.close}
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ color: 'var(--q-muted)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Mixer Body */}
        <div className="flex-1 overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-6">
          {/* Master Volume & Sleep Timer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className="rounded-2xl p-3.5 space-y-2"
              style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
            >
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="flex items-center gap-1.5" style={{ color: 'var(--q-muted)' }}>
                  <Volume2 className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span>{sc.masterVolume}</span>
                </span>
                <span className="tabular-nums font-semibold">
                  {Math.round(masterVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={masterVolume}
                aria-label={sc.masterVolume}
                onChange={(e) => setMasterVolume(Number(e.target.value))}
                className="w-full accent-[#2563EB] cursor-pointer"
              />
            </div>

            <div
              className="rounded-2xl p-3.5 space-y-2"
              style={{ backgroundColor: 'var(--q-bg)', border: '1px solid var(--q-border)' }}
            >
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="flex items-center gap-1.5" style={{ color: 'var(--q-muted)' }}>
                  <Clock className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span>{sc.sleepTimer}</span>
                </span>
                {sleepTimerRemainingSec > 0 && (
                  <span className="tabular-nums font-semibold text-[#3B82F6]">
                    {formatSleepCountdown(sleepTimerRemainingSec)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {timerOptions.map((opt) => {
                  const active = sleepTimerMinutes === opt.mins;
                  return (
                    <button
                      key={opt.mins}
                      type="button"
                      onClick={() => setSleepTimer(opt.mins)}
                      className="rounded-xl py-1.5 text-[11px] font-medium transition-colors"
                      style={{
                        backgroundColor: active ? '#2563EB' : 'var(--q-elevated)',
                        color: active ? '#FFFFFF' : 'var(--q-ink)',
                        border: active ? '1px solid #2563EB' : '1px solid var(--q-border)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mood Profiles Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold" style={{ color: 'var(--q-muted)' }}>
                {sc.moodProfiles}
              </h3>
              {activeProfile && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void updateMoodProfileFromCurrent(activeProfile.id)}
                    title={sc.updateProfile}
                    aria-label={sc.updateProfile}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium"
                    style={{
                      backgroundColor: 'rgba(37, 99, 235, 0.14)',
                      color: '#3B82F6',
                    }}
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>{sc.updateProfile}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(activeProfile.id);
                      setRenameDraft(activeProfile.name);
                    }}
                    aria-label={`${sc.renameProfile}: ${activeProfile.name}`}
                    className="flex h-7 w-7 items-center justify-center rounded-lg"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                      color: 'var(--q-muted)',
                    }}
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeMoodProfile(activeProfile.id)}
                    aria-label={`${sc.deleteProfile}: ${activeProfile.name}`}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-400"
                    style={{
                      backgroundColor: 'var(--q-bg)',
                      border: '1px solid var(--q-border)',
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {profiles.map((profile) => {
                const isSelected = activeProfileId === profile.id;
                if (renamingId === profile.id) {
                  return (
                    <div
                      key={profile.id}
                      className="inline-flex items-center gap-1 rounded-full px-2 py-1"
                      style={{
                        backgroundColor: 'var(--q-bg)',
                        border: '1px solid #2563EB',
                      }}
                    >
                      <input
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleRenameSubmit(profile.id);
                          } else if (e.key === 'Escape') {
                            setRenamingId(null);
                          }
                        }}
                        className="w-28 bg-transparent px-1.5 text-xs outline-none"
                        style={{ color: 'var(--q-ink)' }}
                      />
                      <button
                        type="button"
                        onClick={() => void handleRenameSubmit(profile.id)}
                        aria-label={t.editor.save}
                        className="flex h-6 w-6 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: '#2563EB' }}
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    </div>
                  );
                }
                return (
                  <button
                    key={profile.id}
                    type="button"
                    data-testid={`mood-profile-${profile.id}`}
                    onClick={() => selectMoodProfile(profile.id)}
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: isSelected ? '#2563EB' : 'var(--q-bg)',
                      color: isSelected ? '#FFFFFF' : 'var(--q-ink)',
                      border: isSelected ? '1px solid #2563EB' : '1px solid var(--q-border)',
                    }}
                  >
                    <span>{profile.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Save Custom Mood Profile Form */}
            <form onSubmit={handleCreateProfile} autoComplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" className="flex items-center gap-2 min-w-0">
              <input
                type="text"
                {...ANTI_AUTOFILL_INPUT_PROPS}
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder={sc.newProfilePlaceholder}
                aria-label={sc.newProfilePlaceholder}
                className="flex-1 min-w-0 w-full rounded-xl px-3 py-2 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                  color: 'var(--q-ink)',
                }}
              />
              <button
                type="submit"
                disabled={!newProfileName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-white disabled:opacity-45 shrink-0"
                style={{ backgroundColor: '#2563EB' }}
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>{sc.saveAsProfile}</span>
              </button>
            </form>
          </section>

          {/* 8 Procedural Soundscapes Grid */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold" style={{ color: 'var(--q-muted)' }}>
              {sc.builtInSounds}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BUILT_IN_SOUND_IDS.map((soundId) => {
                const layer = layers[soundId];
                const Icon = getBuiltInSoundIcon(soundId);
                const label = sc.sounds[soundId];
                return (
                  <div
                    key={soundId}
                    data-testid={`sound-layer-${soundId}`}
                    className="rounded-2xl p-3 space-y-2.5 transition-colors"
                    style={{
                      backgroundColor: layer.enabled
                        ? 'rgba(37, 99, 235, 0.12)'
                        : 'var(--q-bg)',
                      border: layer.enabled
                        ? '1px solid rgba(37, 99, 235, 0.45)'
                        : '1px solid var(--q-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleBuiltInSound(soundId)}
                        className="flex items-center gap-2.5 text-start flex-1 min-w-0"
                        aria-pressed={layer.enabled}
                      >
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-xl shrink-0"
                          style={{
                            backgroundColor: layer.enabled ? '#2563EB' : 'var(--q-elevated)',
                            color: layer.enabled ? '#FFFFFF' : 'var(--q-muted)',
                          }}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="text-xs sm:text-sm font-medium truncate">
                          {label}
                        </span>
                      </button>

                      <span
                        className="text-[11px] tabular-nums shrink-0"
                        style={{ color: layer.enabled ? '#3B82F6' : 'var(--q-muted)' }}
                      >
                        {Math.round(layer.volume * 100)}%
                      </span>
                    </div>

                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={layer.volume}
                      aria-label={`${label} ${t.editor.audioVolume}`}
                      onChange={(e) => setBuiltInVolume(soundId, Number(e.target.value))}
                      className="w-full accent-[#2563EB] cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Local Device Audio Importer & Tracks */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold" style={{ color: 'var(--q-muted)' }}>
                  {sc.localTracksTitle}
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--q-muted)' }}>
                  {sc.importTrackHint}
                </p>
              </div>
              <button
                type="button"
                data-testid="import-audio-track-btn"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'rgba(37, 99, 235, 0.14)',
                  color: '#3B82F6',
                  border: '1px solid rgba(37, 99, 235, 0.32)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{sc.importTrackBtn}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,.m4a,.wav,.ogg,audio/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {uploadError && (
              <p className="text-xs text-rose-400" role="alert">
                {uploadError}
              </p>
            )}

            {tracks.length === 0 ? (
              <div
                className="rounded-2xl p-4 text-center text-xs"
                style={{
                  backgroundColor: 'var(--q-bg)',
                  border: '1px solid var(--q-border)',
                  color: 'var(--q-muted)',
                }}
              >
                {sc.noLocalTracks}
              </div>
            ) : (
              <div className="space-y-2">
                {tracks.map((track) => (
                  <div
                    key={track.id}
                    data-testid={`local-track-${track.id}`}
                    className="rounded-2xl p-3 space-y-2"
                    style={{
                      backgroundColor: track.enabled
                        ? 'rgba(37, 99, 235, 0.12)'
                        : 'var(--q-bg)',
                      border: track.enabled
                        ? '1px solid rgba(37, 99, 235, 0.45)'
                        : '1px solid var(--q-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleLocalTrack(track.id)}
                        className="flex items-center gap-2.5 flex-1 min-w-0 text-start"
                        aria-pressed={track.enabled}
                      >
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-xl shrink-0"
                          style={{
                            backgroundColor: track.enabled ? '#2563EB' : 'var(--q-elevated)',
                            color: track.enabled ? '#FFFFFF' : 'var(--q-muted)',
                          }}
                        >
                          {track.enabled && isPlaying ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Music className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span className="text-xs sm:text-sm font-medium truncate">
                          {track.name}
                        </span>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleLocalTrackLoop(track.id)}
                          aria-label={`${sc.loopLabel}: ${track.name}`}
                          aria-pressed={track.loop}
                          className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium"
                          style={{
                            backgroundColor: track.loop
                              ? 'rgba(37, 99, 235, 0.16)'
                              : 'var(--q-elevated)',
                            color: track.loop ? '#3B82F6' : 'var(--q-muted)',
                            border: '1px solid var(--q-border)',
                          }}
                        >
                          <Repeat className="h-3 w-3" />
                          <span>{sc.loopLabel}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeLocalTrack(track.id)}
                          aria-label={`Delete ${track.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={track.volume}
                        aria-label={`${track.name} ${t.editor.audioVolume}`}
                        onChange={(e) => setLocalTrackVolume(track.id, Number(e.target.value))}
                        className="flex-1 accent-[#2563EB] cursor-pointer"
                      />
                      <span className="text-[11px] tabular-nums w-9 text-end" style={{ color: 'var(--q-muted)' }}>
                        {Math.round(track.volume * 100)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
};
