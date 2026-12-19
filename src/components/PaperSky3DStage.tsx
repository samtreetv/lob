// Live 360° Paper Sky 3D Card Lobby:
// - Arrow keys move your local orb horizontally; Space flies upwards; Space + Down flies downwards (synced over P2P)
// - Selectable 3D Floor Shader (Drafting Grid, Obsidian Mirror, Studio Paper, Astrolabe Deck, or Open Sky)
// - Exact-count instanced cards with live Sizing, Kerning, Radius & Elevation placement controls
// - Clicking any card elevates and expands it right inside the 3D space (WebGL never pauses)
// - "Place in Horizon" projects any Canvas or Card as a curved panoramic mural directly onto the 360° sky dome

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AudioLevelPacket,
  CallRoomEngine,
  CallRoomSnapshot,
  CallWebRtcClarityStats,
} from '../engine/callRoomEngine';
import {
  DECK_CARD_COUNT,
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
  buildTradingCardAtlasCanvas,
  computeCardFormationPose,
  resolveActiveStyleScheme,
  syncDirtyTradingCardAtlasSlots,
} from '../engine/onaroomPaperSkyLobby';
import {
  CARD_BACK_THEMES,
  TradingCardSlide,
  renderCardToHorizonCanvas,
} from '../engine/tradingCardDeck';
import {
  SpatialInputState,
  createVirginiaGlassOrbs,
  createVirginiaPianoShrine,
  playGlassOrbChime,
  playMusicalCardNote,
} from '../engine/virginiaSylvaArtifacts';
import { sharedKeyboardPresets } from '../engine/keyboardPresetsSynth';

export interface PaperSky3DStageProps {
  lobbyState: OnaroomLobbyState;
  deck: TradingCardSlide[];
  callSnapshot: CallRoomSnapshot;
  callEngine: CallRoomEngine;
  /** Shared imperative input bridge for mobile liquid-glass gamepad (zero React re-renders) */
  spatialInputRef: React.MutableRefObject<SpatialInputState>;
  /** Currently clicked/elevated 3D card id (null when all cards are in formation) */
  activeCardId: string | null;
  /** Hides even subtle hover whisper labels when Full Screen mode is active */
  fullScreen?: boolean;
  /** Ref to the floating in-space widescreen card element projected onto the elevated 3D card */
  cardAnchorElRef: React.RefObject<HTMLDivElement | null>;
  /** Ref populated with a getter returning the current camera look azimuth (radians) for Place-in-Horizon */
  cameraAzimuthGetterRef: React.MutableRefObject<() => number>;
  onCardTriggered: (card: TradingCardSlide) => void;
  onShiftClickCard: (card: TradingCardSlide) => void;
  onClickHorizonCard: (card: TradingCardSlide, slotIndex: number) => void;
  onDismissActiveCard: () => void;
  onLocalOrbMove: (x: number, y: number, z: number) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeRadialOrbTexture(colorHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const x = c.getContext('2d');
  if (x) {
    const g = x.createRadialGradient(50, 44, 4, 64, 64, 58);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.32, colorHex);
    g.addColorStop(0.76, colorHex);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHaloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const x = c.getContext('2d');
  if (x) {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.addColorStop(0.58, 'rgba(255,255,255,0.72)');
    g.addColorStop(0.78, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNameTagTexture(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const x = c.getContext('2d');
  if (x) {
    x.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = 'rgba(10, 12, 16, 0.72)';
    x.fillText(label.slice(0, 16), 130, 34);
    x.fillStyle = '#fff9eb';
    x.fillText(label.slice(0, 16), 128, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGroundRingTexture(colorHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const x = c.getContext('2d');
  if (x) {
    x.strokeStyle = colorHex;
    x.lineWidth = 4;
    x.globalAlpha = 0.72;
    x.beginPath();
    x.arc(64, 64, 46, 0, Math.PI * 2);
    x.stroke();
    x.globalAlpha = 0.22;
    x.fillStyle = colorHex;
    x.beginPath();
    x.arc(64, 64, 44, 0, Math.PI * 2);
    x.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const PaperSky3DStage: React.FC<PaperSky3DStageProps> = ({
  lobbyState,
  deck,
  callSnapshot,
  callEngine,
  spatialInputRef,
  activeCardId,
  fullScreen = false,
  cardAnchorElRef,
  cameraAzimuthGetterRef,
  onCardTriggered,
  onShiftClickCard,
  onClickHorizonCard,
  onDismissActiveCard,
  onLocalOrbMove,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{
    title: string;
    backLabel: string;
    backColor: string;
    hint?: string;
  } | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef(lobbyState);
  stateRef.current = lobbyState;

  const deckRef = useRef(deck);
  deckRef.current = deck;

  const callRef = useRef(callSnapshot);
  callRef.current = callSnapshot;

  const activeCardIdRef = useRef<string | null>(activeCardId);
  activeCardIdRef.current = activeCardId;

  const onTriggerRef = useRef(onCardTriggered);
  onTriggerRef.current = onCardTriggered;

  const onShiftClickRef = useRef(onShiftClickCard);
  onShiftClickRef.current = onShiftClickCard;

  const onClickHorizonRef = useRef(onClickHorizonCard);
  onClickHorizonRef.current = onClickHorizonCard;

  const onDismissRef = useRef(onDismissActiveCard);
  onDismissRef.current = onDismissActiveCard;

  const onLocalOrbMoveRef = useRef(onLocalOrbMove);
  onLocalOrbMoveRef.current = onLocalOrbMove;

  // Imperative live audio levels & WebRTC clarity stats (zero React re-renders during calls!)
  const liveLevelsRef = useRef<AudioLevelPacket>(callEngine.getAudioLevels());
  const liveStatsRef = useRef<CallWebRtcClarityStats>(callEngine.getClarityStats());

  useEffect(() => {
    const unsubLevels = callEngine.subscribeLevels((pkt) => {
      liveLevelsRef.current = pkt;
    });
    const unsubStats = callEngine.subscribeStats((stats) => {
      liveStatsRef.current = stats;
    });
    return () => {
      unsubLevels();
      unsubStats();
    };
  }, [callEngine]);

  // Imperative dirty flags so deck/horizon updates never tear down WebGL
  const atlasDirtyRef = useRef(false);
  const fullAtlasResetRef = useRef(false);
  const horizonDirtyRef = useRef(true);

  useEffect(() => {
    atlasDirtyRef.current = true;
    horizonDirtyRef.current = true;
  }, [deck]);

  useEffect(() => {
    horizonDirtyRef.current = true;
  }, [lobbyState.horizonCards]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.innerHTML = '';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
      fullAtlasResetRef.current = true;
      atlasDirtyRef.current = true;
      horizonDirtyRef.current = true;
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(54, 1, 0.5, 2500);
    camera.position.set(0, 17, 42);

    // Studio PBR environment + balanced warm/cool 3-point lighting for Virginia Sylva Upright Piano Shrine
    const pmremGen = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGen.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGen.dispose();

    const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x3b352e, 0.95);
    const keyLight = new THREE.DirectionalLight(0xfff1d8, 1.35);
    keyLight.position.set(-22, 34, 24);
    const rimLight = new THREE.DirectionalLight(0x9ac6ff, 0.65);
    rimLight.position.set(28, 18, -26);
    scene.add(hemiLight, keyLight, rimLight);

    // Preload card images for dynamic 8x8 atlas & horizon murals (with dirty-slot signature cache)
    const loadedImages = new Map<string, HTMLImageElement>();
    const atlasCanvas = document.createElement('canvas');
    const slotSignatures: string[] = new Array(DECK_CARD_COUNT).fill('');
    buildTradingCardAtlasCanvas(deckRef.current, loadedImages, atlasCanvas);
    syncDirtyTradingCardAtlasSlots(atlasCanvas, deckRef.current, loadedImages, slotSignatures);

    const atlasTex = new THREE.CanvasTexture(atlasCanvas);
    atlasTex.colorSpace = THREE.SRGBColorSpace;
    atlasTex.minFilter = THREE.LinearFilter;
    atlasTex.magFilter = THREE.LinearFilter;
    atlasTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const ensureImagesLoaded = (slides: TradingCardSlide[]) => {
      let pending = false;
      for (const slide of slides) {
        const urls: (string | undefined)[] = [
          slide.front.imageSrc,
          slide.payloadType === 'canvas' ? slide.canvas.snapshotDataUrl : undefined,
          slide.payloadType === 'file' && slide.file.mimeType.startsWith('image/')
            ? slide.file.dataUrl
            : undefined,
        ];
        if (slide.payloadType === 'canvas') {
          for (const it of slide.canvas.items) {
            if (it.kind === 'image' && it.src) urls.push(it.src);
          }
        }
        for (const url of urls) {
          if (!url || loadedImages.has(url)) continue;
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            atlasDirtyRef.current = true;
            horizonDirtyRef.current = true;
          };
          img.src = url;
          loadedImages.set(url, img);
          pending = true;
        }
      }
      if (pending) {
        atlasDirtyRef.current = true;
      }
    };
    ensureImagesLoaded(deckRef.current);

    // ── DRAW CALL 1: PAPER SKY DOME ──
    const initScheme = resolveActiveStyleScheme(stateRef.current);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(initScheme.skyColors[0]) },
        uMid: { value: new THREE.Color(initScheme.skyColors[1]) },
        uHor: { value: new THREE.Color(initScheme.skyColors[2]) },
        uPaper: { value: new THREE.Color(initScheme.skyColors[3]) },
        uToneA: { value: new THREE.Color(initScheme.tones[0]) },
        uToneB: { value: new THREE.Color(initScheme.tones[1]) },
        uToneC: { value: new THREE.Color(initScheme.tones[2]) },
        uToneD: { value: new THREE.Color(initScheme.tones[3]) },
        uStyle: { value: stateRef.current.styleIndex },
        uGrain: { value: stateRef.current.grain },
        uTime: { value: 0 },
      },
      vertexShader: PAPER_SKY_LOBBY_SKY_VS,
      fragmentShader: PAPER_SKY_LOBBY_SKY_FS,
    });
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 18), skyMat);
    skyMesh.renderOrder = -3;
    scene.add(skyMesh);

    // ── SELECTABLE 3D FLOOR PLANE (Digital Sand / Open Sky) ──
    const floorGeo = new THREE.CircleGeometry(128, 64);
    const floorMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      uniforms: {
        uFloorMode: { value: stateRef.current.floorIndex ?? 5 },
        uToneA: { value: new THREE.Color(initScheme.tones[0]) },
        uToneB: { value: new THREE.Color(initScheme.tones[1]) },
        uToneC: { value: new THREE.Color(initScheme.tones[2]) },
        uToneD: { value: new THREE.Color(initScheme.tones[3]) },
        uSandTrough: { value: new THREE.Color(initScheme.sandColors[0]) },
        uSandCrest: { value: new THREE.Color(initScheme.sandColors[1]) },
        uSandSpark: { value: new THREE.Color(initScheme.sandColors[2]) },
        uHor: { value: new THREE.Color(initScheme.skyColors[2]) },
        uTime: { value: 0 },
        uOrbPos: { value: new THREE.Vector3(0, 4.0, 11) },
      },
      vertexShader: PAPER_SKY_FLOOR_VS,
      fragmentShader: PAPER_SKY_FLOOR_FS,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.renderOrder = -1;
    floorMesh.visible = (stateRef.current.floorIndex ?? 5) > 0;
    scene.add(floorMesh);

    // ── FIXED UNCHAINED SKY HORIZON MURALS (Up to 6 anchored world slots with reactive editing bloom) ──
    const horizonGroup = new THREE.Group();
    horizonGroup.position.set(0, 0, 0);
    scene.add(horizonGroup);
    // Large monumental curved screens positioned at fixed r = 148 in world space (unchained from camera/orb motion!)
    const horizonGeo = new THREE.CylinderGeometry(148, 148, 68, 28, 1, true, -0.38, 0.76);

    interface HorizonMuralEntry {
      cardId: string;
      slotIndex: number;
      azimuth: number;
      canvas: HTMLCanvasElement;
      tex: THREE.CanvasTexture;
      mat: THREE.ShaderMaterial;
      mesh: THREE.Mesh;
      bloomCur: number;
      lastSig: string;
    }
    const horizonPool = new Map<string, HorizonMuralEntry>();

    const syncHorizonMurals = (
      st: OnaroomLobbyState,
      slides: TradingCardSlide[],
      elapsedSec: number,
      dtSec: number,
    ) => {
      const placements = st.horizonCards || [];
      const editorsMap = st.horizonEditors || {};
      const activeIds = new Set<string>();
      const scheme = resolveActiveStyleScheme(st);

      for (const pl of placements) {
        const slide = slides.find((s) => s.id === pl.cardId);
        if (!slide) continue;
        activeIds.add(pl.cardId);

        let entry = horizonPool.get(pl.cardId);
        if (!entry) {
          const canvas = document.createElement('canvas');
          renderCardToHorizonCanvas(slide, loadedImages, canvas);
          const tex = new THREE.CanvasTexture(canvas);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.anisotropy = renderer.capabilities.getMaxAnisotropy();

          const mat = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            transparent: true,
            depthWrite: false,
            uniforms: {
              uMap: { value: tex },
              uToneA: { value: new THREE.Color(scheme.tones[0]) },
              uToneB: { value: new THREE.Color(scheme.tones[1]) },
              uToneC: { value: new THREE.Color(scheme.tones[2]) },
              uToneD: { value: new THREE.Color(scheme.tones[3]) },
              uStyle: { value: st.styleIndex },
              uGrain: { value: st.grain },
              uOpacity: { value: pl.opacity },
              uActiveBloom: { value: 0 },
              uGlowColor: { value: new THREE.Color('#5be8ff') },
              uTime: { value: elapsedSec },
            },
            vertexShader: PAPER_SKY_HORIZON_MURAL_VS,
            fragmentShader: PAPER_SKY_HORIZON_MURAL_FS,
          });
          const mesh = new THREE.Mesh(horizonGeo, mat);
          mesh.renderOrder = -2;
          mesh.userData = { horizonCardId: pl.cardId, horizonSlotIndex: pl.slotIndex };
          horizonGroup.add(mesh);
          entry = {
            cardId: pl.cardId,
            slotIndex: pl.slotIndex,
            azimuth: pl.azimuth,
            canvas,
            tex,
            mat,
            mesh,
            bloomCur: 0,
            lastSig: `${slide.revision}-${slide.updatedAt}-${slide.canvas.items.length}`,
          };
          horizonPool.set(pl.cardId, entry);
        } else {
          const sig = `${slide.revision}-${slide.updatedAt}-${slide.canvas.items.length}`;
          if (sig !== entry.lastSig || horizonDirtyRef.current) {
            renderCardToHorizonCanvas(slide, loadedImages, entry.canvas);
            entry.tex.needsUpdate = true;
            entry.lastSig = sig;
          }
          entry.slotIndex = pl.slotIndex;
          entry.azimuth = pl.azimuth;
          entry.mesh.userData.horizonSlotIndex = pl.slotIndex;
        }

        // Check if any lobby member currently holds the single active edit lock on this horizon card
        const activeEditors = Object.values(editorsMap).filter((ed) => ed.cardId === pl.cardId);
        const isBeingEdited = activeEditors.length > 0;
        entry.bloomCur = THREE.MathUtils.damp(entry.bloomCur, isBeingEdited ? 1.0 : 0.0, 6.5, dtSec);

        // Subtle physical bloom expansion & luminous halo when actively edited
        const radialScale = 1.0 - entry.bloomCur * 0.045;
        const heightScale = 1.0 + entry.bloomCur * 0.045;
        entry.mesh.rotation.set(0, pl.azimuth + Math.PI, 0);
        entry.mesh.position.set(0, 34 + pl.elevation * 42 + entry.bloomCur * 2.2, 0);
        entry.mesh.scale.set(radialScale, heightScale, radialScale);

        entry.mat.uniforms.uToneA.value.set(scheme.tones[0]);
        entry.mat.uniforms.uToneB.value.set(scheme.tones[1]);
        entry.mat.uniforms.uToneC.value.set(scheme.tones[2]);
        entry.mat.uniforms.uToneD.value.set(scheme.tones[3]);
        entry.mat.uniforms.uStyle.value = st.styleIndex;
        entry.mat.uniforms.uGrain.value = st.grain;
        entry.mat.uniforms.uOpacity.value = Math.min(1, pl.opacity + entry.bloomCur * 0.12);
        entry.mat.uniforms.uActiveBloom.value = entry.bloomCur;
        entry.mat.uniforms.uTime.value = elapsedSec;
        if (activeEditors[0]?.colorHex) {
          entry.mat.uniforms.uGlowColor.value.set(activeEditors[0].colorHex);
        } else {
          entry.mat.uniforms.uGlowColor.value.set('#5be8ff');
        }
      }

      for (const [id, entry] of horizonPool.entries()) {
        if (!activeIds.has(id)) {
          horizonGroup.remove(entry.mesh);
          entry.tex.dispose();
          entry.mat.dispose();
          horizonPool.delete(id);
        }
      }
      horizonDirtyRef.current = false;
    };

    // ── DRAW CALL 2: EXACT-COUNT INSTANCED TRADING CARDS (5:7 crisp gallery scale, zero duplicate clones!) ──
    const cardGeo = new THREE.PlaneGeometry(5.4, 7.56, 1, 4);
    const cardIdxArr = new Float32Array(DECK_CARD_COUNT);
    const backIdxArr = new Float32Array(DECK_CARD_COUNT);
    const phaseArr = new Float32Array(DECK_CARD_COUNT);
    for (let i = 0; i < DECK_CARD_COUNT; i++) {
      cardIdxArr[i] = i;
      const slide = deckRef.current[i % Math.max(1, deckRef.current.length)];
      backIdxArr[i] = slide ? CARD_BACK_THEMES[slide.payloadType].atlasSlot : 56;
      phaseArr[i] = (i * 0.6180339) % 1;
    }
    const cardIdxAttr = new THREE.InstancedBufferAttribute(cardIdxArr, 1);
    const backIdxAttr = new THREE.InstancedBufferAttribute(backIdxArr, 1);
    cardGeo.setAttribute('aCardIdx', cardIdxAttr);
    cardGeo.setAttribute('aBackIdx', backIdxAttr);
    cardGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseArr, 1));

    const cardMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uAtlas: { value: atlasTex },
        uToneA: { value: new THREE.Color(initScheme.tones[0]) },
        uToneB: { value: new THREE.Color(initScheme.tones[1]) },
        uToneC: { value: new THREE.Color(initScheme.tones[2]) },
        uToneD: { value: new THREE.Color(initScheme.tones[3]) },
        uOrbPos: { value: new THREE.Vector3(0, 4.0, 11) },
        uOrbColor: { value: new THREE.Color(callRef.current.myColorHex || '#f778b4') },
        uStyle: { value: stateRef.current.styleIndex },
        uGrain: { value: stateRef.current.grain },
        uTime: { value: 0 },
        uWave: { value: stateRef.current.wave },
        uFlip: { value: stateRef.current.faceUp ? 1 : 0 },
        uHoverSlot: { value: -1 },
        uActiveSlot: { value: -1 },
      },
      vertexShader: PAPER_SKY_LOBBY_CARD_VS,
      fragmentShader: PAPER_SKY_LOBBY_CARD_FS,
    });

    const cardsMesh = new THREE.InstancedMesh(cardGeo, cardMat, DECK_CARD_COUNT);
    cardsMesh.count = Math.min(DECK_CARD_COUNT, Math.max(1, deckRef.current.length));
    cardsMesh.frustumCulled = false;
    scene.add(cardsMesh);

    // ── VIRGINIA SYLVA SPATIAL SANCTUARY ADD-ONS (Luminous Glass Orbs + Central Floor Musical Piano Cards) ──
    const virginiaGlassOrbs = createVirginiaGlassOrbs();
    const virginiaPiano = createVirginiaPianoShrine();
    scene.add(virginiaGlassOrbs.mesh);
    scene.add(virginiaPiano.group);

    // ── LIVE CALL PARTICIPANT ORBS (Arrow Keys XZ + Space Up + Space+Down Down + Mobile D-Pad) ──
    const haloTex = makeHaloTexture();
    const orbGroup = new THREE.Group();
    scene.add(orbGroup);

    const groundRingGeo = new THREE.PlaneGeometry(5.6, 5.6);
    const groundRingMat = new THREE.MeshBasicMaterial({
      map: makeGroundRingTexture(callRef.current.myColorHex || '#f778b4'),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const localGroundRing = new THREE.Mesh(groundRingGeo, groundRingMat);
    localGroundRing.rotation.x = -Math.PI / 2;
    localGroundRing.position.set(0, 0.15, 11);
    orbGroup.add(localGroundRing);

    // Subtle vertical altitude tether connecting ground compass ring to floating orb
    const tetherPositions = new Float32Array([0, 0.15, 11, 0, 4.0, 11]);
    const tetherGeo = new THREE.BufferGeometry();
    tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherPositions, 3));
    const tetherMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(callRef.current.myColorHex || '#f778b4'),
      transparent: true,
      opacity: 0.42,
    });
    const altitudeTether = new THREE.Line(tetherGeo, tetherMat);
    orbGroup.add(altitudeTether);

    interface OrbEntry {
      id: string;
      colorHex: string;
      name: string;
      sp: THREE.Sprite;
      halo: THREE.Sprite;
      tag: THREE.Sprite;
      tex: THREE.CanvasTexture;
      tagTex: THREE.CanvasTexture;
    }
    const orbPool = new Map<string, OrbEntry>();

    // Arrow-key + Spacebar controllable local orb state
    const localOrbPos = new THREE.Vector3(0, 4.0, 11);
    const localOrbVel = new THREE.Vector3(0, 0, 0);
    const navKeys = { up: false, down: false, left: false, right: false, space: false };
    let lastOrbBroadcastMs = 0;
    let lastOrbColor = callRef.current.myColorHex || '#f778b4';

    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const tag = (el?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        navKeys.up = true;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        navKeys.down = true;
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navKeys.left = true;
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navKeys.right = true;
      } else if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        // Release focus from any dock button so Space smoothly pilots orb altitude
        if (tag === 'button') el?.blur();
        navKeys.space = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') navKeys.up = false;
      else if (e.key === 'ArrowDown') navKeys.down = false;
      else if (e.key === 'ArrowLeft') navKeys.left = false;
      else if (e.key === 'ArrowRight') navKeys.right = false;
      else if (e.code === 'Space' || e.key === ' ') navKeys.space = false;
    };
    const onWindowBlur = () => {
      navKeys.up = false;
      navKeys.down = false;
      navKeys.left = false;
      navKeys.right = false;
      navKeys.space = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    const syncParticipantOrbs = (elapsed: number, dt: number, curYaw: number) => {
      const snap = callRef.current;
      const liveLevels = liveLevelsRef.current;
      const pad = spatialInputRef.current;

      // Space = ascend (+Y); Space + Down = descend (-Y); plus mobile D-pad altitude droplets
      let targetVy = 0;
      if (navKeys.space && navKeys.down) {
        targetVy = -14.5;
      } else if (navKeys.space) {
        targetVy = 14.5;
      } else if (Math.abs(pad.moveY) > 0.05) {
        targetVy = pad.moveY * 14.5;
      }

      const keyForward = (navKeys.up ? 1 : 0) - (!navKeys.space && navKeys.down ? 1 : 0);
      const keyRight = (navKeys.right ? 1 : 0) - (navKeys.left ? 1 : 0);
      const moveForward = Math.max(-1, Math.min(1, keyForward + pad.moveZ));
      const moveRight = Math.max(-1, Math.min(1, keyRight + pad.moveX));
      const maxSpeed = 21;
      let targetVx = 0;
      let targetVz = 0;
      if (Math.abs(moveForward) > 0.02 || Math.abs(moveRight) > 0.02) {
        const len = Math.max(1, Math.hypot(moveForward, moveRight));
        const nf = moveForward / len;
        const nr = moveRight / len;
        const fwdX = -Math.sin(curYaw);
        const fwdZ = -Math.cos(curYaw);
        const rightX = Math.cos(curYaw);
        const rightZ = -Math.sin(curYaw);
        targetVx = (fwdX * nf + rightX * nr) * maxSpeed;
        targetVz = (fwdZ * nf + rightZ * nr) * maxSpeed;
      }

      const velDamp = 1 - Math.exp(-dt * 11);
      localOrbVel.x += (targetVx - localOrbVel.x) * velDamp;
      localOrbVel.y += (targetVy - localOrbVel.y) * velDamp;
      localOrbVel.z += (targetVz - localOrbVel.z) * velDamp;

      const curOrbR = Math.hypot(localOrbPos.x, localOrbPos.z);
      const farBoost = curOrbR > 48 ? 2.75 : 1.0;

      if (Math.hypot(localOrbVel.x, localOrbVel.y, localOrbVel.z) > 0.04) {
        localOrbPos.x += localOrbVel.x * dt * farBoost;
        localOrbPos.y = Math.max(1.8, Math.min(34.0, localOrbPos.y + localOrbVel.y * dt));
        localOrbPos.z += localOrbVel.z * dt * farBoost;
        const r = Math.hypot(localOrbPos.x, localOrbPos.z);
        if (r > 214) {
          localOrbPos.x = (localOrbPos.x / r) * 214;
          localOrbPos.z = (localOrbPos.z / r) * 214;
        }
        const nowMs = performance.now();
        if (nowMs - lastOrbBroadcastMs > 90) {
          lastOrbBroadcastMs = nowMs;
          onLocalOrbMoveRef.current(
            Math.round(localOrbPos.x * 100) / 100,
            Math.round(localOrbPos.y * 100) / 100,
            Math.round(localOrbPos.z * 100) / 100,
          );
        }

        // Glide your orb across the central floor musical piano cards to play spatial arpeggios
        if (stateRef.current.showPianoShrine !== false) {
          const hitNoteIdx = virginiaPiano.checkOrbOverCard(
            localOrbPos.x,
            localOrbPos.y,
            localOrbPos.z,
            nowMs,
          );
          if (hitNoteIdx !== null) {
            virginiaPiano.triggerCardNote(hitNoteIdx);
            playMusicalCardNote(hitNoteIdx, sharedKeyboardPresets.getMusicVolume(), snap.masterMuted);
          }
        }
      }

      const myCol = snap.myColorHex || '#f778b4';
      if (lastOrbColor !== myCol) {
        lastOrbColor = myCol;
        groundRingMat.map?.dispose();
        groundRingMat.map = makeGroundRingTexture(lastOrbColor);
        groundRingMat.needsUpdate = true;
        tetherMat.color.set(lastOrbColor);
      }

      const speedRatio = Math.min(1, Math.hypot(localOrbVel.x, localOrbVel.y, localOrbVel.z) / maxSpeed);
      const selfBobY = localOrbPos.y + Math.sin(elapsed * 1.8) * 0.3;

      localGroundRing.position.set(localOrbPos.x, 0.15, localOrbPos.z);
      localGroundRing.scale.setScalar(1 + speedRatio * 0.28);

      const posAttr = tetherGeo.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, localOrbPos.x, 0.15, localOrbPos.z);
      posAttr.setXYZ(1, localOrbPos.x, selfBobY, localOrbPos.z);
      posAttr.needsUpdate = true;
      tetherMat.opacity = Math.min(0.68, 0.18 + Math.max(0, localOrbPos.y - 2.0) * 0.03);

      const activeIds = new Set<string>();
      const participants: {
        id: string;
        name: string;
        colorHex: string;
        level: number;
        x: number;
        y: number;
        z: number;
      }[] = [
        {
          id: 'self',
          name: snap.myName || 'You',
          colorHex: myCol,
          level: snap.micActive ? liveLevels.localLevel : 0,
          x: localOrbPos.x,
          y: selfBobY,
          z: localOrbPos.z,
        },
      ];

      snap.peers.forEach((peer, idx) => {
        const livePos = callEngine.getPeerOrbPos(peer.id) || peer.orbPos;
        const a = peer.azimuthRad + elapsed * 0.08;
        const px = livePos ? livePos.x : Math.sin(a) * 14.5;
        const pz = livePos ? livePos.z : Math.cos(a) * 14.5;
        const py = (livePos ? livePos.y : 4.0) + Math.sin(elapsed * 1.6 + idx * 1.4) * 0.32;
        participants.push({
          id: peer.id,
          name: peer.name || `Guest ${idx + 1}`,
          colorHex: peer.colorHex || '#4ee6f5',
          level: peer.muted ? 0 : (liveLevels.peerLevels[peer.id] ?? 0),
          x: px,
          y: py,
          z: pz,
        });
      });

      for (let i = 0; i < participants.length; i++) {
        const p = participants[i];
        activeIds.add(p.id);
        let entry = orbPool.get(p.id);
        if (!entry) {
          const tex = makeRadialOrbTexture(p.colorHex);
          const tagTex = makeNameTagTexture(p.name);
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
          );
          const halo = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: haloTex,
              color: p.colorHex,
              transparent: true,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
              opacity: 0.22,
            }),
          );
          const tag = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthWrite: false }),
          );
          tag.scale.set(6.4, 1.6, 1);
          orbGroup.add(sp, halo, tag);
          entry = {
            id: p.id,
            colorHex: p.colorHex,
            name: p.name,
            sp,
            halo,
            tag,
            tex,
            tagTex,
          };
          orbPool.set(p.id, entry);
        } else {
          if (entry.colorHex !== p.colorHex) {
            entry.tex.dispose();
            entry.tex = makeRadialOrbTexture(p.colorHex);
            (entry.sp.material as THREE.SpriteMaterial).map = entry.tex;
            (entry.halo.material as THREE.SpriteMaterial).color.set(p.colorHex);
            entry.colorHex = p.colorHex;
          }
          if (entry.name !== p.name) {
            entry.tagTex.dispose();
            entry.tagTex = makeNameTagTexture(p.name);
            (entry.tag.material as THREE.SpriteMaterial).map = entry.tagTex;
            entry.name = p.name;
          }
        }

        const boost = Math.min(1, p.level * 1.45);
        entry.sp.position.set(p.x, p.y, p.z);
        entry.sp.scale.setScalar(4.0 * (1 + boost * 0.24));
        entry.halo.position.set(p.x, p.y, p.z);
        entry.halo.scale.setScalar(5.8 + boost * 6.2);
        (entry.halo.material as THREE.SpriteMaterial).opacity = 0.16 + boost * 0.68;
        entry.tag.position.set(p.x, p.y + 3.0, p.z);
      }

      for (const [id, entry] of orbPool.entries()) {
        if (!activeIds.has(id)) {
          orbGroup.remove(entry.sp, entry.halo, entry.tag);
          entry.tex.dispose();
          entry.tagTex.dispose();
          (entry.sp.material as THREE.SpriteMaterial).dispose();
          (entry.halo.material as THREE.SpriteMaterial).dispose();
          (entry.tag.material as THREE.SpriteMaterial).dispose();
          orbPool.delete(id);
        }
      }
    };

    // Card pose interpolation arrays (exact deck count, zero per-frame GC)
    const curPoses: number[][] = [];
    const goalPoses: number[][] = [];
    let activeCardCount = Math.min(DECK_CARD_COUNT, Math.max(1, deckRef.current.length));

    const refreshGoals = (st: OnaroomLobbyState, slides: TradingCardSlide[]) => {
      activeCardCount = Math.min(DECK_CARD_COUNT, Math.max(1, slides.length));
      cardsMesh.count = activeCardCount;

      const order = Array.from({ length: activeCardCount }, (_, i) => i);
      if (st.dealSeed > 0) {
        let s = (st.dealSeed * 9301 + 49297) % 233280;
        for (let i = order.length - 1; i > 0; i--) {
          s = (s * 9301 + 49297) % 233280;
          const j = Math.floor((s / 233280) * (i + 1));
          const tmp = order[i];
          order[i] = order[j];
          order[j] = tmp;
        }
      }

      const layout = {
        cardScale: st.cardScale ?? 1.0,
        cardKerning: st.cardKerning ?? 1.0,
        cardRadius: st.cardRadius ?? 26,
        cardElevation: st.cardElevation ?? 0,
      };

      for (let i = 0; i < activeCardCount; i++) {
        const cardSlot = order[i];
        cardIdxArr[i] = cardSlot;
        const slide = slides[cardSlot % Math.max(1, slides.length)];
        backIdxArr[i] = slide ? CARD_BACK_THEMES[slide.payloadType].atlasSlot : 56;
        const p = computeCardFormationPose(i, activeCardCount, st.formationIndex, st.dealSeed, layout);
        if (!goalPoses[i]) {
          const arr = [p.x, p.y, p.z, p.rx, p.ry, p.rz, p.scale];
          curPoses[i] = arr.slice();
          goalPoses[i] = arr.slice();
        } else {
          goalPoses[i][0] = p.x;
          goalPoses[i][1] = p.y;
          goalPoses[i][2] = p.z;
          goalPoses[i][3] = p.rx;
          goalPoses[i][4] = p.ry;
          goalPoses[i][5] = p.rz;
          goalPoses[i][6] = p.scale;
        }
      }
      cardIdxAttr.needsUpdate = true;
      backIdxAttr.needsUpdate = true;
    };

    refreshGoals(stateRef.current, deckRef.current);

    const resolveActiveInst = (cardId: string | null, slides: TradingCardSlide[]): number | null => {
      if (!cardId) return null;
      for (let i = 0; i < activeCardCount; i++) {
        const cardSlot = Math.round(cardIdxArr[i]);
        const slide = slides[cardSlot];
        if (slide && slide.id === cardId) return i;
      }
      return null;
    };

    const _dummy = new THREE.Object3D();
    const _camGoal = new THREE.Vector3();
    const _lookGoal = new THREE.Vector3(0, 6.4, 0);
    const _lookCur = new THREE.Vector3(0, 6.4, 0);
    const _elevAnchor = new THREE.Vector3();
    const _projVec = new THREE.Vector3();
    const _raycaster = new THREE.Raycaster();
    const _pointerNdc = new THREE.Vector2();

    let lastLayoutSig = '';
    let lastStyle = -1;
    let lastActiveId: string | null = null;
    let curFlip = stateRef.current.faceUp ? 1 : 0;

    // Orbit + raycast click pointer state (stays 100% live even while a widescreen card is open!)
    let yaw = 0;
    let yawTarget = 0;
    let pitch = 0.24;
    let pitchTarget = 0.24;
    let downX = 0;
    let downY = 0;
    let dragX = 0;
    let dragY = 0;
    let dragging = false;
    let movedDist = 0;
    let lastHoverCast = 0;
    let lastHoveredSlot = -1;

    cameraAzimuthGetterRef.current = () => yaw;

    const updatePointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const onDown = (e: PointerEvent) => {
      dragging = true;
      downX = e.clientX;
      downY = e.clientY;
      dragX = e.clientX;
      dragY = e.clientY;
      movedDist = 0;
    };

    const onMove = (e: PointerEvent) => {
      if (dragging) {
        const dx = e.clientX - dragX;
        const dy = e.clientY - dragY;
        movedDist += Math.hypot(dx, dy);
        yawTarget -= dx * 0.0065;
        pitchTarget = Math.max(0.05, Math.min(0.82, pitchTarget + dy * 0.0045));
        dragX = e.clientX;
        dragY = e.clientY;
        return;
      }

      const now = performance.now();
      if (now - lastHoverCast < 55) return;
      lastHoverCast = now;
      updatePointerNdc(e);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObject(cardsMesh, false);
      const curActiveInst = resolveActiveInst(activeCardIdRef.current, deckRef.current);
      if (hits.length > 0 && typeof hits[0].instanceId === 'number' && hits[0].instanceId < activeCardCount) {
        const inst = hits[0].instanceId;
        if (inst === curActiveInst) return;
        const cardSlot = Math.round(cardIdxArr[inst]);
        if (cardSlot !== lastHoveredSlot) {
          lastHoveredSlot = cardSlot;
          cardMat.uniforms.uHoverSlot.value = cardSlot;
          renderer.domElement.style.cursor = 'pointer';
          const slides = deckRef.current;
          const slide = slides[cardSlot % Math.max(1, slides.length)];
          if (slide) {
            const theme = CARD_BACK_THEMES[slide.payloadType];
            setHoveredInfo({
              title: slide.front.title,
              backLabel: theme.label,
              backColor: theme.secondaryHex,
              hint: 'Click to open · Shift+Click to dock in horizon',
            });
          }
        }
      } else {
        // Check Perimeter Piano Cards, Virginia Glass Orbs, and Fixed Horizon Murals
        const pianoHit =
          stateRef.current.showPianoShrine !== false
            ? _raycaster.intersectObjects(virginiaPiano.cardMeshes, false)
            : [];
        const orbHit =
          pianoHit.length === 0 && stateRef.current.showGlassOrbs !== false
            ? _raycaster.intersectObject(virginiaGlassOrbs.mesh, false)
            : [];
        const horizonHit =
          pianoHit.length === 0 && orbHit.length === 0 && horizonGroup.children.length > 0
            ? _raycaster.intersectObjects(horizonGroup.children, false)
            : [];

        if (pianoHit.length > 0) {
          const noteIdx = Number(pianoHit[0].object.userData?.musicalCardIndex ?? 0);
          const hoverKey = -100 - noteIdx;
          if (lastHoveredSlot !== hoverKey) {
            lastHoveredSlot = hoverKey;
            cardMat.uniforms.uHoverSlot.value = -1;
            renderer.domElement.style.cursor = 'pointer';
            setHoveredInfo({
              title: virginiaPiano.getCardLabel(noteIdx),
              backLabel: 'Outer Perimeter',
              backColor: '#58d4e8',
              hint: 'Click or glide orb to play',
            });
          }
        } else if (orbHit.length > 0) {
          if (lastHoveredSlot !== -3) {
            lastHoveredSlot = -3;
            cardMat.uniforms.uHoverSlot.value = -1;
            renderer.domElement.style.cursor = 'pointer';
            setHoveredInfo({
              title: 'Luminous Glass Orb',
              backLabel: 'Virginia Sylva',
              backColor: '#7cc4ff',
              hint: 'Click to chime',
            });
          }
        } else if (horizonHit.length > 0) {
          const hCardId = String(horizonHit[0].object.userData?.horizonCardId || '');
          const hSlot = Number(horizonHit[0].object.userData?.horizonSlotIndex ?? 0);
          const hoverKey = -400 - hSlot;
          if (lastHoveredSlot !== hoverKey) {
            lastHoveredSlot = hoverKey;
            cardMat.uniforms.uHoverSlot.value = -1;
            renderer.domElement.style.cursor = 'pointer';
            const slide = deckRef.current.find((s) => s.id === hCardId);
            const activeEditors = Object.values(stateRef.current.horizonEditors || {}).filter(
              (ed) => ed.cardId === hCardId,
            );
            setHoveredInfo({
              title: slide?.front.title || 'Horizon Card',
              backLabel: `Horizon #${hSlot + 1}`,
              backColor: activeEditors[0]?.colorHex || '#5be8ff',
              hint:
                activeEditors.length > 0
                  ? `Active: ${activeEditors.map((e) => e.name).join(', ')} · Click to edit`
                  : 'Click once to activate & edit',
            });
          }
        } else if (lastHoveredSlot !== -1) {
          lastHoveredSlot = -1;
          cardMat.uniforms.uHoverSlot.value = -1;
          renderer.domElement.style.cursor = 'grab';
          setHoveredInfo(null);
        }
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      const clickDist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (clickDist < 7 && movedDist < 10) {
        updatePointerNdc(e);
        _raycaster.setFromCamera(_pointerNdc, camera);
        const hits = _raycaster.intersectObject(cardsMesh, false);
        if (hits.length > 0 && typeof hits[0].instanceId === 'number' && hits[0].instanceId < activeCardCount) {
          const inst = hits[0].instanceId;
          const cardSlot = Math.round(cardIdxArr[inst]);
          const slides = deckRef.current;
          const slide = slides[cardSlot % Math.max(1, slides.length)];
          if (slide) {
            setHoveredInfo(null);
            cardMat.uniforms.uHoverSlot.value = -1;
            if (e.shiftKey) {
              onShiftClickRef.current(slide);
            } else {
              onTriggerRef.current(slide);
            }
          }
          return;
        }

        if (stateRef.current.showPianoShrine !== false) {
          const pianoHit = _raycaster.intersectObjects(virginiaPiano.cardMeshes, false);
          if (pianoHit.length > 0) {
            const noteIdx = Number(pianoHit[0].object.userData?.musicalCardIndex ?? 0);
            virginiaPiano.triggerCardNote(noteIdx);
            playMusicalCardNote(noteIdx, sharedKeyboardPresets.getMusicVolume(), callRef.current.masterMuted);
            return;
          }
        }

        if (stateRef.current.showGlassOrbs !== false) {
          const orbHit = _raycaster.intersectObject(virginiaGlassOrbs.mesh, false);
          if (orbHit.length > 0 && typeof orbHit[0].instanceId === 'number') {
            virginiaGlassOrbs.triggerOrbPulse(orbHit[0].instanceId);
            playGlassOrbChime(
              orbHit[0].instanceId,
              stateRef.current.chimeVolume ?? 0.45,
              callRef.current.masterMuted,
            );
            return;
          }
        }

        if (horizonGroup.children.length > 0) {
          const horizonHit = _raycaster.intersectObjects(horizonGroup.children, false);
          if (horizonHit.length > 0) {
            const hCardId = String(horizonHit[0].object.userData?.horizonCardId || '');
            const hSlot = Number(horizonHit[0].object.userData?.horizonSlotIndex ?? 0);
            const slide = deckRef.current.find((s) => s.id === hCardId);
            if (slide) {
              setHoveredInfo(null);
              const entry = horizonPool.get(hCardId);
              if (entry) {
                const targetYaw = entry.azimuth;
                const delta = Math.atan2(
                  Math.sin(targetYaw - yawTarget),
                  Math.cos(targetYaw - yawTarget),
                );
                yawTarget += delta;
                pitchTarget = Math.min(pitchTarget, 0.16);
              }
              onClickHorizonRef.current(slide, hSlot);
              return;
            }
          }
        }

        if (activeCardIdRef.current !== null) {
          onDismissRef.current();
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let lastGovernorTier: 'full' | 'balanced' | 'voice-protect' = 'full';

    const syncPixelRatio = (st: OnaroomLobbyState, govTier: 'full' | 'balanced' | 'voice-protect') => {
      const baseDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const styleScale = ONAROOM_STYLES[st.styleIndex]?.pixelScale ?? 0.8;
      const govScale = govTier === 'voice-protect' ? 0.68 : govTier === 'balanced' ? 0.85 : 1.0;
      renderer.setPixelRatio(Math.max(0.38, baseDpr * styleScale * govScale));
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };

    syncPixelRatio(stateRef.current, lastGovernorTier);
    const onResize = () => syncPixelRatio(stateRef.current, lastGovernorTier);
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // ignore optional pre-warm error
      }
    }

    let disposed = false;
    let frameId = 0;
    let prevNow = performance.now();
    let lastRenderNow = 0;
    let elapsed = 0;
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();

      // Closed-loop Call-First Frame Pacing Governor (prioritizes Opus voice over WebGL frame rate)
      const govTier = liveStatsRef.current.governorTier;
      const minFrameGapMs =
        govTier === 'voice-protect' ? 32 : govTier === 'balanced' ? 20 : 0;
      if (!isSoftwareGl && minFrameGapMs > 0 && now - lastRenderNow < minFrameGapMs) {
        frameId = requestAnimationFrame(tick);
        return;
      }
      lastRenderNow = now;

      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      const st = stateRef.current;
      const slides = deckRef.current;

      // Single-tile dirty atlas update (zero 54-tile main-thread stalls while drawing or typing!)
      if (atlasDirtyRef.current) {
        atlasDirtyRef.current = false;
        ensureImagesLoaded(slides);
        if (fullAtlasResetRef.current) {
          fullAtlasResetRef.current = false;
          slotSignatures.fill('');
          buildTradingCardAtlasCanvas(slides, loadedImages, atlasCanvas);
          syncDirtyTradingCardAtlasSlots(atlasCanvas, slides, loadedImages, slotSignatures);
          atlasTex.needsUpdate = true;
        } else {
          const changed = syncDirtyTradingCardAtlasSlots(
            atlasCanvas,
            slides,
            loadedImages,
            slotSignatures,
          );
          if (changed) {
            atlasTex.needsUpdate = true;
          }
        }
        for (let i = 0; i < activeCardCount; i++) {
          const cardSlot = Math.round(cardIdxArr[i]);
          const slide = slides[cardSlot % Math.max(1, slides.length)];
          backIdxArr[i] = slide ? CARD_BACK_THEMES[slide.payloadType].atlasSlot : 56;
        }
        backIdxAttr.needsUpdate = true;
      }

      const layoutSig = `${st.formationIndex}:${st.dealSeed}:${st.cardScale}:${st.cardKerning}:${st.cardRadius}:${st.cardElevation}:${slides.length}`;
      if (layoutSig !== lastLayoutSig) {
        lastLayoutSig = layoutSig;
        refreshGoals(st, slides);
      }
      if (st.styleIndex !== lastStyle || govTier !== lastGovernorTier) {
        lastStyle = st.styleIndex;
        lastGovernorTier = govTier;
        syncPixelRatio(st, govTier);
      }

      // Resolve exact elevated card instance by ID (immune to shuffles and deck additions!)
      const activeInst = resolveActiveInst(activeCardIdRef.current, slides);
      if (activeCardIdRef.current !== lastActiveId) {
        lastActiveId = activeCardIdRef.current;
        if (activeInst !== null && goalPoses[activeInst]) {
          const g = goalPoses[activeInst];
          const targetYaw = Math.atan2(-g[0], -g[2]);
          const delta = Math.atan2(Math.sin(targetYaw - yawTarget), Math.cos(targetYaw - yawTarget));
          yawTarget += delta;
          pitchTarget = Math.min(pitchTarget, 0.22);
        }
      }

      const scheme = resolveActiveStyleScheme(st);
      skyMat.uniforms.uTop.value.set(scheme.skyColors[0]);
      skyMat.uniforms.uMid.value.set(scheme.skyColors[1]);
      skyMat.uniforms.uHor.value.set(scheme.skyColors[2]);
      skyMat.uniforms.uPaper.value.set(scheme.skyColors[3]);
      skyMat.uniforms.uToneA.value.set(scheme.tones[0]);
      skyMat.uniforms.uToneB.value.set(scheme.tones[1]);
      skyMat.uniforms.uToneC.value.set(scheme.tones[2]);
      skyMat.uniforms.uToneD.value.set(scheme.tones[3]);
      skyMat.uniforms.uStyle.value = st.styleIndex;
      skyMat.uniforms.uGrain.value = st.grain;
      skyMat.uniforms.uTime.value = elapsed;

      // Update 3D Floor Shader (Digital Sand earth/Aruba palette + live orb ripples)
      const floorIdx = st.floorIndex ?? 5;
      floorMesh.visible = floorIdx > 0;
      if (floorMesh.visible) {
        floorMat.uniforms.uFloorMode.value = floorIdx;
        floorMat.uniforms.uToneA.value.set(scheme.tones[0]);
        floorMat.uniforms.uToneB.value.set(scheme.tones[1]);
        floorMat.uniforms.uToneC.value.set(scheme.tones[2]);
        floorMat.uniforms.uToneD.value.set(scheme.tones[3]);
        floorMat.uniforms.uSandTrough.value.set(scheme.sandColors[0]);
        floorMat.uniforms.uSandCrest.value.set(scheme.sandColors[1]);
        floorMat.uniforms.uSandSpark.value.set(scheme.sandColors[2]);
        floorMat.uniforms.uHor.value.set(scheme.skyColors[2]);
        floorMat.uniforms.uTime.value = elapsed;
        floorMat.uniforms.uOrbPos.value.copy(localOrbPos);
      }

      syncHorizonMurals(st, slides, elapsed, dt);

      curFlip = THREE.MathUtils.damp(curFlip, st.faceUp ? 1 : 0, 7, dt);
      cardMat.uniforms.uToneA.value.set(scheme.tones[0]);
      cardMat.uniforms.uToneB.value.set(scheme.tones[1]);
      cardMat.uniforms.uToneC.value.set(scheme.tones[2]);
      cardMat.uniforms.uToneD.value.set(scheme.tones[3]);
      cardMat.uniforms.uOrbPos.value.set(
        localOrbPos.x,
        localOrbPos.y + Math.sin(elapsed * 1.8) * 0.3,
        localOrbPos.z,
      );
      cardMat.uniforms.uOrbColor.value.set(callRef.current.myColorHex || '#f778b4');
      cardMat.uniforms.uStyle.value = st.styleIndex;
      cardMat.uniforms.uGrain.value = st.grain;
      cardMat.uniforms.uWave.value = prefersReducedMotion ? 0 : st.wave;
      cardMat.uniforms.uTime.value = elapsed;
      cardMat.uniforms.uFlip.value = curFlip;
      cardMat.uniforms.uActiveSlot.value =
        activeInst !== null ? Math.round(cardIdxArr[activeInst]) : -1;

      const poseAlpha = 1 - Math.exp(-dt * 7.2);
      for (let i = 0; i < activeCardCount; i++) {
        const c = curPoses[i];
        const g = goalPoses[i];

        let gx = g[0];
        let gy = g[1];
        let gz = g[2];
        let grx = g[3];
        let gry = g[4];
        let grz = g[5];
        let gs = g[6];

        if (activeInst === i) {
          const horizLen = Math.hypot(g[0], g[2]) || 1;
          const targetR = Math.min(horizLen, 15);
          gx = (g[0] / horizLen) * targetR;
          gz = (g[2] / horizLen) * targetR;
          gy = Math.max(13.5, g[1] + 5.5);
          grx = 0;
          grz = 0;
          gs = 0.02;
        }

        c[0] += (gx - c[0]) * poseAlpha;
        c[1] += (gy - c[1]) * poseAlpha;
        c[2] += (gz - c[2]) * poseAlpha;
        c[3] += (grx - c[3]) * poseAlpha;
        c[4] += (gry - c[4]) * poseAlpha;
        c[5] += (grz - c[5]) * poseAlpha;
        c[6] += (gs - c[6]) * poseAlpha;

        _dummy.position.set(c[0], c[1], c[2]);
        _dummy.rotation.set(c[3], c[4], c[5]);
        _dummy.scale.setScalar(c[6]);
        _dummy.updateMatrix();
        cardsMesh.setMatrixAt(i, _dummy.matrix);
      }
      cardsMesh.instanceMatrix.needsUpdate = true;

      // Apply mobile liquid-glass analog joystick camera orbit smoothly
      const padLook = spatialInputRef.current;
      if (Math.abs(padLook.lookX) > 0.02 || Math.abs(padLook.lookY) > 0.02) {
        yawTarget -= padLook.lookX * dt * 1.9;
        pitchTarget = Math.max(0.05, Math.min(0.82, pitchTarget + padLook.lookY * dt * 1.15));
      } else if (st.autoRotate && !dragging && !prefersReducedMotion && activeInst === null) {
        yawTarget += dt * 0.065;
      }
      yaw = THREE.MathUtils.damp(yaw, yawTarget, 5.8, dt);
      pitch = THREE.MathUtils.damp(pitch, pitchTarget, 5.8, dt);

      // Update Virginia Sylva 3D Sanctuary add-ons
      virginiaGlassOrbs.update(elapsed, dt, st.showGlassOrbs !== false, scheme.skyColors[2]);
      virginiaPiano.update(elapsed, dt, st.showPianoShrine !== false);

      syncParticipantOrbs(elapsed, dt, yaw);

      const dist = Math.max(36, Math.min(62, (st.cardRadius ?? 26) + 18));
      _camGoal.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        6 + Math.sin(pitch) * dist * 0.82,
        Math.cos(yaw) * Math.cos(pitch) * dist,
      );
      _lookGoal.set(0, activeInst !== null ? 8.6 : 5.8 + (st.cardElevation ?? 0) * 0.4, 0);

      const orbitK = 1 - Math.exp(-dt * 6.0);
      camera.position.lerp(_camGoal, orbitK);
      _lookCur.lerp(_lookGoal, orbitK);
      camera.lookAt(_lookCur);
      camera.updateMatrixWorld();

      skyMesh.position.copy(camera.position);
      // horizonGroup stays fixed at world origin (0,0,0) — unchained from camera & participant movement!

      // Project elevated 3D card anchor onto screen space, safely clamped within viewport
      const anchorEl = cardAnchorElRef.current;
      const isEditingHorizon =
        activeCardIdRef.current !== null &&
        horizonPool.has(activeCardIdRef.current) &&
        Object.values(st.horizonEditors || {}).some((ed) => ed.cardId === activeCardIdRef.current);

      if (anchorEl && activeCardIdRef.current !== null) {
        const vw = container.clientWidth || window.innerWidth;
        const vh = container.clientHeight || window.innerHeight;

        if (isEditingHorizon) {
          // Editing a fixed horizon card: hover smoothly centered in front of the glowing horizon mural
          anchorEl.style.opacity = '1';
          anchorEl.style.pointerEvents = 'auto';
          anchorEl.style.transform = `translate3d(${(vw * 0.5).toFixed(1)}px, ${(vh * 0.5).toFixed(1)}px, 0) translate(-50%, -50%) scale(1.0)`;
        } else if (activeInst !== null && curPoses[activeInst]) {
          const cp = curPoses[activeInst];
          _elevAnchor.set(cp[0], cp[1], cp[2]);
          const camDist = camera.position.distanceTo(_elevAnchor);
          _projVec.copy(_elevAnchor).project(camera);

          const rawSx = ((_projVec.x + 1) * 0.5) * vw;
          const rawSy = ((-_projVec.y + 1) * 0.5) * vh;
          const inFront = _projVec.z < 1.0 && _projVec.z > -1.0;

          if (inFront) {
            const halfW = Math.min(395, vw * 0.46);
            const halfH = Math.min(220, vh * 0.30);
            const sx = Math.max(halfW + 12, Math.min(vw - halfW - 12, rawSx));
            const sy = Math.max(halfH + 46, Math.min(vh - halfH - 54, rawSy));
            const distScale = Math.max(0.84, Math.min(1.04, 56 / Math.max(30, camDist)));
            const tiltY = Math.max(-10, Math.min(10, _projVec.x * 12));
            anchorEl.style.opacity = '1';
            anchorEl.style.pointerEvents = 'auto';
            anchorEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) perspective(1400px) rotateY(${tiltY.toFixed(1)}deg) scale(${distScale.toFixed(3)})`;
          } else {
            anchorEl.style.opacity = '0';
            anchorEl.style.pointerEvents = 'none';
          }
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      atlasTex.dispose();
      haloTex.dispose();
      groundRingGeo.dispose();
      groundRingMat.map?.dispose();
      groundRingMat.dispose();
      tetherGeo.dispose();
      tetherMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      cardGeo.dispose();
      cardMat.dispose();
      horizonGeo.dispose();
      for (const entry of horizonPool.values()) {
        entry.tex.dispose();
        entry.mat.dispose();
      }
      horizonPool.clear();
      skyMesh.geometry.dispose();
      skyMat.dispose();
      virginiaGlassOrbs.dispose();
      virginiaPiano.dispose();
      envRT.dispose();
      for (const entry of orbPool.values()) {
        entry.tex.dispose();
        entry.tagTex.dispose();
        (entry.sp.material as THREE.SpriteMaterial).dispose();
        (entry.halo.material as THREE.SpriteMaterial).dispose();
        (entry.tag.material as THREE.SpriteMaterial).dispose();
      }
      orbPool.clear();
      renderer.dispose();
    };
  }, [cardAnchorElRef, cameraAzimuthGetterRef, spatialInputRef]);

  const activeScheme = resolveActiveStyleScheme(lobbyState);
  const whisperTextClass = activeScheme.dark
    ? 'text-[#f6f3eb] [text-shadow:0_1px_10px_rgba(0,0,0,0.85)]'
    : 'text-[#16181d] [text-shadow:0_1px_10px_rgba(255,252,244,0.92)]';

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden">
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="TALON 3D Paper Sky Card Stage"
      />

      {contextLost && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#0e1116] text-[#f5f2ea] text-sm">
          Restoring 3D sky renderer…
        </div>
      )}

      {/* Zero-container unboxed hover whisper typography floating cleanly in space */}
      {hoveredInfo && !fullScreen && (
        <div
          className={`pointer-events-none fixed bottom-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 text-xs font-medium whitespace-nowrap ${whisperTextClass}`}
        >
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: hoveredInfo.backColor }}
          />
          <span className="font-semibold">{hoveredInfo.title}</span>
          <span className="opacity-55" aria-hidden="true">·</span>
          <span className="opacity-80">{hoveredInfo.backLabel}</span>
          {hoveredInfo.hint && (
            <>
              <span className="opacity-55" aria-hidden="true">·</span>
              <span className="font-semibold text-[#f5c542] [text-shadow:0_1px_8px_rgba(0,0,0,0.72)]">
                {hoveredInfo.hint}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
};
