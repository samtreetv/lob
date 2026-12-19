// Subtle, background-level procedural WebAudio ambient classics engine for TALON.
// Triggered via Shift+M (cycles through 5 public-domain / ethereal ambient pieces, then Off).
// Engineered strictly as low-volume, warmly low-passed ambient room texture so voice calls always stay crystal clear.

import { sharedHorizonAudioHub } from './horizonAudioHub';
import { sharedKeyboardPresets } from './keyboardPresetsSynth';

export interface AmbientTrackMeta {
  id: string;
  title: string;
  composer: string;
  /** Step duration in seconds (slow ambient tempo) */
  stepSec: number;
  /** Lowpass cutoff Hz to keep timbre dreamy and strictly background-level */
  cutoffHz: number;
  /** Primary oscillator flavor */
  wave: OscillatorType;
  /** Optional subtle crystalline overtone shimmer ratio (0 = none) */
  shimmerRatio: number;
  /** Sequence of steps: each step is an array of MIDI note numbers (empty = gentle rest) */
  steps: number[][];
}

// MIDI note helper (A4 = 69 = 440Hz)
function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export const AMBIENT_CLASSIC_TRACKS: AmbientTrackMeta[] = [
  {
    id: 'moonlight',
    title: 'Moonlight Sonata',
    composer: 'Beethoven · Adagio Ambient',
    stepSec: 0.62,
    cutoffHz: 960,
    wave: 'triangle',
    shimmerRatio: 0.12,
    // Iconic C# minor slow broken triplets (G#3-C#4-E4, moving through B, A, F#m, G#7)
    steps: [
      [49, 56], [61], [64], [56], [61], [64],
      [49, 56], [61], [64], [56], [61], [64],
      [47, 56], [61], [64], [56], [61], [64],
      [45, 57], [61], [64], [42, 57], [62], [66],
      [44, 56], [60], [66], [44, 56], [61], [64],
      [44, 56], [61], [63], [44, 54], [60], [63],
      [49, 52], [56], [61], [56, 68], [61], [64],
      [49, 56], [61], [64, 68], [56], [61], [64],
    ],
  },
  {
    id: 'fur-elise',
    title: 'Für Elise',
    composer: 'Beethoven · Soft Music Box',
    stepSec: 0.48,
    cutoffHz: 1120,
    wave: 'sine',
    shimmerRatio: 0.22,
    // Gentle dreamy music-box opening phrase stretched into ambient stillness
    steps: [
      [76], [75], [76], [75], [76], [71], [74], [72],
      [45, 52, 69], [], [60], [64], [69], [40, 52, 71], [], [64],
      [68], [71], [45, 52, 72], [], [64], [76], [75], [76],
      [75], [76], [71], [74], [72], [45, 52, 69], [], [60],
      [64], [69], [40, 52, 71], [], [64], [72], [71], [45, 52, 69],
      [], [], [71], [72], [74], [48, 55, 76], [], [67],
      [77], [76], [43, 55, 74], [], [65], [76], [74], [45, 52, 72],
      [], [64], [74], [72], [40, 52, 71], [], [], [],
    ],
  },
  {
    id: 'shenandoah',
    title: 'Shenandoah',
    composer: 'Traditional River Air',
    stepSec: 0.78,
    cutoffHz: 920,
    wave: 'sine',
    shimmerRatio: 0.16,
    // Floating pastoral D major river ballad ("Oh Shenandoah, I long to hear you...")
    steps: [
      [50, 57], [62], [50, 62], [62], [64], [66], [67], [47, 54, 69],
      [66], [], [50, 57, 74], [73], [45, 52, 71], [], [69], [67],
      [50, 57, 66], [], [64], [62], [47, 54, 66], [], [69], [71],
      [45, 52, 69], [], [66], [64], [50, 57, 62], [], [], [],
      [55, 62, 71], [], [71], [71], [50, 57, 69], [], [66], [62],
      [47, 54, 66], [], [64], [62], [45, 52, 64], [], [66], [69],
      [50, 57, 66], [], [64], [62], [45, 52, 57], [], [62], [],
      [50, 57, 62], [], [], [],
    ],
  },
  {
    id: 'buy-the-chickens',
    title: "Who's Gonna Buy the Chickens",
    composer: 'Traditional Folk · Ambient Porch Harp',
    stepSec: 0.52,
    cutoffHz: 1040,
    wave: 'triangle',
    shimmerRatio: 0.18,
    // Gentle pentatonic G-major folk lilt slowed to a warm, unhurried floating lullaby
    steps: [
      [43, 50, 67], [69], [71], [67], [50, 57, 74], [71], [69], [],
      [48, 55, 72], [71], [69], [67], [43, 50, 64], [67], [62], [],
      [43, 50, 67], [69], [71], [74], [48, 55, 76], [74], [71], [],
      [50, 57, 69], [67], [64], [66], [43, 50, 67], [], [], [],
      [48, 55, 72], [74], [76], [72], [43, 50, 71], [69], [67], [],
      [50, 57, 69], [71], [69], [66], [43, 50, 67], [62], [55], [],
    ],
  },
  {
    id: 'chrome-gymnopedie',
    title: 'Gymnopédie · Chrome Glass',
    composer: 'Satie × Crystalline Air',
    stepSec: 0.86,
    cutoffHz: 1240,
    wave: 'sine',
    shimmerRatio: 0.3,
    // Satie's timeless slow Gmaj7 -> Dmaj7 sway with airy pentatonic glass-marimba chime accents
    steps: [
      [43, 55], [59, 62, 66], [71],
      [38, 50], [57, 61, 66], [73],
      [43, 55], [59, 62, 66], [78, 81],
      [38, 50], [57, 61, 66], [76],
      [43, 55], [59, 62, 66], [74],
      [38, 50], [57, 61, 66], [73],
      [43, 55], [59, 62, 66], [71, 78],
      [38, 50], [57, 61, 66], [69],
      [42, 54], [57, 61, 66], [73],
      [47, 54], [59, 62, 66], [74],
      [40, 52], [55, 59, 64], [76],
      [45, 52], [57, 61, 64], [73],
    ],
  },
];

export interface AmbientClassicSnapshot {
  playing: boolean;
  trackIndex: number; // -1 when off
  track: AmbientTrackMeta | null;
}

class AmbientClassicsEngine {
  private trackIndex = -1;
  private stepIdx = 0;
  private timerId: number | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private volume = 0.45;
  private muted = false;

  private ensureGraph(): AudioContext | null {
    try {
      const ctx = sharedHorizonAudioHub.ensureContext();
      if (!this.masterGain || this.masterGain.context !== ctx) {
        const master = ctx.createGain();
        master.gain.value = 0.0001;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1000;
        filter.Q.value = 0.7;

        // Warm ambient stereo-feel echo tail
        const delay = ctx.createDelay(1.5);
        delay.delayTime.value = 0.42;
        const fb = ctx.createGain();
        fb.gain.value = 0.34;
        const wet = ctx.createGain();
        wet.gain.value = 0.36;

        filter.connect(master);
        filter.connect(delay);
        delay.connect(fb);
        fb.connect(delay);
        delay.connect(wet);
        wet.connect(master);
        master.connect(ctx.destination);

        this.masterGain = master;
        this.filterNode = filter;
        this.delayNode = delay;
        this.delayFeedback = fb;
      }
      this.applyTargetGain();
      return ctx;
    } catch {
      return null;
    }
  }

  private applyTargetGain(): void {
    if (!this.masterGain) return;
    const ctx = this.masterGain.context;
    const now = ctx.currentTime;
    // Responsive music volume (0% = silent, default 45% = subtle background ambiance, 100% = full warm presence without clipping calls)
    const target =
      this.trackIndex >= 0 && !this.muted && this.volume > 0.005
        ? Math.max(0.0001, Math.min(0.16, Math.pow(this.volume, 1.35) * 0.16))
        : 0.0001;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.16);
  }

  private triggerStep(): void {
    if (this.trackIndex < 0) return;
    const track = AMBIENT_CLASSIC_TRACKS[this.trackIndex];
    if (!track) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.filterNode) return;

    const notes = track.steps[this.stepIdx % track.steps.length];
    this.stepIdx = (this.stepIdx + 1) % track.steps.length;
    if (!notes || notes.length === 0) return;

    const now = ctx.currentTime;
    // Keep cutoff generous enough that 80s DX tines, organs, harps & synths retain character while remaining silky
    this.filterNode.frequency.setTargetAtTime(Math.max(track.cutoffHz, 2800), now, 0.2);

    const perVoiceScale = 1 / Math.max(1, Math.sqrt(notes.length));
    const decay = Math.min(3.4, track.stepSec * 3.6);

    for (let i = 0; i < notes.length; i++) {
      const midi = notes[i];
      const hz = midiToHz(midi);
      // Slight gentle harp/piano roll stagger so chords breathe organically
      const t0 = now + i * 0.028;

      sharedKeyboardPresets.playVoice(ctx, this.filterNode, hz, {
        startTime: t0,
        durationSec: decay,
        velocity: 0.42 * perVoiceScale,
        isAmbient: true,
      });
    }
  }

  private scheduleLoop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.trackIndex < 0) return;
    const track = AMBIENT_CLASSIC_TRACKS[this.trackIndex];
    if (!track) return;

    this.stepIdx = 0;
    this.triggerStep();
    this.timerId = window.setInterval(() => {
      this.triggerStep();
    }, Math.round(track.stepSec * 1000));
  }

  /** Cycles Off -> Track 1 -> Track 2 -> ... -> Track 5 -> Off */
  public cycle(): AmbientClassicSnapshot {
    if (this.trackIndex < AMBIENT_CLASSIC_TRACKS.length - 1) {
      this.trackIndex += 1;
      this.ensureGraph();
      this.applyTargetGain();
      this.scheduleLoop();
    } else {
      this.stop();
    }
    return this.getSnapshot();
  }

  public stop(): AmbientClassicSnapshot {
    this.trackIndex = -1;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.applyTargetGain();
    return this.getSnapshot();
  }

  public setVolume(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    this.applyTargetGain();
  }

  public getSnapshot(): AmbientClassicSnapshot {
    return {
      playing: this.trackIndex >= 0,
      trackIndex: this.trackIndex,
      track: this.trackIndex >= 0 ? AMBIENT_CLASSIC_TRACKS[this.trackIndex] : null,
    };
  }
}

export const sharedAmbientClassics = new AmbientClassicsEngine();
