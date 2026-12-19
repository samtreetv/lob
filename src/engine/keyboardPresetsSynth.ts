// Retro Digital Keyboard Preset Bank & Polyphonic WebAudio Voice Synthesizer for TALON.
// Powers both the Shift+M ambient classics and the 48 far-horizon bubble piano keys.
// Press Shift+P (or pick under Audio) to cycle through 8 classic hardware-inspired keyboard voices.

import { sharedHorizonAudioHub } from './horizonAudioHub';

export interface KeyboardPresetSpec {
  id: string;
  patchNum: string;
  name: string;
  shortLabel: string;
  family: string;
}

export const KEYBOARD_PRESETS: KeyboardPresetSpec[] = [
  { id: 'felt-piano', patchNum: '01', name: 'Felt Piano', shortLabel: '01 Piano', family: 'Acoustic' },
  { id: 'dx-epiano', patchNum: '02', name: '80s DX E-Piano', shortLabel: '02 DX Keys', family: 'FM Synth' },
  { id: 'organ-80s', patchNum: '03', name: '80s Drawbar Organ', shortLabel: '03 Organ', family: 'Organ' },
  { id: 'celestial-harp', patchNum: '04', name: 'Celestial Harp', shortLabel: '04 Harp', family: 'Plucked' },
  { id: 'analog-synth', patchNum: '05', name: 'Analog Poly Synth', shortLabel: '05 Synth', family: 'Analog' },
  { id: 'brass-pad', patchNum: '06', name: '80s Brass Pad', shortLabel: '06 Brass', family: 'Analog' },
  { id: 'glass-marimba', patchNum: '07', name: 'Glass Marimba', shortLabel: '07 Marimba', family: 'Mallet' },
  { id: 'dream-choir', patchNum: '08', name: 'Dream Choir Pad', shortLabel: '08 Choir', family: 'Vocal Pad' },
];

export interface PlayVoiceOptions {
  startTime?: number;
  durationSec?: number;
  /** Peak voice gain before destination master (0..1) */
  velocity?: number;
  /** True when driven by subtle background ambient classics (softens attack & brightness) */
  isAmbient?: boolean;
}

class KeyboardPresetsManager {
  // Default patch: 07 Glass Marimba
  private presetIndex = Math.max(0, KEYBOARD_PRESETS.findIndex((p) => p.id === 'glass-marimba'));
  private musicVolume = 0.45;
  private masterMuted = false;

  public getPresetIndex(): number {
    return this.presetIndex;
  }

  public getPreset(): KeyboardPresetSpec {
    return KEYBOARD_PRESETS[this.presetIndex] ?? KEYBOARD_PRESETS[0];
  }

  public setPreset(index: number): KeyboardPresetSpec {
    this.presetIndex = ((index % KEYBOARD_PRESETS.length) + KEYBOARD_PRESETS.length) % KEYBOARD_PRESETS.length;
    return this.getPreset();
  }

  public cyclePreset(): KeyboardPresetSpec {
    return this.setPreset(this.presetIndex + 1);
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
  }

  public isMasterMuted(): boolean {
    return this.masterMuted;
  }

  public setMasterMuted(muted: boolean): void {
    this.masterMuted = muted;
  }

  /** Plays a gentle single-note preview of the active preset when switching voices while music is paused */
  public playPresetPreview(): void {
    if (this.masterMuted || this.musicVolume <= 0.01) return;
    try {
      const ctx = sharedHorizonAudioHub.ensureContext();
      const now = ctx.currentTime;
      const master = ctx.createGain();
      const gainLevel = Math.max(0.01, Math.min(0.24, this.musicVolume * 0.24));
      master.gain.setValueAtTime(gainLevel, now);
      master.connect(ctx.destination);

      // Warm open fifth preview (C5 + G5)
      this.playVoice(ctx, master, 523.25, { startTime: now, durationSec: 1.35, velocity: 0.45, isAmbient: false });
      this.playVoice(ctx, master, 783.99, { startTime: now + 0.06, durationSec: 1.45, velocity: 0.34, isAmbient: false });
    } catch {
      // Ignore autoplay guard
    }
  }

  /**
   * Synthesizes one expressive polyphonic note using the currently active digital keyboard preset.
   * Connects cleanly to `destNode` (e.g. ambient bus filter or live piano master).
   */
  public playVoice(
    ctx: AudioContext,
    destNode: AudioNode,
    freqHz: number,
    opts?: PlayVoiceOptions,
  ): void {
    const t0 = opts?.startTime ?? ctx.currentTime;
    const dur = Math.max(0.25, opts?.durationSec ?? 2.2);
    const vel = Math.max(0.01, Math.min(1, opts?.velocity ?? 0.36));
    const ambient = Boolean(opts?.isAmbient);
    const preset = this.getPreset();

    switch (preset.id) {
      case 'dx-epiano': {
        // 80s Yamaha DX7-style FM electric piano: sine carrier + 2x/7x metallic tine FM modulator
        const carrier = ctx.createOscillator();
        const mod = ctx.createOscillator();
        const modGain = ctx.createGain();
        const env = ctx.createGain();

        carrier.type = 'sine';
        carrier.frequency.setValueAtTime(freqHz, t0);

        mod.type = 'sine';
        mod.frequency.setValueAtTime(freqHz * (freqHz < 300 ? 2.0 : 7.0), t0);

        const modDepth = freqHz * (ambient ? 1.15 : 2.1);
        modGain.gain.setValueAtTime(modDepth, t0);
        modGain.gain.exponentialRampToValueAtTime(Math.max(1, freqHz * 0.04), t0 + Math.min(0.45, dur * 0.35));

        const atk = ambient ? 0.025 : 0.008;
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(vel * 0.95, t0 + atk);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 1.05);

        mod.connect(modGain);
        modGain.connect(carrier.frequency);
        carrier.connect(env);
        env.connect(destNode);

        carrier.start(t0);
        mod.start(t0);
        carrier.stop(t0 + dur * 1.08 + 0.05);
        mod.stop(t0 + dur * 1.08 + 0.05);
        break;
      }

      case 'organ-80s': {
        // 80s Drawbar Tonewheel Organ: additive 16' (0.5x), 8' (1x), 4' (2x), 2-2/3' (3x) + gentle rotary shimmer
        const bus = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(5.6, t0);
        lfoGain.gain.setValueAtTime(4.5, t0); // subtle Leslie cents vibrato

        const sustain = Math.min(dur * 0.72, ambient ? 1.55 : 1.15);
        const atk = ambient ? 0.04 : 0.012;
        bus.gain.setValueAtTime(0.0001, t0);
        bus.gain.linearRampToValueAtTime(vel * 0.78, t0 + atk);
        bus.gain.setValueAtTime(vel * 0.68, t0 + sustain);
        bus.gain.exponentialRampToValueAtTime(0.0001, t0 + sustain + 0.45);
        bus.connect(destNode);

        const drawbars: [number, number][] = [
          [0.5, 0.28],
          [1.0, 0.55],
          [2.0, 0.32],
          [3.0, 0.14],
        ];
        lfo.connect(lfoGain);
        for (const [ratio, lvl] of drawbars) {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = ratio === 1.0 ? 'triangle' : 'sine';
          o.frequency.setValueAtTime(freqHz * ratio, t0);
          lfoGain.connect(o.detune);
          g.gain.setValueAtTime(lvl, t0);
          o.connect(g);
          g.connect(bus);
          o.start(t0);
          o.stop(t0 + sustain + 0.52);
        }
        lfo.start(t0);
        lfo.stop(t0 + sustain + 0.52);
        break;
      }

      case 'celestial-harp': {
        // Plucked Celestial Harp: crisp luminous pluck with shimmering 2nd + 3rd harmonic bloom
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(Math.min(7200, freqHz * 9.5), t0);
        filt.frequency.exponentialRampToValueAtTime(Math.max(460, freqHz * 1.9), t0 + dur * 0.88);
        filt.Q.value = 1.4;

        const env = ctx.createGain();
        const atk = ambient ? 0.016 : 0.005;
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(vel * 1.05, t0 + atk);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 1.15);

        filt.connect(env);
        env.connect(destNode);

        const o1 = ctx.createOscillator();
        o1.type = 'triangle';
        o1.frequency.setValueAtTime(freqHz, t0);
        o1.connect(filt);

        const o2 = ctx.createOscillator();
        const g2 = ctx.createGain();
        o2.type = 'sine';
        o2.frequency.setValueAtTime(freqHz * 2.0, t0);
        g2.gain.setValueAtTime(0.36, t0);
        g2.gain.exponentialRampToValueAtTime(0.01, t0 + dur * 0.45);
        o2.connect(g2);
        g2.connect(filt);

        const o3 = ctx.createOscillator();
        const g3 = ctx.createGain();
        o3.type = 'sine';
        o3.frequency.setValueAtTime(freqHz * 3.003, t0);
        g3.gain.setValueAtTime(0.18, t0);
        g3.gain.exponentialRampToValueAtTime(0.002, t0 + dur * 0.25);
        o3.connect(g3);
        g3.connect(filt);

        o1.start(t0);
        o2.start(t0);
        o3.start(t0);
        o1.stop(t0 + dur * 1.2);
        o2.stop(t0 + dur * 0.55);
        o3.stop(t0 + dur * 0.35);
        break;
      }

      case 'analog-synth': {
        // Detuned Dual-Sawtooth Juno/Prophet Analog Poly Synth with resonant filter sweep
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.Q.value = ambient ? 2.4 : 4.2;
        filt.frequency.setValueAtTime(Math.min(4800, freqHz * (ambient ? 5.2 : 7.5)), t0);
        filt.frequency.exponentialRampToValueAtTime(Math.max(240, freqHz * 1.4), t0 + dur * 0.72);

        const env = ctx.createGain();
        const atk = ambient ? 0.05 : 0.015;
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(vel * 0.62, t0 + atk);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        filt.connect(env);
        env.connect(destNode);

        for (const det of [-7.5, 7.5]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(freqHz, t0);
          o.detune.setValueAtTime(det, t0);
          o.connect(filt);
          o.start(t0);
          o.stop(t0 + dur + 0.08);
        }
        break;
      }

      case 'brass-pad': {
        // 80s Vangelis / OB-Xa Brass Pad: lush slow filter swell + chorus sawtooth pair
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.Q.value = 1.6;
        const swellPeak = Math.min(3400, freqHz * (ambient ? 4.0 : 5.6));
        filt.frequency.setValueAtTime(Math.max(180, freqHz * 0.9), t0);
        filt.frequency.exponentialRampToValueAtTime(swellPeak, t0 + Math.min(0.42, dur * 0.35));
        filt.frequency.exponentialRampToValueAtTime(Math.max(220, freqHz * 1.3), t0 + dur * 1.05);

        const env = ctx.createGain();
        const atk = Math.min(0.28, dur * 0.22);
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(vel * 0.64, t0 + atk);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 1.15);

        filt.connect(env);
        env.connect(destNode);

        for (const det of [-10, 10]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(freqHz, t0);
          o.detune.setValueAtTime(det, t0);
          o.connect(filt);
          o.start(t0);
          o.stop(t0 + dur * 1.2);
        }
        break;
      }

      case 'glass-marimba': {
        // Crystalline Glass Marimba: pure woody-glass fundamental + 4th harmonic chime ping
        const env = ctx.createGain();
        const shortDur = Math.min(dur * 0.72, ambient ? 1.5 : 1.15);
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(vel * 1.0, t0 + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + shortDur);
        env.connect(destNode);

        const o1 = ctx.createOscillator();
        o1.type = 'sine';
        o1.frequency.setValueAtTime(freqHz, t0);
        o1.connect(env);

        const o4 = ctx.createOscillator();
        const g4 = ctx.createGain();
        o4.type = 'sine';
        o4.frequency.setValueAtTime(freqHz * 4.0, t0);
        g4.gain.setValueAtTime(0.32, t0);
        g4.gain.exponentialRampToValueAtTime(0.001, t0 + Math.min(0.18, shortDur * 0.25));
        o4.connect(g4);
        g4.connect(env);

        o1.start(t0);
        o4.start(t0);
        o1.stop(t0 + shortDur + 0.05);
        o4.stop(t0 + 0.22);
        break;
      }

      case 'dream-choir': {
        // Ethereal Formant-Filtered Dream Choir Pad with gentle slow vibrato
        const formant = ctx.createBiquadFilter();
        formant.type = 'bandpass';
        formant.frequency.setValueAtTime(Math.max(420, Math.min(1450, freqHz * 2.2)), t0);
        formant.Q.value = 1.35;

        const env = ctx.createGain();
        const atk = Math.min(0.34, dur * 0.26);
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(vel * 1.12, t0 + atk);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 1.25);

        formant.connect(env);
        env.connect(destNode);

        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.setValueAtTime(4.8, t0);
        lfoG.gain.setValueAtTime(6.0, t0);
        lfo.connect(lfoG);

        for (const [wave, det] of [
          ['triangle', -6],
          ['sine', 6],
        ] as [OscillatorType, number][]) {
          const o = ctx.createOscillator();
          o.type = wave;
          o.frequency.setValueAtTime(freqHz, t0);
          o.detune.setValueAtTime(det, t0);
          lfoG.connect(o.detune);
          o.connect(formant);
          o.start(t0);
          o.stop(t0 + dur * 1.3);
        }
        lfo.start(t0);
        lfo.stop(t0 + dur * 1.3);
        break;
      }

      case 'felt-piano':
      default: {
        // Classic Warm Felt Piano: mellow triangle + shimmering octave + soft 3rd harmonic
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(Math.min(5200, freqHz * (ambient ? 5.2 : 7.0)), t0);
        filt.frequency.exponentialRampToValueAtTime(Math.max(380, freqHz * 2.0), t0 + dur * 0.85);

        const env = ctx.createGain();
        const atk = ambient ? 0.042 : 0.012;
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(vel * 0.95, t0 + atk);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        filt.connect(env);
        env.connect(destNode);

        const o1 = ctx.createOscillator();
        o1.type = 'triangle';
        o1.frequency.setValueAtTime(freqHz, t0);
        if (freqHz < 220) o1.detune.setValueAtTime(-3.0, t0);

        const o2 = ctx.createOscillator();
        const g2 = ctx.createGain();
        o2.type = 'sine';
        o2.frequency.setValueAtTime(freqHz * 2.002, t0);
        g2.gain.setValueAtTime(0.24, t0);
        g2.gain.exponentialRampToValueAtTime(0.015, t0 + dur * 0.55);

        const o3 = ctx.createOscillator();
        const g3 = ctx.createGain();
        o3.type = 'sine';
        o3.frequency.setValueAtTime(freqHz * 3.0, t0);
        g3.gain.setValueAtTime(0.075, t0);
        g3.gain.exponentialRampToValueAtTime(0.001, t0 + Math.min(0.45, dur * 0.25));

        o1.connect(filt);
        o2.connect(g2);
        g2.connect(filt);
        o3.connect(g3);
        g3.connect(filt);

        o1.start(t0);
        o2.start(t0);
        o3.start(t0);
        o1.stop(t0 + dur + 0.08);
        o2.stop(t0 + dur + 0.08);
        o3.stop(t0 + Math.min(0.55, dur * 0.35));
        break;
      }
    }
  }
}

export const sharedKeyboardPresets = new KeyboardPresetsManager();
