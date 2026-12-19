// Virginia Sylva 3D Spatial Sanctuary Add-Ons for TALON:
// 1. Luminous Virginia Glass Orbs (16 instanced thin-film iridescent glass orbs drifting in the sky)
// 2. Spatial Floor Piano Sequence (13 interactive musical cards arranged in a luminous crescent on the central floor,
//    separate from the floating aerial deck — playable by clicking any card or gliding your orb over them)
// 3. Procedural WebAudio Acoustic Piano & Glass Chime Synthesizer (zero external audio files, respects mute/volume)

import * as THREE from 'three';
import { sharedHorizonAudioHub } from './horizonAudioHub';
import { sharedKeyboardPresets } from './keyboardPresetsSynth';

export interface SpatialInputState {
  /** Mobile D-pad horizontal flight (-1..1) */
  moveX: number;
  /** Mobile D-pad forward/back flight (-1..1) */
  moveZ: number;
  /** Mobile altitude lift/descend (-1..1) */
  moveY: number;
  /** Mobile analog joystick yaw velocity (-1..1) */
  lookX: number;
  /** Mobile analog joystick pitch velocity (-1..1) */
  lookY: number;
}

export function createSpatialInputState(): SpatialInputState {
  return { moveX: 0, moveZ: 0, moveY: 0, lookX: 0, lookY: 0 };
}

// ── Procedural WebAudio Synthesizer (Floor Piano Musical Cards & Virginia Glass Orbs) ──
export interface MusicalCardNoteSpec {
  index: number;
  name: string;
  shortLabel: string;
  freq: number;
  isSharp: boolean;
  /** Diatonic slot index (0..7 for naturals, half-step positions 0.5, 1.5, 3.5, 4.5, 5.5 for sharps) */
  slotPos: number;
  /** Staff vertical step relative to middle C4 (0 = C4 ledger line, 1 = D4, 2 = E4 bottom line, ... 7 = C5) */
  staffStep: number;
  roman: string;
  accentHex: string;
}

export const FLOOR_MUSICAL_CARDS: MusicalCardNoteSpec[] = [
  { index: 0, name: 'C4', shortLabel: 'C', freq: 261.63, isSharp: false, slotPos: 0, staffStep: 0, roman: 'I', accentHex: '#35b7d4' },
  { index: 1, name: 'C♯4', shortLabel: 'C♯', freq: 277.18, isSharp: true, slotPos: 0.5, staffStep: 0, roman: 'I♯', accentHex: '#7de4f5' },
  { index: 2, name: 'D4', shortLabel: 'D', freq: 293.66, isSharp: false, slotPos: 1, staffStep: 1, roman: 'II', accentHex: '#56c7c9' },
  { index: 3, name: 'D♯4', shortLabel: 'D♯', freq: 311.13, isSharp: true, slotPos: 1.5, staffStep: 1, roman: 'II♯', accentHex: '#b4a5ff' },
  { index: 4, name: 'E4', shortLabel: 'E', freq: 329.63, isSharp: false, slotPos: 2, staffStep: 2, roman: 'III', accentHex: '#7ad4b8' },
  { index: 5, name: 'F4', shortLabel: 'F', freq: 349.23, isSharp: false, slotPos: 3, staffStep: 3, roman: 'IV', accentHex: '#8bc4f6' },
  { index: 6, name: 'F♯4', shortLabel: 'F♯', freq: 369.99, isSharp: true, slotPos: 3.5, staffStep: 3, roman: 'IV♯', accentHex: '#f5b8db' },
  { index: 7, name: 'G4', shortLabel: 'G', freq: 392.0, isSharp: false, slotPos: 4, staffStep: 4, roman: 'V', accentHex: '#b09ef7' },
  { index: 8, name: 'G♯4', shortLabel: 'G♯', freq: 415.3, isSharp: true, slotPos: 4.5, staffStep: 4, roman: 'V♯', accentHex: '#96e8d4' },
  { index: 9, name: 'A4', shortLabel: 'A', freq: 440.0, isSharp: false, slotPos: 5, staffStep: 5, roman: 'VI', accentHex: '#f2a8d1' },
  { index: 10, name: 'A♯4', shortLabel: 'A♯', freq: 466.16, isSharp: true, slotPos: 5.5, staffStep: 5, roman: 'VI♯', accentHex: '#ffe099' },
  { index: 11, name: 'B4', shortLabel: 'B', freq: 493.88, isSharp: false, slotPos: 6, staffStep: 6, roman: 'VII', accentHex: '#f2d38a' },
  { index: 12, name: 'C5', shortLabel: 'C⁵', freq: 523.25, isSharp: false, slotPos: 7, staffStep: 7, roman: 'VIII', accentHex: '#48cde0' },
];

const PIANO_CHORDS_HZ: number[][] = [
  [261.63, 329.63, 392.0, 493.88, 587.33],
  [220.0, 261.63, 329.63, 392.0, 493.88],
  [174.61, 220.0, 261.63, 329.63, 392.0],
  [196.0, 246.94, 293.66, 392.0, 440.0],
];

const GLASS_ORB_NOTES_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

let pianoChordIndex = 0;

/** Plays a single note on the 48 far-horizon bubble piano keys using the active Shift+P keyboard preset */
export function playMusicalCardNote(noteIndex: number, volume: number, muted: boolean): void {
  const effectiveVol = Math.max(0, Math.min(1, volume));
  if (muted || effectiveVol <= 0.01) return;
  try {
    const ctx = sharedHorizonAudioHub.ensureContext();
    const now = ctx.currentTime;
    const clampedIdx = ((noteIndex % 48) + 48) % 48;
    // Exact equal-temperament chromatic frequency from C3 (130.81Hz) to B6 (1975.53Hz)
    const freq = 130.8128 * Math.pow(2, clampedIdx / 12);

    const master = ctx.createGain();
    const safeVol = Math.max(0.0001, Math.min(0.45, effectiveVol * 0.36));
    master.gain.setValueAtTime(safeVol, now);
    master.connect(ctx.destination);

    sharedKeyboardPresets.playVoice(ctx, master, freq, {
      startTime: now,
      durationSec: 2.3,
      velocity: 0.92,
      isAmbient: false,
    });
  } catch {
    // AudioContext blocked until user gesture
  }
}

export function playPianoShrineChord(volume: number, muted: boolean): void {
  if (muted || volume <= 0.01) return;
  try {
    const ctx = sharedHorizonAudioHub.ensureContext();
    const now = ctx.currentTime;
    const chord = PIANO_CHORDS_HZ[pianoChordIndex % PIANO_CHORDS_HZ.length];
    pianoChordIndex += 1;

    const master = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2100, now);
    filter.frequency.exponentialRampToValueAtTime(680, now + 2.4);

    const safeVol = Math.max(0, Math.min(0.42, volume * 0.28));
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(safeVol, now + 0.03);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);

    filter.connect(master);
    master.connect(ctx.destination);

    chord.forEach((freq, idx) => {
      const start = now + idx * 0.042;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const noteGain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * 2, start);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.16, start);

      noteGain.gain.setValueAtTime(0.0001, start);
      noteGain.gain.linearRampToValueAtTime(0.24 / Math.sqrt(chord.length), start + 0.018);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, start + 2.5);

      osc.connect(noteGain);
      sub.connect(subGain);
      subGain.connect(noteGain);
      noteGain.connect(filter);

      osc.start(start);
      sub.start(start);
      osc.stop(start + 2.65);
      sub.stop(start + 2.65);
    });
  } catch {
    // AudioContext blocked until user gesture
  }
}

export function playGlassOrbChime(orbIndex: number, volume: number, muted: boolean): void {
  if (muted || volume <= 0.01) return;
  try {
    const ctx = sharedHorizonAudioHub.ensureContext();
    const now = ctx.currentTime;
    const freq = GLASS_ORB_NOTES_HZ[Math.abs(orbIndex) % GLASS_ORB_NOTES_HZ.length];

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();
    const g2 = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.004, now);

    const safeVol = Math.max(0, Math.min(0.32, volume * 0.22));
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(safeVol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

    g2.gain.setValueAtTime(0.26, now);
    osc2.connect(g2);
    g2.connect(g);
    osc1.connect(g);
    g.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.9);
    osc2.stop(now + 1.9);
  } catch {
    // Ignore autoplay guard
  }
}

// ── 1. Luminous Virginia Glass Orbs (Instanced Thin-Film Iridescent Glass) ──
const GLASS_ORB_COUNT = 16;

const VIRGINIA_GLASS_ORB_VS = `
attribute float aOrbPhase;
attribute float aOrbPulse;
varying vec3 vNormalWorld;
varying vec3 vViewDir;
varying float vPhase;
varying float vPulse;

void main() {
  vPhase = aOrbPhase;
  vPulse = aOrbPulse;
  vec3 pos = position * (1.0 + aOrbPulse * 0.26);
  #ifdef USE_INSTANCING
    vec4 worldPos = modelMatrix * instanceMatrix * vec4(pos, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  #else
    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
  #endif
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const VIRGINIA_GLASS_ORB_FS = `
precision highp float;
uniform float uTime;
uniform vec3 uSkyTint;
varying vec3 vNormalWorld;
varying vec3 vViewDir;
varying float vPhase;
varying float vPulse;

vec3 thinFilmSpectrum(float t) {
  vec3 c = 0.54 + 0.46 * cos(6.28318 * (vec3(1.0, 1.0, 1.0) * t + vec3(0.02, 0.31, 0.64)));
  return c;
}

void main() {
  vec3 n = normalize(vNormalWorld);
  vec3 v = normalize(vViewDir);
  float ndotv = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.35);

  // Thin-film soap-bubble iridescence shifting softly across angle & orbital phase
  float filmT = fresnel * 1.45 + vPhase * 1.3 + uTime * 0.065;
  vec3 irid = thinFilmSpectrum(filmT);

  // Dual optical studio specular highlights
  vec3 l1 = normalize(vec3(-0.42, 0.82, 0.45));
  vec3 l2 = normalize(vec3(0.65, 0.35, -0.62));
  vec3 h1 = normalize(l1 + v);
  vec3 h2 = normalize(l2 + v);
  float spec1 = pow(max(dot(n, h1), 0.0), 48.0);
  float spec2 = pow(max(dot(n, h2), 0.0), 22.0) * 0.45;

  vec3 glassCore = mix(uSkyTint, vec3(0.95, 0.98, 1.0), 0.42);
  vec3 col = mix(glassCore, irid, 0.58 + fresnel * 0.35);
  col += vec3(1.0, 0.98, 0.94) * (spec1 * 1.15 + spec2);
  col += vec3(0.86, 0.97, 1.0) * vPulse * 0.72;

  float alpha = clamp(0.18 + fresnel * 0.68 + spec1 * 0.75 + vPulse * 0.25, 0.14, 0.96);
  gl_FragColor = vec4(col, alpha);
}
`;

export interface VirginiaGlassOrbsHandle {
  mesh: THREE.InstancedMesh;
  triggerOrbPulse: (instanceId: number) => void;
  update: (elapsed: number, dt: number, visible: boolean, skyTintHex: string) => void;
  dispose: () => void;
}

export function createVirginiaGlassOrbs(): VirginiaGlassOrbsHandle {
  const geo = new THREE.SphereGeometry(1.12, 24, 18);
  const phaseArr = new Float32Array(GLASS_ORB_COUNT);
  const pulseArr = new Float32Array(GLASS_ORB_COUNT);
  const orbits: { radius: number; yBase: number; speed: number; angle0: number; scale: number; bobAmp: number }[] = [];

  for (let i = 0; i < GLASS_ORB_COUNT; i++) {
    phaseArr[i] = (i * 0.6180339) % 1;
    pulseArr[i] = 0;
    const ringBand = i % 2;
    orbits.push({
      radius: ringBand === 0 ? 19 + (i % 5) * 2.4 : 33 + (i % 4) * 2.8,
      yBase: ringBand === 0 ? 13.5 + (i % 4) * 2.8 : 9.0 + (i % 5) * 3.2,
      speed: (ringBand === 0 ? 0.055 : -0.038) * (0.82 + (i % 3) * 0.16),
      angle0: (i / GLASS_ORB_COUNT) * Math.PI * 2,
      scale: 0.78 + ((i * 7) % 5) * 0.16,
      bobAmp: 0.65 + (i % 3) * 0.35,
    });
  }

  const pulseAttr = new THREE.InstancedBufferAttribute(pulseArr, 1);
  geo.setAttribute('aOrbPhase', new THREE.InstancedBufferAttribute(phaseArr, 1));
  geo.setAttribute('aOrbPulse', pulseAttr);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSkyTint: { value: new THREE.Color('#def5f0') },
    },
    vertexShader: VIRGINIA_GLASS_ORB_VS,
    fragmentShader: VIRGINIA_GLASS_ORB_FS,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, GLASS_ORB_COUNT);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  const _dummy = new THREE.Object3D();

  return {
    mesh,
    triggerOrbPulse(instanceId: number) {
      if (instanceId >= 0 && instanceId < GLASS_ORB_COUNT) {
        pulseArr[instanceId] = 1.0;
        pulseAttr.needsUpdate = true;
      }
    },
    update(elapsed: number, dt: number, visible: boolean, skyTintHex: string) {
      mesh.visible = visible;
      if (!visible) return;

      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uSkyTint.value.set(skyTintHex);

      let pulseDirty = false;
      for (let i = 0; i < GLASS_ORB_COUNT; i++) {
        const o = orbits[i];
        const ang = o.angle0 + elapsed * o.speed;
        const x = Math.sin(ang) * o.radius;
        const z = -Math.cos(ang) * o.radius;
        const y = o.yBase + Math.sin(elapsed * 0.85 + o.angle0 * 2.0) * o.bobAmp;

        if (pulseArr[i] > 0.002) {
          pulseArr[i] = Math.max(0, pulseArr[i] - dt * 1.45);
          pulseDirty = true;
        }

        _dummy.position.set(x, y, z);
        _dummy.rotation.set(0, ang, 0);
        _dummy.scale.setScalar(o.scale);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (pulseDirty) {
        pulseAttr.needsUpdate = true;
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

// ── 2. Spatial Floor Piano Sequence (13 Musical Cards laid across the Central Floor) ──

function makeHarmonicRippleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.strokeStyle = '#7ce8f5';
    ctx.lineWidth = 6;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(128, 128, 102, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fff9ee';
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(128, 128, 76, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const FAR_PIANO_BUBBLE_VS = `
varying vec3 vNormalView;
varying vec3 vViewDirView;
varying vec3 vLocalPos;
uniform float uPulse;

void main() {
  vLocalPos = position;
  vec3 pos = position * (1.0 + uPulse * 0.18);
  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  // Inverse-transpose normalMatrix preserves exact smooth Fresnel edges on non-uniformly scaled bubble keys
  vNormalView = normalize(normalMatrix * normal);
  vViewDirView = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const FAR_PIANO_BUBBLE_FS = `
precision highp float;
uniform float uTime;
uniform float uPhase;
uniform float uIsSharp;
uniform float uPulse;
uniform float uScaleHue; // pitch class / 12 -> fixed hue around the harmonic ring
varying vec3 vNormalView;
varying vec3 vViewDirView;
varying vec3 vLocalPos;

// Soap-bubble thin-film iridescent spectrum matching VIRGINIA_GLASS_ORB_FS
vec3 bubbleIridescence(float t) {
  return 0.56 + 0.44 * cos(6.28318 * (vec3(t) + vec3(0.02, 0.31, 0.64)));
}

// Blurry subtle-vibrancy pastel color wheel for soft translucent glass core
vec3 subtleWheel(float t) {
  return vec3(0.78, 0.82, 0.86) + vec3(0.18, 0.17, 0.19) * cos(6.28318 * (vec3(t) + vec3(0.04, 0.35, 0.68)));
}

void main() {
  vec3 n = normalize(vNormalView);
  vec3 v = normalize(vViewDirView);
  float ndotv = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.05);
  float edgeBand = pow(1.0 - ndotv, 3.2);

  // Blurry subtle color-wheel drift across the soap-film bubble surface
  float gradSpan = vLocalPos.z * 0.14 + vLocalPos.x * 0.09;
  float wheelT = uTime * 0.032 + uPhase + gradSpan;
  vec3 softCore = subtleWheel(wheelT);
  vec3 iridRim = bubbleIridescence(fresnel * 1.55 + uPhase * 1.35 + uTime * 0.055);

  // Clear gossamer glass interior transitioning into vivid iridescent soap-bubble edges
  vec3 glassTint = mix(softCore, vec3(0.68, 0.82, 0.96), uIsSharp * 0.35);
  // Subtle harmonic hue: each pitch class owns a fixed hue (C..B wraps the colour wheel seamlessly)
  vec3 scaleHue = 0.5 + 0.5 * cos(6.28318 * (vec3(uScaleHue) + vec3(0.0, 0.33, 0.67)));
  glassTint = mix(glassTint, scaleHue, 0.18);
  vec3 col = mix(glassTint, iridRim, 0.42 + fresnel * 0.56);
  col = mix(col, col * (0.82 + 0.36 * scaleHue), 0.25);
  col += iridRim * edgeBand * 0.38;

  // Crisp dual optical glass bubble specular highlights
  vec3 l1 = normalize(vec3(-0.38, 0.78, 0.52));
  vec3 l2 = normalize(vec3(0.62, 0.32, 0.68));
  float spec1 = pow(max(dot(n, normalize(l1 + v)), 0.0), 52.0);
  float spec2 = pow(max(dot(n, normalize(l2 + v)), 0.0), 22.0) * 0.45;

  col += vec3(1.0, 0.99, 0.96) * (spec1 * 1.25 + spec2);
  col += vec3(0.86, 0.97, 1.0) * uPulse * 0.82;

  // Truly transparent center like the floating bubbles, with luminous iridescent edges
  float centerAlpha = mix(0.045, 0.11, uIsSharp);
  float alpha = clamp(centerAlpha + fresnel * 0.74 + spec1 * 0.82 + uPulse * 0.32, 0.04, 0.94);
  gl_FragColor = vec4(col, alpha);
}
`;

export interface VirginiaPianoShrineHandle {
  group: THREE.Group;
  /** All 48 interactive far-horizon bubble piano key meshes (userData.musicalCardIndex = 0..47) */
  cardMeshes: THREE.Mesh[];
  worldPosition: THREE.Vector3;
  getCardLabel: (cardIndex: number) => string;
  triggerCardNote: (cardIndex: number) => void;
  /** Checks if an orb gliding past the horizon is over a bubble piano key (returns card index or null) */
  checkOrbOverCard: (x: number, y: number, z: number, nowMs: number) => number | null;
  /** Backward-compatible whole-shrine visual pulse */
  triggerChimeVisual: () => void;
  update: (elapsed: number, dt: number, visible: boolean) => void;
  dispose: () => void;
}

const OCTAVE_COUNT = 4; // 4 full chromatic octaves (C3..B6) = 48 bubble keys around the far horizon
const NATURALS_PER_OCTAVE = 7;
const TOTAL_NATURALS = OCTAVE_COUNT * NATURALS_PER_OCTAVE; // 28 natural bubble keys

export function createVirginiaPianoShrine(): VirginiaPianoShrineHandle {
  const group = new THREE.Group();
  group.position.set(0, 0, 0);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Smooth glossy pillowed sphere geometry sculpted into elongated translucent bubble piano keys (zero text!)
  const bubbleKeyGeo = trackGeo(new THREE.SphereGeometry(1, 22, 16));

  interface PerimeterCardRuntime {
    cardIndex: number;
    noteLabel: string;
    isSharp: boolean;
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    basePos: THREE.Vector3;
    baseRotY: number;
    pulse: number;
    lastOrbTriggerMs: number;
  }

  const cards: PerimeterCardRuntime[] = [];
  const cardMeshes: THREE.Mesh[] = [];

  // Far-Horizon 360° Bubble Piano Ring (way past the r=128 floor & r=148 horizon murals)
  const naturalRadius = 186;
  const sharpRadius = 202;

  for (let oct = 0; oct < OCTAVE_COUNT; oct++) {
    const octaveNumber = 3 + oct; // C3..B6
    for (let pc = 0; pc < 12; pc++) {
      const baseSpec = FLOOR_MUSICAL_CARDS[pc];
      const cardIndex = oct * 12 + pc;
      const globalSlot = oct * NATURALS_PER_OCTAVE + baseSpec.slotPos;
      const angle = (globalSlot / TOTAL_NATURALS) * Math.PI * 2;
      const radius = baseSpec.isSharp ? sharpRadius : naturalRadius;
      const x = Math.sin(angle) * radius;
      const z = -Math.cos(angle) * radius;
      const baseY = baseSpec.isSharp ? 5.4 : 2.6;

      const bubbleMat = trackMat(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: {
            uTime: { value: 0 },
            uPhase: { value: cardIndex / 48 },
            uIsSharp: { value: baseSpec.isSharp ? 1.0 : 0.0 },
            uPulse: { value: 0 },
            uScaleHue: { value: pc / 12 },
          },
          vertexShader: FAR_PIANO_BUBBLE_VS,
          fragmentShader: FAR_PIANO_BUBBLE_FS,
        }),
      );

      const mesh = new THREE.Mesh(bubbleKeyGeo, bubbleMat);
      mesh.position.set(x, baseY, z);
      // Elongated soft bubble-key silhouettes matching the floating iridescent glass orbs
      if (baseSpec.isSharp) {
        mesh.scale.set(10.6, 3.8, 14.2);
      } else {
        mesh.scale.set(16.0, 3.0, 21.5);
      }
      mesh.rotation.set(0.22, -angle, 0);
      mesh.renderOrder = 1;
      mesh.userData.musicalCardIndex = cardIndex;
      group.add(mesh);

      const noteLabel = `${baseSpec.shortLabel}${octaveNumber}`;
      cards.push({
        cardIndex,
        noteLabel,
        isSharp: baseSpec.isSharp,
        mesh,
        mat: bubbleMat,
        basePos: new THREE.Vector3(x, baseY, z),
        baseRotY: -angle,
        pulse: 0,
        lastOrbTriggerMs: 0,
      });
      cardMeshes.push(mesh);
    }
  }

  // Soft resonance ripple ring that leaps to whichever far-horizon bubble key was just struck
  const rippleTex = makeHarmonicRippleTexture();
  textures.push(rippleTex);
  const rippleMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: rippleTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    }),
  );
  const rippleMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(42, 42)), rippleMat);
  rippleMesh.rotation.x = -Math.PI / 2;
  rippleMesh.position.set(0, 1.2, -naturalRadius);
  group.add(rippleMesh);

  let ripplePulse = 0;

  const triggerCardNote = (cardIndex: number) => {
    const card = cards[cardIndex];
    if (!card) return;
    card.pulse = 1.0;
    ripplePulse = 1.0;
    rippleMesh.position.set(card.basePos.x, 1.4, card.basePos.z);
  };

  return {
    group,
    cardMeshes,
    worldPosition: new THREE.Vector3(0, 2.6, -naturalRadius),
    getCardLabel(cardIndex: number) {
      const card = cards[cardIndex];
      return card ? `${card.noteLabel} · Far-Horizon Piano` : 'Far-Horizon Piano';
    },
    triggerCardNote,
    checkOrbOverCard(x: number, y: number, z: number, nowMs: number) {
      // Fast radial cull: only test when orb ventures way out past the horizon line
      if (y > 26.0) return null;
      const r = Math.hypot(x, z);
      if (r < 162.0) return null;
      for (const card of cards) {
        const dist = Math.hypot(x - card.basePos.x, z - card.basePos.z);
        const hitR = card.isSharp ? 15.5 : 21.0;
        if (dist < hitR && nowMs - card.lastOrbTriggerMs > 540) {
          card.lastOrbTriggerMs = nowMs;
          return card.cardIndex;
        }
      }
      return null;
    },
    triggerChimeVisual() {
      triggerCardNote(12);
    },
    update(elapsed: number, dt: number, visible: boolean) {
      group.visible = visible;
      if (!visible) return;

      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        if (card.pulse > 0.002) {
          card.pulse = Math.max(0, card.pulse - dt * 1.3);
        } else {
          card.pulse = 0;
        }

        const breath = Math.sin(elapsed * 0.85 + i * 0.28) * 0.55;
        const lift = card.pulse * 8.0;
        card.mesh.position.y = card.basePos.y + breath + lift;
        card.mesh.rotation.x = 0.22 - card.pulse * 0.18;
        card.mesh.rotation.y = card.baseRotY;
        card.mat.uniforms.uTime.value = elapsed;
        card.mat.uniforms.uPulse.value = card.pulse;
      }

      if (ripplePulse > 0.002) {
        ripplePulse = Math.max(0, ripplePulse - dt * 1.1);
        const prog = 1 - ripplePulse;
        rippleMesh.scale.setScalar(1.0 + prog * 2.6);
        rippleMat.opacity = ripplePulse * 0.9;
      } else {
        rippleMat.opacity = 0;
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
