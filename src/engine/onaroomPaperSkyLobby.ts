// ONAROOM Paper Sky 3D Card Lobby shader engine, deterministic 54-card formation poses,
// and dynamic 8x8 Trading Card Texture Atlas (54 editable card fronts + 3 colorful payload backs:
// slot 54 = Cobalt Embed Link, slot 55 = Vermilion File Capsule, slot 56 = Emerald Live Canvas).

import {
  CARD_BACK_THEMES,
  CardPayloadType,
  TradingCardSlide,
  paintCanvasItemsToContext,
} from './tradingCardDeck';

export type OnaroomStyleId =
  | 'pixel'
  | 'stipple'
  | 'blueprint'
  | 'gameboy'
  | 'mac1bit'
  | 'risograph';

export type OnaroomDeckFormation = 'ring' | 'fan' | 'carousel' | 'cascade';

export type OnaroomMoodId =
  | 'paper-noon'
  | 'apricot-mist'
  | 'dawn-rose'
  | 'blueprint-night'
  | 'moss-lcd'
  | 'coral-riso';

export interface OnaroomStyleColorScheme {
  id: string;
  label: string;
  dark: boolean;
  /** Floor mode paired with this world preset: 5 = Digital Sand, 0 = Open Sky */
  floorMode: 0 | 5;
  /** Sky dome colors: [zenith, mid, horizon, paperBase] */
  skyColors: [string, string, string, string];
  /** 4 shader palette tones [toneA, toneB, toneC, toneD] used by each style's GLSL filter */
  tones: [string, string, string, string];
  /** Digital Sand mineral earth/water colors: [arubaWaterTrough, woodlandGreenCrest, opalSparkle] */
  sandColors: [string, string, string];
  /** Preview triad for compact wordless visual swatch [skyTop, skyMid, sandOrHorizon] */
  swatch: [string, string, string];
}

export interface OnaroomStyleSpec {
  id: OnaroomStyleId;
  index: number;
  label: string;
  shortLabel: string;
  pixelScale: number;
  fillSavingsPct: number;
  dark: boolean;
  defaultMood: OnaroomMoodId;
  swatch: [string, string, string];
  note: string;
  schemes: OnaroomStyleColorScheme[];
}

export interface OnaroomMoodSpec {
  id: OnaroomMoodId;
  index: number;
  label: string;
  /** [zenith, mid, horizon, paperBase] */
  colors: [string, string, string, string];
}

export const MAX_HORIZON_SLOTS = 6;

export interface HorizonPlacement {
  slotIndex: number; // 0..5 fixed cardinal world slots anchored in space
  cardId: string;
  azimuth: number; // fixed world angle around 360° sky dome in radians
  elevation: number; // vertical horizon height offset
  opacity: number; // 0.3..1.0
  dockedAt?: number;
}

export interface HorizonEditorLock {
  peerId: string;
  name: string;
  colorHex: string;
  cardId: string;
  updatedAt: number;
}

export type OnaroomFloorId = 'none' | 'sand';

export interface OnaroomFloorSpec {
  id: OnaroomFloorId;
  index: number;
  label: string;
  shortLabel: string;
  swatch: [string, string];
}

export interface OnaroomLobbyState {
  active: boolean;
  styleIndex: number; // 0..5 shader rendering mode
  colorSchemeIndex: number; // 0..8 unified world presets (0..3 = 4 Digital Sands, 4..8 = 5 Open Skys)
  formationIndex: number; // 0..3
  floorIndex: number; // 5 = Digital Sand, 0 = Open Sky
  moodIndex: number; // 0..5 (legacy fallback)
  faceUp: boolean;
  autoRotate: boolean; // default false
  grain: number; // 0..1
  wave: number; // 0..1
  dealSeed: number; // 0..999
  /** Card Sizing multiplier (0.55..1.85) */
  cardScale: number;
  /** Card Kerning / Angular Spacing multiplier (0.45..1.8) */
  cardKerning: number;
  /** Card Placement Radius (14..48) */
  cardRadius: number;
  /** Card Placement Vertical Elevation offset (-4..14) */
  cardElevation: number;
  horizonCards: HorizonPlacement[];
  /** Per-lobby-member single active editable horizon card lock (max 1 per member, up to 4 members) */
  horizonEditors: Record<string, HorizonEditorLock>;
  /** Virginia Sylva 3D spatial add-ons */
  showGlassOrbs: boolean;
  showPianoShrine: boolean;
  chimeVolume: number; // 0..1
  version: number;
}

/**
 * 9 Unified Ethereal World Schemes (1–4 Digital Sand with Aruba water-blue & woodland soft-green earth tones;
 * 5–9 Weightless Open Sky domes inspired by iridescent soap-bubbles and luminous glass orbs).
 */
export const TALON_WORLD_PRESETS: OnaroomStyleColorScheme[] = [
  // ── 4 DIGITAL SAND WORLDS (1–4) ──
  {
    id: 'sand-aruba-woodland',
    label: '1',
    dark: false,
    floorMode: 5,
    skyColors: ['#6e95e8', '#b8d8f8', '#def5f0', '#ecf6ef'],
    tones: ['#236a85', '#4cbcd6', '#c9e8d3', '#eef7f1'],
    sandColors: ['#36b4d2', '#d7eedb', '#f2fff9'],
    swatch: ['#7aa4f0', '#d8f4ee', '#36b4d2'],
  },
  {
    id: 'sand-lagoon-moss',
    label: '2',
    dark: false,
    floorMode: 5,
    skyColors: ['#6c78d8', '#c6b8f4', '#d8f1ee', '#e7f2ea'],
    tones: ['#2b5482', '#3aa2bc', '#c5e0c6', '#ebf4ec'],
    sandColors: ['#2292b0', '#c7e2c7', '#e6fff4'],
    swatch: ['#7a82e0', '#d8c8f7', '#2292b0'],
  },
  {
    id: 'sand-opal-reef',
    label: '3',
    dark: false,
    floorMode: 5,
    skyColors: ['#3c8bad', '#efc6de', '#d8f6ef', '#ebf5ed'],
    tones: ['#26697d', '#55c7dc', '#d7eedd', '#f1f8f3'],
    sandColors: ['#4ecbe0', '#dcf1e1', '#fff4f8'],
    swatch: ['#ebc2dc', '#d6f5ed', '#4ecbe0'],
  },
  {
    id: 'sand-midnight-aruba',
    label: '4',
    dark: true,
    floorMode: 5,
    skyColors: ['#111938', '#294c7a', '#48b1c7', '#101d2e'],
    tones: ['#0e1a33', '#1f6e8a', '#7dc7b0', '#132436'],
    sandColors: ['#14607a', '#6eb89e', '#9cf5ff'],
    swatch: ['#15234a', '#3588a8', '#6eb89e'],
  },
  // ── 5 OPEN SKY WORLDS (5–9) ──
  {
    id: 'sky-bubble-opal',
    label: '5',
    dark: false,
    floorMode: 0,
    skyColors: ['#78a2f5', '#d8bef9', '#f9dce9', '#e5f9f4'],
    tones: ['#4d67c4', '#a896e8', '#f2d0e4', '#effaf7'],
    sandColors: ['#48bedb', '#d4ebd8', '#ffffff'],
    swatch: ['#78a2f5', '#d8bef9', '#f9dce9'],
  },
  {
    id: 'sky-dawn-halo',
    label: '6',
    dark: false,
    floorMode: 0,
    skyColors: ['#5b8ae0', '#b8cdf7', '#f7d8e3', '#f4f6ee'],
    tones: ['#3a61b5', '#90b6f0', '#f4d3df', '#f5f7f0'],
    sandColors: ['#3db1ce', '#cfe8d2', '#fff9ee'],
    swatch: ['#5b8ae0', '#f7d8e3', '#d9f2e6'],
  },
  {
    id: 'sky-celadon-mist',
    label: '7',
    dark: false,
    floorMode: 0,
    skyColors: ['#3192b5', '#8ad6de', '#d5f2e4', '#ecf7f1'],
    tones: ['#1d6b85', '#52bfd1', '#cbead9', '#eef8f3'],
    sandColors: ['#30adc9', '#d2ebd7', '#eefef8'],
    swatch: ['#3192b5', '#8ad6de', '#d5f2e4'],
  },
  {
    id: 'sky-prism-aurora',
    label: '8',
    dark: true,
    floorMode: 0,
    skyColors: ['#18143c', '#4c3e94', '#74cae6', '#191538'],
    tones: ['#151236', '#5a4ba8', '#8ae0f2', '#1d1942'],
    sandColors: ['#1b6b88', '#7ac4b2', '#d2f7ff'],
    swatch: ['#18143c', '#5b4ca8', '#74cae6'],
  },
  {
    id: 'sky-starlight-glass',
    label: '9',
    dark: true,
    floorMode: 0,
    skyColors: ['#0a162e', '#1c4870', '#5ebbd0', '#0d1d36'],
    tones: ['#09152b', '#22658a', '#9ee6ef', '#0f223d'],
    sandColors: ['#125b78', '#6cb4a0', '#b5f8ff'],
    swatch: ['#0a162e', '#1c4870', '#8fe3ec'],
  },
];

export const ONAROOM_STYLES: OnaroomStyleSpec[] = [
  {
    id: 'pixel',
    index: 0,
    label: 'Pixel Stack',
    shortLabel: 'Pixel',
    pixelScale: 0.56,
    fillSavingsPct: 70,
    dark: false,
    defaultMood: 'paper-noon',
    swatch: ['#36b4d2', '#b8d8f8', '#d7eedb'],
    note: '4x4 Bayer dither · stepped palette',
    schemes: TALON_WORLD_PRESETS,
  },
  {
    id: 'stipple',
    index: 1,
    label: 'Ethereal Stipple',
    shortLabel: 'Stipple',
    pixelScale: 0.88,
    fillSavingsPct: 24,
    dark: false,
    defaultMood: 'apricot-mist',
    swatch: ['#78a2f5', '#d8bef9', '#d7eedb'],
    note: 'Opalescent stipple · luminous mist',
    schemes: TALON_WORLD_PRESETS,
  },
  {
    id: 'blueprint',
    index: 2,
    label: 'Cyanotype Glass',
    shortLabel: 'Cyan',
    pixelScale: 0.88,
    fillSavingsPct: 23,
    dark: true,
    defaultMood: 'blueprint-night',
    swatch: ['#155d78', '#48b1c7', '#def5f0'],
    note: 'Analytic drafting grid · cyanotype ink',
    schemes: TALON_WORLD_PRESETS,
  },
  {
    id: 'gameboy',
    index: 3,
    label: '4-Tone Celadon',
    shortLabel: '4-Tone',
    pixelScale: 0.46,
    fillSavingsPct: 79,
    dark: false,
    defaultMood: 'moss-lcd',
    swatch: ['#205e4d', '#4cbcd6', '#d7eedb'],
    note: '4-tone mineral ramp · crisp pixels',
    schemes: TALON_WORLD_PRESETS,
  },
  {
    id: 'mac1bit',
    index: 4,
    label: '1-Bit Engraving',
    shortLabel: '1-Bit',
    pixelScale: 0.58,
    fillSavingsPct: 66,
    dark: false,
    defaultMood: 'paper-noon',
    swatch: ['#155d78', '#8ad6de', '#eef7f1'],
    note: 'Pure 2-value Bayer intaglio ink',
    schemes: TALON_WORLD_PRESETS,
  },
  {
    id: 'risograph',
    index: 5,
    label: 'Risograph Prism',
    shortLabel: 'Riso',
    pixelScale: 0.80,
    fillSavingsPct: 36,
    dark: false,
    defaultMood: 'coral-riso',
    swatch: ['#236a85', '#a896e8', '#eef7f1'],
    note: 'Dual-ink dot screen · print misregister',
    schemes: TALON_WORLD_PRESETS,
  },
];

export function resolveActiveStyleScheme(state: OnaroomLobbyState): OnaroomStyleColorScheme {
  const idx = Math.max(0, Math.min(TALON_WORLD_PRESETS.length - 1, state.colorSchemeIndex ?? 0));
  return TALON_WORLD_PRESETS[idx] ?? TALON_WORLD_PRESETS[0];
}

export const ONAROOM_FORMATIONS: { id: OnaroomDeckFormation; index: number; label: string }[] = [
  { id: 'ring', index: 0, label: 'Ring' },
  { id: 'fan', index: 1, label: 'Fan' },
  { id: 'carousel', index: 2, label: 'Carousel' },
  { id: 'cascade', index: 3, label: 'Cascade' },
];

export const ONAROOM_FLOORS: OnaroomFloorSpec[] = [
  { id: 'sand', index: 5, label: 'Digital Sand', shortLabel: 'Sand', swatch: ['#36b4d2', '#d7eedb'] },
  { id: 'none', index: 0, label: 'Open Sky', shortLabel: 'Sky', swatch: ['#78a2f5', '#f9dce9'] },
];

export const ONAROOM_MOODS: OnaroomMoodSpec[] = [
  {
    id: 'paper-noon',
    index: 0,
    label: 'Aruba Opal',
    colors: ['#6e95e8', '#b8d8f8', '#def5f0', '#ecf6ef'],
  },
  {
    id: 'apricot-mist',
    index: 1,
    label: 'Bubble Pearl',
    colors: ['#78a2f5', '#d8bef9', '#f9dce9', '#e5f9f4'],
  },
  {
    id: 'dawn-rose',
    index: 2,
    label: 'Dawn Halo',
    colors: ['#5b8ae0', '#b8cdf7', '#f7d8e3', '#f4f6ee'],
  },
  {
    id: 'blueprint-night',
    index: 3,
    label: 'Bioluminescent',
    colors: ['#111938', '#294c7a', '#48b1c7', '#101d2e'],
  },
  {
    id: 'moss-lcd',
    index: 4,
    label: 'Celadon Mist',
    colors: ['#3192b5', '#8ad6de', '#d5f2e4', '#ecf7f1'],
  },
  {
    id: 'coral-riso',
    index: 5,
    label: 'Prism Aurora',
    colors: ['#18143c', '#4c3e94', '#74cae6', '#191538'],
  },
];

export const DEFAULT_ONAROOM_LOBBY_STATE: OnaroomLobbyState = {
  active: true,
  styleIndex: 1, // Ethereal Stipple
  colorSchemeIndex: 0, // Preset 1: Ethereal Aruba & Woodland Digital Sand
  formationIndex: 0, // Ring
  floorIndex: 5, // Digital Sand floor
  moodIndex: 0,
  faceUp: true,
  autoRotate: false, // Default off per user request
  grain: 0.34,
  wave: 0.32,
  dealSeed: 1,
  cardScale: 1.0,
  cardKerning: 1.0,
  cardRadius: 26,
  cardElevation: 0,
  horizonCards: [],
  horizonEditors: {},
  showGlassOrbs: true,
  showPianoShrine: true,
  chimeVolume: 0.48,
  version: 1,
};

export const DECK_CARD_COUNT = 54;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 8; // 64 slots: 0..53 card fronts, 54 = Embed back, 55 = File back, 56 = Canvas back
export const ATLAS_WIDTH = 1536;
export const ATLAS_HEIGHT = 2112;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const ir = img.naturalWidth / Math.max(1, img.naturalHeight);
  const dr = dw / Math.max(1, dh);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (ir > dr) {
    sw = img.naturalHeight * dr;
    sx = (img.naturalWidth - sw) * 0.5;
  } else {
    sh = img.naturalWidth / dr;
    sy = (img.naturalHeight - sh) * 0.5;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  maxLines: number,
) {
  const words = (text || '').split(/\s+/).filter(Boolean);
  let line = '';
  let drawn = 0;
  for (let i = 0; i < words.length; i++) {
    const candidate = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(candidate).width > maxW && line) {
      ctx.fillText(line, x, y + drawn * lineH);
      drawn += 1;
      if (drawn >= maxLines) return;
      line = words[i];
    } else {
      line = candidate;
    }
  }
  if (line && drawn < maxLines) {
    ctx.fillText(line, x, y + drawn * lineH);
  }
}

/**
 * Paints a clean, text-free orb-style light-source gradient onto card back slots 54..56.
 * The live 3D shader further harmonizes every back to the active world mode's flat orb light palette.
 */
function paintPayloadBackTile(
  ctx: CanvasRenderingContext2D,
  payloadType: CardPayloadType,
) {
  const theme = CARD_BACK_THEMES[payloadType];
  const slot = theme.atlasSlot;
  const cellW = ATLAS_WIDTH / ATLAS_COLS;
  const cellH = ATLAS_HEIGHT / ATLAS_ROWS;
  const col = slot % ATLAS_COLS;
  const row = Math.floor(slot / ATLAS_COLS);
  const x0 = col * cellW;
  const y0 = row * cellH;

  ctx.save();
  ctx.fillStyle = theme.primaryHex;
  ctx.fillRect(x0, y0, cellW, cellH);
  ctx.restore();
}

/** Paints a single Trading Card front cell onto the shared 8x8 atlas canvas (crisp 1.5x scaled ethereal styling) */
export function paintTradingCardFrontTile(
  canvas: HTMLCanvasElement,
  slotIndex: number,
  slide: TradingCardSlide,
  loadedImages: Map<string, HTMLImageElement>,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx || slotIndex < 0 || slotIndex >= DECK_CARD_COUNT) return;

  const fullCellW = ATLAS_WIDTH / ATLAS_COLS;
  const fullCellH = ATLAS_HEIGHT / ATLAS_ROWS;
  const col = slotIndex % ATLAS_COLS;
  const row = Math.floor(slotIndex / ATLAS_COLS);
  const scaleX = fullCellW / 128;
  const scaleY = fullCellH / 176;

  const cellW = 128;
  const cellH = 176;
  const x0 = 0;
  const y0 = 0;
  const pad = 5;
  const cw = cellW - pad * 2;
  const ch = cellH - pad * 2;
  const theme = CARD_BACK_THEMES[slide.payloadType];

  ctx.save();
  ctx.translate(col * fullCellW, row * fullCellH);
  ctx.scale(scaleX, scaleY);

  // Soft woodland-pearl margin + ethereal tinted card face
  ctx.fillStyle = '#ebf5ee';
  ctx.fillRect(x0, y0, cellW, cellH);

  drawRoundedRect(ctx, x0 + pad, y0 + pad, cw, ch, 10);
  const paperGrad = ctx.createLinearGradient(x0 + pad, y0 + pad, x0 + pad + cw, y0 + pad + ch);
  paperGrad.addColorStop(0, '#f6fbf8');
  paperGrad.addColorStop(0.55, '#f2f7f4');
  paperGrad.addColorStop(1, '#eaf4f5');
  ctx.fillStyle = paperGrad;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = theme.primaryHex;
  ctx.stroke();
  ctx.clip();

  const imgUrl =
    slide.front.imageSrc ||
    (slide.payloadType === 'canvas' ? slide.canvas.snapshotDataUrl : undefined) ||
    (slide.payloadType === 'file' && slide.file.mimeType.startsWith('image/')
      ? slide.file.dataUrl
      : undefined);
  const img = imgUrl ? loadedImages.get(imgUrl) : undefined;
  const hasImg = Boolean(img && img.complete && img.naturalWidth > 0);

  if (slide.payloadType === 'canvas' && !slide.front.imageSrc) {
    // Live studio paper preview for Canvas cards (renders actual notes/strokes directly on the 3D card face!)
    ctx.fillStyle = slide.canvas.background || '#faf7f0';
    ctx.fillRect(x0 + pad + 2, y0 + pad + 2, cw - 4, ch - 4);
    if (hasImg && img) {
      drawCoverImage(ctx, img, x0 + pad + 4, y0 + pad + 20, cw - 8, ch - 44);
    } else {
      ctx.save();
      ctx.translate(x0 + pad + 4, y0 + pad + 20);
      paintCanvasItemsToContext(ctx, slide.canvas, cw - 8, ch - 44, loadedImages);
      ctx.restore();
    }
    // Crisp top header pill strip
    ctx.fillStyle = theme.primaryHex;
    ctx.fillRect(x0 + pad, y0 + pad, cw, 20);
    ctx.fillStyle = theme.inkHex;
    ctx.font = '600 8.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      (slide.front.eyebrow || 'CANVAS').slice(0, 18),
      x0 + pad + 7,
      y0 + pad + 10,
    );

    ctx.fillStyle = '#0d634a';
    ctx.font = '600 10.5px "Fraunces", Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(slide.front.title.slice(0, 18), x0 + pad + 8, y0 + pad + ch - 8);
  } else if (slide.template === 'imagery') {
    // Pure Imagery Trading Card: edge-to-edge art with subtle caption strip
    if (hasImg && img) {
      drawCoverImage(ctx, img, x0 + pad, y0 + pad, cw, ch);
    } else {
      const g = ctx.createLinearGradient(x0 + pad, y0 + pad, x0 + pad + cw, y0 + pad + ch);
      g.addColorStop(0, theme.primaryHex);
      g.addColorStop(0.55, theme.secondaryHex);
      g.addColorStop(1, theme.accentHex);
      ctx.fillStyle = g;
      ctx.fillRect(x0 + pad, y0 + pad, cw, ch);
    }
    const scrim = ctx.createLinearGradient(0, y0 + pad + ch * 0.62, 0, y0 + pad + ch);
    scrim.addColorStop(0, 'rgba(12, 14, 18, 0)');
    scrim.addColorStop(1, 'rgba(12, 14, 18, 0.82)');
    ctx.fillStyle = scrim;
    ctx.fillRect(x0 + pad, y0 + pad + ch * 0.58, cw, ch * 0.42);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 12px "Fraunces", Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    wrapCanvasText(ctx, slide.front.title, x0 + pad + 9, y0 + pad + ch - 20, cw - 18, 13, 2);
  } else if (slide.template === 'data') {
    // Text & Data Trading Card: crisp editorial header + hairline tabular stat rows
    ctx.fillStyle = theme.primaryHex;
    ctx.fillRect(x0 + pad, y0 + pad, cw, 28);
    ctx.fillStyle = theme.inkHex;
    ctx.font = '600 9.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      (slide.front.eyebrow || `CARD ${String(slide.slotNumber).padStart(2, '0')}`).slice(0, 18),
      x0 + pad + 8,
      y0 + pad + 14,
    );

    ctx.fillStyle = '#151820';
    ctx.font = '600 14px "Fraunces", Georgia, serif';
    ctx.textBaseline = 'top';
    wrapCanvasText(ctx, slide.front.title, x0 + pad + 9, y0 + pad + 35, cw - 18, 16, 2);

    // Tabular stat rows
    const stats = slide.front.stats.slice(0, 4);
    let sy = y0 + pad + 76;
    for (const rowItem of stats) {
      ctx.strokeStyle = 'rgba(22, 26, 34, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0 + pad + 9, sy);
      ctx.lineTo(x0 + pad + cw - 9, sy);
      ctx.stroke();

      ctx.fillStyle = 'rgba(22, 26, 34, 0.62)';
      ctx.font = '500 8.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(rowItem.label.slice(0, 11), x0 + pad + 9, sy + 5);

      ctx.fillStyle = '#151820';
      ctx.font = '600 9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(rowItem.value.slice(0, 10), x0 + pad + cw - 9, sy + 5);
      sy += 20;
    }
  } else {
    // Main Thumbnail Trading Card: framed top artwork + bottom title & payload stripe
    const imgH = Math.round(ch * 0.56);
    if (hasImg && img) {
      drawCoverImage(ctx, img, x0 + pad + 6, y0 + pad + 6, cw - 12, imgH);
    } else {
      const g = ctx.createLinearGradient(x0 + pad + 6, y0 + pad + 6, x0 + pad + cw - 6, y0 + pad + imgH);
      g.addColorStop(0, theme.secondaryHex);
      g.addColorStop(1, theme.accentHex);
      ctx.fillStyle = g;
      ctx.fillRect(x0 + pad + 6, y0 + pad + 6, cw - 12, imgH);
      ctx.strokeStyle = 'rgba(255,255,255,0.48)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x0 + cellW * 0.5, y0 + pad + 6 + imgH * 0.5, 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = theme.secondaryHex;
    ctx.font = '600 8.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      (slide.front.eyebrow || theme.shortLabel).slice(0, 18),
      x0 + pad + 8,
      y0 + pad + imgH + 12,
    );

    ctx.fillStyle = '#151820';
    ctx.font = '600 13px "Fraunces", Georgia, serif';
    wrapCanvasText(ctx, slide.front.title, x0 + pad + 8, y0 + pad + imgH + 25, cw - 16, 15, 2);
  }

  // Delicate banknote corner filigree brackets on card front
  ctx.strokeStyle = theme.secondaryHex;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + pad + 3, y0 + pad + 3, cw - 6, ch - 6);
  ctx.globalAlpha = 1;

  // Bottom hairline indicator bar showing payload color code even from front
  ctx.fillStyle = theme.secondaryHex;
  ctx.fillRect(x0 + pad, y0 + pad + ch - 4, cw, 4);
  ctx.restore();
}

/** Builds the complete 8x8 dynamic Trading Card + 3 Currency-Engraved Orb President Backs atlas canvas */
export function buildTradingCardAtlasCanvas(
  deck: TradingCardSlide[],
  loadedImages: Map<string, HTMLImageElement>,
  existingCanvas?: HTMLCanvasElement,
): HTMLCanvasElement {
  const canvas = existingCanvas ?? document.createElement('canvas');
  if (canvas.width !== ATLAS_WIDTH || canvas.height !== ATLAS_HEIGHT) {
    canvas.width = ATLAS_WIDTH;
    canvas.height = ATLAS_HEIGHT;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#ebf5ee';
  ctx.fillRect(0, 0, ATLAS_WIDTH, ATLAS_HEIGHT);

  const safeDeck = deck.length > 0 ? deck : [];
  for (let i = 0; i < DECK_CARD_COUNT; i++) {
    if (safeDeck.length > 0) {
      const slide = safeDeck[i % safeDeck.length];
      paintTradingCardFrontTile(canvas, i, slide, loadedImages);
    }
  }

  // Paint the 3 distinct colorful back tiles (54 = Embed, 55 = File, 56 = Canvas)
  paintPayloadBackTile(ctx, 'embed');
  paintPayloadBackTile(ctx, 'file');
  paintPayloadBackTile(ctx, 'canvas');

  return canvas;
}

/**
 * Single-tile dirty atlas repainter: updates only the specific tile(s) whose card signature
 * changed, avoiding 54-tile main-thread stalls during live canvas sketching or text edits.
 */
export function syncDirtyTradingCardAtlasSlots(
  canvas: HTMLCanvasElement,
  deck: TradingCardSlide[],
  loadedImages: Map<string, HTMLImageElement>,
  slotSignatures: string[],
): boolean {
  const safeCount = Math.min(DECK_CARD_COUNT, deck.length);
  let dirty = false;
  for (let i = 0; i < safeCount; i++) {
    const slide = deck[i];
    const imgUrl =
      slide.front.imageSrc ||
      (slide.payloadType === 'canvas' ? slide.canvas.snapshotDataUrl : undefined) ||
      (slide.payloadType === 'file' && slide.file.mimeType.startsWith('image/')
        ? slide.file.dataUrl
        : undefined);
    const img = imgUrl ? loadedImages.get(imgUrl) : undefined;
    const imgReady = img && img.complete && img.naturalWidth > 0 ? '1' : '0';
    const sig = `${slide.id}:${slide.revision}:${slide.updatedAt}:${slide.template}:${slide.payloadType}:${slide.canvas.items.length}:${imgReady}`;
    if (slotSignatures[i] !== sig) {
      paintTradingCardFrontTile(canvas, i, slide, loadedImages);
      slotSignatures[i] = sig;
      dirty = true;
    }
  }
  return dirty;
}

/**
 * Shared GLSL ES 1.00 styling helper for all 6 zero-FBO single-pass visual styles.
 */
const GLSL_STYLE_LIB = `
float bayer4(vec2 p) {
  vec2 c = mod(floor(p), 4.0);
  int x = int(c.x);
  int y = int(c.y);
  int idx = y * 4 + x;
  if (idx == 0) return 0.0 / 16.0;
  if (idx == 1) return 8.0 / 16.0;
  if (idx == 2) return 2.0 / 16.0;
  if (idx == 3) return 10.0 / 16.0;
  if (idx == 4) return 12.0 / 16.0;
  if (idx == 5) return 4.0 / 16.0;
  if (idx == 6) return 14.0 / 16.0;
  if (idx == 7) return 6.0 / 16.0;
  if (idx == 8) return 3.0 / 16.0;
  if (idx == 9) return 11.0 / 16.0;
  if (idx == 10) return 1.0 / 16.0;
  if (idx == 11) return 9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return 7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}

float igNoise(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec3 applyPaperSkyStyle(
  vec3 col,
  vec2 px,
  int styleIdx,
  float grain,
  float isSky,
  vec3 toneA,
  vec3 toneB,
  vec3 toneC,
  vec3 toneD
) {
  float g = clamp(grain, 0.0, 1.0);
  float luma = dot(col, vec3(0.299, 0.587, 0.114));

  if (styleIdx == 0) {
    float b = (bayer4(px * 0.5) - 0.5) * (0.14 + g * 0.18);
    vec3 tinted = mix(col, mix(toneA, toneC, luma), mix(0.08, 0.24, isSky));
    vec3 q = floor((tinted + b) * 6.0 + 0.5) / 6.0;
    return clamp(q, 0.0, 1.0);
  }

  if (styleIdx == 1) {
    float n = igNoise(px * 0.92);
    float n2 = igNoise(px * 0.92 + vec2(19.3, 41.7));
    vec3 paper = toneD;
    float stippleAmt = mix(0.14, 0.55, isSky) * (0.35 + g * 0.85);
    float dotMask = smoothstep(0.32, 0.72, n);
    vec3 misted = mix(col, paper, (1.0 - dotMask) * stippleAmt * 0.5);
    vec3 chroma = misted + (vec3(n - 0.5, n2 - 0.5, 0.5 - n) * (0.03 + g * 0.055) * mix(0.35, 1.0, isSky));
    return clamp(chroma, 0.0, 1.0);
  }

  if (styleIdx == 2) {
    float b = (bayer4(px * 0.5) - 0.5) * 0.08 * g;
    float t = clamp(luma + b, 0.0, 1.0);
    vec3 bp = mix(toneA, toneB, smoothstep(0.08, 0.65, t));
    bp = mix(bp, toneC, smoothstep(0.62, 0.94, t));
    if (isSky > 0.5) {
      vec2 grid = abs(fract(px / 48.0 - 0.5) - 0.5) * 48.0;
      float line = 1.0 - smoothstep(0.0, 1.35, min(grid.x, grid.y));
      bp = mix(bp, toneC, line * (0.14 + g * 0.16));
    }
    return clamp(bp, 0.0, 1.0);
  }

  if (styleIdx == 3) {
    float b = (bayer4(px * 0.5) - 0.5) * (0.20 + g * 0.18);
    float lv = floor(clamp(luma + b, 0.0, 0.999) * 4.0);
    if (lv < 0.5) return toneA;
    if (lv < 1.5) return toneB;
    if (lv < 2.5) return toneC;
    return toneD;
  }

  if (styleIdx == 4) {
    float b = bayer4(px * 0.5);
    float thresh = mix(0.42, 0.56, 1.0 - g);
    float bit = step(b * 0.86 + (thresh - 0.43), luma);
    return mix(toneA, toneD, bit);
  }

  vec3 paper = toneD;
  vec3 inkOne = toneA;
  vec3 inkTwo = toneB;
  float freq = mix(0.45, 0.95, g);
  float s1 = 0.5 + 0.5 * sin(px.x * freq) * sin(px.y * freq);
  float s2 = 0.5 + 0.5 * sin((px.x + 1.8) * freq * 0.87 - px.y * freq * 0.5) * sin(px.x * freq * 0.5 + (px.y + 1.8) * freq * 0.87);
  float warmMask = clamp((col.r - col.b) * 1.3 + 0.32, 0.0, 1.0);
  float ink1Amt = smoothstep(0.15, 0.85, (1.0 - luma) * (1.0 - warmMask * 0.55) + (s1 - 0.5) * 0.34);
  float ink2Amt = smoothstep(0.24, 0.88, warmMask * (0.95 - luma * 0.45) + (s2 - 0.5) * 0.32);
  vec3 riso = mix(paper, inkOne, ink1Amt * 0.86);
  riso = mix(riso, inkTwo, ink2Amt * 0.78);
  return clamp(riso, 0.0, 1.0);
}
`;

export const PAPER_SKY_LOBBY_SKY_VS = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const PAPER_SKY_LOBBY_SKY_FS = `
precision highp float;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHor;
uniform vec3 uPaper;
uniform vec3 uToneA;
uniform vec3 uToneB;
uniform vec3 uToneC;
uniform vec3 uToneD;
uniform int uStyle;
uniform float uGrain;
uniform float uTime;
varying vec3 vDir;
${GLSL_STYLE_LIB}
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uPaper, uHor, smoothstep(0.32, 0.50, h));
  col = mix(col, uMid, smoothstep(0.50, 0.68, h));
  col = mix(col, uTop, smoothstep(0.68, 0.96, h));

  float sweep = 0.5 + 0.5 * sin(atan(d.x, d.z) * 2.0 + uTime * 0.08);
  float band = exp(-abs(d.y - 0.05) * 6.5);
  col = mix(col, mix(uHor, uMid, sweep), band * 0.32);

  // Subtle transcendental thin-film opalescent veil echoing the Virginia glass bubbles
  float iridPhase = d.y * 2.4 + atan(d.x, d.z) * 0.32 + uTime * 0.045;
  vec3 opalVeil = 0.55 + 0.45 * cos(6.28318 * (vec3(1.0) * iridPhase + vec3(0.04, 0.34, 0.66)));
  float veilMask = smoothstep(-0.15, 0.65, d.y) * 0.14;
  col = mix(col, mix(col, opalVeil, 0.65), veilMask);

  vec3 sunDir = normalize(vec3(-0.32, 0.42, -0.84));
  float sunAmt = pow(max(dot(d, sunDir), 0.0), 18.0);
  col += vec3(0.95, 0.99, 0.96) * sunAmt * 0.32;

  vec3 styled = applyPaperSkyStyle(col, gl_FragCoord.xy, uStyle, uGrain, 1.0, uToneA, uToneB, uToneC, uToneD);
  gl_FragColor = vec4(styled, 1.0);
}
`;

export const PAPER_SKY_HORIZON_MURAL_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const PAPER_SKY_HORIZON_MURAL_FS = `
precision highp float;
uniform sampler2D uMap;
uniform vec3 uToneA;
uniform vec3 uToneB;
uniform vec3 uToneC;
uniform vec3 uToneD;
uniform int uStyle;
uniform float uGrain;
uniform float uOpacity;
uniform float uActiveBloom;
uniform vec3 uGlowColor;
uniform float uTime;
varying vec2 vUv;
${GLSL_STYLE_LIB}

void main() {
  // Mirror U so inner face of sky cylinder reads left-to-right naturally
  vec2 uv = vec2(1.0 - vUv.x, vUv.y);
  // Inset inner artwork slightly so the reactive bloom/outer-glow halo can extend beyond the card border!
  vec2 cardUv = (uv - 0.06) / 0.88;
  vec2 clampedUv = clamp(cardUv, 0.0, 1.0);
  vec2 outDist = max(vec2(0.0), max(-cardUv, cardUv - 1.0));
  float borderDist = length(outDist);
  float insideCard = (1.0 - smoothstep(0.0, 0.012, borderDist));

  vec4 tex = texture2D(uMap, clampedUv);
  vec3 styled = applyPaperSkyStyle(tex.rgb, gl_FragCoord.xy, uStyle, uGrain * 0.45, 0.20, uToneA, uToneB, uToneC, uToneD);
  vec3 cardCol = mix(tex.rgb, styled, 0.34);

  // Subtle breathing reactive outer-glow & luminous edge bloom when actively being edited by a lobby member
  float pulse = 0.82 + 0.18 * sin(uTime * 3.1);
  float bloom = clamp(uActiveBloom, 0.0, 1.0);
  float outerHalo = exp(-borderDist * 34.0) * (1.0 - insideCard) * bloom * pulse;
  float innerRimDist = min(min(clampedUv.x, 1.0 - clampedUv.x), min(clampedUv.y, 1.0 - clampedUv.y));
  float innerRim = (1.0 - smoothstep(0.0, 0.045, innerRimDist)) * insideCard * bloom;

  vec3 bloomTint = mix(uGlowColor, vec3(0.92, 0.99, 1.0), 0.38);
  vec3 finalCol = mix(bloomTint * 1.18, cardCol + bloomTint * (innerRim * 0.48 + bloom * 0.07), insideCard);
  float cardAlpha = insideCard * uOpacity;
  float haloAlpha = outerHalo * 0.88;
  float outAlpha = max(cardAlpha, haloAlpha);
  if (outAlpha < 0.008) discard;

  gl_FragColor = vec4(finalCol, outAlpha);
}
`;

export const PAPER_SKY_FLOOR_VS = `
varying vec3 vWorldPos;
varying vec2 vLocalXz;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vLocalXz = position.xy;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const PAPER_SKY_FLOOR_FS = `
precision highp float;
uniform int uFloorMode; // 5 = Ethereal Digital Sand (Aruba water-blue troughs & woodland soft-green crests), 0 = Open Sky
uniform vec3 uToneA;
uniform vec3 uToneB;
uniform vec3 uToneC;
uniform vec3 uToneD;
uniform vec3 uHor;
uniform vec3 uSandTrough;
uniform vec3 uSandCrest;
uniform vec3 uSandSpark;
uniform float uTime;
uniform vec3 uOrbPos;
varying vec3 vWorldPos;
varying vec2 vLocalXz;

float sandHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  if (uFloorMode == 0) discard;
  float r = length(vWorldPos.xz);
  float edgeFade = 1.0 - smoothstep(42.0, 118.0, r);
  if (edgeFade <= 0.002) discard;

  vec2 p = vWorldPos.xz;
  // Sculpted wind dunes + digital grain lattice + live orb wake
  vec2 wind = vec2(uTime * 0.14, uTime * 0.06);
  vec2 qp = floor(p * 3.4) / 3.4;
  float warp = sin(p.x * 0.13 + p.y * 0.085 + wind.x * 0.35) * 1.5
             + cos(p.y * 0.17 - p.x * 0.065) * 0.95;
  float duneA = sin((p.x * 0.40 + p.y * 0.23) + warp - wind.x);
  float duneB = sin((p.x * 0.84 - p.y * 0.52) * 0.72 + warp * 0.65 - wind.y * 1.3);
  float microRipple = sin(p.x * 2.35 + p.y * 1.5 + duneA * 2.1 - wind.x * 2.1);

  // Live interactive ripple wake beneath the user's flying orb
  float orbDist = length(p - uOrbPos.xz);
  float altWeight = clamp(1.25 - uOrbPos.y * 0.055, 0.18, 1.0);
  float orbWave = sin(orbDist * 1.65 - uTime * 3.2) * exp(-orbDist * 0.17) * altWeight;
  float orbGlow = exp(-orbDist * 0.23) * altWeight;

  float height = duneA * 0.54 + duneB * 0.28 + microRipple * 0.12 + orbWave * 0.36;
  float crest = smoothstep(-0.68, 0.84, height);

  // Quantized digital sand grains + opalescent silica sparkle
  float grainCell = sandHash(floor(p * 4.8));
  float fineGrain = sandHash(floor(p * 11.5 + vec2(3.7, 9.1)));
  float sparklePhase = sandHash(floor(p * 5.4) + 17.3);
  float shimmer = pow(0.5 + 0.5 * sin(uTime * 2.4 + sparklePhase * 28.0 + dot(qp, vec2(0.4, 0.7))), 9.0);
  float silicaSpark = step(0.91, grainCell) * shimmer * (0.45 + crest * 0.55);

  // Delicate topographic contour lines & faint coordinate ticks
  float contourFrac = abs(fract(height * 2.2) - 0.5);
  float contourLine = 1.0 - smoothstep(0.0, 0.052, contourFrac);
  vec2 cellGrid = abs(fract(p / 9.0 - 0.5) - 0.5) * 9.0;
  float tickCross = (1.0 - smoothstep(0.0, 0.085, cellGrid.x)) * (1.0 - smoothstep(0.0, 0.52, cellGrid.y))
                  + (1.0 - smoothstep(0.0, 0.085, cellGrid.y)) * (1.0 - smoothstep(0.0, 0.52, cellGrid.x));

  // Earthy woodland soft-green crests blending seamlessly into Aruba water-blue dune troughs
  vec3 troughCol = uSandTrough;
  vec3 crestCol = uSandCrest;
  // Subtle soap-bubble mother-of-pearl sheen along ridge slopes
  float ridgeSheen = smoothstep(0.35, 0.78, crest) * (1.0 - smoothstep(0.78, 1.0, crest));
  vec3 iridTint = 0.58 + 0.42 * cos(6.28318 * (vec3(1.0) * (r * 0.018 + height * 0.35 + uTime * 0.03) + vec3(0.05, 0.35, 0.65)));

  vec3 col = mix(troughCol, crestCol, crest);
  col = mix(col, mix(col, iridTint, 0.5), ridgeSheen * 0.24);
  col += (grainCell - 0.5) * 0.048 + (fineGrain - 0.5) * 0.03;
  col = mix(col, mix(uSandTrough, uHor, 0.55), contourLine * 0.16);
  col = mix(col, uHor, clamp(tickCross, 0.0, 1.0) * 0.18);
  col += uSandSpark * (silicaSpark * 0.62 + orbGlow * 0.24 + max(0.0, orbWave) * 0.20);
  col = mix(col, uHor, smoothstep(38.0, 114.0, r) * 0.68);

  gl_FragColor = vec4(col, edgeFade * 0.95);
}
`;

export const PAPER_SKY_LOBBY_CARD_VS = `
attribute float aCardIdx;
attribute float aBackIdx;
attribute float aPhase;
uniform float uTime;
uniform float uWave;
uniform float uFlip;
uniform float uHoverSlot;
uniform float uActiveSlot;
varying vec2 vUv;
varying float vCardIdx;
varying float vBackIdx;
varying float vShade;
varying float vHover;
varying float vActive;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vUv = uv;
  vCardIdx = aCardIdx;
  vBackIdx = aBackIdx;
  vHover = (abs(aCardIdx - uHoverSlot) < 0.25) ? 1.0 : 0.0;
  vActive = (abs(aCardIdx - uActiveSlot) < 0.25) ? 1.0 : 0.0;

  float flipAngle = (1.0 - clamp(uFlip, 0.0, 1.0)) * 3.14159265;
  float cf = cos(flipAngle);
  float sf = sin(flipAngle);

  vec3 p = position * (1.0 + vHover * 0.07);
  float waveAmp = mix(1.0, 0.15, vActive);
  float flutter = sin(uTime * 2.4 + aPhase * 6.2831 + p.y * 1.8) * uWave * 0.26 * waveAmp;
  float bend = cos(uTime * 1.7 + aPhase * 4.7 + p.x * 2.1) * uWave * 0.13 * waveAmp;
  p.z += (flutter + bend) * (0.35 + abs(uv.y - 0.5));

  vec3 flipped = vec3(p.x * cf + p.z * sf, p.y, -p.x * sf + p.z * cf);
  vec3 nLocal = vec3(normal.x * cf + normal.z * sf, normal.y, -normal.x * sf + normal.z * cf);

  #ifdef USE_INSTANCING
    vec4 worldPos = modelMatrix * instanceMatrix * vec4(flipped, 1.0);
    vec3 worldN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * nLocal);
  #else
    vec4 worldPos = modelMatrix * vec4(flipped, 1.0);
    vec3 worldN = normalize(mat3(modelMatrix) * nLocal);
  #endif

  vWorldPos = worldPos.xyz;
  vWorldNormal = worldN;

  vec3 lightDir = normalize(vec3(-0.35, 0.78, 0.52));
  vShade = 0.80 + 0.22 * abs(dot(worldN, lightDir)) + vHover * 0.08 + vActive * 0.1;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const PAPER_SKY_LOBBY_CARD_FS = `
precision highp float;
uniform sampler2D uAtlas;
uniform vec3 uToneA;
uniform vec3 uToneB;
uniform vec3 uToneC;
uniform vec3 uToneD;
uniform vec3 uOrbPos;
uniform vec3 uOrbColor;
uniform int uStyle;
uniform float uGrain;
varying vec2 vUv;
varying float vCardIdx;
varying float vBackIdx;
varying float vShade;
varying float vHover;
varying float vActive;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
${GLSL_STYLE_LIB}

void main() {
  float edge = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5));
  float diag = vUv.x * 0.75 + vUv.y * 0.55;
  vec3 foil = 0.58 + 0.42 * cos(6.28318 * (vec3(1.0) * (diag * 0.8 + vCardIdx * 0.07) + vec3(0.05, 0.34, 0.65)));

  vec3 styled;
  if (gl_FrontFacing) {
    float col = mod(vCardIdx, ${ATLAS_COLS}.0);
    float row = floor(vCardIdx / ${ATLAS_COLS}.0);
    vec2 atlasUv = vec2(
      (col + vUv.x) / ${ATLAS_COLS}.0,
      1.0 - (row + (1.0 - vUv.y)) / ${ATLAS_ROWS}.0
    );
    vec4 tex = texture2D(uAtlas, atlasUv);
    vec3 lit = tex.rgb * vShade;
    vec3 modeHarmonized = mix(lit, lit * mix(vec3(1.0), mix(uToneC, uToneD, 0.55), 0.32), 0.35);
    modeHarmonized = mix(modeHarmonized, mix(modeHarmonized, foil, 0.48), 0.08);
    styled = applyPaperSkyStyle(modeHarmonized, gl_FragCoord.xy, uStyle, uGrain, 0.0, uToneA, uToneB, uToneC, uToneD);
    float subtleEdge = smoothstep(0.472, 0.498, edge);
    styled = mix(styled, mix(foil, uToneC, 0.45), subtleEdge * 0.28);
    if (vHover > 0.5 || vActive > 0.5) {
      float rim = smoothstep(0.45, 0.495, edge);
      styled = mix(styled, mix(vec3(0.55, 0.94, 0.96), foil, 0.45), rim * 0.94);
    }
  } else {
    // Pure edge-to-edge flat color per mode (zero white trim, zero bezel, zero border)
    // illuminated directly by our main POV orb's live position & radial white-to-flat-color light feel
    vec3 flatColor = mix(uToneA, uToneB, 0.38);

    // Live 3D illumination cast from the user's main POV orb onto each card back
    vec3 toOrb = uOrbPos - vWorldPos;
    float orbDist = length(toOrb);
    vec3 orbDir = toOrb / max(orbDist, 0.001);
    vec3 backN = -normalize(vWorldNormal);
    float orbWrap = clamp(dot(backN, orbDir) * 0.55 + 0.45, 0.0, 1.0);
    float orbAtten = 1.0 / (1.0 + orbDist * orbDist * 0.0016);

    // Exact upper-left radial white specular bloom matching makeRadialOrbTexture(colorHex)
    vec2 bUv = vec2(1.0 - vUv.x, vUv.y);
    float orbSpecD = length((bUv - vec2(0.39, 0.66)) * vec2(1.0, 1.28));
    float orbCoreHighlight = exp(-orbSpecD * orbSpecD * 7.2);

    vec3 orbLightTint = mix(vec3(1.0), uOrbColor, 0.32);
    styled = flatColor * (0.76 + 0.36 * orbWrap * (0.45 + 0.55 * orbAtten));
    styled = mix(styled, vec3(1.0), orbCoreHighlight * (0.28 + 0.22 * orbAtten));
    styled += orbLightTint * orbAtten * orbWrap * 0.22;
    if (vHover > 0.5 || vActive > 0.5) {
      styled = mix(styled, vec3(1.0), 0.09);
    }
  }

  gl_FragColor = vec4(styled, 1.0);
}
`;

export interface CardLayoutOptions {
  cardScale?: number;
  cardKerning?: number;
  cardRadius?: number;
  cardElevation?: number;
}

export function computeCardFormationPose(
  cardSlot: number,
  totalCards: number,
  formationIndex: number,
  dealSeed: number,
  layout?: CardLayoutOptions,
): { x: number; y: number; z: number; rx: number; ry: number; rz: number; scale: number } {
  const count = Math.max(1, totalCards);
  const frac = cardSlot / count;
  const seedShift = ((dealSeed * 1.6180339) % 1) * Math.PI * 2;
  const hRand = Math.sin(cardSlot * 12.9898 + dealSeed * 78.233) * 43758.5453;
  const jitter = hRand - Math.floor(hRand) - 0.5;

  const scaleMul = Math.max(0.5, Math.min(2.0, layout?.cardScale ?? 1.0));
  const kerning = Math.max(0.45, Math.min(1.9, layout?.cardKerning ?? 1.0));
  const baseRadius = Math.max(14, Math.min(50, layout?.cardRadius ?? 26));
  const elevOffset = Math.max(-6, Math.min(18, layout?.cardElevation ?? 0));

  if (formationIndex === 1) {
    // Architectural Fan Arc in front of viewer
    const spreadSpan = Math.min(Math.PI * 1.85, Math.PI * 0.95 * kerning);
    const norm = count > 1 ? cardSlot / (count - 1) - 0.5 : 0;
    const spread = norm * spreadSpan;
    const tier = count > 10 ? cardSlot % 2 : 0;
    const radius = baseRadius + tier * 5.2;
    const x = Math.sin(spread) * radius;
    const z = -Math.cos(spread) * radius + 6;
    const y = 6.2 + elevOffset + tier * 3.4 + Math.cos(spread * 1.5) * 1.4;
    return {
      x,
      y,
      z,
      rx: -0.06 - tier * 0.03,
      ry: -spread,
      rz: -spread * 0.04,
      scale: 1.04 * scaleMul,
    };
  }

  if (formationIndex === 2) {
    // Dual-Tier Carousel
    const tier = cardSlot % 2;
    const idxInTier = Math.floor(cardSlot / 2);
    const countInTier = Math.max(1, Math.ceil(count / 2));
    const angleStep = ((Math.PI * 2) / countInTier) * Math.min(1.35, kerning);
    const angle = idxInTier * angleStep + tier * 0.28 + seedShift * 0.15;
    const radius = tier === 0 ? baseRadius * 0.88 : baseRadius * 1.18;
    const y = (tier === 0 ? 5.6 : 12.2) + elevOffset;
    return {
      x: Math.sin(angle) * radius,
      y,
      z: -Math.cos(angle) * radius,
      rx: -0.04,
      ry: -angle,
      rz: 0,
      scale: (tier === 0 ? 0.98 : 1.08) * scaleMul,
    };
  }

  if (formationIndex === 3) {
    // Gallery Cascade Wall
    const cols = Math.min(count, Math.max(4, Math.ceil(Math.sqrt(count * 1.6))));
    const col = cardSlot % cols;
    const row = Math.floor(cardSlot / cols);
    const spacingX = 8.4 * kerning;
    const x = (col - (cols - 1) * 0.5) * spacingX + (row % 2 ? spacingX * 0.25 : 0);
    const z = -(baseRadius * 0.72) - row * (7.2 * kerning);
    const y = 5.4 + elevOffset + row * 4.4 + Math.sin(col * 0.8 + seedShift) * 0.8;
    return {
      x,
      y,
      z,
      rx: -0.1,
      ry: (col - (cols - 1) * 0.5) * -0.07,
      rz: jitter * 0.03,
      scale: 1.02 * scaleMul,
    };
  }

  // 0: 360° Gallery Ring (kerning scales the arc sweep around the lobby!)
  const ringSpan = Math.min(Math.PI * 2, Math.PI * 2 * (kerning <= 1 ? kerning : 1));
  const radialKerning = kerning > 1 ? 1 + (kerning - 1) * 0.45 : 1;
  const angle =
    kerning < 0.99
      ? ((count > 1 ? cardSlot / (count - 1) - 0.5 : 0) * ringSpan)
      : frac * Math.PI * 2 + seedShift * 0.2;
  const radius = baseRadius * radialKerning + (count > 12 ? (cardSlot % 2) * 3.0 : 0);
  const y = 6.2 + elevOffset + Math.sin(angle * 2 + seedShift) * 1.1;
  return {
    x: Math.sin(angle) * radius,
    y,
    z: -Math.cos(angle) * radius,
    rx: -0.05,
    ry: -angle,
    rz: jitter * 0.025,
    scale: 1.0 * scaleMul,
  };
}
