import type { SoundPackId } from '../types';

export type ChessSoundEvent =
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'promote'
  | 'wrong'
  | 'solved'
  | 'victory'
  | 'defeat'
  | 'draw'
  | 'start';

class ChessAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.018));
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    endFreq: number,
    duration: number,
    volume: number,
    type: OscillatorType,
    delay = 0,
  ) {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(Math.max(0.0001, volume), start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.01);
  }

  private playWoodTap(
    ctx: AudioContext,
    volume: number,
    pitch: number,
    sharpness: number,
    delay = 0,
  ) {
    const start = ctx.currentTime + delay;

    // Resonant wood body thump
    this.playTone(ctx, pitch, pitch * 0.48, 0.075, volume * 0.65, 'triangle', delay);

    // Percussive transient click
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(sharpness, start);
    filter.Q.setValueAtTime(2.4, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume * 0.5, start + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.042);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(start);
    noise.stop(start + 0.05);
  }

  public play(
    event: ChessSoundEvent,
    options: { enabled: boolean; volume: number; pack: SoundPackId },
  ) {
    if (!options.enabled || options.volume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const vol = Math.min(1, Math.max(0, options.volume)) * 0.45;
    const pack = options.pack;

    switch (event) {
      case 'move': {
        if (pack === 'wood') {
          this.playWoodTap(ctx, vol, 240, 1250);
        } else if (pack === 'celestial') {
          this.playTone(ctx, 520, 440, 0.08, vol * 0.35, 'sine');
          this.playWoodTap(ctx, vol * 0.35, 290, 1500);
        } else {
          this.playTone(ctx, 340, 220, 0.055, vol * 0.35, 'sine');
        }
        break;
      }

      case 'capture': {
        if (pack === 'wood') {
          this.playWoodTap(ctx, vol * 1.15, 195, 1750);
          this.playWoodTap(ctx, vol * 0.65, 310, 2200, 0.028);
        } else if (pack === 'celestial') {
          this.playTone(ctx, 640, 310, 0.11, vol * 0.45, 'triangle');
          this.playWoodTap(ctx, vol * 0.5, 210, 1900);
        } else {
          this.playTone(ctx, 420, 160, 0.08, vol * 0.45, 'triangle');
        }
        break;
      }

      case 'castle': {
        if (pack === 'wood') {
          this.playWoodTap(ctx, vol * 0.9, 245, 1250, 0);
          this.playWoodTap(ctx, vol * 0.95, 210, 1100, 0.095);
        } else if (pack === 'celestial') {
          this.playTone(ctx, 440, 520, 0.09, vol * 0.35, 'sine', 0);
          this.playTone(ctx, 587, 659, 0.1, vol * 0.38, 'sine', 0.085);
        } else {
          this.playTone(ctx, 320, 260, 0.05, vol * 0.35, 'sine', 0);
          this.playTone(ctx, 380, 310, 0.05, vol * 0.35, 'sine', 0.08);
        }
        break;
      }

      case 'check': {
        if (pack === 'wood') {
          this.playWoodTap(ctx, vol * 0.95, 260, 1600);
          this.playTone(ctx, 740, 660, 0.14, vol * 0.32, 'triangle', 0.02);
        } else if (pack === 'celestial') {
          this.playTone(ctx, 784, 880, 0.16, vol * 0.42, 'sine', 0);
          this.playTone(ctx, 1174, 1046, 0.18, vol * 0.25, 'sine', 0.04);
        } else {
          this.playTone(ctx, 660, 520, 0.12, vol * 0.38, 'triangle');
        }
        break;
      }

      case 'promote': {
        const notes = pack === 'celestial' ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25, 880];
        notes.forEach((f, i) => {
          this.playTone(ctx, f, f, 0.13, vol * 0.35, 'sine', i * 0.055);
        });
        break;
      }

      case 'wrong': {
        this.playTone(ctx, 185, 130, 0.16, vol * 0.45, 'sawtooth', 0);
        this.playTone(ctx, 140, 105, 0.18, vol * 0.35, 'triangle', 0.05);
        break;
      }

      case 'solved':
      case 'victory': {
        const chord = [523.25, 659.25, 783.99, 1046.5];
        chord.forEach((f, i) => {
          this.playTone(ctx, f, f * 1.005, 0.28, vol * 0.38, pack === 'wood' ? 'triangle' : 'sine', i * 0.075);
        });
        break;
      }

      case 'defeat': {
        const notes = [392, 349.23, 293.66];
        notes.forEach((f, i) => {
          this.playTone(ctx, f, f * 0.96, 0.22, vol * 0.35, 'triangle', i * 0.11);
        });
        break;
      }

      case 'draw': {
        this.playTone(ctx, 440, 440, 0.18, vol * 0.3, 'sine', 0);
        this.playTone(ctx, 440, 440, 0.22, vol * 0.26, 'sine', 0.14);
        break;
      }

      case 'start': {
        this.playTone(ctx, 440, 440, 0.12, vol * 0.28, 'sine', 0);
        this.playTone(ctx, 587.33, 587.33, 0.16, vol * 0.32, 'sine', 0.07);
        break;
      }
    }
  }
}

export const chessAudio = new ChessAudioEngine();
