// Generates a complete, self-contained single-file downloadable TALON HTML call room.
// Bakes the current 3D Paper Sky style, 9 unified ethereal sand/sky worlds, card sizing/kerning/placement,
// horizon sky murals, Orb President currency card backs, 13 central floor musical piano cards,
// luminous Virginia glass orbs, Arrow + Space/Space+Down orb flight, Full Screen mode, borderless shaped PiPs,
// screen share, and Trystero P2P voice calling.

import {
  ATLAS_COLS,
  ATLAS_HEIGHT,
  ATLAS_ROWS,
  ATLAS_WIDTH,
  DECK_CARD_COUNT,
  MAX_HORIZON_SLOTS,
  ONAROOM_FLOORS,
  ONAROOM_FORMATIONS,
  ONAROOM_MOODS,
  ONAROOM_STYLES,
  OnaroomLobbyState,
  PAPER_SKY_FLOOR_FS,
  PAPER_SKY_FLOOR_VS,
  PAPER_SKY_HORIZON_MURAL_FS,
  PAPER_SKY_HORIZON_MURAL_VS,
  PAPER_SKY_LOBBY_CARD_FS,
  PAPER_SKY_LOBBY_CARD_VS,
  PAPER_SKY_LOBBY_SKY_FS,
  PAPER_SKY_LOBBY_SKY_VS,
  TALON_WORLD_PRESETS,
} from './onaroomPaperSkyLobby';
import { AMBIENT_CLASSIC_TRACKS } from './ambientClassicsSynth';
import { CANVAS_GROUP_COLORS, CARD_BACK_THEMES, TradingCardSlide } from './tradingCardDeck';
import { FLOOR_MUSICAL_CARDS } from './virginiaSylvaArtifacts';

async function inlineImageUrlToDataUrl(url: string): Promise<string> {
  if (!url || url.startsWith('data:')) return url;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxEdge = 820;
        const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight, 1));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.8));
          return;
        }
      } catch {
        // fallback to original url
      }
      resolve(url);
    };
    img.onerror = () => resolve('');
    img.src = url;
  });
}

async function bakePortableDeck(deck: TradingCardSlide[]): Promise<TradingCardSlide[]> {
  return Promise.all(
    deck.map(async (slide) => {
      const frontImg = slide.front.imageSrc
        ? await inlineImageUrlToDataUrl(slide.front.imageSrc)
        : undefined;
      const canvasItems = await Promise.all(
        slide.canvas.items.map(async (it) => {
          if (it.kind === 'image' && it.src && !it.src.startsWith('data:')) {
            return { ...it, src: await inlineImageUrlToDataUrl(it.src) };
          }
          return it;
        }),
      );
      return {
        ...slide,
        front: {
          ...slide.front,
          imageSrc: frontImg || undefined,
        },
        canvas: {
          ...slide.canvas,
          items: canvasItems,
          snapshotDataUrl: undefined,
        },
      };
    }),
  );
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

export async function buildStandaloneOnaroomHtml(
  lobbyState: OnaroomLobbyState,
  deck: TradingCardSlide[],
  defaultRoomCode: string | null,
): Promise<string> {
  const portableDeck = await bakePortableDeck(deck);
  const configPayload = {
    roomCode: defaultRoomCode || '',
    stage: lobbyState,
    deck: portableDeck,
    styles: ONAROOM_STYLES,
    worldPresets: TALON_WORLD_PRESETS,
    moods: ONAROOM_MOODS,
    formations: ONAROOM_FORMATIONS,
    floors: ONAROOM_FLOORS,
    backThemes: CARD_BACK_THEMES,
    groupColors: CANVAS_GROUP_COLORS,
    maxHorizonSlots: MAX_HORIZON_SLOTS,
    pianoCards: FLOOR_MUSICAL_CARDS,
    ambientTracks: AMBIENT_CLASSIC_TRACKS,
    shaders: {
      skyVs: PAPER_SKY_LOBBY_SKY_VS,
      skyFs: PAPER_SKY_LOBBY_SKY_FS,
      floorVs: PAPER_SKY_FLOOR_VS,
      floorFs: PAPER_SKY_FLOOR_FS,
      cardVs: PAPER_SKY_LOBBY_CARD_VS,
      cardFs: PAPER_SKY_LOBBY_CARD_FS,
      horizonVs: PAPER_SKY_HORIZON_MURAL_VS,
      horizonFs: PAPER_SKY_HORIZON_MURAL_FS,
    },
    atlas: {
      cols: ATLAS_COLS,
      rows: ATLAS_ROWS,
      width: ATLAS_WIDTH,
      height: ATLAS_HEIGHT,
      count: DECK_CARD_COUNT,
    },
  };

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
<title>TALON — Standalone Spatial Call Room</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#0e1522;color:#f2f9fa;font-family:-apple-system,BlinkMacSystemFont,"Plus Jakarta Sans",system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
  #stage3d{position:fixed;inset:0;width:100%;height:100%;cursor:grab}
  #stage3d:active{cursor:grabbing}
  /* Transparent single-line top sky dock — zero containers */
  #sky-line{position:fixed;top:0;left:0;right:0;z-index:35;padding:12px 18px 8px;display:flex;align-items:center;justify-content:center;gap:12px;overflow-x:auto;scrollbar-width:none;white-space:nowrap;pointer-events:auto}
  #sky-line::-webkit-scrollbar{display:none}
  #sky-line[hidden]{display:none}
  .sky-brand{font:600 16px/1 Georgia,serif;letter-spacing:.02em;color:#fff;text-shadow:0 1px 10px rgba(0,0,0,.68);margin-right:2px}
  .sky-dot{color:rgba(255,255,255,.35);font-size:12px;user-select:none}
  .sky-item{background:none;border:0;padding:2px 0;color:rgba(255,255,255,.86);font:600 12px/1.2 system-ui,sans-serif;letter-spacing:.03em;cursor:pointer;text-shadow:0 1px 8px rgba(0,0,0,.72);transition:color .15s,opacity .15s}
  .sky-item:hover{color:#fff}
  .sky-item.on{color:#7be6f7}
  .sky-back{color:#7be6f7;font-weight:700}
  .sky-ico{background:none;border:0;padding:2px;color:rgba(255,255,255,.86);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;filter:drop-shadow(0 1px 6px rgba(0,0,0,.65));transition:opacity .15s,color .15s}
  .sky-ico:hover{color:#fff}
  .sky-ico.live{color:#34d399}
  .sky-ico.cam{color:#44cbe0}
  .sky-ico.pip{color:#c0a8ff}
  .sky-ico.muted{color:#ff6b6b}
  .sky-swatches{display:inline-flex;align-items:center;gap:8px}
  .sky-swatch{position:relative;width:18px;height:18px;border-radius:9999px;border:1px solid rgba(255,255,255,.48);cursor:pointer;transition:transform .14s,box-shadow .14s;padding:0}
  .sky-swatch:hover{transform:scale(1.12)}
  .sky-swatch.on{transform:scale(1.24);border:2px solid #fff;box-shadow:0 0 10px rgba(255,255,255,.65)}
  .sky-swatch.sand::after{content:"";position:absolute;left:2px;right:2px;top:50%;height:1px;background:rgba(255,255,255,.78)}
  .sky-inp{background:none;border:0;border-bottom:1px solid rgba(255,255,255,.55);color:#fff;font:600 12px/1.2 ui-monospace,monospace;padding:2px 4px;width:128px;outline:none;text-shadow:0 1px 6px rgba(0,0,0,.7)}
  .sky-range{width:64px;accent-color:#44cbe0;cursor:pointer;vertical-align:middle}
  .sky-lbl{display:inline-flex;align-items:center;gap:6px;font:600 11px/1 system-ui,sans-serif;color:rgba(255,255,255,.86);text-shadow:0 1px 8px rgba(0,0,0,.72)}
  /* Borderless PiP with frameless hover icons */
  .pip-box{position:fixed;top:52px;right:18px;z-index:34;width:210px;height:210px;cursor:grab;user-select:none}
  .pip-box[hidden]{display:none}
  .pip-mask{width:100%;height:100%;overflow:hidden;border-radius:9999px}
  .pip-vid{width:100%;height:100%;object-fit:cover;display:block;transform:scaleX(-1)}
  .pip-tools{position:absolute;top:-30px;left:50%;transform:translateX(-50%);display:none;align-items:center;gap:10px}
  .pip-box:hover .pip-tools{display:flex}
  .pip-ico{background:none;border:0;color:#fff;font:700 13px/1 system-ui,sans-serif;cursor:pointer;text-shadow:0 1px 8px rgba(0,0,0,.85);padding:3px}
  /* Frameless Full Screen exit icon */
  .fs-exit{position:fixed;top:14px;right:16px;z-index:50;opacity:.35;transition:opacity .2s;background:none;border:0;color:#fff;cursor:pointer;padding:6px;text-shadow:0 2px 10px rgba(0,0,0,.85)}
  .fs-exit:hover{opacity:1}
  .fs-exit[hidden]{display:none}
  /* In-world floating card */
  .card-anchor{position:fixed;top:0;left:0;z-index:24;will-change:transform,opacity;pointer-events:auto}
  .card-anchor[hidden]{display:none}
  .slide-card{width:min(680px,86vw);height:min(430px,56vh);border-radius:20px;overflow:hidden;background:#f4faf6;color:#142a38;display:flex;flex-direction:column;border:1px solid rgba(255,255,255,.28);box-shadow:0 22px 58px rgba(0,0,0,.44)}
  .slide-head{padding:9px 12px;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  .slide-body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column}
  .canvas-box{position:relative;flex:1;min-height:0;background:#f4faf6;touch-action:none}
  .canvas-box canvas{width:100%;height:100%;display:block;cursor:crosshair}
  .cvs-bar{padding:6px 10px;background:#142838;color:#fff;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
  .chip{height:28px;padding:0 10px;border-radius:999px;border:0;background:rgba(255,255,255,.14);color:#f2f9fa;font:600 11px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap}
  .chip.on{background:#7be6f7;color:#102432}
  .embed-frame{flex:1;width:100%;border:0;background:#0e1522}
  .front-pad{padding:16px;display:flex;flex-direction:column;gap:10px;flex:1}
  /* Touch/Mobile-only wordless liquid-glass iridescent bubble gamepad */
  #mobile-pad{position:fixed;inset:0;z-index:32;pointer-events:none;display:none}
  #mobile-pad.active{display:block}
  #mobile-pad[hidden]{display:none}
  .bubble-shell{background:radial-gradient(circle at 28% 22%,rgba(255,255,255,.72) 0%,rgba(255,255,255,.16) 24%,rgba(128,224,255,.14) 56%,rgba(232,162,255,.18) 80%,rgba(255,232,170,.24) 100%),conic-gradient(from 215deg at 50% 50%,rgba(136,225,255,.26),rgba(244,176,255,.24),rgba(255,236,168,.24),rgba(148,248,220,.26),rgba(136,225,255,.26));border:1px solid rgba(255,255,255,.52);box-shadow:inset 0 2px 5px rgba(255,255,255,.62),inset 0 -8px 16px rgba(130,198,255,.22),0 10px 26px rgba(10,16,32,.26)}
  .bubble-knob{background:radial-gradient(circle at 30% 24%,rgba(255,255,255,.92) 0%,rgba(232,248,255,.5) 36%,rgba(210,184,255,.32) 70%,rgba(255,228,176,.36) 100%);border:1.25px solid rgba(255,255,255,.78);box-shadow:inset 0 2px 6px rgba(255,255,255,.85),0 6px 16px rgba(10,18,36,.28)}
  .pad-left{position:fixed;left:14px;bottom:24px;pointer-events:auto;display:flex;align-items:center;gap:10px;touch-action:none}
  .dpad-ring{position:relative;width:118px;height:118px;border-radius:9999px;touch-action:none}
  .dpad-arm-h{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:74px;height:26px;border-radius:999px;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.42)}
  .dpad-arm-v{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:26px;height:74px;border-radius:999px;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.42)}
  .dpad-dot{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:14px;height:14px;border-radius:9999px}
  .alt-col{display:flex;flex-direction:column;gap:10px}
  .alt-btn{width:40px;height:40px;border-radius:9999px;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.92);cursor:pointer;touch-action:none}
  .pad-right{position:fixed;right:14px;bottom:24px;pointer-events:auto;touch-action:none}
  .joy-ring{position:relative;width:118px;height:118px;border-radius:9999px;touch-action:none}
  .joy-knob{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:9999px;pointer-events:none}
</style>
</head>
<body>
<div id="stage3d"></div>

<nav id="sky-line" aria-label="TALON Sky Controls"></nav>

<div id="pip-box" class="pip-box" hidden>
  <div class="pip-tools">
    <button id="pip-shape" class="pip-ico" type="button" title="Shape">◇</button>
    <button id="pip-size" class="pip-ico" type="button" title="Size">⤢</button>
    <button id="pip-close" class="pip-ico" type="button" title="Close">✕</button>
  </div>
  <div id="pip-mask" class="pip-mask">
    <video id="pip-vid" class="pip-vid" autoplay playsinline muted></video>
  </div>
</div>

<div id="remote-pip-box" class="pip-box" style="right:auto;left:18px" hidden>
  <div class="pip-tools">
    <button id="rpip-shape" class="pip-ico" type="button" title="Shape">◇</button>
    <button id="rpip-size" class="pip-ico" type="button" title="Size">⤢</button>
    <button id="rpip-close" class="pip-ico" type="button" title="Close">✕</button>
  </div>
  <div id="rpip-mask" class="pip-mask">
    <video id="remote-pip-vid" class="pip-vid" style="transform:none" autoplay playsinline></video>
  </div>
</div>

<div id="card-anchor" class="card-anchor" hidden>
  <div id="slide-card" class="slide-card"></div>
</div>

<div id="mobile-pad" aria-hidden="true">
  <div class="pad-left">
    <div id="dpad-ring" class="dpad-ring bubble-shell">
      <div class="dpad-arm-h"></div>
      <div class="dpad-arm-v"></div>
      <div id="dpad-dot" class="dpad-dot bubble-knob"></div>
    </div>
    <div class="alt-col">
      <button id="alt-up" class="alt-btn bubble-shell" type="button" aria-label="Up">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>
      </button>
      <button id="alt-dn" class="alt-btn bubble-shell" type="button" aria-label="Down">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
      </button>
    </div>
  </div>
  <div class="pad-right">
    <div id="joy-ring" class="joy-ring bubble-shell">
      <div id="joy-knob" class="joy-knob bubble-knob"></div>
    </div>
  </div>
</div>

<div id="datum-key" hidden style="position:fixed;inset:0;z-index:45;cursor:pointer;background:radial-gradient(circle at 50% 50%,rgba(7,12,24,.38),rgba(5,10,20,.64));user-select:none">
  <svg viewBox="0 0 1440 900" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none">
    <defs>
      <marker id="dk-c" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5L11 6 1 10.5 3.4 6Z" fill="#5be8ff"/></marker>
      <marker id="dk-v" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5L11 6 1 10.5 3.4 6Z" fill="#c5a3ff"/></marker>
      <marker id="dk-r" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5L11 6 1 10.5 3.4 6Z" fill="#fb7185"/></marker>
      <marker id="dk-b" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M1 1.5L11 6 1 10.5 3.4 6Z" fill="#60a5fa"/></marker>
    </defs>
    <polyline points="720,108 720,30" fill="none" stroke="#5be8ff" stroke-width="2.5" marker-end="url(#dk-c)"/>
    <polyline points="340,455 570,455" fill="none" stroke="#c5a3ff" stroke-width="2.5" marker-end="url(#dk-v)"/>
    <polyline points="1140,265 1040,265" fill="none" stroke="#fb7185" stroke-width="2.5" marker-end="url(#dk-r)"/>
    <polyline points="380,755 710,675" fill="none" stroke="#60a5fa" stroke-width="2.5" marker-end="url(#dk-b)"/>
  </svg>
  <div style="position:absolute;left:50%;top:13%;transform:translateX(-50%);text-align:center;color:#fff;text-shadow:0 3px 16px rgba(0,0,0,.95)"><div style="font:700 11px ui-monospace,monospace;letter-spacing:.22em;color:#5be8ff">SKY DOCK</div><div style="font:900 22px system-ui,sans-serif">CALL · CARDS · 9 WORLDS · DECK · SPACE</div></div>
  <div style="position:absolute;left:4%;top:48%;transform:translateY(-50%);color:#fff;text-shadow:0 3px 16px rgba(0,0,0,.95)"><div style="font:700 11px ui-monospace,monospace;letter-spacing:.22em;color:#c5a3ff">360° DECK</div><div style="font:900 22px system-ui,sans-serif">CLICK TO OPEN</div></div>
  <div style="position:absolute;right:4%;top:29%;transform:translateY(-50%);text-align:right;color:#fff;text-shadow:0 3px 16px rgba(0,0,0,.95)"><div style="font:700 11px ui-monospace,monospace;letter-spacing:.22em;color:#fb7185">6 FIXED HORIZON SLOTS</div><div style="font:900 22px system-ui,sans-serif">SHIFT+CLICK TO DOCK</div></div>
  <div style="position:absolute;left:4%;bottom:11%;color:#fff;text-shadow:0 3px 16px rgba(0,0,0,.95)"><div style="font:700 11px ui-monospace,monospace;letter-spacing:.22em;color:#60a5fa">FLIGHT &amp; FAR PIANO</div><div style="font:900 20px system-ui,sans-serif">ARROWS · SPACE UP · SPACE+↓ DOWN</div></div>
  <div style="position:absolute;right:4%;bottom:11%;text-align:right;color:#fff;text-shadow:0 3px 16px rgba(0,0,0,.95)"><div style="font:700 11px ui-monospace,monospace;letter-spacing:.22em;color:#fdba74">AMBIENT &amp; KEY</div><div style="font:900 20px system-ui,sans-serif">SHIFT+M CLASSICS · [I] CLOSE</div></div>
</div>
<div id="amb-whisper" hidden style="position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:44;pointer-events:none;font:600 12.5px ui-monospace,monospace;letter-spacing:.08em;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.95)"></div>

<button id="fs-exit" class="fs-exit" type="button" title="Exit Full Screen" hidden>
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>
</button>

<script id="talon-data" type="application/json">${safeJsonForScript(configPayload)}</script>
<script type="module">
import * as THREE from 'https://esm.sh/three@0.170.0';
import { joinRoom } from 'https://esm.sh/trystero@0.22.0';

const CFG = JSON.parse(document.getElementById('talon-data').textContent);
const STAGE = {
  autoRotate: false, colorSchemeIndex: 0, floorIndex: 5,
  cardScale: 1, cardKerning: 1, cardRadius: 26, cardElevation: 0,
  horizonCards: [], showGlassOrbs: true, showPianoShrine: true, chimeVolume: 0.45,
  ...CFG.stage
};
const DECK = CFG.deck.map(c => ({ ...c }));
let activeCard = null, activeInst = -1, activeTab = 'main';
let skySection = 'root', fullScreen = false;
let canvasTool = 'ink', canvasColor = '#151820';
let room = null, roomCode = (location.hash.replace(/^#/, '') || CFG.roomCode || '').trim();
let micStream = null, camStream = null, scrStream = null;
let micOn = false, camOn = false, scrOn = false, pipDocked = false;
let pipShapeIdx = 0, pipSizeIdx = 1;
const PIP_SHAPES = ['circle', 'rect', 'square', 'hex', 'diamond'];
const PIP_SIZES = [160, 220, 320];
let peers = new Map();
let sendStage = null, sendCard = null, sendOrb = null;
const padInput = { moveX: 0, moveZ: 0, moveY: 0, orbitX: 0, orbitY: 0 };

function activeScheme() {
  const presets = CFG.worldPresets || (CFG.styles[0] && CFG.styles[0].schemes) || [];
  return presets[STAGE.colorSchemeIndex || 0] || presets[0] || {
    skyColors: CFG.moods[0].colors,
    tones: CFG.moods[0].colors,
    sandColors: ['#36b4d2', '#d7eedb', '#f2fff9'],
    floorMode: 5
  };
}
const $ = id => document.getElementById(id);

// Procedural WebAudio for Floor Musical Piano Cards & Glass Orbs
let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
    const C = window.AudioContext || window.webkitAudioContext;
    audioCtx = new C();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
const PRESETS = ['01 Felt Piano', '02 80s DX Keys', '03 80s Organ', '04 Celestial Harp', '05 Analog Synth', '06 80s Brass', '07 Glass Marimba', '08 Dream Choir'];
let presetIdx = 0;
function synthVoice(ctx, dest, hz, t0, dur, vel, isAmb) {
  const p = presetIdx;
  if (p === 1) {
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), e = ctx.createGain();
    c.type = 'sine'; c.frequency.setValueAtTime(hz, t0);
    m.type = 'sine'; m.frequency.setValueAtTime(hz * (hz < 300 ? 2 : 7), t0);
    mg.gain.setValueAtTime(hz * (isAmb ? 1.15 : 2.0), t0);
    mg.gain.exponentialRampToValueAtTime(Math.max(1, hz * 0.04), t0 + Math.min(0.45, dur * 0.35));
    e.gain.setValueAtTime(0.0001, t0); e.gain.linearRampToValueAtTime(vel, t0 + 0.014); e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    m.connect(mg); mg.connect(c.frequency); c.connect(e); e.connect(dest);
    c.start(t0); m.start(t0); c.stop(t0 + dur + 0.06); m.stop(t0 + dur + 0.06);
  } else if (p === 2) {
    const b = ctx.createGain(), sus = Math.min(dur * 0.72, 1.4);
    b.gain.setValueAtTime(0.0001, t0); b.gain.linearRampToValueAtTime(vel * 0.72, t0 + 0.02); b.gain.setValueAtTime(vel * 0.62, t0 + sus); b.gain.exponentialRampToValueAtTime(0.0001, t0 + sus + 0.42);
    b.connect(dest);
    [[0.5, 0.28], [1, 0.55], [2, 0.32], [3, 0.14]].forEach(([r, l]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = r === 1 ? 'triangle' : 'sine'; o.frequency.setValueAtTime(hz * r, t0); g.gain.setValueAtTime(l, t0);
      o.connect(g); g.connect(b); o.start(t0); o.stop(t0 + sus + 0.48);
    });
  } else if (p === 3) {
    const f = ctx.createBiquadFilter(), e = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(Math.min(7200, hz * 9), t0); f.frequency.exponentialRampToValueAtTime(Math.max(460, hz * 2), t0 + dur * 0.85);
    e.gain.setValueAtTime(0.0001, t0); e.gain.linearRampToValueAtTime(vel * 1.05, t0 + 0.008); e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 1.15);
    f.connect(e); e.connect(dest);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o1.type = 'triangle'; o1.frequency.setValueAtTime(hz, t0); o2.type = 'sine'; o2.frequency.setValueAtTime(hz * 2, t0);
    g2.gain.setValueAtTime(0.35, t0); o1.connect(f); o2.connect(g2); g2.connect(f);
    o1.start(t0); o2.start(t0); o1.stop(t0 + dur * 1.2); o2.stop(t0 + dur * 0.6);
  } else if (p === 4 || p === 5) {
    const f = ctx.createBiquadFilter(), e = ctx.createGain();
    f.type = 'lowpass'; f.Q.value = p === 4 ? 3.2 : 1.6;
    if (p === 5) { f.frequency.setValueAtTime(Math.max(180, hz), t0); f.frequency.exponentialRampToValueAtTime(Math.min(3400, hz * 4.8), t0 + 0.35); f.frequency.exponentialRampToValueAtTime(Math.max(220, hz * 1.3), t0 + dur); }
    else { f.frequency.setValueAtTime(Math.min(4800, hz * 6), t0); f.frequency.exponentialRampToValueAtTime(Math.max(240, hz * 1.4), t0 + dur * 0.72); }
    e.gain.setValueAtTime(0.0001, t0); e.gain.linearRampToValueAtTime(vel * 0.6, t0 + (p === 5 ? 0.22 : 0.025)); e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    f.connect(e); e.connect(dest);
    [-8, 8].forEach(det => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz, t0); o.detune.setValueAtTime(det, t0); o.connect(f); o.start(t0); o.stop(t0 + dur + 0.08); });
  } else if (p === 6) {
    const e = ctx.createGain(), sd = Math.min(dur * 0.7, 1.2);
    e.gain.setValueAtTime(0.0001, t0); e.gain.linearRampToValueAtTime(vel, t0 + 0.006); e.gain.exponentialRampToValueAtTime(0.0001, t0 + sd); e.connect(dest);
    const o1 = ctx.createOscillator(), o4 = ctx.createOscillator(), g4 = ctx.createGain();
    o1.type = 'sine'; o1.frequency.setValueAtTime(hz, t0); o4.type = 'sine'; o4.frequency.setValueAtTime(hz * 4, t0); g4.gain.setValueAtTime(0.3, t0);
    o1.connect(e); o4.connect(g4); g4.connect(e); o1.start(t0); o4.start(t0); o1.stop(t0 + sd + 0.05); o4.stop(t0 + 0.2);
  } else if (p === 7) {
    const f = ctx.createBiquadFilter(), e = ctx.createGain();
    f.type = 'bandpass'; f.frequency.setValueAtTime(Math.max(420, Math.min(1450, hz * 2.2)), t0); f.Q.value = 1.3;
    e.gain.setValueAtTime(0.0001, t0); e.gain.linearRampToValueAtTime(vel * 1.05, t0 + 0.26); e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 1.2);
    f.connect(e); e.connect(dest);
    [['triangle', -6], ['sine', 6]].forEach(([w, det]) => { const o = ctx.createOscillator(); o.type = w; o.frequency.setValueAtTime(hz, t0); o.detune.setValueAtTime(det, t0); o.connect(f); o.start(t0); o.stop(t0 + dur * 1.25); });
  } else {
    const f = ctx.createBiquadFilter(), e = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(Math.min(5000, hz * 6.5), t0); f.frequency.exponentialRampToValueAtTime(Math.max(400, hz * 2), t0 + dur * 0.85);
    e.gain.setValueAtTime(0.0001, t0); e.gain.linearRampToValueAtTime(vel, t0 + (isAmb ? 0.04 : 0.012)); e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    f.connect(e); e.connect(dest);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o1.type = 'triangle'; o1.frequency.setValueAtTime(hz, t0); o2.type = 'sine'; o2.frequency.setValueAtTime(hz * 2.002, t0); g2.gain.setValueAtTime(0.24, t0);
    o1.connect(f); o2.connect(g2); g2.connect(f); o1.start(t0); o2.start(t0); o1.stop(t0 + dur + 0.06); o2.stop(t0 + dur + 0.06);
  }
}
function playMusicalNote(noteIdx) {
  const vol = STAGE.chimeVolume ?? 0.45;
  if (vol <= 0.01) return;
  const ctx = getAudioCtx(); if (!ctx) return;
  const clamped = ((noteIdx % 48) + 48) % 48;
  const freq = 130.8128 * Math.pow(2, clamped / 12);
  const now = ctx.currentTime;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.32 * vol, now); g.connect(ctx.destination);
  synthVoice(ctx, g, freq, now, 2.2, 0.9, false);
}
function playOrbChime(idx) {
  const vol = STAGE.chimeVolume ?? 0.45;
  if (vol <= 0.01) return;
  const ctx = getAudioCtx(); if (!ctx) return;
  const now = ctx.currentTime;
  const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  const f = scale[idx % scale.length];
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = 'sine'; osc.frequency.setValueAtTime(f, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.08 * vol, now + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
  osc.connect(g); g.connect(ctx.destination);
  osc.start(now); osc.stop(now + 1.35);
}

let ambIdx = -1, ambStep = 0, ambTimer = null, ambWhisperTimer = null;
function showWhisper(txt) {
  const w = $('amb-whisper');
  w.textContent = txt;
  w.hidden = false;
  if (ambWhisperTimer) clearTimeout(ambWhisperTimer);
  ambWhisperTimer = setTimeout(() => { w.hidden = true; }, 2500);
}
function playAmbStep() {
  const tr = (CFG.ambientTracks || [])[ambIdx]; if (!tr) return;
  const ctx = getAudioCtx(); if (!ctx) return;
  const notes = tr.steps[ambStep % tr.steps.length];
  ambStep = (ambStep + 1) % tr.steps.length;
  if (!notes || !notes.length) return;
  const mv = STAGE.chimeVolume ?? 0.45;
  if (mv <= 0.005) return;
  const vol = Math.min(0.15, Math.pow(mv, 1.35) * 0.15);
  const now = ctx.currentTime;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.max(tr.cutoffHz || 1000, 2800), now);
  const mg = ctx.createGain(); mg.gain.setValueAtTime(vol, now);
  lp.connect(mg); mg.connect(ctx.destination);
  const decay = Math.min(3.4, tr.stepSec * 3.6);
  const sc = 1 / Math.max(1, Math.sqrt(notes.length));
  notes.forEach((m, i) => {
    const hz = 440 * Math.pow(2, (m - 69) / 12), t0 = now + i * 0.028;
    synthVoice(ctx, lp, hz, t0, decay, 0.42 * sc, true);
  });
}
function cycleAmbient() {
  const list = CFG.ambientTracks || [];
  if (ambTimer) { clearInterval(ambTimer); ambTimer = null; }
  if (ambIdx < list.length - 1) {
    ambIdx++; ambStep = 0; playAmbStep();
    ambTimer = setInterval(playAmbStep, Math.round(list[ambIdx].stepSec * 1000));
  } else { ambIdx = -1; }
  showWhisper(ambIdx >= 0 ? ('♪ ' + list[ambIdx].title + ' · ' + PRESETS[presetIdx]) : '♪ Ambient Classics Off');
  renderSkyLine();
}
function cyclePreset() {
  presetIdx = (presetIdx + 1) % PRESETS.length;
  if (ambIdx < 0) playMusicalNote(24);
  showWhisper('♪ ' + PRESETS[presetIdx] + ' (Shift+P next)');
  renderSkyLine();
}

const mount = $('stage3d');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
mount.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.5, 2500);
camera.position.set(0, 17, 42);

scene.add(new THREE.HemisphereLight('#eef8f6', '#2a4a58', 1.0));
const keyLight = new THREE.DirectionalLight('#fff8eb', 1.3);
keyLight.position.set(22, 34, 24);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight('#84dcff', 0.72);
rimLight.position.set(-24, 18, -20);
scene.add(rimLight);

const atlasCanvas = document.createElement('canvas');
atlasCanvas.width = CFG.atlas.width;
atlasCanvas.height = CFG.atlas.height;
const loadedImgs = new Map();

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function paintCanvasItems(ctx, items, w, h, bg) {
  ctx.fillStyle = bg || '#ffffff'; ctx.fillRect(0, 0, w, h);
  const sx = w / 960, sy = h / 640;
  const gcols = CFG.groupColors || [];
  for (const it of items || []) {
    if (it.kind === 'ink' || it.kind === 'highlighter') {
      if (!it.points || it.points.length < 2) continue;
      ctx.save(); ctx.globalAlpha = it.kind === 'highlighter' ? .34 : 1;
      ctx.strokeStyle = it.color; ctx.lineWidth = it.width * sx; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(it.points[0].x * sx, it.points[0].y * sy);
      for (let i = 1; i < it.points.length; i++) ctx.lineTo(it.points[i].x * sx, it.points[i].y * sy);
      ctx.stroke(); ctx.restore();
    } else if (it.kind === 'rect') {
      ctx.strokeStyle = it.color; ctx.lineWidth = (it.width || 3) * sx;
      ctx.strokeRect(Math.min(it.x1, it.x2) * sx, Math.min(it.y1, it.y2) * sy, Math.abs(it.x2 - it.x1) * sx, Math.abs(it.y2 - it.y1) * sy);
    } else if (it.kind === 'ellipse') {
      ctx.strokeStyle = it.color; ctx.lineWidth = (it.width || 3) * sx; ctx.beginPath();
      ctx.ellipse((it.x1 + it.x2) * .5 * sx, (it.y1 + it.y2) * .5 * sy, Math.max(2, Math.abs(it.x2 - it.x1) * .5 * sx), Math.max(2, Math.abs(it.y2 - it.y1) * .5 * sy), 0, 0, Math.PI * 2); ctx.stroke();
    } else if (it.kind === 'note') {
      ctx.fillStyle = it.bgColor || '#e4f6ee'; ctx.fillRect(it.x * sx, it.y * sy, (it.width || 220) * sx, 86 * sy);
      ctx.fillStyle = it.inkColor || '#142a38'; ctx.font = '500 ' + Math.max(8, Math.round(15 * sx)) + 'px system-ui,sans-serif';
      ctx.fillText((it.text || 'Note').slice(0, 32), (it.x + 10) * sx, (it.y + 28) * sy);
    } else if (it.kind === 'textblock') {
      const gc = gcols.find(g => g.id === it.groupColorId) || gcols[4] || { pillBgHex: '#d8eaff', inkHex: '#007aff' };
      const bx = it.x * sx, by = it.y * sy;
      const headFs = Math.max(9, Math.round(28 * sx));
      const padX = Math.max(4, 14 * sx), padY = Math.max(3, 8 * sy);
      const title = it.heading || 'Untitled';
      ctx.save();
      ctx.font = '800 ' + headFs + 'px -apple-system,BlinkMacSystemFont,"Plus Jakarta Sans",system-ui,sans-serif';
      const tw = ctx.measureText(title).width;
      const pw = Math.min(w - bx - 8 * sx, tw + padX * 2);
      const ph = headFs + padY * 2;
      ctx.fillStyle = gc.pillBgHex || '#d8eaff';
      roundRectPath(ctx, bx, by, pw, ph, Math.max(4, 11 * sx));
      ctx.fill();
      ctx.fillStyle = gc.inkHex || '#007aff';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, bx + padX, by + ph * 0.52);
      const tabTop = by + ph + 8 * sy, tabH = 26 * sy, tabW = 14 * sx;
      ctx.fillStyle = gc.pillBgHex || '#d8eaff';
      roundRectPath(ctx, bx, tabTop, tabW, tabH, Math.max(2, 6 * sx));
      ctx.fill();
      if (!it.collapsed && it.body) {
        const bodyFs = Math.max(7, Math.round(21 * sx));
        ctx.font = 'italic 600 ' + bodyFs + 'px -apple-system,BlinkMacSystemFont,"Plus Jakarta Sans",system-ui,sans-serif';
        const lines = String(it.body).split('\n').slice(0, 5);
        let maxW = 0;
        for (const ln of lines) maxW = Math.max(maxW, ctx.measureText(ln).width);
        const bw = Math.min(w - bx - 8 * sx, maxW + padX * 2);
        const lh = bodyFs * 1.3;
        const bh = lines.length * lh + padY * 1.5;
        const bodyY = tabTop + tabH + 8 * sy;
        ctx.fillStyle = gc.pillBgHex || '#d8eaff';
        roundRectPath(ctx, bx, bodyY, bw, bh, Math.max(3, 10 * sx));
        ctx.fill();
        ctx.fillStyle = gc.inkHex || '#007aff';
        ctx.textBaseline = 'top';
        lines.forEach((ln, li) => ctx.fillText(ln, bx + padX, bodyY + padY * 0.75 + li * lh));
      }
      ctx.restore();
    }
  }
}

function drawAtlas() {
  const ctx = atlasCanvas.getContext('2d');
  const cw = CFG.atlas.width / CFG.atlas.cols, ch = CFG.atlas.height / CFG.atlas.rows;
  ctx.fillStyle = '#edf7f3'; ctx.fillRect(0, 0, atlasCanvas.width, atlasCanvas.height);
  for (let i = 0; i < Math.min(CFG.atlas.count, DECK.length); i++) {
    const slide = DECK[i];
    const col = i % CFG.atlas.cols, row = Math.floor(i / CFG.atlas.cols);
    const x0 = col * cw + 6, y0 = row * ch + 6, w = cw - 12, h = ch - 12;
    const th = CFG.backThemes[slide.payloadType] || CFG.backThemes.canvas;
    ctx.save();
    ctx.fillStyle = slide.payloadType === 'canvas' ? '#ffffff' : '#f5faf6'; ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = '#1f5568'; ctx.lineWidth = 2; ctx.strokeRect(x0, y0, w, h);
    if (slide.payloadType === 'canvas') {
      ctx.save(); ctx.translate(x0 + 4, y0 + 4);
      paintCanvasItems(ctx, slide.canvas?.items || [], w - 8, h - 8, slide.canvas?.background || '#ffffff');
      ctx.restore();
    } else {
      ctx.fillStyle = th.primaryHex; ctx.fillRect(x0, y0, w, 32);
      const im = slide.front.imageSrc && loadedImgs.get(slide.front.imageSrc);
      if (im && im.complete && im.naturalWidth > 0) {
        ctx.drawImage(im, x0 + 8, y0 + 38, w - 16, h * 0.52);
      }
      ctx.fillStyle = '#142a38'; ctx.font = '600 15px Georgia,serif';
      ctx.fillText((slide.front.title || 'Card').slice(0, 18), x0 + 10, y0 + h - 18);
      ctx.fillStyle = th.secondaryHex; ctx.fillRect(x0, y0 + h - 6, w, 6);
    }
    ctx.restore();
  }
  // Clean flat per-mode radial orb light-source gradient on card backs (zero text)
  const scBack = activeScheme();
  for (const pt of ['embed', 'file', 'canvas']) {
    const th = CFG.backThemes[pt];
    const slot = th.atlasSlot, col = slot % CFG.atlas.cols, row = Math.floor(slot / CFG.atlas.cols);
    const x0 = col * cw + 6, y0 = row * ch + 6, w = cw - 12, h = ch - 12;
    ctx.save();
    ctx.fillStyle = (scBack.tones && scBack.tones[0]) || th.primaryHex;
    ctx.fillRect(x0, y0, w, h);
    const lx = x0 + w * 0.32, ly = y0 + h * 0.28;
    const rg = ctx.createRadialGradient(lx, ly, w * 0.03, lx, ly, Math.max(w, h) * 0.92);
    rg.addColorStop(0, '#ffffff');
    rg.addColorStop(0.28, (scBack.tones && scBack.tones[2]) || '#e0f7ff');
    rg.addColorStop(0.68, (scBack.tones && scBack.tones[1]) || th.secondaryHex);
    rg.addColorStop(1, (scBack.tones && scBack.tones[0]) || th.primaryHex);
    ctx.fillStyle = rg;
    ctx.fillRect(x0, y0, w, h);
    ctx.restore();
  }
  atlasTex.needsUpdate = true;
}

const atlasTex = new THREE.CanvasTexture(atlasCanvas);
atlasTex.colorSpace = THREE.SRGBColorSpace;
for (const s of DECK) {
  if (s.front.imageSrc && !loadedImgs.has(s.front.imageSrc)) {
    const im = new Image(); im.onload = drawAtlas; im.src = s.front.imageSrc; loadedImgs.set(s.front.imageSrc, im);
  }
}
drawAtlas();

const S0 = activeScheme();
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: {
    uTop: { value: new THREE.Color(S0.skyColors[0]) }, uMid: { value: new THREE.Color(S0.skyColors[1]) },
    uHor: { value: new THREE.Color(S0.skyColors[2]) }, uPaper: { value: new THREE.Color(S0.skyColors[3]) },
    uToneA: { value: new THREE.Color(S0.tones[0]) }, uToneB: { value: new THREE.Color(S0.tones[1]) },
    uToneC: { value: new THREE.Color(S0.tones[2]) }, uToneD: { value: new THREE.Color(S0.tones[3]) },
    uStyle: { value: STAGE.styleIndex }, uGrain: { value: STAGE.grain }, uTime: { value: 0 },
  },
  vertexShader: CFG.shaders.skyVs, fragmentShader: CFG.shaders.skyFs,
});
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 18), skyMat);
skyMesh.renderOrder = -3;
scene.add(skyMesh);

const floorMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: {
    uFloorMode: { value: STAGE.floorIndex ?? 5 },
    uToneA: { value: new THREE.Color(S0.tones[0]) }, uToneB: { value: new THREE.Color(S0.tones[1]) },
    uToneC: { value: new THREE.Color(S0.tones[2]) }, uToneD: { value: new THREE.Color(S0.tones[3]) },
    uSandTrough: { value: new THREE.Color((S0.sandColors && S0.sandColors[0]) || '#36b4d2') },
    uSandCrest: { value: new THREE.Color((S0.sandColors && S0.sandColors[1]) || '#d7eedb') },
    uSandSpark: { value: new THREE.Color((S0.sandColors && S0.sandColors[2]) || '#f2fff9') },
    uHor: { value: new THREE.Color(S0.skyColors[2]) }, uTime: { value: 0 },
    uOrbPos: { value: new THREE.Vector3(0, 4.0, 11) },
  },
  vertexShader: CFG.shaders.floorVs, fragmentShader: CFG.shaders.floorFs,
});
const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(128, 64), floorMat);
floorMesh.rotation.x = -Math.PI / 2; floorMesh.renderOrder = -1;
scene.add(floorMesh);

// Virginia Sylva Luminous Glass Orbs (16 instanced thin-film iridescent spheres)
const ORB_COUNT = 16;
const glassOrbGeo = new THREE.SphereGeometry(1, 20, 20);
const glassOrbMat = new THREE.MeshPhysicalMaterial({
  color: '#f2f9ff', roughness: 0.08, metalness: 0.05,
  transmission: 0.72, ior: 1.45, thickness: 1.2,
  iridescence: 1.0, iridescenceIOR: 1.35, iridescenceThicknessRange: [140, 480],
  transparent: true, opacity: 0.88,
});
const glassOrbsMesh = new THREE.InstancedMesh(glassOrbGeo, glassOrbMat, ORB_COUNT);
const orbSeeds = Array.from({ length: ORB_COUNT }, (_, i) => {
  const a = (i / ORB_COUNT) * Math.PI * 2 + 0.35;
  const r = 13 + (i % 4) * 5.2;
  return { a, r, y: 3.4 + (i % 5) * 2.6, sc: 0.72 + (i % 3) * 0.28, ph: i * 0.9, pulse: 0 };
});
scene.add(glassOrbsMesh);

// Easter-Egg Far-Horizon 360° Bubble Piano Ring (text-free blurry iridescent bubbles cycling through color wheel)
const pianoGroup = new THREE.Group();
const pianoCards = [];
const pianoMeshes = [];
const bubbleKeyGeo = new THREE.SphereGeometry(1, 20, 14);
const BUBBLE_KEY_VS = [
  'varying vec3 vNormalView;',
  'varying vec3 vViewDirView;',
  'varying vec3 vLocalPos;',
  'uniform float uPulse;',
  'void main() {',
  '  vLocalPos = position;',
  '  vec3 pos = position * (1.0 + uPulse * 0.18);',
  '  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);',
  '  vNormalView = normalize(normalMatrix * normal);',
  '  vViewDirView = normalize(-mvPos.xyz);',
  '  gl_Position = projectionMatrix * mvPos;',
  '}',
].join('\\n');
const BUBBLE_KEY_FS = [
  'precision highp float;',
  'uniform float uTime;',
  'uniform float uPhase;',
  'uniform float uIsSharp;',
  'uniform float uPulse;',
  'varying vec3 vNormalView;',
  'varying vec3 vViewDirView;',
  'varying vec3 vLocalPos;',
  'vec3 bubbleIridescence(float t) {',
  '  return 0.56 + 0.44 * cos(6.28318 * (vec3(t) + vec3(0.02, 0.31, 0.64)));',
  '}',
  'vec3 subtleWheel(float t) {',
  '  return vec3(0.78, 0.82, 0.86) + vec3(0.18, 0.17, 0.19) * cos(6.28318 * (vec3(t) + vec3(0.04, 0.35, 0.68)));',
  '}',
  'void main() {',
  '  vec3 n = normalize(vNormalView);',
  '  vec3 v = normalize(vViewDirView);',
  '  float ndotv = clamp(dot(n, v), 0.0, 1.0);',
  '  float fresnel = pow(1.0 - ndotv, 2.05);',
  '  float edgeBand = pow(1.0 - ndotv, 3.2);',
  '  float gradSpan = vLocalPos.z * 0.14 + vLocalPos.x * 0.09;',
  '  vec3 softCore = subtleWheel(uTime * 0.032 + uPhase + gradSpan);',
  '  vec3 iridRim = bubbleIridescence(fresnel * 1.55 + uPhase * 1.35 + uTime * 0.055);',
  '  vec3 glassTint = mix(softCore, vec3(0.68, 0.82, 0.96), uIsSharp * 0.35);',
  '  vec3 col = mix(glassTint, iridRim, 0.42 + fresnel * 0.56) + iridRim * edgeBand * 0.38;',
  '  vec3 l1 = normalize(vec3(-0.38, 0.78, 0.52));',
  '  vec3 l2 = normalize(vec3(0.62, 0.32, 0.68));',
  '  float spec1 = pow(max(dot(n, normalize(l1 + v)), 0.0), 52.0);',
  '  float spec2 = pow(max(dot(n, normalize(l2 + v)), 0.0), 22.0) * 0.45;',
  '  col += vec3(1.0, 0.99, 0.96) * (spec1 * 1.25 + spec2);',
  '  col += vec3(0.86, 0.97, 1.0) * uPulse * 0.82;',
  '  float alpha = clamp(mix(0.045, 0.11, uIsSharp) + fresnel * 0.74 + spec1 * 0.82 + uPulse * 0.32, 0.04, 0.94);',
  '  gl_FragColor = vec4(col, alpha);',
  '}',
].join('\\n');
const baseOctave = (CFG.pianoCards || []).slice(0, 12);
const TOTAL_PERIMETER_CARDS = 48;
const WHITE_RING_COUNT = 28;
let whiteSlot = 0;
for (let idx = 0; idx < TOTAL_PERIMETER_CARDS; idx++) {
  const base = baseOctave[idx % 12] || { isSharp: false };
  let ang;
  if (!base.isSharp) {
    ang = (whiteSlot / WHITE_RING_COUNT) * Math.PI * 2;
    whiteSlot++;
  } else {
    ang = ((whiteSlot - 0.5) / WHITE_RING_COUNT) * Math.PI * 2;
  }
  const rad = base.isSharp ? 202 : 186;
  const x = Math.sin(ang) * rad, z = -Math.cos(ang) * rad, y = base.isSharp ? 5.4 : 2.6;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: idx / TOTAL_PERIMETER_CARDS },
      uIsSharp: { value: base.isSharp ? 1.0 : 0.0 },
      uPulse: { value: 0 },
    },
    vertexShader: BUBBLE_KEY_VS,
    fragmentShader: BUBBLE_KEY_FS,
  });
  const m = new THREE.Mesh(bubbleKeyGeo, mat);
  m.scale.set(base.isSharp ? 10.6 : 16.0, base.isSharp ? 3.8 : 3.0, base.isSharp ? 14.2 : 21.5);
  m.position.set(x, y, z); m.rotation.set(0.24, -ang, 0); m.renderOrder = 2; m.userData.noteIdx = idx;
  pianoGroup.add(m); pianoMeshes.push(m);
  pianoCards.push({ mesh: m, mat, bx: x, by: y, bz: z, pulse: 0, lastTrig: 0, isSharp: base.isSharp });
}
scene.add(pianoGroup);

// Unchained Fixed World-Space Horizon Murals (anchored at world origin, up to 6 fixed slots)
const horizonGroup = new THREE.Group();
scene.add(horizonGroup);
const HORIZON_MAX = CFG.maxHorizonSlots || 6;
function rebuildHorizonMurals() {
  while (horizonGroup.children.length) {
    const ch = horizonGroup.children.pop();
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) { if (ch.material.uniforms?.uMap?.value) ch.material.uniforms.uMap.value.dispose(); ch.material.dispose(); }
  }
  const sc = activeScheme();
  const list = (STAGE.horizonCards || []).slice(0, HORIZON_MAX);
  for (let hi = 0; hi < list.length; hi++) {
    const hc = list[hi];
    const card = DECK.find(c => c.id === hc.cardId);
    if (!card) continue;
    const cvs = document.createElement('canvas'); cvs.width = 1024; cvs.height = 640;
    const ctx = cvs.getContext('2d');
    if (card.payloadType === 'canvas') {
      paintCanvasItems(ctx, card.canvas?.items || [], 1024, 640, card.canvas?.background || '#ffffff');
    } else {
      const th = CFG.backThemes[card.payloadType] || CFG.backThemes.embed;
      ctx.fillStyle = th.primaryHex; ctx.fillRect(0, 0, 1024, 640);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 54px Georgia,serif';
      ctx.fillText(card.front.title || 'Card', 64, 240);
    }
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.CylinderGeometry(148, 148, 68, 28, 1, true, -0.38, 0.76);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false,
      uniforms: {
        uMap: { value: tex }, uToneA: { value: new THREE.Color(sc.tones[0]) }, uToneB: { value: new THREE.Color(sc.tones[1]) },
        uToneC: { value: new THREE.Color(sc.tones[2]) }, uToneD: { value: new THREE.Color(sc.tones[3]) },
        uStyle: { value: STAGE.styleIndex }, uGrain: { value: STAGE.grain }, uOpacity: { value: hc.opacity ?? 0.94 },
        uActiveBloom: { value: activeCard && activeCard.id === card.id ? 1.0 : 0.0 },
        uGlowColor: { value: new THREE.Color('#5be8ff') },
        uTime: { value: 0 },
      },
      vertexShader: CFG.shaders.horizonVs, fragmentShader: CFG.shaders.horizonFs,
    });
    const slotIdx = typeof hc.slotIndex === 'number' ? hc.slotIndex : hi;
    const slotAz = typeof hc.azimuth === 'number' ? hc.azimuth : (slotIdx / HORIZON_MAX) * Math.PI * 2;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 32 + (hc.elevation || 0) * 52;
    mesh.rotation.y = slotAz + Math.PI;
    mesh.renderOrder = -2;
    mesh.userData.cardId = card.id;
    horizonGroup.add(mesh);
  }
}
rebuildHorizonMurals();

const localOrbPos = new THREE.Vector3(0, 4.0, 11);
const localOrbGroup = new THREE.Group();
const localOrbCore = new THREE.Mesh(new THREE.SphereGeometry(1.15, 24, 24), new THREE.MeshBasicMaterial({ color: '#5be2f5' }));
localOrbGroup.add(localOrbCore);
localOrbGroup.position.copy(localOrbPos);
scene.add(localOrbGroup);

const peerOrbs = new Map();
const peerOrbPalette = ['#c5a3ff', '#f9a8d4', '#7ce6c2', '#8ec5ff', '#ffe29a'];
function ensurePeerOrb(pid) {
  let entry = peerOrbs.get(pid);
  if (entry) return entry;
  const idx = peerOrbs.size;
  const col = peerOrbPalette[idx % peerOrbPalette.length];
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 20), new THREE.MeshBasicMaterial({ color: col }));
  const halo = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.52, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.48, side: THREE.DoubleSide }));
  halo.rotation.x = -Math.PI / 2;
  g.add(core); g.add(halo);
  const a = (idx + 1) * 1.35;
  const start = new THREE.Vector3(Math.sin(a) * 12, 4.5, Math.cos(a) * 12);
  g.position.copy(start);
  scene.add(g);
  entry = { group: g, target: start.clone(), phase: idx * 1.1 };
  peerOrbs.set(pid, entry);
  return entry;
}
function removePeerOrb(pid) {
  const entry = peerOrbs.get(pid);
  if (entry) { scene.remove(entry.group); peerOrbs.delete(pid); }
}

const keys = { ArrowLeft: false, ArrowRight: false, ArrowUp: false, ArrowDown: false, Space: false };
$('datum-key').onclick = () => { $('datum-key').hidden = true; };
window.addEventListener('keydown', e => {
  const tag = (document.activeElement?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); keys.Space = true; }
  else if (e.key in keys) { e.preventDefault(); keys[e.key] = true; }
  else if (e.key.toLowerCase() === 'i') { e.preventDefault(); $('datum-key').hidden = !$('datum-key').hidden; }
  else if (e.shiftKey && e.key.toLowerCase() === 'm') { e.preventDefault(); cycleAmbient(); }
  else if (e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); cyclePreset(); }
  else if (e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFullScreen(); }
  else if (e.key === 'Escape') { if (!$('datum-key').hidden) $('datum-key').hidden = true; else if (fullScreen) toggleFullScreen(); else if (activeCard) closeCard(); else if (skySection !== 'root') { skySection = 'root'; renderUI(); } }
});
window.addEventListener('keyup', e => {
  if (e.code === 'Space' || e.key === ' ') keys.Space = false;
  else if (e.key in keys) keys[e.key] = false;
});

const cardGeo = new THREE.PlaneGeometry(5.4, 7.56, 1, 4);
const cardCount = Math.min(CFG.atlas.count, Math.max(1, DECK.length));
const idxArr = new Float32Array(CFG.atlas.count);
const backArr = new Float32Array(CFG.atlas.count);
const phArr = new Float32Array(CFG.atlas.count);
for (let i = 0; i < cardCount; i++) {
  idxArr[i] = i;
  backArr[i] = (CFG.backThemes[DECK[i].payloadType] || CFG.backThemes.canvas).atlasSlot;
  phArr[i] = (i * 0.6180339) % 1;
}
cardGeo.setAttribute('aCardIdx', new THREE.InstancedBufferAttribute(idxArr, 1));
cardGeo.setAttribute('aBackIdx', new THREE.InstancedBufferAttribute(backArr, 1));
cardGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phArr, 1));

const cardMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: {
    uAtlas: { value: atlasTex },
    uToneA: { value: new THREE.Color(S0.tones[0]) }, uToneB: { value: new THREE.Color(S0.tones[1]) },
    uToneC: { value: new THREE.Color(S0.tones[2]) }, uToneD: { value: new THREE.Color(S0.tones[3]) },
    uOrbPos: { value: new THREE.Vector3(0, 4.0, 11) }, uOrbColor: { value: new THREE.Color('#5be2f5') },
    uStyle: { value: STAGE.styleIndex }, uGrain: { value: STAGE.grain },
    uTime: { value: 0 }, uWave: { value: STAGE.wave }, uFlip: { value: STAGE.faceUp ? 1 : 0 },
    uHoverSlot: { value: -1 }, uActiveSlot: { value: -1 },
  },
  vertexShader: CFG.shaders.cardVs, fragmentShader: CFG.shaders.cardFs,
});
const cardsMesh = new THREE.InstancedMesh(cardGeo, cardMat, CFG.atlas.count);
cardsMesh.count = cardCount;
cardsMesh.frustumCulled = false;
scene.add(cardsMesh);

function pose(slot, total, fm, sd) {
  const frac = slot / Math.max(1, total), shift = ((sd * 1.6180339) % 1) * Math.PI * 2;
  const sc = STAGE.cardScale || 1, kn = STAGE.cardKerning || 1, br = STAGE.cardRadius || 26, el = STAGE.cardElevation || 0;
  if (fm === 1) { const norm = total > 1 ? slot / (total - 1) - .5 : 0, sp = norm * Math.min(Math.PI * 1.85, Math.PI * .95 * kn); return [Math.sin(sp) * br, 6.2 + el + Math.cos(sp * 1.5) * 1.4, -Math.cos(sp) * br + 6, -.06, -sp, -sp * .04, 1.04 * sc]; }
  if (fm === 2) { const t = slot % 2, it = Math.floor(slot / 2), ct = Math.max(1, Math.ceil(total / 2)), a = (it / ct) * Math.PI * 2 * Math.min(1.35, kn) + t * .28 + shift * .15, r = t ? br * 1.18 : br * .88; return [Math.sin(a) * r, (t ? 12.2 : 5.6) + el, -Math.cos(a) * r, -.04, -a, 0, (t ? 1.08 : .98) * sc]; }
  if (fm === 3) { const cols = Math.min(total, Math.max(4, Math.ceil(Math.sqrt(total * 1.6)))), c = slot % cols, r = Math.floor(slot / cols); return [(c - (cols - 1) * .5) * 8.4 * kn, 5.4 + el + r * 4.4, -(br * .72) - r * 7.2 * kn, -.1, (c - (cols - 1) * .5) * -.07, 0, 1.02 * sc]; }
  const a = kn < .99 ? ((total > 1 ? slot / (total - 1) - .5 : 0) * Math.PI * 2 * kn) : frac * Math.PI * 2 + shift * .2;
  const r = br * (kn > 1 ? 1 + (kn - 1) * .45 : 1);
  return [Math.sin(a) * r, 6.2 + el + Math.sin(a * 2 + shift) * 1.1, -Math.cos(a) * r, -.05, -a, 0, sc];
}

const curP = Array.from({ length: cardCount }, (_, i) => pose(i, cardCount, STAGE.formationIndex, STAGE.dealSeed));
let goalP = curP.map(p => p.slice());
const dummy = new THREE.Object3D(), orbDummy = new THREE.Object3D(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), projVec = new THREE.Vector3();
let yaw = 0, yawT = 0, pitch = .24, pitchT = .24, drag = false, dx0 = 0, dy0 = 0, lx = 0, ly = 0, curFlip = STAGE.faceUp ? 1 : 0;

function refreshPoses() { goalP = Array.from({ length: cardCount }, (_, i) => pose(i, cardCount, STAGE.formationIndex, STAGE.dealSeed)); }
function syncSize() {
  const s = CFG.styles[STAGE.styleIndex] || CFG.styles[0];
  renderer.setPixelRatio(Math.max(0.4, Math.min(window.devicePixelRatio || 1, 2) * s.pixelScale));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.updateProjectionMatrix();
  const isTouchMobile = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (('ontouchstart' in window || navigator.maxTouchPoints > 0) && window.innerWidth <= 920);
  $('mobile-pad').classList.toggle('active', Boolean(isTouchMobile));
}
syncSize(); window.addEventListener('resize', syncSize);

(function bindMobilePad() {
  const dpad = $('dpad-ring'), ddot = $('dpad-dot');
  let dPid = null;
  function updDpad(e) {
    const r = dpad.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width * 0.42);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height * 0.42);
    const len = Math.hypot(dx, dy);
    const nx = len > 1 ? dx / len : dx, ny = len > 1 ? dy / len : dy;
    padInput.moveX = Math.abs(nx) < 0.16 ? 0 : nx;
    padInput.moveZ = Math.abs(ny) < 0.16 ? 0 : -ny;
    ddot.style.transform = 'translate(calc(-50% + ' + (nx * 24).toFixed(1) + 'px), calc(-50% + ' + (ny * 24).toFixed(1) + 'px))';
  }
  dpad.addEventListener('pointerdown', e => { e.stopPropagation(); dPid = e.pointerId; dpad.setPointerCapture(e.pointerId); updDpad(e); });
  dpad.addEventListener('pointermove', e => { if (e.pointerId === dPid) updDpad(e); });
  const endD = e => { if (e.pointerId !== dPid) return; dPid = null; padInput.moveX = 0; padInput.moveZ = 0; ddot.style.transform = 'translate(-50%,-50%)'; };
  dpad.addEventListener('pointerup', endD); dpad.addEventListener('pointercancel', endD);

  const upBtn = $('alt-up'), dnBtn = $('alt-dn');
  upBtn.addEventListener('pointerdown', e => { e.stopPropagation(); padInput.moveY = 1; });
  upBtn.addEventListener('pointerup', () => { padInput.moveY = 0; });
  upBtn.addEventListener('pointercancel', () => { padInput.moveY = 0; });
  dnBtn.addEventListener('pointerdown', e => { e.stopPropagation(); padInput.moveY = -1; });
  dnBtn.addEventListener('pointerup', () => { padInput.moveY = 0; });
  dnBtn.addEventListener('pointercancel', () => { padInput.moveY = 0; });

  const joy = $('joy-ring'), knob = $('joy-knob');
  let jPid = null;
  function updJoy(e) {
    const r = joy.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width * 0.42);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height * 0.42);
    const len = Math.hypot(dx, dy);
    const nx = len > 1 ? dx / len : dx, ny = len > 1 ? dy / len : dy;
    padInput.orbitX = Math.abs(nx) < 0.1 ? 0 : nx;
    padInput.orbitY = Math.abs(ny) < 0.1 ? 0 : ny;
    knob.style.transform = 'translate3d(' + (nx * 30).toFixed(1) + 'px,' + (ny * 30).toFixed(1) + 'px,0)';
  }
  joy.addEventListener('pointerdown', e => { e.stopPropagation(); jPid = e.pointerId; joy.setPointerCapture(e.pointerId); updJoy(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === jPid) updJoy(e); });
  const endJ = e => { if (e.pointerId !== jPid) return; jPid = null; padInput.orbitX = 0; padInput.orbitY = 0; knob.style.transform = 'translate3d(0,0,0)'; };
  joy.addEventListener('pointerup', endJ); joy.addEventListener('pointercancel', endJ);
})();

renderer.domElement.addEventListener('pointerdown', e => { drag = true; dx0 = lx = e.clientX; dy0 = ly = e.clientY; });
window.addEventListener('pointermove', e => {
  if (!drag) return;
  yawT -= (e.clientX - lx) * .0065;
  pitchT = Math.max(.06, Math.min(.82, pitchT + (e.clientY - ly) * .0045));
  lx = e.clientX; ly = e.clientY;
});
window.addEventListener('pointerup', e => {
  if (!drag) return; drag = false;
  if (Math.hypot(e.clientX - dx0, e.clientY - dy0) < 7) {
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObject(cardsMesh, false);
    if (hits.length && typeof hits[0].instanceId === 'number' && hits[0].instanceId < cardCount) {
      const inst = hits[0].instanceId;
      if (e.shiftKey) { toggleHorizon(DECK[inst]); return; }
      openCard(DECK[inst], inst);
      return;
    }
    if (STAGE.showPianoShrine !== false) {
      const ph = ray.intersectObjects(pianoMeshes, false);
      if (ph.length) {
        const ni = ph[0].object.userData.noteIdx || 0;
        if (pianoCards[ni]) pianoCards[ni].pulse = 1;
        playMusicalNote(ni);
        return;
      }
    }
    if (STAGE.showGlassOrbs !== false) {
      const oh = ray.intersectObject(glassOrbsMesh, false);
      if (oh.length && typeof oh[0].instanceId === 'number') {
        orbSeeds[oh[0].instanceId].pulse = 1;
        playOrbChime(oh[0].instanceId);
        return;
      }
    }
    const hh = ray.intersectObjects(horizonGroup.children, false);
    if (hh.length && hh[0].object.userData.cardId) {
      const cid = hh[0].object.userData.cardId;
      const idx = DECK.findIndex(c => c.id === cid);
      if (idx >= 0) { openCard(DECK[idx], idx); return; }
    }
    if (activeCard) closeCard();
  }
});

async function startOrToggleCall() {
  if (!room) {
    roomCode = roomCode || ('sky-' + Math.floor(100 + Math.random() * 900));
    location.hash = roomCode;
    try { micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }); micOn = true; } catch { micOn = false; }
    room = joinRoom({ appId: 'onaroom-lobby-papersky-v2' }, roomCode);
    const [sSt, rSt] = room.makeAction('psky');
    const [sCd, rCd] = room.makeAction('card');
    const [sOb, rOb] = room.makeAction('orb');
    sendStage = sSt; sendCard = sCd; sendOrb = sOb;
    if (micStream) room.addStream(micStream);
    if (camStream) room.addStream(camStream);
    if (scrStream) room.addStream(scrStream);
    room.onPeerJoin(pid => {
      peers.set(pid, true);
      ensurePeerOrb(pid);
      if (micStream) room.addStream(micStream, pid);
      if (camStream) room.addStream(camStream, pid);
      if (scrStream) room.addStream(scrStream, pid);
      renderUI();
    });
    room.onPeerLeave(pid => {
      peers.delete(pid);
      removePeerOrb(pid);
      if (peers.size === 0) { $('remote-pip-vid').srcObject = null; $('remote-pip-box').hidden = true; }
      renderUI();
    });
    room.onPeerStream((stream, pid) => {
      ensurePeerOrb(pid);
      if (stream.getAudioTracks().length) {
        const a = new Audio(); a.srcObject = stream; a.autoplay = true; a.play().catch(() => {});
      }
      if (stream.getVideoTracks().length) {
        const rv = $('remote-pip-vid');
        rv.srcObject = stream;
        $('remote-pip-box').hidden = false;
        applyRemotePipStyle();
        stream.getVideoTracks().forEach(t => {
          t.onended = () => { if (rv.srcObject === stream) { rv.srcObject = null; $('remote-pip-box').hidden = true; } };
        });
      }
    });
    rSt(d => { Object.assign(STAGE, d); refreshPoses(); rebuildHorizonMurals(); syncSize(); renderUI(); });
    rCd(c => { const ix = DECK.findIndex(x => x.id === c.id); if (ix >= 0) DECK[ix] = c; drawAtlas(); rebuildHorizonMurals(); if (activeCard && activeCard.id === c.id) renderSlide(); });
    rOb((pos, pid) => {
      if (pos && typeof pos.x === 'number' && typeof pos.z === 'number') {
        const o = ensurePeerOrb(pid);
        o.target.set(pos.x, pos.y ?? 4.0, pos.z);
      }
    });
    renderUI(); return;
  }
  if (micStream) { micOn = !micOn; micStream.getAudioTracks().forEach(t => t.enabled = micOn); renderUI(); }
}

function toggleHorizon(card) {
  const list = STAGE.horizonCards || [];
  if (list.some(h => h.cardId === card.id)) {
    STAGE.horizonCards = list.filter(h => h.cardId !== card.id);
  } else {
    const used = new Set(list.map((h, i) => typeof h.slotIndex === 'number' ? h.slotIndex : i));
    let slot = 0;
    while (used.has(slot) && slot < HORIZON_MAX) slot++;
    if (slot >= HORIZON_MAX) {
      const oldest = list.slice().sort((a, b) => (a.dockedAt || 0) - (b.dockedAt || 0))[0];
      slot = oldest && typeof oldest.slotIndex === 'number' ? oldest.slotIndex : 0;
      STAGE.horizonCards = list.filter(h => h.cardId !== (oldest && oldest.cardId));
    }
    STAGE.horizonCards = [
      ...(STAGE.horizonCards || []),
      { cardId: card.id, slotIndex: slot, azimuth: (slot / HORIZON_MAX) * Math.PI * 2, elevation: 0.08, opacity: 0.94, dockedAt: Date.now() },
    ];
  }
  rebuildHorizonMurals(); if (sendStage) sendStage(STAGE);
  if (activeCard && activeCard.id === card.id) renderSlide();
  renderUI();
}

function openCard(card, inst) {
  activeCard = card; activeInst = inst; activeTab = 'main';
  cardMat.uniforms.uActiveSlot.value = activeInst;
  const g = goalP[activeInst];
  if (g) {
    const dYaw = Math.atan2(-g[0], -g[2]);
    let diff = dYaw - yawT; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
    yawT += diff;
  }
  renderSlide(); renderUI();
}
function closeCard() {
  activeCard = null; activeInst = -1; cardMat.uniforms.uActiveSlot.value = -1;
  $('card-anchor').hidden = true; $('slide-card').innerHTML = ''; drawAtlas(); renderUI();
}

function renderSlide() {
  if (!activeCard) return;
  const anchor = $('card-anchor'), box = $('slide-card'); anchor.hidden = false;
  const th = CFG.backThemes[activeCard.payloadType] || CFG.backThemes.canvas;
  const inSky = (STAGE.horizonCards || []).some(h => h.cardId === activeCard.id);
  let body = '';
  if (activeCard.payloadType === 'canvas') {
    body = '<div class="canvas-box"><canvas id="live-cvs" width="960" height="640"></canvas></div>' +
      '<div class="cvs-bar">' + ['ink', 'highlighter', 'rect', 'ellipse'].map(t => '<button class="chip' + (canvasTool === t ? ' on' : '') + '" data-t="' + t + '">' + t + '</button>').join('') +
      ['#151820', '#2563eb', '#dc6324', '#158f6a'].map(c => '<button class="chip" style="background:' + c + ';width:22px;padding:0" data-c="' + c + '">&nbsp;</button>').join('') +
      '<button class="chip" id="cvs-clr">Clear</button></div>';
  } else if (activeCard.payloadType === 'embed') {
    const u = activeTab === 'wiki' && activeCard.embed?.wikiUrl ? activeCard.embed.wikiUrl : (activeCard.embed?.url || '');
    const isYt = /youtube\\.com\\/embed\\//i.test(u);
    body = '<div class="cvs-bar"><button class="chip' + (activeTab === 'main' ? ' on' : '') + '" id="tb-arc">' + (isYt ? 'Video' : 'Archive') + '</button>' +
      (activeCard.embed?.wikiUrl ? '<button class="chip' + (activeTab === 'wiki' ? ' on' : '') + '" id="tb-wiki">Wiki</button>' : '') +
      (u ? '<a class="chip" style="text-decoration:none;display:inline-flex;align-items:center" target="_blank" rel="noopener noreferrer" href="' + u + '">Open ↗</a>' : '') + '</div>' +
      (u ? '<iframe class="embed-frame" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowfullscreen src="' + u + '"></iframe>' : '<div class="front-pad"><p>No embed URL.</p></div>');
  } else {
    body = '<div class="front-pad"><pre style="white-space:pre-wrap;font:12.5px/1.6 ui-monospace,monospace">' + (activeCard.file?.textContent || activeCard.file?.name || 'File card') + '</pre></div>';
  }
  box.innerHTML = '<div class="slide-head" style="background:linear-gradient(90deg,' + th.primaryHex + ',' + th.secondaryHex + ')"><strong style="font-size:13px">' + activeCard.front.title + '</strong><div class="row"><button id="sl-hor" class="chip' + (inSky ? ' on' : '') + '" type="button">' + (inSky ? 'In Horizon' : 'Place in Horizon') + '</button><button id="sl-close" class="chip" type="button">✕</button></div></div><div class="slide-body">' + body + '</div>';
  $('sl-hor').onclick = () => toggleHorizon(activeCard);
  $('sl-close').onclick = closeCard;
  const tbArc = $('tb-arc'); if (tbArc) tbArc.onclick = () => { activeTab = 'main'; renderSlide(); };
  const tbWiki = $('tb-wiki'); if (tbWiki) tbWiki.onclick = () => { activeTab = 'wiki'; renderSlide(); };
  if (activeCard.payloadType === 'canvas') {
    box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { canvasTool = b.dataset.t; renderSlide(); });
    box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { canvasColor = b.dataset.c; renderSlide(); });
    $('cvs-clr').onclick = () => { activeCard.canvas.items = []; drawAtlas(); rebuildHorizonMurals(); renderSlide(); };
    bindCanvas($('live-cvs'), activeCard);
  }
}

function bindCanvas(cvs, card) {
  const ctx = cvs.getContext('2d'); let draft = null;
  function paint() { paintCanvasItems(ctx, draft ? [...card.canvas.items, draft] : card.canvas.items, 960, 640, card.canvas.background); }
  paint();
  const pt = e => { const r = cvs.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 960, y: (e.clientY - r.top) / r.height * 640 }; };
  cvs.onpointerdown = e => {
    e.stopPropagation(); const p = pt(e); cvs.setPointerCapture(e.pointerId);
    if (canvasTool === 'ink' || canvasTool === 'highlighter') draft = { id: 's' + Date.now(), kind: canvasTool, color: canvasColor, width: canvasTool === 'highlighter' ? 18 : 4, points: [p] };
    else draft = { id: 's' + Date.now(), kind: canvasTool, color: canvasColor, width: 3, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    paint();
  };
  cvs.onpointermove = e => { if (!draft) return; const p = pt(e); if (draft.points) draft.points.push(p); else { draft.x2 = p.x; draft.y2 = p.y; } paint(); };
  cvs.onpointerup = () => { if (!draft) return; card.canvas.items.push(draft); draft = null; paint(); drawAtlas(); if ((STAGE.horizonCards || []).some(h => h.cardId === card.id)) rebuildHorizonMurals(); if (sendCard) sendCard(card).catch(() => {}); };
}

function applyPipBoxStyle(box, mask, szIdx, shIdx) {
  const sz = PIP_SIZES[szIdx], sh = PIP_SHAPES[shIdx];
  box.style.width = sz + 'px';
  box.style.height = (sh === 'rect' ? Math.round(sz * 0.72) : sz) + 'px';
  mask.style.borderRadius = sh === 'circle' ? '9999px' : (sh === 'rect' || sh === 'square' ? '18px' : '0px');
  mask.style.clipPath = sh === 'hex' ? 'polygon(25% 4%,75% 4%,99% 50%,75% 96%,25% 96%,1% 50%)' : sh === 'diamond' ? 'polygon(50% 1%,99% 50%,50% 99%,1% 50%)' : 'none';
}
let rPipShapeIdx = 0, rPipSizeIdx = 1;
function applyPipStyle() { applyPipBoxStyle($('pip-box'), $('pip-mask'), pipSizeIdx, pipShapeIdx); }
function applyRemotePipStyle() { applyPipBoxStyle($('remote-pip-box'), $('rpip-mask'), rPipSizeIdx, rPipShapeIdx); }

async function toggleCamera() {
  if (camOn && camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; camOn = false; $('pip-vid').srcObject = scrStream || null; pipDocked = !!scrStream; renderUI(); return; }
  try { camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 }, audio: false }); camOn = true; pipDocked = true; $('pip-vid').srcObject = camStream; if (room) room.addStream(camStream); applyPipStyle(); renderUI(); } catch { camOn = false; renderUI(); }
}

async function toggleScreen() {
  if (scrOn && scrStream) { scrStream.getTracks().forEach(t => t.stop()); scrStream = null; scrOn = false; $('pip-vid').srcObject = camStream || null; pipDocked = !!camStream; renderUI(); return; }
  try { scrStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }); scrOn = true; pipDocked = true; $('pip-vid').srcObject = scrStream; if (room) room.addStream(scrStream); applyPipStyle(); renderUI(); } catch { scrOn = false; renderUI(); }
}

function toggleFullScreen() {
  fullScreen = !fullScreen;
  if (fullScreen) { skySection = 'root'; try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch {} }
  else { try { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); } catch {} }
  renderUI();
}

function renderSkyLine() {
  const nav = $('sky-line');
  nav.hidden = fullScreen;
  if (fullScreen) return;
  const sep = '<span class="sky-dot">·</span>';
  const back = '<button class="sky-item sky-back" id="sky-back" type="button">‹ Back</button>' + sep;
  if (skySection === 'root') {
    const callCls = room ? (micOn ? ' live' : ' muted') : '';
    nav.innerHTML =
      '<span class="sky-brand">TALON</span>' + sep +
      ['call', 'cards', 'style', 'deck', 'space'].map(s => '<button class="sky-item" data-sec="' + s + '" type="button">' + s[0].toUpperCase() + s.slice(1) + '</button>').join(sep) + sep +
      '<button id="h-call" class="sky-ico' + callCls + '" type="button" title="Call / Mic"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg></button>' +
      '<button id="h-cam" class="sky-ico' + (camOn ? ' cam' : '') + '" type="button" title="Camera"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg></button>' +
      '<button id="h-scr" class="sky-ico' + (scrOn ? ' live' : '') + '" type="button" title="Share Screen"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg></button>' +
      '<button id="h-pip" class="sky-ico' + (pipDocked ? ' pip' : '') + '" type="button" title="PiP"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><rect x="11" y="11" width="7" height="6" rx="1"/></svg></button>' +
      '<button id="h-fs" class="sky-ico" type="button" title="Full Screen"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg></button>' +
      (activeCard ? '<button id="h-fold" class="sky-ico" type="button" title="Fold Card"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' : '');
    nav.querySelectorAll('[data-sec]').forEach(b => b.onclick = () => { skySection = b.dataset.sec; renderSkyLine(); });
    $('h-call').onclick = startOrToggleCall;
    $('h-cam').onclick = toggleCamera;
    $('h-scr').onclick = toggleScreen;
    $('h-pip').onclick = () => { if (!camOn && !scrOn) toggleCamera(); else { pipDocked = !pipDocked; renderUI(); } };
    $('h-fs').onclick = toggleFullScreen;
    const hf = $('h-fold'); if (hf) hf.onclick = closeCard;
    return;
  }
  if (skySection === 'call') {
    nav.innerHTML = back + '<input id="rm-inp" class="sky-inp" value="' + roomCode + '" placeholder="room-code" />' + sep +
      '<button class="sky-item on" id="rm-go" type="button">' + (room ? 'Live (' + (peers.size + 1) + ')' : 'Join Call') + '</button>';
    $('rm-go').onclick = () => { roomCode = $('rm-inp').value.trim(); startOrToggleCall(); };
  } else if (skySection === 'cards') {
    nav.innerHTML = back +
      '<button class="sky-item on" id="c-deal" type="button">Deal</button>' + sep +
      '<button class="sky-item" id="c-back" type="button">' + (STAGE.faceUp ? 'Backs' : 'Fronts') + '</button>' + sep +
      CFG.formations.map((f, i) => '<button class="sky-item' + (STAGE.formationIndex === i ? ' on' : '') + '" data-fm="' + i + '" type="button">' + f.label + '</button>').join(sep) + sep +
      '<button class="sky-item' + (STAGE.autoRotate ? ' on' : '') + '" id="st-rot" type="button">Rotate ' + (STAGE.autoRotate ? 'On' : 'Off') + '</button>' + sep +
      '<label class="sky-lbl">Size <input class="sky-range" id="sl-sc" type="range" min="0.55" max="1.85" step="0.05" value="' + STAGE.cardScale + '" /></label>' + sep +
      '<label class="sky-lbl">Kern <input class="sky-range" id="sl-kn" type="range" min="0.45" max="1.8" step="0.05" value="' + STAGE.cardKerning + '" /></label>' + sep +
      '<label class="sky-lbl">Dist <input class="sky-range" id="sl-rd" type="range" min="16" max="46" step="1" value="' + STAGE.cardRadius + '" /></label>' + sep +
      '<label class="sky-lbl">Lift <input class="sky-range" id="sl-el" type="range" min="-4" max="14" step="0.5" value="' + STAGE.cardElevation + '" /></label>';
    $('c-deal').onclick = () => { STAGE.dealSeed = (STAGE.dealSeed + 1) % 999; refreshPoses(); if (sendStage) sendStage(STAGE); };
    $('c-back').onclick = () => { STAGE.faceUp = !STAGE.faceUp; if (sendStage) sendStage(STAGE); renderSkyLine(); };
    nav.querySelectorAll('[data-fm]').forEach(b => b.onclick = () => { STAGE.formationIndex = +b.dataset.fm; refreshPoses(); if (sendStage) sendStage(STAGE); renderSkyLine(); });
    $('st-rot').onclick = () => { STAGE.autoRotate = !STAGE.autoRotate; if (sendStage) sendStage(STAGE); renderSkyLine(); };
    $('sl-sc').oninput = e => { STAGE.cardScale = +e.target.value; refreshPoses(); };
    $('sl-kn').oninput = e => { STAGE.cardKerning = +e.target.value; refreshPoses(); };
    $('sl-rd').oninput = e => { STAGE.cardRadius = +e.target.value; refreshPoses(); };
    $('sl-el').oninput = e => { STAGE.cardElevation = +e.target.value; refreshPoses(); };
  } else if (skySection === 'style') {
    const presets = CFG.worldPresets || [];
    const swatches = presets.map((p, i) => {
      const isSand = p.floorMode === 5;
      const bg = isSand
        ? 'linear-gradient(180deg,' + p.swatch[0] + ' 0%,' + p.swatch[1] + ' 48%,' + p.sandColors[1] + ' 52%,' + p.sandColors[0] + ' 100%)'
        : 'radial-gradient(circle at 30% 28%,rgba(255,255,255,.88) 0%,' + p.swatch[2] + ' 26%,' + p.swatch[1] + ' 60%,' + p.swatch[0] + ' 100%)';
      return '<button class="sky-swatch' + (isSand ? ' sand' : '') + ((STAGE.colorSchemeIndex || 0) === i ? ' on' : '') + '" data-sc="' + i + '" type="button" aria-label="Preset ' + (i + 1) + '" style="background:' + bg + '"></button>';
    }).join('');
    nav.innerHTML = back + '<span class="sky-swatches">' + swatches + '</span>' + sep +
      CFG.styles.map((s, i) => '<button class="sky-item' + (STAGE.styleIndex === i ? ' on' : '') + '" data-st="' + i + '" type="button">' + s.shortLabel + '</button>').join(sep) + sep +
      '<label class="sky-lbl">Grain <input class="sky-range" id="sl-g" type="range" min="0" max="1" step="0.02" value="' + STAGE.grain + '" /></label>' + sep +
      '<label class="sky-lbl">Wave <input class="sky-range" id="sl-w" type="range" min="0" max="1" step="0.02" value="' + STAGE.wave + '" /></label>';
    nav.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => {
      const idx = +b.dataset.sc;
      const pr = presets[idx];
      STAGE.colorSchemeIndex = idx;
      if (pr) STAGE.floorIndex = pr.floorMode;
      if (sendStage) sendStage(STAGE);
      renderSkyLine();
    });
    nav.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { STAGE.styleIndex = +b.dataset.st; syncSize(); if (sendStage) sendStage(STAGE); renderSkyLine(); });
    $('sl-g').oninput = e => { STAGE.grain = +e.target.value; if (sendStage) sendStage(STAGE); };
    $('sl-w').oninput = e => { STAGE.wave = +e.target.value; if (sendStage) sendStage(STAGE); };
  } else if (skySection === 'deck') {
    nav.innerHTML = back + DECK.map((c, i) => '<button class="sky-item' + (activeInst === i ? ' on' : '') + '" data-cd="' + i + '" type="button">#' + String(c.slotNumber).padStart(2, '0') + ' ' + c.front.title.slice(0, 14) + '</button>').join(sep);
    nav.querySelectorAll('[data-cd]').forEach(b => b.onclick = () => openCard(DECK[+b.dataset.cd], +b.dataset.cd));
  } else if (skySection === 'space') {
    const ambTr = (CFG.ambientTracks || [])[ambIdx];
    nav.innerHTML = back +
      '<button class="sky-item' + (STAGE.showGlassOrbs ? ' on' : '') + '" id="sp-orbs" type="button">Glass Orbs ' + (STAGE.showGlassOrbs ? 'On' : 'Off') + '</button>' + sep +
      '<button class="sky-item' + (STAGE.showPianoShrine ? ' on' : '') + '" id="sp-piano" type="button">Far-Horizon Piano ' + (STAGE.showPianoShrine ? 'On' : 'Off') + '</button>' + sep +
      '<button class="sky-item' + (ambTr ? ' on' : '') + '" id="sp-amb" type="button">' + (ambTr ? '♪ ' + ambTr.title : 'Ambient: Off (Shift+M)') + '</button>' + sep +
      '<label class="sky-lbl">Chime <input class="sky-range" id="sl-ch" type="range" min="0" max="1" step="0.05" value="' + (STAGE.chimeVolume ?? 0.45) + '" /></label>';
    $('sp-orbs').onclick = () => { STAGE.showGlassOrbs = !STAGE.showGlassOrbs; if (sendStage) sendStage(STAGE); renderSkyLine(); };
    $('sp-piano').onclick = () => { STAGE.showPianoShrine = !STAGE.showPianoShrine; if (sendStage) sendStage(STAGE); renderSkyLine(); };
    $('sp-amb').onclick = cycleAmbient;
    $('sl-ch').oninput = e => { STAGE.chimeVolume = +e.target.value; };
  }
  const bk = $('sky-back'); if (bk) bk.onclick = () => { skySection = 'root'; renderSkyLine(); };
}

function renderUI() {
  renderSkyLine();
  $('mobile-pad').hidden = fullScreen;
  $('fs-exit').hidden = !fullScreen;
  $('pip-box').hidden = !pipDocked || (!camStream && !scrStream);
}

$('fs-exit').onclick = toggleFullScreen;
$('pip-close').onclick = () => { pipDocked = false; renderUI(); };
$('pip-shape').onclick = () => { pipShapeIdx = (pipShapeIdx + 1) % PIP_SHAPES.length; applyPipStyle(); };
$('pip-size').onclick = () => { pipSizeIdx = (pipSizeIdx + 1) % PIP_SIZES.length; applyPipStyle(); };
$('rpip-close').onclick = () => { $('remote-pip-box').hidden = true; };
$('rpip-shape').onclick = () => { rPipShapeIdx = (rPipShapeIdx + 1) % PIP_SHAPES.length; applyRemotePipStyle(); };
$('rpip-size').onclick = () => { rPipSizeIdx = (rPipSizeIdx + 1) % PIP_SIZES.length; applyRemotePipStyle(); };
applyPipStyle();
applyRemotePipStyle();
renderUI();

let prev = performance.now(), elapsed = 0, lastOrbEmit = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000)); prev = now; elapsed += dt;
  const SC = activeScheme();
  skyMat.uniforms.uTop.value.set(SC.skyColors[0]); skyMat.uniforms.uMid.value.set(SC.skyColors[1]);
  skyMat.uniforms.uHor.value.set(SC.skyColors[2]); skyMat.uniforms.uPaper.value.set(SC.skyColors[3]);
  skyMat.uniforms.uToneA.value.set(SC.tones[0]); skyMat.uniforms.uToneB.value.set(SC.tones[1]);
  skyMat.uniforms.uToneC.value.set(SC.tones[2]); skyMat.uniforms.uToneD.value.set(SC.tones[3]);
  skyMat.uniforms.uStyle.value = STAGE.styleIndex; skyMat.uniforms.uGrain.value = STAGE.grain; skyMat.uniforms.uTime.value = elapsed;

  floorMesh.visible = (STAGE.floorIndex ?? 5) > 0;
  if (floorMesh.visible) {
    floorMat.uniforms.uFloorMode.value = STAGE.floorIndex ?? 5;
    floorMat.uniforms.uToneA.value.set(SC.tones[0]); floorMat.uniforms.uToneB.value.set(SC.tones[1]);
    floorMat.uniforms.uToneC.value.set(SC.tones[2]); floorMat.uniforms.uToneD.value.set(SC.tones[3]);
    floorMat.uniforms.uSandTrough.value.set((SC.sandColors && SC.sandColors[0]) || '#36b4d2');
    floorMat.uniforms.uSandCrest.value.set((SC.sandColors && SC.sandColors[1]) || '#d7eedb');
    floorMat.uniforms.uSandSpark.value.set((SC.sandColors && SC.sandColors[2]) || '#f2fff9');
    floorMat.uniforms.uHor.value.set(SC.skyColors[2]); floorMat.uniforms.uTime.value = elapsed;
    floorMat.uniforms.uOrbPos.value.copy(localOrbPos);
  }

  glassOrbsMesh.visible = STAGE.showGlassOrbs !== false;
  if (glassOrbsMesh.visible) {
    for (let i = 0; i < ORB_COUNT; i++) {
      const o = orbSeeds[i];
      o.pulse = Math.max(0, o.pulse - dt * 1.8);
      const ang = o.a + elapsed * (0.04 + (i % 3) * 0.012);
      const y = o.y + Math.sin(elapsed * 0.9 + o.ph) * 0.85;
      orbDummy.position.set(Math.cos(ang) * o.r, y, Math.sin(ang) * o.r);
      orbDummy.scale.setScalar(o.sc * (1 + o.pulse * 0.35));
      orbDummy.updateMatrix();
      glassOrbsMesh.setMatrixAt(i, orbDummy.matrix);
    }
    glassOrbsMesh.instanceMatrix.needsUpdate = true;
  }

  pianoGroup.visible = STAGE.showPianoShrine !== false;
  if (pianoGroup.visible) {
    const orbRad = Math.hypot(localOrbPos.x, localOrbPos.z);
    for (let i = 0; i < pianoCards.length; i++) {
      const pc = pianoCards[i];
      pc.pulse = Math.max(0, pc.pulse - dt * 1.3);
      pc.mesh.position.y = pc.by + Math.sin(elapsed * 0.85 + i * 0.28) * 0.55 + pc.pulse * 8.0;
      pc.mat.uniforms.uTime.value = elapsed;
      pc.mat.uniforms.uPulse.value = pc.pulse;
      const hitR = pc.isSharp ? 15.5 : 21.0;
      if (orbRad >= 162.0 && localOrbPos.y < 26.0 && Math.hypot(localOrbPos.x - pc.bx, localOrbPos.z - pc.bz) < hitR && now - pc.lastTrig > 540) {
        pc.lastTrig = now; pc.pulse = 1; playMusicalNote(i);
      }
    }
  }

  const vy = (keys.Space && keys.ArrowDown ? -14 : (keys.Space ? 14 : 0)) + padInput.moveY * 14;
  const moveF = ((keys.ArrowUp ? 1 : 0) - (!keys.Space && keys.ArrowDown ? 1 : 0)) + padInput.moveZ;
  const moveR = ((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)) + padInput.moveX;
  if (Math.abs(moveF) > 0.01 || Math.abs(moveR) > 0.01 || Math.abs(vy) > 0.01) {
    const curR = Math.hypot(localOrbPos.x, localOrbPos.z);
    const spd = 16 * (curR > 48 ? 2.75 : 1.0) * dt;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    localOrbPos.x += (fx * moveF + rx * moveR) * spd;
    localOrbPos.y = Math.max(1.8, Math.min(34, localOrbPos.y + vy * dt));
    localOrbPos.z += (fz * moveF + rz * moveR) * spd;
    const dist = Math.hypot(localOrbPos.x, localOrbPos.z);
    if (dist > 214) { localOrbPos.x = (localOrbPos.x / dist) * 214; localOrbPos.z = (localOrbPos.z / dist) * 214; }
    if (sendOrb && now - lastOrbEmit > 90) { lastOrbEmit = now; sendOrb({ x: localOrbPos.x, y: localOrbPos.y, z: localOrbPos.z }).catch(() => {}); }
  }
  localOrbGroup.position.set(localOrbPos.x, localOrbPos.y + Math.sin(elapsed * 2.1) * 0.25, localOrbPos.z);
  const peerLerp = 1 - Math.exp(-dt * 8);
  for (const po of peerOrbs.values()) {
    po.group.position.x += (po.target.x - po.group.position.x) * peerLerp;
    po.group.position.z += (po.target.z - po.group.position.z) * peerLerp;
    const ty = po.target.y + Math.sin(elapsed * 2.1 + po.phase) * 0.25;
    po.group.position.y += (ty - po.group.position.y) * peerLerp;
  }

  if (Math.abs(padInput.orbitX) > 0.01 || Math.abs(padInput.orbitY) > 0.01) {
    yawT -= padInput.orbitX * dt * 1.9;
    pitchT = Math.max(.06, Math.min(.82, pitchT + padInput.orbitY * dt * 1.15));
  }

  curFlip += ((STAGE.faceUp ? 1 : 0) - curFlip) * (1 - Math.exp(-dt * 7));
  cardMat.uniforms.uToneA.value.set(SC.tones[0]); cardMat.uniforms.uToneB.value.set(SC.tones[1]);
  cardMat.uniforms.uToneC.value.set(SC.tones[2]); cardMat.uniforms.uToneD.value.set(SC.tones[3]);
  cardMat.uniforms.uOrbPos.value.set(localOrbPos.x, localOrbPos.y + Math.sin(elapsed * 2.1) * 0.25, localOrbPos.z);
  cardMat.uniforms.uStyle.value = STAGE.styleIndex; cardMat.uniforms.uGrain.value = STAGE.grain;
  cardMat.uniforms.uWave.value = STAGE.wave; cardMat.uniforms.uTime.value = elapsed; cardMat.uniforms.uFlip.value = curFlip;

  const a = 1 - Math.exp(-dt * 6.5);
  for (let i = 0; i < cardCount; i++) {
    const c = curP[i], g = goalP[i];
    let tx = g[0], ty = g[1], tz = g[2], trx = g[3], tryy = g[4], trz = g[5], tsc = g[6];
    if (i === activeInst) { const len = Math.hypot(tx, tz) || 1; const pull = Math.min(len, 15) / len; tx *= pull; tz *= pull; ty = Math.max(13.5, g[1] + 5.5); trx = 0; trz = 0; tsc = 0.02; }
    c[0] += (tx - c[0]) * a; c[1] += (ty - c[1]) * a; c[2] += (tz - c[2]) * a;
    c[3] += (trx - c[3]) * a; c[4] += (tryy - c[4]) * a; c[5] += (trz - c[5]) * a; c[6] += (tsc - c[6]) * a;
    dummy.position.set(c[0], c[1], c[2]); dummy.rotation.set(c[3], c[4], c[5]); dummy.scale.setScalar(c[6]); dummy.updateMatrix();
    cardsMesh.setMatrixAt(i, dummy.matrix);
  }
  cardsMesh.instanceMatrix.needsUpdate = true;

  if (STAGE.autoRotate && !drag && activeInst < 0) yawT += dt * 0.065;
  yaw += (yawT - yaw) * (1 - Math.exp(-dt * 5.5)); pitch += (pitchT - pitch) * (1 - Math.exp(-dt * 5.5));
  const cdist = Math.max(36, Math.min(62, (STAGE.cardRadius || 26) + 18));
  camera.position.set(Math.sin(yaw) * Math.cos(pitch) * cdist, 6 + Math.sin(pitch) * cdist * 0.82, Math.cos(yaw) * Math.cos(pitch) * cdist);
  camera.lookAt(0, 6.2, 0);
  skyMesh.position.copy(camera.position);
  // Fixed world-space horizonGroup stays anchored at (0,0,0), with reactive bloom on the active edited card
  const bloomLerp = 1 - Math.exp(-dt * 8);
  for (let hi = 0; hi < horizonGroup.children.length; hi++) {
    const hm = horizonGroup.children[hi];
    const u = hm.material && hm.material.uniforms;
    if (!u) continue;
    const isAct = activeCard && hm.userData.cardId === activeCard.id ? 1.0 : 0.0;
    u.uActiveBloom.value += (isAct - u.uActiveBloom.value) * bloomLerp;
    u.uTime.value = elapsed;
    const scVal = 1.0 + u.uActiveBloom.value * 0.045;
    hm.scale.set(scVal, scVal, scVal);
  }

  if (activeCard && activeInst >= 0) {
    const c = curP[activeInst];
    projVec.set(c[0], c[1], c[2]).project(camera);
    const anchor = $('card-anchor');
    if (projVec.z > 1) { anchor.style.opacity = '0'; anchor.style.pointerEvents = 'none'; }
    else {
      const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth, sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
      const cx = Math.max(220, Math.min(window.innerWidth - 220, sx)), cy = Math.max(220, Math.min(window.innerHeight - 220, sy));
      anchor.style.opacity = '1'; anchor.style.pointerEvents = 'auto';
      anchor.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0) translate(-50%,-50%)';
    }
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(tick);
</script>
</body>
</html>`;
}
