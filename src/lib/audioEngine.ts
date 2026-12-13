/**
 * Web Audio API Sound Synthesizer & Lo-Fi Audio Engine
 * High quality, zero-external-dependency background study audio.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private isPlayingLoFi = false;
  private lofiInterval: ReturnType<typeof setInterval> | null = null;
  private lofiGain: GainNode | null = null;
  private lofiMasterGain: GainNode | null = null;

  // Ambient sound source nodes & gains
  private ambientGainNodes: Record<string, GainNode | null> = {
    rain: null,
    cafe: null,
    fire: null,
    binaural: null,
    waves: null,
  };
  private ambientSourceNodes: Record<string, AudioNode[] | null> = {
    rain: null,
    cafe: null,
    fire: null,
    binaural: null,
    waves: null,
  };

  private listeners: Set<() => void> = new Set();

  public subscribe(cb: () => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify() {
    this.listeners.forEach(cb => cb());
  }

  private getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  // --- LO-FI CHILL SYNTH ENGINE ---
  // Beautiful neo-soul / lofi chords: Dm9, G13, Cmaj9, Am9
  private LOFI_CHORDS = [
    [146.83, 220.00, 261.63, 329.63, 392.00], // Dm9
    [196.00, 246.94, 329.63, 392.00, 440.00], // G13
    [130.81, 196.00, 246.94, 293.66, 329.63], // Cmaj9
    [220.00, 261.63, 329.63, 392.00, 493.88], // Am9
  ];
  private currentChordIdx = 0;

  public startLoFi(volume = 0.4) {
    if (this.isPlayingLoFi) return;
    const ctx = this.getContext();
    this.isPlayingLoFi = true;

    this.lofiMasterGain = ctx.createGain();
    this.lofiMasterGain.gain.setValueAtTime(volume, ctx.currentTime);
    this.lofiMasterGain.connect(ctx.destination);

    // Subtle vinyl dust crackle in background
    this.startVinylNoise();

    // Play chord progression
    const playNextChord = () => {
      if (!this.isPlayingLoFi) return;
      const chord = this.LOFI_CHORDS[this.currentChordIdx % this.LOFI_CHORDS.length];
      this.currentChordIdx++;
      this.triggerLofiChord(chord, 3.8);
    };

    playNextChord();
    this.lofiInterval = setInterval(playNextChord, 4000);
    this.notify();
  }

  public stopLoFi() {
    this.isPlayingLoFi = false;
    if (this.lofiInterval) {
      clearInterval(this.lofiInterval);
      this.lofiInterval = null;
    }
    this.stopVinylNoise();
    if (this.lofiMasterGain && this.ctx) {
      this.lofiMasterGain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 0.5);
      setTimeout(() => {
        try {
          this.lofiMasterGain?.disconnect();
          this.lofiMasterGain = null;
        } catch {}
      }, 500);
    }
    this.notify();
  }

  public toggleLoFi(volume = 0.4) {
    if (this.isPlayingLoFi) {
      this.stopLoFi();
    } else {
      this.startLoFi(volume);
    }
  }

  public isLoFiActive() {
    return this.isPlayingLoFi;
  }

  public setLoFiVolume(vol: number) {
    if (this.lofiMasterGain && this.ctx) {
      this.lofiMasterGain.gain.setValueAtTime(Math.max(0, Math.min(1, vol)), this.ctx.currentTime);
    }
  }

  private triggerLofiChord(frequencies: number[], duration: number) {
    if (!this.ctx || !this.lofiMasterGain) return;
    const now = this.ctx.currentTime;

    // Filter for that muffled, nostalgic lo-fi warmth
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, now);
    filter.frequency.exponentialRampToValueAtTime(450, now + duration);

    const chordGain = this.ctx.createGain();
    chordGain.gain.setValueAtTime(0.001, now);
    chordGain.gain.linearRampToValueAtTime(0.15, now + 0.12);
    chordGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    chordGain.connect(filter);
    filter.connect(this.lofiMasterGain);

    // Oscillators for each note in the chord
    frequencies.forEach(freq => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle'; // warm Rhodes-like tone
      osc.frequency.setValueAtTime(freq, now);

      // Add gentle lofi vibrato/chorus pitch drift
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.setValueAtTime(2.5, now);
      lfoGain.gain.setValueAtTime(1.2, now); // subtle detune
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      osc.connect(chordGain);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + duration);
      lfo.stop(now + duration);
    });
  }

  // --- VINYL CRACKLE ---
  private vinylNode: AudioNode | null = null;
  private startVinylNoise() {
    if (!this.ctx || this.vinylNode || !this.lofiMasterGain) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      // Occasional crackle burst
      if (Math.random() < 0.002) {
        data[i] = (Math.random() * 2 - 1) * 0.35;
      } else {
        data[i] = (Math.random() * 2 - 1) * 0.015;
      }
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const vFilter = this.ctx.createBiquadFilter();
    vFilter.type = 'highpass';
    vFilter.frequency.setValueAtTime(1200, this.ctx.currentTime);

    const vGain = this.ctx.createGain();
    vGain.gain.setValueAtTime(0.08, this.ctx.currentTime);

    noise.connect(vFilter);
    vFilter.connect(vGain);
    vGain.connect(this.lofiMasterGain);
    noise.start();
    this.vinylNode = noise;
  }

  private stopVinylNoise() {
    if (this.vinylNode) {
      try {
        (this.vinylNode as AudioBufferSourceNode).stop();
        this.vinylNode.disconnect();
      } catch {}
      this.vinylNode = null;
    }
  }

  // --- AMBIENT SOUNDS ---
  public toggleAmbient(type: 'rain' | 'cafe' | 'fire' | 'binaural' | 'waves', active: boolean, volume = 0.5) {
    if (active) {
      this.startAmbient(type, volume);
    } else {
      this.stopAmbient(type);
    }
  }

  public isAmbientActive(type: string): boolean {
    return !!this.ambientGainNodes[type];
  }

  public setAmbientVolume(type: string, volume: number) {
    const gain = this.ambientGainNodes[type];
    if (gain && this.ctx) {
      gain.gain.setValueAtTime(Math.max(0, Math.min(1, volume)), this.ctx.currentTime);
    }
  }

  private startAmbient(type: 'rain' | 'cafe' | 'fire' | 'binaural' | 'waves', volume: number) {
    this.stopAmbient(type);
    const ctx = this.getContext();

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.connect(ctx.destination);
    this.ambientGainNodes[type] = gain;

    if (type === 'rain') {
      // Pink noise filtered into gentle rain
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        data[i] = (b0 + b1 + b2 + white * 0.5362) * 0.1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, ctx.currentTime);

      noise.connect(filter);
      filter.connect(gain);
      noise.start();
      this.ambientSourceNodes.rain = [noise, filter];
    } else if (type === 'fire') {
      // Crackling campfire
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        if (Math.random() < 0.003) {
          data[i] = (Math.random() * 2 - 1) * 0.6;
        } else {
          data[i] = (Math.random() * 2 - 1) * 0.02;
        }
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const fFilter = ctx.createBiquadFilter();
      fFilter.type = 'bandpass';
      fFilter.frequency.setValueAtTime(1400, ctx.currentTime);

      noise.connect(fFilter);
      fFilter.connect(gain);
      noise.start();
      this.ambientSourceNodes.fire = [noise, fFilter];
    } else if (type === 'binaural') {
      // 14Hz Alpha focus binaural wave
      const baseFreq = 216; // Hz
      const oscL = ctx.createOscillator();
      const oscR = ctx.createOscillator();
      oscL.frequency.setValueAtTime(baseFreq, ctx.currentTime);
      oscR.frequency.setValueAtTime(baseFreq + 14, ctx.currentTime); // 14Hz alpha diff

      const merger = ctx.createChannelMerger(2);
      oscL.connect(merger, 0, 0);
      oscR.connect(merger, 0, 1);
      merger.connect(gain);

      oscL.start();
      oscR.start();
      this.ambientSourceNodes.binaural = [oscL, oscR, merger];
    } else if (type === 'cafe') {
      // Warm room resonance & murmur hum
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(160, ctx.currentTime);
      osc2.frequency.setValueAtTime(240, ctx.currentTime);

      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(350, ctx.currentTime);

      osc1.connect(f);
      osc2.connect(f);
      f.connect(gain);
      osc1.start();
      osc2.start();
      this.ambientSourceNodes.cafe = [osc1, osc2, f];
    } else if (type === 'waves') {
      // Gentle ocean waves with undulating LFO
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.15;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, ctx.currentTime);

      const lfo = ctx.createOscillator();
      lfo.frequency.setValueAtTime(0.12, ctx.currentTime); // 8-second wave breath
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(300, ctx.currentTime);

      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      noise.connect(filter);
      filter.connect(gain);
      lfo.start();
      noise.start();
      this.ambientSourceNodes.waves = [noise, filter, lfo];
    }

    this.notify();
  }

  private stopAmbient(type: string) {
    const nodes = this.ambientSourceNodes[type];
    if (nodes) {
      nodes.forEach(n => {
        try {
          if ('stop' in n && typeof (n as AudioScheduledSourceNode).stop === 'function') {
            (n as AudioScheduledSourceNode).stop();
          }
          if (typeof n.disconnect === 'function') {
            n.disconnect();
          }
        } catch {}
      });
      this.ambientSourceNodes[type] = null;
    }
    const gain = this.ambientGainNodes[type];
    if (gain) {
      try {
        gain.disconnect();
      } catch {}
      this.ambientGainNodes[type] = null;
    }
    this.notify();
  }

  public stopAll() {
    this.stopLoFi();
    Object.keys(this.ambientGainNodes).forEach(k => this.stopAmbient(k));
    this.notify();
  }
}

// Global Singleton
export const soundEngine = typeof window !== 'undefined' ? new SoundEngine() : ({} as SoundEngine);
