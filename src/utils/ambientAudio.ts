import type { AudioTrackRecord, BuiltInSoundId } from '../types/qalami';
import { BUILT_IN_SOUND_IDS, type BuiltInLayerMap } from './soundscapeLogic';

interface LayerInstance {
  gain: GainNode;
  nodes: AudioNode[];
  timers: number[];
}

interface TrackPlayerInstance {
  audio: HTMLAudioElement;
  objectUrl: string;
}

class MultiLayerSoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterVolume = 0.65;
  private activeLayers = new Map<BuiltInSoundId, LayerInstance>();
  private trackPlayers = new Map<string, TrackPlayerInstance>();

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.masterGain) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.masterVolume * 0.5, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.masterVolume * 0.5,
        this.ctx.currentTime,
        0.06
      );
    }
    this.trackPlayers.forEach((player) => {
      const baseVol = Number(player.audio.dataset.layerVolume || '0.7');
      player.audio.volume = Math.max(0, Math.min(1, baseVol * this.masterVolume));
    });
  }

  public syncBuiltInLayers(layers: BuiltInLayerMap, globalPaused: boolean): void {
    const anyEnabled =
      !globalPaused && BUILT_IN_SOUND_IDS.some((id) => Boolean(layers[id]?.enabled));

    if (!anyEnabled) {
      this.stopAllBuiltIn();
      return;
    }

    const ctx = this.ensureAudioContext();
    if (!ctx || !this.masterGain) return;

    for (const id of BUILT_IN_SOUND_IDS) {
      const cfg = layers[id];
      const existing = this.activeLayers.get(id);
      if (cfg?.enabled) {
        const targetGain = Math.max(0, Math.min(1, cfg.volume));
        if (existing) {
          existing.gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.08);
        } else {
          const instance = this.startBuiltInLayer(ctx, this.masterGain, id, targetGain);
          if (instance) {
            this.activeLayers.set(id, instance);
          }
        }
      } else if (existing) {
        this.stopBuiltInLayer(id);
      }
    }
  }

  public syncLocalTracks(tracks: AudioTrackRecord[], globalPaused: boolean): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    const activeIds = new Set(tracks.map((t) => t.id));

    // Clean up deleted tracks
    for (const [id, player] of Array.from(this.trackPlayers.entries())) {
      if (!activeIds.has(id)) {
        try {
          player.audio.pause();
          player.audio.src = '';
          URL.revokeObjectURL(player.objectUrl);
        } catch {
          // Ignore cleanup errors
        }
        this.trackPlayers.delete(id);
      }
    }

    for (const track of tracks) {
      let player = this.trackPlayers.get(track.id);
      if (!player) {
        try {
          const blob = new Blob([track.data], { type: track.mimeType || 'audio/mpeg' });
          const objectUrl = URL.createObjectURL(blob);
          const audio = new Audio(objectUrl);
          audio.preload = 'auto';
          player = { audio, objectUrl };
          this.trackPlayers.set(track.id, player);
        } catch {
          continue;
        }
      }

      player.audio.loop = Boolean(track.loop);
      player.audio.dataset.layerVolume = String(track.volume);
      player.audio.volume = Math.max(0, Math.min(1, track.volume * this.masterVolume));

      if (!globalPaused && track.enabled) {
        if (player.audio.paused) {
          void player.audio.play().catch(() => {});
        }
      } else if (!player.audio.paused) {
        player.audio.pause();
      }
    }
  }

  public stopAll(): void {
    this.stopAllBuiltIn();
    for (const player of this.trackPlayers.values()) {
      try {
        player.audio.pause();
      } catch {
        // Ignore pause error
      }
    }
  }

  private stopAllBuiltIn(): void {
    for (const id of Array.from(this.activeLayers.keys())) {
      this.stopBuiltInLayer(id);
    }
  }

  private stopBuiltInLayer(id: BuiltInSoundId): void {
    const instance = this.activeLayers.get(id);
    if (!instance) return;
    for (const timer of instance.timers) {
      window.clearInterval(timer);
    }
    for (const node of instance.nodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    try {
      instance.gain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    this.activeLayers.delete(id);
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    seconds: number,
    mode: 'pink' | 'brown' | 'white'
  ): AudioBuffer {
    const bufferSize = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const out = buffer.getChannelData(0);
    let last = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;

    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      if (mode === 'white') {
        out[i] = white * 0.5;
      } else if (mode === 'brown') {
        last = (last + 0.02 * white) / 1.02;
        out[i] = last * 2.8;
      } else {
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        out[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
      }
    }
    return buffer;
  }

  private startBuiltInLayer(
    ctx: AudioContext,
    master: GainNode,
    id: BuiltInSoundId,
    initialVolume: number
  ): LayerInstance | null {
    const layerGain = ctx.createGain();
    layerGain.gain.setValueAtTime(initialVolume, ctx.currentTime);
    layerGain.connect(master);

    const nodes: AudioNode[] = [];
    const timers: number[] = [];

    if (id === 'softRain') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 4, 'pink');
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1050;
      bp.Q.value = 0.55;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 340;
      src.connect(bp);
      bp.connect(hp);
      hp.connect(layerGain);
      src.start();
      nodes.push(src, bp, hp);
    } else if (id === 'fireplace') {
      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = this.createNoiseBuffer(ctx, 4, 'brown');
      rumbleSrc.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 190;
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.72;
      rumbleSrc.connect(lp);
      lp.connect(rumbleGain);
      rumbleGain.connect(layerGain);
      rumbleSrc.start();

      // Crackle bed
      const crackleBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const cData = crackleBuf.getChannelData(0);
      for (let i = 0; i < cData.length; i++) {
        cData[i] = Math.random() > 0.996 ? (Math.random() * 2 - 1) * 0.95 : 0;
      }
      const crackleSrc = ctx.createBufferSource();
      crackleSrc.buffer = crackleBuf;
      crackleSrc.loop = true;
      const crackleFilter = ctx.createBiquadFilter();
      crackleFilter.type = 'bandpass';
      crackleFilter.frequency.value = 2600;
      crackleFilter.Q.value = 1.4;
      const crackleGain = ctx.createGain();
      crackleGain.gain.value = 0.55;
      crackleSrc.connect(crackleFilter);
      crackleFilter.connect(crackleGain);
      crackleGain.connect(layerGain);
      crackleSrc.start();

      nodes.push(rumbleSrc, lp, rumbleGain, crackleSrc, crackleFilter, crackleGain);
    } else if (id === 'thunder') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 6, 'brown');
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 115;

      const swellGain = ctx.createGain();
      swellGain.gain.value = 0.55;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.08;
      const lfoAmp = ctx.createGain();
      lfoAmp.gain.value = 0.35;
      lfo.connect(lfoAmp);
      lfoAmp.connect(swellGain.gain);

      src.connect(lp);
      lp.connect(swellGain);
      swellGain.connect(layerGain);
      src.start();
      lfo.start();
      nodes.push(src, lp, swellGain, lfo, lfoAmp);
    } else if (id === 'nightWind') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 5, 'pink');
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 440;
      bp.Q.value = 1.8;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.13;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 190;
      lfo.connect(lfoDepth);
      lfoDepth.connect(bp.frequency);

      src.connect(bp);
      bp.connect(layerGain);
      src.start();
      lfo.start();
      nodes.push(src, bp, lfo, lfoDepth);
    } else if (id === 'oceanWaves') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 5, 'pink');
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 390;

      const surfGain = ctx.createGain();
      surfGain.gain.value = 0.52;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.38;
      lfo.connect(lfoGain);
      lfoGain.connect(surfGain.gain);

      const filterLfoGain = ctx.createGain();
      filterLfoGain.gain.value = 210;
      lfo.connect(filterLfoGain);
      filterLfoGain.connect(lp.frequency);

      src.connect(lp);
      lp.connect(surfGain);
      surfGain.connect(layerGain);
      src.start();
      lfo.start();
      nodes.push(src, lp, surfGain, lfo, lfoGain, filterLfoGain);
    } else if (id === 'quietLibrary') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 4, 'pink');
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 300;
      bp.Q.value = 0.45;
      const roomGain = ctx.createGain();
      roomGain.gain.value = 0.55;
      src.connect(bp);
      bp.connect(roomGain);
      roomGain.connect(layerGain);
      src.start();
      nodes.push(src, bp, roomGain);
    } else if (id === 'brownNoise') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 4, 'brown');
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 270;
      lp.Q.value = 0.7;
      src.connect(lp);
      lp.connect(layerGain);
      src.start();
      nodes.push(src, lp);
    } else if (id === 'ambientPad') {
      const freqs = [130.81, 196.0, 293.66, 329.63, 493.88];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 460;
      filter.connect(layerGain);
      nodes.push(filter);

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        oscGain.gain.value = 0.16 / freqs.length;
        osc.connect(oscGain);
        oscGain.connect(filter);
        osc.start();
        nodes.push(osc, oscGain);
      });
    }

    return { gain: layerGain, nodes, timers };
  }
}

export const ambientAudio = new MultiLayerSoundscapeEngine();
