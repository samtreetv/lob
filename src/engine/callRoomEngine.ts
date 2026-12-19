// CallRoomEngine: Serverless Multi-Relay WebRTC Room & Spatial Call Engine for Virginia Sylva
// Uses Trystero over redundant public Nostr relays (redundancy: 4) + Google/Cloudflare public STUN.
// Polls live RTCPeerConnection.getStats() to drive Virginia Sylva's closed-loop variable FPS governor,
// enforces Opus 32 kbps voice priority + adaptive RTCRtpSender video bitrate/fps caps,
// and accepts pre-verified MediaStreams from the instant Pre-Call Mic Check without double prompts.

import { defaultRelayUrls, getRelaySockets, joinRoom, type Room } from 'trystero';
import { HorizonAudioHub, VOICE_COLOR_PRESETS } from './horizonAudioHub';
import type { OnaroomLobbyState } from './onaroomPaperSkyLobby';
import type { CanvasItem, TradingCardSlide } from './tradingCardDeck';

export interface CanvasDeltaPacket {
  cardId: string;
  op: 'add' | 'update' | 'remove' | 'clear';
  item?: CanvasItem;
  itemId?: string;
  background?: string;
  rev: number;
}

export interface RoomSyncCallbacks {
  onStageSync?: (state: OnaroomLobbyState, peerId: string) => void;
  onCardSync?: (card: TradingCardSlide, peerId: string) => void;
  onDeckSync?: (cards: TradingCardSlide[], stage: OnaroomLobbyState | null, peerId: string) => void;
  onCanvasDelta?: (delta: CanvasDeltaPacket, peerId: string) => void;
  getSyncSnapshot?: () => { stage: OnaroomLobbyState; deck: TradingCardSlide[] };
}

export interface CallWebRtcClarityStats {
  audioJitterMs: number;
  packetLossPct: number;
  rttMs: number;
  activeRelays: number;
  connectedPeers: number;
  governorTier: 'full' | 'balanced' | 'voice-protect';
}

export interface AudioLevelPacket {
  localLevel: number;
  peerLevels: Record<string, number>;
  peerSpeaking: Record<string, boolean>;
}

export interface CallPeerInfo {
  id: string;
  name: string;
  colorHex: string;
  seatIndex: number;
  azimuthRad: number;
  orbPos?: { x: number; y: number; z: number };
  speaking: boolean;
  audioLevel: number;
  muted: boolean;
  volume: number;
  hasCam: boolean;
  hasScreen: boolean;
  camStream: MediaStream | null;
  screenStream: MediaStream | null;
}

export interface CallChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  colorHex: string;
  text: string;
  timestamp: number;
}

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export interface CallRoomSnapshot {
  mode: 'local' | 'room';
  roomId: string | null;
  connecting: boolean;
  myName: string;
  myColorHex: string;
  micActive: boolean;
  localAudioLevel: number;
  pttActive: boolean;
  camActive: boolean;
  screenActive: boolean;
  localCamStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  // Elite Audio Mixer Controls
  masterVolume: number; // 0..1.5
  masterMuted: boolean; // Deafen all
  micGain: number; // 0..2.0
  spatialAudio: boolean; // 3D HRTF vs centered stereo
  noiseSuppression: boolean;
  echoCancellation: boolean;
  soloPeerId: string | null;
  audioInputDevices: AudioDeviceOption[];
  selectedMicId: string;
  peers: CallPeerInfo[];
  messages: CallChatMessage[];
  stats: CallWebRtcClarityStats;
  errorNotice: string | null;
}

interface PeerRuntime {
  info: CallPeerInfo;
  audioEl: HTMLAudioElement | null;
  audioSrc: MediaStreamAudioSourceNode | null;
  gainNode: GainNode | null;
  pannerNode: PannerNode | null;
  analyser: AnalyserNode | null;
  dataArr: Uint8Array<ArrayBuffer> | null;
  prevLost: number;
  prevRecv: number;
}

const APP_ID = 'onaroom-lobby-papersky-v2';
const SEAT_AZIMUTHS = [Math.PI * 0.45, -Math.PI * 0.45, Math.PI * 0.85, -Math.PI * 0.85];
const PUBLIC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export function randomVirginiaRoomCode(): string {
  const words = ['sky', 'paper', 'studio', 'deck', 'prism', 'atelier', 'cloud', 'folio'];
  const w = words[Math.floor(Math.random() * words.length)];
  const n = Math.floor(100 + Math.random() * 900);
  return `${w}-${n}`;
}

export class CallRoomEngine {
  private hub: HorizonAudioHub;
  private room: Room | null = null;
  private roomId: string | null = null;
  private connecting = false;
  private myName = 'Host';
  private myColorHex = VOICE_COLOR_PRESETS[2].hex;

  private micActive = false;
  private localAudioLevel = 0;
  private pttActive = false;
  private camActive = false;
  private screenActive = false;

  private localAudioStream: MediaStream | null = null;
  private rawMicStream: MediaStream | null = null;
  private localCamStream: MediaStream | null = null;
  private localScreenStream: MediaStream | null = null;

  private localAnalyser: AnalyserNode | null = null;
  private localSource: MediaStreamAudioSourceNode | null = null;
  private localMicGainNode: GainNode | null = null;
  private localMicDest: MediaStreamAudioDestinationNode | null = null;
  private localDataArr: Uint8Array<ArrayBuffer> | null = null;

  // Live 3D orb position for relative HRTF spatial audio panning
  private localOrbPos = { x: 0, y: 4.0, z: 11 };

  // Elite Studio Audio Mixer State
  private masterGainNode: GainNode | null = null;
  private masterVolume = 1.0;
  private masterMuted = false;
  private micGain = 1.0;
  private spatialAudio = true;
  private noiseSuppression = true;
  private echoCancellation = true;
  private soloPeerId: string | null = null;
  private audioInputDevices: AudioDeviceOption[] = [];
  private selectedMicId = '';

  private peers = new Map<string, PeerRuntime>();
  private messages: CallChatMessage[] = [];
  private errorNotice: string | null = null;

  private stats: CallWebRtcClarityStats = {
    audioJitterMs: 0,
    packetLossPct: 0,
    rttMs: 0,
    activeRelays: 0,
    connectedPeers: 0,
    governorTier: 'full',
  };
  private lastCaps = {
    videoMaxKbps: 1200,
    videoMaxFps: 20,
    audioKbps: 32,
  };

  private statsTimer: number | null = null;
  private levelTimer: number | null = null;

  private sendProfile:
    | ((
        data: { name: string; colorHex: string; hasCam: boolean; hasScreen: boolean; muted?: boolean },
        options?: { target?: string },
      ) => Promise<void>)
    | null = null;
  private sendChat:
    | ((data: { text: string; name: string; colorHex: string }) => Promise<void>)
    | null = null;
  private sendStageAction:
    | ((data: OnaroomLobbyState, options?: { target?: string }) => Promise<void>)
    | null = null;
  private sendCardAction:
    | ((data: TradingCardSlide, options?: { target?: string }) => Promise<void>)
    | null = null;
  private sendDeckAction:
    | ((data: { stage: OnaroomLobbyState; deck: TradingCardSlide[] }, options?: { target?: string }) => Promise<void>)
    | null = null;
  private sendCanvasDeltaAction:
    | ((data: CanvasDeltaPacket, options?: { target?: string }) => Promise<void>)
    | null = null;
  private sendOrbPosAction:
    | ((data: { x: number; y: number; z: number }, options?: { target?: string }) => Promise<void>)
    | null = null;

  private syncCallbacks: RoomSyncCallbacks = {};
  private listeners = new Set<(snap: CallRoomSnapshot) => void>();
  private levelListeners = new Set<(pkt: AudioLevelPacket) => void>();
  private statsListeners = new Set<(stats: CallWebRtcClarityStats) => void>();

  constructor(hub: HorizonAudioHub) {
    this.hub = hub;
    this.hub.setLocalVoiceColor(this.myColorHex);
  }

  public setSyncCallbacks(cbs: RoomSyncCallbacks): void {
    this.syncCallbacks = cbs;
  }

  public broadcastStage(state: OnaroomLobbyState): void {
    if (!this.sendStageAction) return;
    void this.sendStageAction(state).catch(() => {});
  }

  public broadcastOrbPos(x: number, y: number, z: number): void {
    this.localOrbPos = { x, y, z };
    this.updateAllPeerSpatialPositions();
    if (!this.sendOrbPosAction) return;
    void this.sendOrbPosAction({ x, y, z }).catch(() => {});
  }

  /** Imperative 60fps peer orb position getter (avoids React re-renders during orb flight) */
  public getPeerOrbPos(peerId: string): { x: number; y: number; z: number } | undefined {
    return this.peers.get(peerId)?.info.orbPos;
  }

  public broadcastCard(card: TradingCardSlide): void {
    if (!this.sendCardAction) return;
    // Strip heavy snapshotDataUrl before sending over WebRTC data channel; peers regenerate locally
    const lite: TradingCardSlide = {
      ...card,
      canvas: {
        ...card.canvas,
        snapshotDataUrl: undefined,
      },
    };
    void this.sendCardAction(lite).catch(() => {});
  }

  public broadcastCanvasDelta(delta: CanvasDeltaPacket): void {
    if (!this.sendCanvasDeltaAction) return;
    void this.sendCanvasDeltaAction(delta).catch(() => {});
  }

  public subscribe(fn: (snap: CallRoomSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => {
      this.listeners.delete(fn);
    };
  }

  /** Imperative high-frequency audio VU subscription (zero React re-renders!) */
  public subscribeLevels(fn: (pkt: AudioLevelPacket) => void): () => void {
    this.levelListeners.add(fn);
    fn(this.getAudioLevels());
    return () => {
      this.levelListeners.delete(fn);
    };
  }

  /** Imperative WebRTC clarity telemetry subscription for the closed-loop 3D governor */
  public subscribeStats(fn: (stats: CallWebRtcClarityStats) => void): () => void {
    this.statsListeners.add(fn);
    fn({ ...this.stats });
    return () => {
      this.statsListeners.delete(fn);
    };
  }

  public getAudioLevels(): AudioLevelPacket {
    const peerLevels: Record<string, number> = {};
    const peerSpeaking: Record<string, boolean> = {};
    for (const [id, rt] of this.peers.entries()) {
      peerLevels[id] = rt.info.muted ? 0 : rt.info.audioLevel;
      peerSpeaking[id] = rt.info.muted ? false : rt.info.speaking;
    }
    return {
      localLevel: this.micActive ? this.localAudioLevel : 0,
      peerLevels,
      peerSpeaking,
    };
  }

  public getClarityStats(): CallWebRtcClarityStats {
    return { ...this.stats };
  }

  private emitLevels() {
    if (this.levelListeners.size === 0) return;
    const pkt = this.getAudioLevels();
    this.levelListeners.forEach((fn) => fn(pkt));
  }

  private emitStats() {
    if (this.statsListeners.size === 0) return;
    const copy = { ...this.stats };
    this.statsListeners.forEach((fn) => fn(copy));
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public getSnapshot(): CallRoomSnapshot {
    return {
      mode: this.room ? 'room' : 'local',
      roomId: this.roomId,
      connecting: this.connecting,
      myName: this.myName,
      myColorHex: this.myColorHex,
      micActive: this.micActive,
      localAudioLevel: this.localAudioLevel,
      pttActive: this.pttActive,
      camActive: this.camActive,
      screenActive: this.screenActive,
      localCamStream: this.localCamStream,
      localScreenStream: this.localScreenStream,
      masterVolume: this.masterVolume,
      masterMuted: this.masterMuted,
      micGain: this.micGain,
      spatialAudio: this.spatialAudio,
      noiseSuppression: this.noiseSuppression,
      echoCancellation: this.echoCancellation,
      soloPeerId: this.soloPeerId,
      audioInputDevices: this.audioInputDevices,
      selectedMicId: this.selectedMicId,
      peers: Array.from(this.peers.values()).map((p) => ({ ...p.info })),
      messages: this.messages.slice(-18),
      stats: { ...this.stats },
      errorNotice: this.errorNotice,
    };
  }

  private ensureMasterGain(ctx: AudioContext): GainNode {
    if (!this.masterGainNode || this.masterGainNode.context !== ctx) {
      this.masterGainNode = ctx.createGain();
      this.masterGainNode.gain.value = this.masterMuted ? 0 : this.masterVolume;
      this.masterGainNode.connect(ctx.destination);
    }
    return this.masterGainNode;
  }

  private applyAllPeerGains() {
    for (const rt of this.peers.values()) {
      if (!rt.gainNode) continue;
      const blockedBySolo = this.soloPeerId !== null && this.soloPeerId !== rt.info.id;
      rt.gainNode.gain.value = rt.info.muted || blockedBySolo ? 0 : rt.info.volume;
    }
  }

  public setMasterVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1.5, vol));
    if (this.masterGainNode) {
      this.masterGainNode.gain.value = this.masterMuted ? 0 : this.masterVolume;
    }
    this.emit();
  }

  public toggleMasterMute() {
    this.masterMuted = !this.masterMuted;
    if (this.masterGainNode) {
      this.masterGainNode.gain.value = this.masterMuted ? 0 : this.masterVolume;
    }
    this.emit();
  }

  private updatePeerSpatialPosition(rt: PeerRuntime) {
    const panner = rt.pannerNode;
    if (!panner) return;
    const now = panner.context.currentTime;
    let tx = 0;
    let ty = 0;
    let tz = 0;
    if (this.spatialAudio) {
      if (rt.info.orbPos) {
        tx = Math.max(-11, Math.min(11, (rt.info.orbPos.x - this.localOrbPos.x) * 0.22));
        ty = Math.max(-6, Math.min(6, (rt.info.orbPos.y - this.localOrbPos.y) * 0.22));
        tz = Math.max(-11, Math.min(11, (rt.info.orbPos.z - this.localOrbPos.z) * 0.22));
      } else {
        tx = Math.sin(rt.info.azimuthRad) * 3.2;
        ty = 0;
        tz = -Math.cos(rt.info.azimuthRad) * 3.2;
      }
    }
    try {
      panner.positionX.setTargetAtTime(tx, now, 0.06);
      panner.positionY.setTargetAtTime(ty, now, 0.06);
      panner.positionZ.setTargetAtTime(tz, now, 0.06);
    } catch {
      panner.positionX.value = tx;
      panner.positionY.value = ty;
      panner.positionZ.value = tz;
    }
  }

  private updateAllPeerSpatialPositions() {
    for (const rt of this.peers.values()) {
      this.updatePeerSpatialPosition(rt);
    }
  }

  public setMicGain(gain: number) {
    this.micGain = Math.max(0, Math.min(2.0, gain));
    if (this.localMicGainNode) {
      try {
        this.localMicGainNode.gain.setTargetAtTime(
          this.micGain,
          this.localMicGainNode.context.currentTime,
          0.02,
        );
      } catch {
        this.localMicGainNode.gain.value = this.micGain;
      }
    }
    this.emit();
  }

  public toggleSpatialAudio() {
    this.spatialAudio = !this.spatialAudio;
    this.updateAllPeerSpatialPositions();
    this.emit();
  }

  public setAudioProcessing(opts: { noiseSuppression?: boolean; echoCancellation?: boolean }) {
    if (typeof opts.noiseSuppression === 'boolean') this.noiseSuppression = opts.noiseSuppression;
    if (typeof opts.echoCancellation === 'boolean') this.echoCancellation = opts.echoCancellation;
    const targetStream = this.rawMicStream || this.localAudioStream;
    if (targetStream) {
      targetStream.getAudioTracks().forEach((t) => {
        void t
          .applyConstraints({
            noiseSuppression: this.noiseSuppression,
            echoCancellation: this.echoCancellation,
          })
          .catch(() => {});
      });
    }
    this.emit();
  }

  public togglePeerSolo(peerId: string) {
    this.soloPeerId = this.soloPeerId === peerId ? null : peerId;
    this.applyAllPeerGains();
    this.emit();
  }

  public async refreshAudioDevices(): Promise<void> {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        }));
      this.audioInputDevices = mics;
      if (!this.selectedMicId && mics.length > 0) {
        this.selectedMicId = mics[0].deviceId;
      }
      this.emit();
    } catch {
      // ignore permission restrictions
    }
  }

  public async selectMicDevice(deviceId: string): Promise<void> {
    this.selectedMicId = deviceId;
    this.emit();
    if (this.localAudioStream) {
      this.stopMic();
      await this.startMic(deviceId);
    }
  }

  public setProfile(name: string, colorHex: string) {
    const cleanName = name.trim().slice(0, 24) || 'Traveler';
    this.myName = cleanName;
    this.myColorHex = colorHex;
    this.hub.setLocalVoiceColor(colorHex);
    this.broadcastProfile();
    this.emit();
  }

  public setMyColor(colorHex: string) {
    this.myColorHex = colorHex;
    this.hub.setLocalVoiceColor(colorHex);
    this.broadcastProfile();
    this.emit();
  }

  public setMyName(name: string) {
    this.myName = name.slice(0, 24);
    this.broadcastProfile();
    this.emit();
  }

  public createAndJoinRoom(): string {
    const code = randomVirginiaRoomCode();
    this.join(code);
    return code;
  }

  private attachLocalMicGraph(rawStream: MediaStream | null): MediaStream | null {
    try {
      this.localSource?.disconnect();
      this.localMicGainNode?.disconnect();
    } catch {
      // ignore
    }
    this.localSource = null;
    this.localMicGainNode = null;
    this.localMicDest = null;
    this.localAnalyser = null;
    this.localDataArr = null;
    this.localAudioLevel = 0;

    if (!rawStream || rawStream.getAudioTracks().length === 0) return null;
    try {
      const ctx = this.hub.ensureContext();
      const src = ctx.createMediaStreamSource(rawStream);
      const gain = ctx.createGain();
      gain.gain.value = this.micGain;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      src.connect(gain);
      gain.connect(analyser);

      this.localSource = src;
      this.localMicGainNode = gain;
      this.localAnalyser = analyser;
      this.localDataArr = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

      if (typeof ctx.createMediaStreamDestination === 'function') {
        const dest = ctx.createMediaStreamDestination();
        gain.connect(dest);
        this.localMicDest = dest;
        return dest.stream;
      }
    } catch {
      // fallback to raw stream when AudioContext graph is unavailable
    }
    return rawStream;
  }

  /** Joins a room reusing an already-approved pre-call MediaStream so the browser never prompts twice */
  public async joinWithMedia(options: {
    roomCode: string;
    displayName?: string;
    initialAudioStream?: MediaStream | null;
    startMuted?: boolean;
    deviceId?: string;
  }): Promise<void> {
    if (options.displayName && options.displayName.trim()) {
      this.myName = options.displayName.trim().slice(0, 24);
    }

    if (this.room) {
      this.leave();
    }

    if (options.initialAudioStream && options.initialAudioStream.getAudioTracks().length > 0) {
      this.hub.stopStandaloneMicMonitor();
      this.rawMicStream = options.initialAudioStream;
      this.localAudioStream = this.attachLocalMicGraph(options.initialAudioStream) || options.initialAudioStream;
      this.micActive = !options.startMuted;
      this.rawMicStream.getAudioTracks().forEach((t) => {
        t.enabled = this.micActive;
      });
      this.localAudioStream.getAudioTracks().forEach((t) => {
        t.enabled = this.micActive;
      });
      this.hub.attachLocalMicStream(this.localAudioStream, this.myColorHex);
    } else if (!options.startMuted) {
      await this.startMic(options.deviceId);
    }

    this.join(options.roomCode, true);
  }

  public join(rawRoomCode: string, preserveLocalMedia = false) {
    const clean = rawRoomCode
      .trim()
      .toLowerCase()
      .replace(/^#/, '')
      .replace(/[^a-z0-9-_]/g, '')
      .slice(0, 32);
    const code = clean || randomVirginiaRoomCode();

    if (this.room) {
      this.leave(preserveLocalMedia);
    }

    this.errorNotice = null;
    this.connecting = true;
    this.roomId = code;
    this.emit();

    try {
      const room = joinRoom(
        {
          appId: APP_ID,
          relayConfig: {
            urls: defaultRelayUrls,
            redundancy: 4,
          },
          rtcConfig: {
            iceServers: PUBLIC_ICE_SERVERS,
          },
        },
        code,
      );
      this.room = room;
      this.connecting = false;

      // Sync URL hash without breaking page history
      try {
        window.history.replaceState(null, '', `#${code}`);
      } catch {
        // ignore iframe sandbox restrictions
      }

      const profileAction = room.makeAction<{
        name: string;
        colorHex: string;
        hasCam: boolean;
        hasScreen: boolean;
        muted?: boolean;
      }>('profile');
      const chatAction = room.makeAction<{
        text: string;
        name: string;
        colorHex: string;
      }>('chat');
      const stageAction = room.makeAction<OnaroomLobbyState>('psky');
      const cardAction = room.makeAction<TradingCardSlide>('card');
      const deckAction = room.makeAction<{ stage: OnaroomLobbyState; deck: TradingCardSlide[] }>('deck');
      const drawAction = room.makeAction<CanvasDeltaPacket>('draw');
      const orbAction = room.makeAction<{ x: number; y: number; z: number }>('orb');

      this.sendProfile = profileAction.send;
      this.sendChat = chatAction.send;
      this.sendStageAction = stageAction.send;
      this.sendCardAction = cardAction.send;
      this.sendDeckAction = deckAction.send;
      this.sendCanvasDeltaAction = drawAction.send;
      this.sendOrbPosAction = orbAction.send;

      // Attach pre-acquired local media immediately if joining from Pre-Call Mic Check
      if (this.localAudioStream) {
        void room.addStream(this.localAudioStream, { metadata: { kind: 'audio' } }).catch(() => {});
      }
      if (this.localCamStream) {
        void room.addStream(this.localCamStream, { metadata: { kind: 'cam' } }).catch(() => {});
      }
      if (this.localScreenStream) {
        void room.addStream(this.localScreenStream, { metadata: { kind: 'screen' } }).catch(() => {});
      }

      room.onPeerJoin(({ peerId }) => {
        this.ensurePeer(peerId);
        this.broadcastProfile(peerId);
        // Share any currently active local media streams to the newly joined peer
        if (this.localAudioStream) {
          void room.addStream(this.localAudioStream, { target: peerId, metadata: { kind: 'audio' } }).catch(() => {});
        }
        if (this.localCamStream) {
          void room.addStream(this.localCamStream, { target: peerId, metadata: { kind: 'cam' } }).catch(() => {});
        }
        if (this.localScreenStream) {
          void room.addStream(this.localScreenStream, { target: peerId, metadata: { kind: 'screen' } }).catch(() => {});
        }
        // Send compact deck + stage snapshot to newly joined peer after voice streams settle
        window.setTimeout(() => {
          this.applySenderCaps(this.lastCaps.videoMaxKbps, this.lastCaps.videoMaxFps, this.lastCaps.audioKbps);
          const snap = this.syncCallbacks.getSyncSnapshot?.();
          if (snap && this.sendDeckAction) {
            const liteDeck = snap.deck.map((c) => ({
              ...c,
              canvas: { ...c.canvas, snapshotDataUrl: undefined },
            }));
            void this.sendDeckAction({ stage: snap.stage, deck: liteDeck }, { target: peerId }).catch(() => {});
          }
        }, 650);
        this.emit();
      });

      room.onPeerLeave(({ peerId }) => {
        this.removePeer(peerId);
        this.emit();
      });

      profileAction.onMessage((data, { peerId }) => {
        const peer = this.ensurePeer(peerId);
        peer.info.name = data.name?.slice(0, 24) || 'Guest';
        peer.info.colorHex = data.colorHex || VOICE_COLOR_PRESETS[0].hex;
        peer.info.hasCam = Boolean(data.hasCam);
        peer.info.hasScreen = Boolean(data.hasScreen);
        if (typeof data.muted === 'boolean') {
          peer.info.muted = data.muted;
        }
        if (!peer.info.hasCam) peer.info.camStream = null;
        if (!peer.info.hasScreen) peer.info.screenStream = null;
        this.hub.updatePeerMeta(peerId, peer.info.name, peer.info.colorHex, peer.info.azimuthRad);
        this.emit();
      });

      chatAction.onMessage((data, { peerId }) => {
        const peer = this.peers.get(peerId);
        const text = (data.text || '').trim().slice(0, 220);
        if (!text) return;
        this.pushMessage({
          id: `${peerId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: peerId,
          senderName: data.name || peer?.info.name || 'Guest',
          colorHex: data.colorHex || peer?.info.colorHex || '#4ee6f5',
          text,
          timestamp: Date.now(),
        });
      });

      stageAction.onMessage((data, { peerId }) => {
        if (data && typeof data === 'object') {
          this.syncCallbacks.onStageSync?.(data, peerId);
        }
      });

      cardAction.onMessage((data, { peerId }) => {
        if (data && typeof data === 'object' && data.id) {
          this.syncCallbacks.onCardSync?.(data, peerId);
        }
      });

      deckAction.onMessage((data, { peerId }) => {
        if (data && Array.isArray(data.deck)) {
          this.syncCallbacks.onDeckSync?.(data.deck, data.stage ?? null, peerId);
        }
      });

      drawAction.onMessage((data, { peerId }) => {
        if (data && data.cardId) {
          this.syncCallbacks.onCanvasDelta?.(data, peerId);
        }
      });

      orbAction.onMessage((data, { peerId }) => {
        if (data && typeof data.x === 'number' && typeof data.z === 'number') {
          const peer = this.ensurePeer(peerId);
          peer.info.orbPos = { x: data.x, y: data.y ?? 4.0, z: data.z };
          this.updatePeerSpatialPosition(peer);
        }
      });

      room.onPeerStream((stream, { peerId, metadata }) => {
        const peer = this.ensurePeer(peerId);
        const meta = (metadata as { kind?: string } | undefined)?.kind;
        const hasAudio = stream.getAudioTracks().length > 0;
        const hasVideo = stream.getVideoTracks().length > 0;

        if (meta === 'screen' || (hasVideo && !hasAudio && peer.info.hasScreen && !peer.info.camStream)) {
          peer.info.screenStream = stream;
          peer.info.hasScreen = true;
          stream.getVideoTracks().forEach((t: MediaStreamTrack) => {
            t.onended = () => {
              peer.info.screenStream = null;
              peer.info.hasScreen = false;
              this.emit();
            };
          });
        } else if (meta === 'cam' || hasVideo) {
          peer.info.camStream = stream;
          peer.info.hasCam = true;
          stream.getVideoTracks().forEach((t: MediaStreamTrack) => {
            t.onended = () => {
              peer.info.camStream = null;
              peer.info.hasCam = false;
              this.emit();
            };
          });
        }

        if (meta === 'audio' || hasAudio) {
          this.attachPeerSpatialAudio(peer, stream);
        }

        this.emit();
      });

      this.startMonitors();
      this.broadcastProfile();
      this.emit();
    } catch (err) {
      this.connecting = false;
      this.room = null;
      this.roomId = null;
      this.errorNotice =
        err instanceof Error ? err.message : 'Unable to connect to room signaling relays.';
      this.emit();
    }
  }

  public leave(preserveLocalMedia = false) {
    this.stopMonitors();
    if (!preserveLocalMedia) {
      this.stopMic();
      this.stopCam();
      this.stopScreen();
    }

    if (this.room) {
      try {
        this.room.leave();
      } catch {
        // ignore
      }
      this.room = null;
    }

    Array.from(this.peers.keys()).forEach((id) => this.removePeer(id));
    this.roomId = null;
    this.connecting = false;
    this.sendProfile = null;
    this.sendChat = null;
    this.sendStageAction = null;
    this.sendCardAction = null;
    this.sendDeckAction = null;
    this.sendCanvasDeltaAction = null;
    this.sendOrbPosAction = null;
    this.stats = {
      audioJitterMs: 0,
      packetLossPct: 0,
      rttMs: 0,
      activeRelays: 0,
      connectedPeers: 0,
      governorTier: 'full',
    };

    try {
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    } catch {
      // ignore
    }

    this.emitStats();
    this.emit();
  }

  public sendChatMessage(rawText: string) {
    const text = rawText.trim().slice(0, 220);
    if (!text) return;
    if (this.sendChat) {
      void this.sendChat({
        text,
        name: this.myName || 'Traveler',
        colorHex: this.myColorHex,
      }).catch(() => {});
    }
    this.pushMessage({
      id: `self-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderId: 'self',
      senderName: this.myName || 'Traveler',
      colorHex: this.myColorHex,
      text,
      timestamp: Date.now(),
    });
  }

  private pushMessage(msg: CallChatMessage) {
    this.messages = [...this.messages.slice(-24), msg];
    this.emit();
  }

  private broadcastProfile(targetPeerId?: string) {
    if (!this.sendProfile) return;
    try {
      void this.sendProfile(
        {
          name: this.myName || 'Traveler',
          colorHex: this.myColorHex,
          hasCam: this.camActive,
          hasScreen: this.screenActive,
          muted: !this.micActive,
        },
        targetPeerId ? { target: targetPeerId } : undefined,
      ).catch(() => {});
    } catch {
      // ignore
    }
  }

  private ensurePeer(peerId: string): PeerRuntime {
    const existing = this.peers.get(peerId);
    if (existing) return existing;
    const seatIndex = this.peers.size % SEAT_AZIMUTHS.length;
    const azimuthRad = SEAT_AZIMUTHS[seatIndex];
    const colorHex = VOICE_COLOR_PRESETS[(seatIndex + 1) % VOICE_COLOR_PRESETS.length].hex;
    const runtime: PeerRuntime = {
      info: {
        id: peerId,
        name: `Guest ${seatIndex + 1}`,
        colorHex,
        seatIndex,
        azimuthRad,
        speaking: false,
        audioLevel: 0,
        muted: false,
        volume: 1.0,
        hasCam: false,
        hasScreen: false,
        camStream: null,
        screenStream: null,
      },
      audioEl: null,
      audioSrc: null,
      gainNode: null,
      pannerNode: null,
      analyser: null,
      dataArr: null,
      prevLost: 0,
      prevRecv: 0,
    };
    this.peers.set(peerId, runtime);
    return runtime;
  }

  private attachPeerSpatialAudio(peer: PeerRuntime, stream: MediaStream) {
    const ctx = this.hub.ensureContext();
    // Hidden muted audio element nudges Chromium to decode WebRTC audio tracks reliably
    if (!peer.audioEl) {
      const el = document.createElement('audio');
      el.autoplay = true;
      el.muted = true;
      el.srcObject = stream;
      void el.play().catch(() => {});
      peer.audioEl = el;
    } else {
      peer.audioEl.srcObject = stream;
    }

    if (peer.audioSrc) {
      try {
        peer.audioSrc.disconnect();
      } catch {
        // ignore
      }
    }

    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;

    const master = this.ensureMasterGain(ctx);
    const gain = ctx.createGain();
    const blockedBySolo = this.soloPeerId !== null && this.soloPeerId !== peer.info.id;
    gain.gain.value = peer.info.muted || blockedBySolo ? 0 : peer.info.volume;

    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1;
    panner.maxDistance = 15;
    panner.rolloffFactor = 0.6;
    const r = this.spatialAudio ? 3.2 : 0;
    panner.positionX.value = Math.sin(peer.info.azimuthRad) * r;
    panner.positionY.value = 0;
    panner.positionZ.value = -Math.cos(peer.info.azimuthRad) * r;

    src.connect(analyser);
    analyser.connect(gain);
    gain.connect(panner);
    panner.connect(master);

    peer.audioSrc = src;
    peer.analyser = analyser;
    peer.dataArr = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    peer.gainNode = gain;
    peer.pannerNode = panner;
    this.updatePeerSpatialPosition(peer);

    this.hub.registerPeerAudio(
      peer.info.id,
      peer.info.name,
      analyser,
      peer.info.colorHex,
      peer.info.azimuthRad,
    );
  }

  private removePeer(peerId: string) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    if (this.soloPeerId === peerId) {
      this.soloPeerId = null;
    }
    if (peer.audioEl) {
      peer.audioEl.pause();
      peer.audioEl.srcObject = null;
    }
    try {
      peer.audioSrc?.disconnect();
      peer.gainNode?.disconnect();
      peer.pannerNode?.disconnect();
    } catch {
      // ignore
    }
    this.hub.unregisterPeerAudio(peerId);
    this.peers.delete(peerId);
    this.applyAllPeerGains();
  }

  public setPeerVolume(peerId: string, volume: number) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    peer.info.volume = Math.max(0, Math.min(1.5, volume));
    this.applyAllPeerGains();
    this.emit();
  }

  public togglePeerMute(peerId: string) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    peer.info.muted = !peer.info.muted;
    this.applyAllPeerGains();
    this.emit();
  }

  // ── Microphone & Push-To-Talk ───────────────────────────────────────────────
  public async toggleMic(): Promise<boolean> {
    if (this.localAudioStream && this.localAudioStream.getAudioTracks().length > 0) {
      this.micActive = !this.micActive;
      this.rawMicStream?.getAudioTracks().forEach((t) => {
        t.enabled = this.micActive;
      });
      this.localAudioStream.getAudioTracks().forEach((t) => {
        t.enabled = this.micActive;
      });
      this.broadcastProfile();
      this.emit();
      return this.micActive;
    }
    return this.startMic();
  }

  public async setPushToTalk(held: boolean) {
    if (held === this.pttActive) return;
    this.pttActive = held;
    if (held) {
      if (!this.micActive) {
        if (this.localAudioStream && this.localAudioStream.getAudioTracks().length > 0) {
          this.micActive = true;
          this.rawMicStream?.getAudioTracks().forEach((t) => {
            t.enabled = true;
          });
          this.localAudioStream.getAudioTracks().forEach((t) => {
            t.enabled = true;
          });
        } else {
          await this.startMic();
        }
      }
    } else if (this.localAudioStream) {
      this.micActive = false;
      this.rawMicStream?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
      this.localAudioStream.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    } else {
      this.stopMic();
    }
    this.broadcastProfile();
    this.emit();
  }

  private async startMic(deviceId?: string): Promise<boolean> {
    this.errorNotice = null;
    try {
      this.hub.stopStandaloneMicMonitor();
      const chosenId = deviceId || this.selectedMicId || undefined;
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: this.echoCancellation,
        noiseSuppression: this.noiseSuppression,
        autoGainControl: true,
        channelCount: 1,
        ...(chosenId ? { deviceId: { exact: chosenId } } : {}),
      };
      const rawStream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false,
      });
      this.rawMicStream = rawStream;
      const processedStream = this.attachLocalMicGraph(rawStream) || rawStream;
      this.localAudioStream = processedStream;
      this.micActive = true;
      this.hub.attachLocalMicStream(processedStream, this.myColorHex);
      void this.refreshAudioDevices();
      if (this.room) {
        void this.room.addStream(processedStream, { metadata: { kind: 'audio' } }).catch(() => {});
        window.setTimeout(() => {
          this.applySenderCaps(this.lastCaps.videoMaxKbps, this.lastCaps.videoMaxFps, this.lastCaps.audioKbps);
        }, 400);
      }
      this.broadcastProfile();
      this.emit();
      return true;
    } catch {
      this.errorNotice = 'Microphone permission denied or unavailable.';
      this.micActive = false;
      this.pttActive = false;
      this.emit();
      return false;
    }
  }

  public stopMic() {
    if (this.localAudioStream) {
      if (this.room) {
        try {
          this.room.removeStream(this.localAudioStream);
        } catch {
          // ignore
        }
      }
      this.localAudioStream.getTracks().forEach((t) => t.stop());
      this.localAudioStream = null;
    }
    if (this.rawMicStream) {
      this.rawMicStream.getTracks().forEach((t) => t.stop());
      this.rawMicStream = null;
    }
    this.attachLocalMicGraph(null);
    this.micActive = false;
    this.pttActive = false;
    this.hub.attachLocalMicStream(null);
    this.broadcastProfile();
    this.emit();
  }

  // ── Camera Toggle ───────────────────────────────────────────────────────────
  public async toggleCam(): Promise<boolean> {
    if (this.camActive) {
      this.stopCam();
      return false;
    }
    this.errorNotice = null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 480, max: 640 },
          height: { ideal: 360, max: 480 },
          frameRate: { ideal: this.lastCaps.videoMaxFps, max: 24 },
        },
        audio: false,
      });
      this.localCamStream = stream;
      this.camActive = true;
      stream.getVideoTracks().forEach((t) => {
        t.onended = () => this.stopCam();
      });
      if (this.room) {
        void this.room.addStream(stream, { metadata: { kind: 'cam' } }).catch(() => {});
        window.setTimeout(() => {
          this.applySenderCaps(this.lastCaps.videoMaxKbps, this.lastCaps.videoMaxFps, this.lastCaps.audioKbps);
        }, 500);
      }
      this.broadcastProfile();
      this.emit();
      return true;
    } catch {
      this.errorNotice = 'Camera permission denied or unavailable.';
      this.camActive = false;
      this.emit();
      return false;
    }
  }

  public stopCam() {
    if (this.localCamStream) {
      if (this.room) {
        try {
          this.room.removeStream(this.localCamStream);
        } catch {
          // ignore
        }
      }
      this.localCamStream.getTracks().forEach((t) => t.stop());
      this.localCamStream = null;
    }
    this.camActive = false;
    this.broadcastProfile();
    this.emit();
  }

  // ── Screen Share Toggle ─────────────────────────────────────────────────────
  public async toggleScreen(): Promise<boolean> {
    if (this.screenActive) {
      this.stopScreen();
      return false;
    }
    this.errorNotice = null;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: Math.min(18, this.lastCaps.videoMaxFps), max: 24 } },
        audio: false,
      });
      this.localScreenStream = stream;
      this.screenActive = true;
      stream.getVideoTracks().forEach((t) => {
        t.onended = () => this.stopScreen();
      });
      if (this.room) {
        void this.room.addStream(stream, { metadata: { kind: 'screen' } }).catch(() => {});
        window.setTimeout(() => {
          this.applySenderCaps(this.lastCaps.videoMaxKbps, this.lastCaps.videoMaxFps, this.lastCaps.audioKbps);
        }, 500);
      }
      this.broadcastProfile();
      this.emit();
      return true;
    } catch {
      this.errorNotice = 'Screen sharing cancelled or unavailable.';
      this.screenActive = false;
      this.emit();
      return false;
    }
  }

  public stopScreen() {
    if (this.localScreenStream) {
      if (this.room) {
        try {
          this.room.removeStream(this.localScreenStream);
        } catch {
          // ignore
        }
      }
      this.localScreenStream.getTracks().forEach((t) => t.stop());
      this.localScreenStream = null;
    }
    this.screenActive = false;
    this.broadcastProfile();
    this.emit();
  }

  /** Enforces Opus 32 kbps voice priority and adaptive video bitrate/fps caps via RTCRtpSender */
  public applySenderCaps(videoMaxKbps: number, videoMaxFps: number, audioKbps: number): void {
    this.lastCaps = { videoMaxKbps, videoMaxFps, audioKbps };
    if (!this.room) return;
    const peerMap = this.room.getPeers();
    for (const peerInfo of Object.values(peerMap)) {
      const pc = peerInfo.connection;
      if (!pc || typeof pc.getSenders !== 'function') continue;
      for (const sender of pc.getSenders()) {
        if (!sender.track) continue;
        try {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          if (sender.track.kind === 'audio') {
            params.encodings[0].maxBitrate = Math.max(20000, audioKbps * 1000);
            if ('priority' in params.encodings[0]) {
              (params.encodings[0] as RTCRtpEncodingParameters & { priority?: string }).priority = 'high';
            }
          } else if (sender.track.kind === 'video') {
            params.encodings[0].maxBitrate = Math.max(120000, videoMaxKbps * 1000);
            params.encodings[0].maxFramerate = Math.max(5, videoMaxFps);
          }
          void sender.setParameters(params).catch(() => {});
        } catch {
          // Ignore renegotiation lock errors
        }
      }
    }
  }

  private startMonitors(): void {
    this.stopMonitors();
    this.statsTimer = window.setInterval(() => {
      void this.pollWebRtcStats();
    }, 1500);
    this.levelTimer = window.setInterval(() => {
      this.pollAudioLevels();
    }, 160);
  }

  private stopMonitors(): void {
    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    if (this.levelTimer !== null) {
      window.clearInterval(this.levelTimer);
      this.levelTimer = null;
    }
  }

  private pollAudioLevels(): void {
    let changed = false;

    if (this.localAnalyser && this.localDataArr && this.micActive) {
      this.localAnalyser.getByteTimeDomainData(this.localDataArr);
      let sumSq = 0;
      for (let i = 0; i < this.localDataArr.length; i++) {
        const v = (this.localDataArr[i] - 128) / 128;
        sumSq += v * v;
      }
      const gainFactor = this.localMicGainNode ? 1 : this.micGain;
      const rms = Math.min(1, Math.sqrt(sumSq / this.localDataArr.length) * 3.6 * gainFactor);
      if (Math.abs(rms - this.localAudioLevel) > 0.03) {
        this.localAudioLevel = Math.round(rms * 100) / 100;
        changed = true;
      }
    } else if (this.localAudioLevel !== 0) {
      this.localAudioLevel = 0;
      changed = true;
    }

    for (const rt of this.peers.values()) {
      if (rt.analyser && rt.dataArr && !rt.info.muted) {
        rt.analyser.getByteTimeDomainData(rt.dataArr);
        let sumSq = 0;
        for (let i = 0; i < rt.dataArr.length; i++) {
          const v = (rt.dataArr[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.min(1, Math.sqrt(sumSq / rt.dataArr.length) * 3.6);
        const speaking = rms > 0.08;
        if (Math.abs(rms - rt.info.audioLevel) > 0.04 || speaking !== rt.info.speaking) {
          rt.info.audioLevel = Math.round(rms * 100) / 100;
          rt.info.speaking = speaking;
          changed = true;
        }
      } else if (rt.info.speaking || rt.info.audioLevel !== 0) {
        rt.info.speaking = false;
        rt.info.audioLevel = 0;
        changed = true;
      }
    }

    if (changed) this.emitLevels();
  }

  private async pollWebRtcStats(): Promise<void> {
    if (!this.room) return;
    let activeRelays = 0;
    try {
      const sockets = getRelaySockets();
      activeRelays = Object.values(sockets).filter((ws) => ws && ws.readyState === WebSocket.OPEN).length;
    } catch {
      activeRelays = 0;
    }

    const peerMap = this.room.getPeers();
    const entries = Object.entries(peerMap);
    let maxJitterMs = 0;
    let maxLossPct = 0;
    let maxRttMs = 0;

    for (const [peerId, peerInfo] of entries) {
      const pc = peerInfo.connection;
      if (!pc || typeof pc.getStats !== 'function') continue;
      try {
        const report = await pc.getStats();
        const rt = this.peers.get(peerId);
        report.forEach((stat) => {
          if (stat.type === 'inbound-rtp' && (stat.kind === 'audio' || stat.mediaType === 'audio')) {
            const jitterSec = typeof stat.jitter === 'number' ? stat.jitter : 0;
            maxJitterMs = Math.max(maxJitterMs, jitterSec * 1000);
            const lost = typeof stat.packetsLost === 'number' ? stat.packetsLost : 0;
            const recv = typeof stat.packetsReceived === 'number' ? stat.packetsReceived : 0;
            if (rt) {
              const dLost = Math.max(0, lost - rt.prevLost);
              const dRecv = Math.max(0, recv - rt.prevRecv);
              rt.prevLost = lost;
              rt.prevRecv = recv;
              const dTotal = dLost + dRecv;
              if (dTotal >= 10) {
                maxLossPct = Math.max(maxLossPct, (dLost / dTotal) * 100);
              }
            }
          } else if (
            stat.type === 'candidate-pair' &&
            (stat.state === 'succeeded' || stat.nominated) &&
            typeof stat.currentRoundTripTime === 'number'
          ) {
            maxRttMs = Math.max(maxRttMs, stat.currentRoundTripTime * 1000);
          }
        });
      } catch {
        // Ignore transient getStats errors during disconnect
      }
    }

    // Closed-loop Call-First Opus 32 kbps voice protection
    let activeVideoStreams = (this.camActive ? 1 : 0) + (this.screenActive ? 1 : 0);
    for (const rt of this.peers.values()) {
      if (rt.info.camStream) activeVideoStreams += 1;
      if (rt.info.screenStream) activeVideoStreams += 1;
    }

    let nextTier: 'full' | 'balanced' | 'voice-protect' = 'full';
    if (maxJitterMs > 30 || maxLossPct > 1.5 || maxRttMs > 260) {
      nextTier = 'voice-protect';
      if (this.lastCaps.videoMaxKbps > 400) {
        this.applySenderCaps(360, 10, 32);
      }
    } else if (maxJitterMs > 18 || maxLossPct > 0.6 || activeVideoStreams >= 2) {
      nextTier = 'balanced';
      if (this.lastCaps.videoMaxKbps !== 780) {
        this.applySenderCaps(780, 15, 32);
      }
    } else if (this.lastCaps.videoMaxKbps < 1100) {
      this.applySenderCaps(1200, 20, 32);
    }

    const topologyChanged =
      entries.length !== this.stats.connectedPeers || activeRelays !== this.stats.activeRelays;

    this.stats = {
      audioJitterMs: Math.round(maxJitterMs * 10) / 10,
      packetLossPct: Math.round(maxLossPct * 10) / 10,
      rttMs: Math.round(maxRttMs),
      activeRelays,
      connectedPeers: entries.length,
      governorTier: nextTier,
    };
    this.emitStats();
    // Only notify React snapshot when peer count or relay connectivity changes
    if (topologyChanged) {
      this.emit();
    }
  }

  public dispose() {
    this.leave();
    this.listeners.clear();
    this.levelListeners.clear();
    this.statsListeners.clear();
  }
}
