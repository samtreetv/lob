// Top-of-Screen Transparent Single-Line Sky Dock for TALON.
// Zero background containers, zero dropdowns, zero modal boxes — pure weightless typography
// & frameless icons floating across a single horizontal line in the sky with inline drill-down + ‹ Back.

import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Download,
  Maximize2,
  Mic,
  MicOff,
  MonitorUp,
  PhoneCall,
  PictureInPicture2,
  Plus,
  Sunrise,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { CallRoomEngine, CallRoomSnapshot } from '../engine/callRoomEngine';
import { VOICE_COLOR_PRESETS } from '../engine/horizonAudioHub';
import {
  DEFAULT_ONAROOM_LOBBY_STATE,
  ONAROOM_FORMATIONS,
  ONAROOM_STYLES,
  OnaroomLobbyState,
  TALON_WORLD_PRESETS,
  resolveActiveStyleScheme,
} from '../engine/onaroomPaperSkyLobby';
import {
  CARD_BACK_THEMES,
  CardPayloadType,
  TradingCardSlide,
} from '../engine/tradingCardDeck';

export type SkyDockSection =
  | 'root'
  | 'call'
  | 'audio'
  | 'cards'
  | 'style'
  | 'deck'
  | 'space'
  | 'export';

export interface SkyLineDockProps {
  section: SkyDockSection;
  isDarkUi: boolean;
  fullScreen: boolean;
  hasElevatedCard: boolean;
  pipCount: number;
  lobbyState: OnaroomLobbyState;
  deck: TradingCardSlide[];
  callSnapshot: CallRoomSnapshot;
  callEngine: CallRoomEngine;
  dockedFeedIds: string[];
  horizonCardIds: Set<string>;
  exportBusy: boolean;
  exportNotice: string | null;
  onSelectSection: (section: SkyDockSection) => void;
  onUpdateLobby: (patch: Partial<OnaroomLobbyState>) => void;
  onRemoveHorizonCard: (cardId: string) => void;
  // Streamlined frameless header media/stage actions (formerly bottom bar)
  onPrimaryCallShutter: () => void;
  onToggleCam: () => void;
  onToggleScreen: () => void;
  onTogglePipDock: () => void;
  onToggleFullScreen: () => void;
  onDismissElevatedCard: () => void;
  // Call & Media
  onJoinRoomCode: (code: string) => void;
  onCreateNewRoom: () => void;
  onLeaveRoom: () => void;
  onToggleDockFeed: (feedId: string) => void;
  onDockAllFeeds: () => void;
  onChangeName: (name: string) => void;
  onChangeVoiceColor: (hex: string) => void;
  onSendChat: (text: string) => void;
  // Studio Audio Mixer
  onSetMasterVolume: (vol: number) => void;
  onToggleMasterMute: () => void;
  onSetMicGain: (gain: number) => void;
  onToggleSpatialAudio: () => void;
  onSetAudioProcessing: (opts: { noiseSuppression?: boolean; echoCancellation?: boolean }) => void;
  onSelectMicDevice: (deviceId: string) => void;
  onTogglePeerMute: (peerId: string) => void;
  onTogglePeerSolo: (peerId: string) => void;
  onSetPeerVolume: (peerId: string, volume: number) => void;
  // Deck & Export
  onOpenCard: (card: TradingCardSlide) => void;
  onCreateCard: (payloadType: CardPayloadType) => void;
  onDeleteCard: (cardId: string) => void;
  onResetDeck: () => void;
  onToggleHorizon: (card: TradingCardSlide) => void;
  onDownloadStandaloneHtml: () => void;
  onExportDeckJson: () => void;
  onImportDeckJson: (file: File) => void;
  ambientTitle: string | null;
  onCycleAmbient: () => void;
  musicVolume: number;
  onSetMusicVolume: (vol: number) => void;
  instrumentPresetLabel: string;
  onCycleInstrumentPreset: () => void;
}

/** Zero-React-render live micro VU meter driven directly by CallRoomEngine.subscribeLevels */
const ImperativeSkyVu: React.FC<{
  callEngine: CallRoomEngine;
  peerId?: string;
  muted?: boolean;
  isDarkUi: boolean;
}> = ({ callEngine, peerId, muted = false, isDarkUi }) => {
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const idleColor = isDarkUi ? 'rgba(255,255,255,0.22)' : 'rgba(22,24,29,0.22)';
    const unsub = callEngine.subscribeLevels((pkt) => {
      const level = muted ? 0 : peerId ? (pkt.peerLevels[peerId] ?? 0) : pkt.localLevel;
      const litCount = Math.min(8, Math.round(level * 10));
      for (let i = 0; i < 8; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        el.style.backgroundColor =
          i < litCount ? (i >= 6 ? '#f086b8' : i >= 4 ? '#7de4f5' : '#58d4a0') : idleColor;
      }
    });
    return unsub;
  }, [callEngine, peerId, muted, isDarkUi]);

  return (
    <span className="inline-flex items-center gap-[2px] h-2.5 shrink-0" aria-hidden="true">
      {Array.from({ length: 8 }, (_, idx) => (
        <span
          key={idx}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          className="w-[3px] h-full rounded-[1px]"
          style={{
            backgroundColor: isDarkUi ? 'rgba(255,255,255,0.22)' : 'rgba(22,24,29,0.22)',
          }}
        />
      ))}
    </span>
  );
};

export const SkyLineDock: React.FC<SkyLineDockProps> = ({
  section,
  isDarkUi,
  fullScreen,
  hasElevatedCard,
  pipCount,
  lobbyState,
  deck,
  callSnapshot,
  callEngine,
  dockedFeedIds,
  horizonCardIds,
  exportBusy,
  exportNotice,
  onSelectSection,
  onUpdateLobby,
  onRemoveHorizonCard,
  onPrimaryCallShutter,
  onToggleCam,
  onToggleScreen,
  onTogglePipDock,
  onToggleFullScreen,
  onDismissElevatedCard,
  onJoinRoomCode,
  onCreateNewRoom,
  onLeaveRoom,
  onToggleDockFeed,
  onDockAllFeeds,
  onChangeName,
  onChangeVoiceColor,
  onSendChat,
  onSetMasterVolume,
  onToggleMasterMute,
  onSetMicGain,
  onToggleSpatialAudio,
  onSetAudioProcessing,
  onSelectMicDevice,
  onTogglePeerMute,
  onTogglePeerSolo,
  onSetPeerVolume,
  onOpenCard,
  onCreateCard,
  onDeleteCard,
  onResetDeck,
  onToggleHorizon,
  onDownloadStandaloneHtml,
  onExportDeckJson,
  onImportDeckJson,
  ambientTitle,
  onCycleAmbient,
  musicVolume,
  onSetMusicVolume,
  instrumentPresetLabel,
  onCycleInstrumentPreset,
}) => {
  const initialHashCode =
    typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '').trim() : '';
  const [roomCodeDraft, setRoomCodeDraft] = useState(callSnapshot.roomId || initialHashCode);
  const [chatDraft, setChatDraft] = useState('');
  const [deckFilter, setDeckFilter] = useState<'all' | CardPayloadType>('all');
  const [copiedLink, setCopiedLink] = useState(false);
  const deckJsonInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (callSnapshot.roomId) setRoomCodeDraft(callSnapshot.roomId);
  }, [callSnapshot.roomId]);

  useEffect(() => {
    const syncHash = () => {
      if (!callSnapshot.roomId) {
        const hash = window.location.hash.replace(/^#/, '').trim();
        if (hash) setRoomCodeDraft(hash);
      }
    };
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [callSnapshot.roomId]);

  if (fullScreen) return null;

  const textTone = isDarkUi
    ? 'text-[#f2f9fa] [text-shadow:0_1px_12px_rgba(0,0,0,0.85)]'
    : 'text-[#142a38] [text-shadow:0_1px_10px_rgba(248,255,252,0.95)]';
  const accentText = isDarkUi
    ? 'text-[#7be6f7] font-semibold [text-shadow:0_1px_12px_rgba(0,0,0,0.9)]'
    : 'text-[#103244] font-bold underline decoration-[#36b4d2] decoration-2 underline-offset-4';
  const idleLink = isDarkUi
    ? 'text-[#f2f9fa]/82 hover:text-white transition-opacity cursor-pointer whitespace-nowrap shrink-0'
    : 'text-[#142a38]/80 hover:text-[#0d2230] transition-opacity cursor-pointer whitespace-nowrap shrink-0';
  const iconIdle = isDarkUi
    ? 'text-[#f2f9fa]/82 hover:text-white transition-all cursor-pointer shrink-0 p-0.5 [filter:drop-shadow(0_1px_6px_rgba(0,0,0,0.65))]'
    : 'text-[#142a38]/80 hover:text-[#0d2230] transition-all cursor-pointer shrink-0 p-0.5 [filter:drop-shadow(0_1px_6px_rgba(255,255,255,0.85))]';
  const sepClass = isDarkUi ? 'text-white/35 select-none shrink-0' : 'text-[#142a38]/28 select-none shrink-0';
  const inputUnderline = isDarkUi
    ? 'bg-transparent border-b border-white/45 focus:border-[#7be6f7] text-[#f2f9fa] placeholder:text-white/45 outline-none text-xs font-mono'
    : 'bg-transparent border-b border-[#142a38]/40 focus:border-[#247a96] text-[#142a38] placeholder:text-[#142a38]/45 outline-none text-xs font-mono';

  const sep = <span className={sepClass} aria-hidden="true">·</span>;

  const inCall = callSnapshot.mode === 'room';
  const micLive = inCall && callSnapshot.micActive;
  const camLive = callSnapshot.camActive;
  const screenLive = callSnapshot.screenActive;
  const activeScheme = resolveActiveStyleScheme(lobbyState);
  const horizonCards = lobbyState.horizonCards ?? [];
  const filteredDeck =
    deckFilter === 'all' ? deck : deck.filter((c) => c.payloadType === deckFilter);
  const dockedSet = new Set(dockedFeedIds);

  const liveVideoIds: { id: string; label: string }[] = [];
  if (callSnapshot.localCamStream) liveVideoIds.push({ id: 'self-cam', label: 'My Cam' });
  if (callSnapshot.localScreenStream) liveVideoIds.push({ id: 'self-screen', label: 'My Screen' });
  callSnapshot.peers.forEach((p) => {
    if (p.camStream) liveVideoIds.push({ id: `${p.id}-cam`, label: p.name });
    if (p.screenStream) liveVideoIds.push({ id: `${p.id}-screen`, label: `${p.name} Scr` });
  });

  const handleCopyInvite = async () => {
    const code = callSnapshot.roomId || roomCodeDraft.trim() || 'talon-101';
    const url = `${window.location.origin}${window.location.pathname}#${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const cycleMicInput = () => {
    const devs = callSnapshot.audioInputDevices;
    if (devs.length < 2) return;
    const idx = devs.findIndex((d) => d.deviceId === callSnapshot.selectedMicId);
    const next = devs[(idx + 1) % devs.length];
    if (next) onSelectMicDevice(next.deviceId);
  };

  const backButton = (
    <button
      type="button"
      onClick={() => onSelectSection('root')}
      className={`inline-flex items-center gap-0.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 hover:opacity-75 transition-opacity ${
        isDarkUi ? 'text-[#7be6f7]' : 'text-[#142a38]'
      }`}
    >
      <ChevronLeft className="w-3.5 h-3.5" />
      <span>Back</span>
    </button>
  );

  // Containerless right-side action icons aligned with header height (replaces bottom bar + Export text)
  const rightActionIcons = (
    <span className="inline-flex items-center gap-2.5 sm:gap-3 shrink-0" role="group" aria-label="Call and stage controls">
      <button
        type="button"
        onClick={onPrimaryCallShutter}
        aria-label={inCall ? (micLive ? 'Mute microphone' : 'Unmute microphone') : 'Start voice call'}
        title={inCall ? (micLive ? 'Mute Mic (M)' : 'Unmute Mic (M)') : 'Start Live Voice Call'}
        className={
          inCall
            ? micLive
              ? 'text-[#34d399] hover:opacity-80 cursor-pointer shrink-0 p-0.5 [filter:drop-shadow(0_1px_8px_rgba(52,211,153,0.55))]'
              : 'text-[#ff6b6b] hover:opacity-80 cursor-pointer shrink-0 p-0.5 [filter:drop-shadow(0_1px_6px_rgba(255,107,107,0.5))]'
            : iconIdle
        }
      >
        {!inCall ? (
          <PhoneCall className="w-3.5 h-3.5" />
        ) : micLive ? (
          <Mic className="w-3.5 h-3.5" />
        ) : (
          <MicOff className="w-3.5 h-3.5" />
        )}
      </button>

      <button
        type="button"
        onClick={onToggleCam}
        aria-label={camLive ? 'Turn camera off' : 'Turn camera on'}
        title={camLive ? 'Stop Camera' : 'Enable Camera (PiP)'}
        className={
          camLive
            ? 'text-[#44cbe0] hover:opacity-80 cursor-pointer shrink-0 p-0.5 [filter:drop-shadow(0_1px_8px_rgba(68,203,224,0.55))]'
            : iconIdle
        }
      >
        {camLive ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
      </button>

      <button
        type="button"
        onClick={onToggleScreen}
        aria-label={screenLive ? 'Stop screen sharing' : 'Share screen'}
        title={screenLive ? 'Stop Screen Share' : 'Share Screen'}
        className={
          screenLive
            ? 'text-[#34d399] hover:opacity-80 cursor-pointer shrink-0 p-0.5 [filter:drop-shadow(0_1px_8px_rgba(52,211,153,0.55))]'
            : iconIdle
        }
      >
        <MonitorUp className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={onTogglePipDock}
        aria-label={pipCount > 0 ? 'Hide video PiP overlays' : 'Show video PiP overlays'}
        title={pipCount > 0 ? 'Hide PiP Overlays' : 'Show Video PiP Overlays'}
        className={
          pipCount > 0
            ? 'text-[#c0a8ff] hover:opacity-80 cursor-pointer shrink-0 p-0.5 [filter:drop-shadow(0_1px_8px_rgba(192,168,255,0.55))]'
            : iconIdle
        }
      >
        <PictureInPicture2 className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={onToggleFullScreen}
        aria-label="Enter Full Screen (hide UI)"
        title="Full Screen (F)"
        className={iconIdle}
      >
        <Maximize2 className="w-3.5 h-3.5" />
      </button>

      {hasElevatedCard && (
        <button
          type="button"
          onClick={onDismissElevatedCard}
          aria-label="Fold expanded card"
          title="Fold Card (Esc)"
          className={
            isDarkUi
              ? 'text-[#f8b4d9] hover:text-white cursor-pointer shrink-0 p-0.5 [filter:drop-shadow(0_1px_6px_rgba(0,0,0,0.65))]'
              : 'text-[#142a38] hover:opacity-70 cursor-pointer shrink-0 p-0.5'
          }
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </span>
  );

  return (
    <header
      aria-label="TALON Sky Menu"
      className={`pointer-events-none fixed top-2.5 inset-x-3 sm:inset-x-6 z-30 flex items-center justify-center ${textTone}`}
    >
      <nav
        aria-label="Single-line sky navigation"
        className="pointer-events-auto max-w-full flex items-center gap-2.5 sm:gap-3.5 overflow-x-auto ona-no-scrollbar py-1 px-1 text-xs leading-none bg-transparent"
      >
        {/* ── ROOT TRANSPARENT SKY LINE ── */}
        {section === 'root' && (
          <>
            <button
              type="button"
              onClick={() => onSelectSection('export')}
              aria-label="Export or import room"
              title="Export Room / Backup Deck"
              className={iconIdle}
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <span className="font-serif text-[16px] sm:text-[17px] font-semibold tracking-tight whitespace-nowrap shrink-0">
              TALON
            </span>
            {sep}
            <button
              type="button"
              onClick={() => onSelectSection('call')}
              className={inCall || roomCodeDraft ? accentText + ' cursor-pointer whitespace-nowrap shrink-0' : idleLink}
            >
              {inCall
                ? `Call (${callSnapshot.peers.length + 1})`
                : roomCodeDraft
                  ? `Join #${roomCodeDraft}`
                  : 'Call'}
            </button>
            {sep}
            <button type="button" onClick={() => onSelectSection('audio')} className={idleLink}>
              Audio
            </button>
            {sep}
            <button type="button" onClick={() => onSelectSection('cards')} className={idleLink}>
              Cards
            </button>
            {sep}
            <button type="button" onClick={() => onSelectSection('style')} className={idleLink}>
              Style
            </button>
            {sep}
            <button type="button" onClick={() => onSelectSection('deck')} className={idleLink}>
              Deck ({deck.length})
            </button>
            {sep}
            <button type="button" onClick={() => onSelectSection('space')} className={idleLink}>
              Space
            </button>
            {sep}
            {rightActionIcons}
            {exportNotice && (
              <>
                {sep}
                <span className="text-[#44cbe0] font-medium whitespace-nowrap shrink-0">
                  {exportNotice}
                </span>
              </>
            )}
          </>
        )}

        {/* ── CALL INLINE DRILL-DOWN ── */}
        {section === 'call' && (
          <>
            {backButton}
            {sep}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (roomCodeDraft.trim()) onJoinRoomCode(roomCodeDraft.trim());
                else onCreateNewRoom();
              }}
              className="inline-flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={roomCodeDraft}
                onChange={(e) => setRoomCodeDraft(e.target.value)}
                placeholder="room-code"
                aria-label="Room code"
                className={`w-24 sm:w-28 py-0.5 ${inputUnderline}`}
              />
              <button type="submit" className={accentText + ' cursor-pointer whitespace-nowrap shrink-0'}>
                {inCall ? 'Switch' : 'Join'}
              </button>
            </form>
            {sep}
            {!inCall ? (
              <button type="button" onClick={onCreateNewRoom} className={idleLink}>
                New Room
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  className={copiedLink ? accentText : idleLink}
                >
                  {copiedLink ? 'Link Copied' : 'Invite'}
                </button>
                {sep}
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="text-[#ff6b6b] font-semibold hover:opacity-80 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Leave
                </button>
              </>
            )}
            {sep}
            <input
              type="text"
              value={callSnapshot.myName}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder="Your name"
              aria-label="Display name"
              className={`w-20 sm:w-24 py-0.5 ${inputUnderline}`}
            />
            <span className="inline-flex items-center gap-1.5 shrink-0">
              {VOICE_COLOR_PRESETS.slice(0, 6).map((preset) => (
                <button
                  key={preset.hex}
                  type="button"
                  title={preset.name}
                  aria-label={`Voice color ${preset.name}`}
                  onClick={() => onChangeVoiceColor(preset.hex)}
                  className={`w-3.5 h-3.5 rounded-full cursor-pointer transition-transform ${
                    callSnapshot.myColorHex === preset.hex
                      ? 'scale-125 ring-2 ring-white'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: preset.hex }}
                />
              ))}
            </span>
            {liveVideoIds.length > 0 && (
              <>
                {sep}
                <button type="button" onClick={onDockAllFeeds} className={idleLink}>
                  Dock All PiP
                </button>
                {liveVideoIds.map((vid) => (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => onToggleDockFeed(vid.id)}
                    className={dockedSet.has(vid.id) ? accentText + ' cursor-pointer whitespace-nowrap shrink-0' : idleLink}
                  >
                    {vid.label}
                  </button>
                ))}
              </>
            )}
            {inCall && (
              <>
                {sep}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatDraft.trim()) return;
                    onSendChat(chatDraft);
                    setChatDraft('');
                  }}
                  className="inline-flex items-center gap-1.5 shrink-0"
                >
                  <input
                    type="text"
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="Whisper…"
                    aria-label="Whisper chat message"
                    className={`w-28 sm:w-36 py-0.5 ${inputUnderline}`}
                  />
                  <button type="submit" className={idleLink}>
                    Send
                  </button>
                </form>
                {callSnapshot.messages.length > 0 && (
                  <span className="opacity-75 max-w-[160px] truncate shrink-0">
                    {callSnapshot.messages[callSnapshot.messages.length - 1].senderName}:{' '}
                    {callSnapshot.messages[callSnapshot.messages.length - 1].text}
                  </span>
                )}
              </>
            )}
            {callSnapshot.errorNotice && (
              <>
                {sep}
                <span className="text-[#44cbe0] whitespace-nowrap shrink-0">
                  {callSnapshot.errorNotice}
                </span>
              </>
            )}
          </>
        )}

        {/* ── STUDIO AUDIO MIXER INLINE DRILL-DOWN ── */}
        {section === 'audio' && (
          <>
            {backButton}
            {sep}
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="opacity-75">Master</span>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={callSnapshot.masterMuted ? 0 : callSnapshot.masterVolume}
                onChange={(e) => onSetMasterVolume(parseFloat(e.target.value))}
                aria-label="Master output volume"
                className="w-16 sm:w-20 ona-slider"
              />
              <span className="font-mono tabular-nums text-[11px] w-8">
                {callSnapshot.masterMuted ? 'OFF' : `${Math.round(callSnapshot.masterVolume * 100)}%`}
              </span>
            </label>
            <button
              type="button"
              onClick={onToggleMasterMute}
              className={
                callSnapshot.masterMuted
                  ? 'text-[#ff6b6b] font-semibold cursor-pointer whitespace-nowrap shrink-0'
                  : idleLink
              }
            >
              {callSnapshot.masterMuted ? 'Deafened' : 'Deafen'}
            </button>
            {sep}
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="opacity-75">Mic</span>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={callSnapshot.micGain}
                onChange={(e) => onSetMicGain(parseFloat(e.target.value))}
                aria-label="Microphone gain"
                className="w-16 sm:w-20 ona-slider"
              />
              <span className="font-mono tabular-nums text-[11px] w-8">
                {Math.round(callSnapshot.micGain * 100)}%
              </span>
            </label>
            <ImperativeSkyVu
              callEngine={callEngine}
              muted={!callSnapshot.micActive}
              isDarkUi={isDarkUi}
            />
            {sep}
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="opacity-75">Music</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={callSnapshot.masterMuted ? 0 : musicVolume}
                onChange={(e) => onSetMusicVolume(parseFloat(e.target.value))}
                aria-label="Music & keyboard volume"
                className="w-16 sm:w-20 ona-slider"
              />
              <span className="font-mono tabular-nums text-[11px] w-8">
                {callSnapshot.masterMuted || musicVolume <= 0.01 ? 'OFF' : `${Math.round(musicVolume * 100)}%`}
              </span>
            </label>
            <button
              type="button"
              onClick={onCycleAmbient}
              title="Shift+M to cycle ambient classics"
              className={
                ambientTitle !== null
                  ? accentText + ' cursor-pointer whitespace-nowrap shrink-0'
                  : idleLink
              }
            >
              {ambientTitle ? `♪ ${ambientTitle}` : '♪ Music'}
            </button>
            {sep}
            <button
              type="button"
              onClick={onCycleInstrumentPreset}
              title="Shift+P to cycle vintage keyboard presets"
              className={accentText + ' cursor-pointer whitespace-nowrap shrink-0'}
            >
              {instrumentPresetLabel}
            </button>
            {sep}
            <button
              type="button"
              onClick={onToggleSpatialAudio}
              className={callSnapshot.spatialAudio ? accentText + ' cursor-pointer whitespace-nowrap shrink-0' : idleLink}
            >
              3D Spatial
            </button>
            {sep}
            <button
              type="button"
              onClick={() =>
                onSetAudioProcessing({ noiseSuppression: !callSnapshot.noiseSuppression })
              }
              className={callSnapshot.noiseSuppression ? accentText + ' cursor-pointer whitespace-nowrap shrink-0' : idleLink}
            >
              Noise
            </button>
            {sep}
            <button
              type="button"
              onClick={() =>
                onSetAudioProcessing({ echoCancellation: !callSnapshot.echoCancellation })
              }
              className={callSnapshot.echoCancellation ? accentText + ' cursor-pointer whitespace-nowrap shrink-0' : idleLink}
            >
              Echo
            </button>
            {callSnapshot.audioInputDevices.length > 1 && (
              <>
                {sep}
                <button type="button" onClick={cycleMicInput} className={idleLink}>
                  Input:{' '}
                  {(
                    callSnapshot.audioInputDevices.find(
                      (d) => d.deviceId === callSnapshot.selectedMicId,
                    )?.label || 'Default'
                  ).slice(0, 14)}
                </button>
              </>
            )}
            {callSnapshot.peers.map((peer) => {
              const isSolo = callSnapshot.soloPeerId === peer.id;
              return (
                <React.Fragment key={peer.id}>
                  {sep}
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: peer.colorHex }}
                    />
                    <span className="font-medium max-w-[72px] truncate">{peer.name}</span>
                    <ImperativeSkyVu
                      callEngine={callEngine}
                      peerId={peer.id}
                      muted={peer.muted || callSnapshot.masterMuted}
                      isDarkUi={isDarkUi}
                    />
                    <button
                      type="button"
                      onClick={() => onTogglePeerMute(peer.id)}
                      className={peer.muted ? 'text-[#ff6b6b] font-bold cursor-pointer' : idleLink}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePeerSolo(peer.id)}
                      className={isSolo ? accentText + ' cursor-pointer' : idleLink}
                    >
                      S
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={peer.muted ? 0 : peer.volume}
                      onChange={(e) => onSetPeerVolume(peer.id, parseFloat(e.target.value))}
                      aria-label={`${peer.name} volume`}
                      className="w-14 ona-slider"
                    />
                  </span>
                </React.Fragment>
              );
            })}
          </>
        )}

        {/* ── CARDS INLINE DRILL-DOWN (Formations · Deal · Backs · Rotate · Sizing · Kerning · Placement) ── */}
        {section === 'cards' && (
          <>
            {backButton}
            {sep}
            {ONAROOM_FORMATIONS.map((fm) => (
              <button
                key={fm.id}
                type="button"
                onClick={() => onUpdateLobby({ formationIndex: fm.index })}
                className={
                  lobbyState.formationIndex === fm.index
                    ? accentText + ' cursor-pointer whitespace-nowrap shrink-0'
                    : idleLink
                }
              >
                {fm.label}
              </button>
            ))}
            {sep}
            <button
              type="button"
              onClick={() => onUpdateLobby({ dealSeed: (lobbyState.dealSeed + 1) % 999 })}
              className={idleLink}
            >
              Deal
            </button>
            {sep}
            <button
              type="button"
              onClick={() => onUpdateLobby({ faceUp: !lobbyState.faceUp })}
              className={!lobbyState.faceUp ? accentText + ' cursor-pointer whitespace-nowrap shrink-0' : idleLink}
            >
              {lobbyState.faceUp ? 'Backs' : 'Fronts'}
            </button>
            {sep}
            <button
              type="button"
              onClick={() => onUpdateLobby({ autoRotate: !lobbyState.autoRotate })}
              className={lobbyState.autoRotate ? accentText + ' cursor-pointer whitespace-nowrap shrink-0' : idleLink}
            >
              Rotate {lobbyState.autoRotate ? 'On' : 'Off'}
            </button>
            {sep}
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="opacity-75">Size</span>
              <input
                type="range"
                min={0.55}
                max={1.85}
                step={0.05}
                value={lobbyState.cardScale ?? 1.0}
                onChange={(e) => onUpdateLobby({ cardScale: parseFloat(e.target.value) })}
                className="w-14 ona-slider"
              />
              <span className="font-mono tabular-nums text-[10.5px]">
                {Math.round((lobbyState.cardScale ?? 1.0) * 100)}%
              </span>
            </label>
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="opacity-75">Kern</span>
              <input
                type="range"
                min={0.45}
                max={1.8}
                step={0.05}
                value={lobbyState.cardKerning ?? 1.0}
                onChange={(e) => onUpdateLobby({ cardKerning: parseFloat(e.target.value) })}
                className="w-14 ona-slider"
              />
              <span className="font-mono tabular-nums text-[10.5px]">
                {Math.round((lobbyState.cardKerning ?? 1.0) * 100)}%
              </span>
            </label>
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="opacity-75">Dist</span>
              <input
                type="range"
                min={16}
                max={46}
                step={1}
                value={lobbyState.cardRadius ?? 26}
                onChange={(e) => onUpdateLobby({ cardRadius: parseFloat(e.target.value) })}
                className="w-14 ona-slider"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="opacity-75">Height</span>
              <input
                type="range"
                min={-4}
                max={14}
                step={0.5}
                value={lobbyState.cardElevation ?? 0}
                onChange={(e) => onUpdateLobby({ cardElevation: parseFloat(e.target.value) })}
                className="w-14 ona-slider"
              />
            </label>
            {horizonCards.length > 0 && (
              <>
                {sep}
                {horizonCards.map((hc) => {
                  const card = deck.find((c) => c.id === hc.cardId);
                  return (
                    <button
                      key={hc.cardId}
                      type="button"
                      onClick={() => onRemoveHorizonCard(hc.cardId)}
                      title="Remove from sky horizon"
                      className="inline-flex items-center gap-1 text-[#44cbe0] hover:opacity-75 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Sunrise className="w-3 h-3" />
                      <span className="max-w-[78px] truncate">{card?.front.title || hc.cardId}</span>
                      <X className="w-3 h-3" />
                    </button>
                  );
                })}
              </>
            )}
            {sep}
            <button
              type="button"
              onClick={() =>
                onUpdateLobby({
                  cardScale: DEFAULT_ONAROOM_LOBBY_STATE.cardScale,
                  cardKerning: DEFAULT_ONAROOM_LOBBY_STATE.cardKerning,
                  cardRadius: DEFAULT_ONAROOM_LOBBY_STATE.cardRadius,
                  cardElevation: DEFAULT_ONAROOM_LOBBY_STATE.cardElevation,
                })
              }
              className={idleLink}
            >
              Reset
            </button>
          </>
        )}

        {/* ── STYLE INLINE DRILL-DOWN: 1–9 WORDLESS VISUAL WORLD DIAL (4 SANDS + 5 OPEN SKYS) + FILTER + GRAIN/WAVE ── */}
        {section === 'style' && (
          <>
            {backButton}
            {sep}
            {/* 9 Wordless Visual Swatches: 1–4 Digital Sand (split sky/sand horizon orb), 5–9 Open Sky (luminous iridescent sphere) */}
            <span className="inline-flex items-center gap-2 shrink-0" role="radiogroup" aria-label="World palette and floor presets">
              {TALON_WORLD_PRESETS.map((preset, idx) => {
                const selected = (lobbyState.colorSchemeIndex ?? 0) === idx;
                const isSand = preset.floorMode === 5;
                const bg = isSand
                  ? `linear-gradient(180deg, ${preset.swatch[0]} 0%, ${preset.swatch[1]} 48%, ${preset.sandColors[1]} 52%, ${preset.sandColors[0]} 100%)`
                  : `radial-gradient(circle at 30% 28%, rgba(255,255,255,0.88) 0%, ${preset.swatch[2]} 26%, ${preset.swatch[1]} 60%, ${preset.swatch[0]} 100%)`;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={isSand ? `Sand preset ${idx + 1}` : `Open sky preset ${idx + 1}`}
                    onClick={() =>
                      onUpdateLobby({
                        colorSchemeIndex: idx,
                        floorIndex: preset.floorMode,
                      })
                    }
                    className={`relative w-[18px] h-[18px] rounded-full cursor-pointer transition-transform shrink-0 ${
                      selected
                        ? 'scale-125 ring-2 ring-white shadow-[0_0_10px_rgba(255,255,255,0.65)]'
                        : 'opacity-85 hover:opacity-100 hover:scale-110 ring-1 ring-white/40'
                    }`}
                    style={{ background: bg }}
                  >
                    {isSand && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-[2px] top-1/2 h-[1px] bg-white/75"
                      />
                    )}
                  </button>
                );
              })}
            </span>
            {sep}
            {ONAROOM_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onUpdateLobby({ styleIndex: st.index })}
                className={
                  lobbyState.styleIndex === st.index
                    ? accentText + ' cursor-pointer whitespace-nowrap shrink-0'
                    : idleLink
                }
              >
                {st.shortLabel}
              </button>
            ))}
            {sep}
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="opacity-75">Grain</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={lobbyState.grain}
                onChange={(e) => onUpdateLobby({ grain: parseFloat(e.target.value) })}
                className="w-14 ona-slider"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="opacity-75">Wave</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={lobbyState.wave}
                onChange={(e) => onUpdateLobby({ wave: parseFloat(e.target.value) })}
                className="w-14 ona-slider"
              />
            </label>
            <span className="sr-only">{activeScheme.id}</span>
          </>
        )}

        {/* ── DECK INLINE DRILL-DOWN ── */}
        {section === 'deck' && (
          <>
            {backButton}
            {sep}
            <button
              type="button"
              onClick={() => setDeckFilter('all')}
              className={deckFilter === 'all' ? accentText + ' cursor-pointer whitespace-nowrap shrink-0' : idleLink}
            >
              All ({deck.length})
            </button>
            {(['canvas', 'embed', 'file'] as CardPayloadType[]).map((pt) => {
              const th = CARD_BACK_THEMES[pt];
              return (
                <button
                  key={pt}
                  type="button"
                  onClick={() => setDeckFilter(pt)}
                  className={deckFilter === pt ? accentText + ' cursor-pointer whitespace-nowrap shrink-0' : idleLink}
                >
                  {th.shortLabel}
                </button>
              );
            })}
            {sep}
            {(['canvas', 'embed', 'file'] as CardPayloadType[]).map((pt) => {
              const th = CARD_BACK_THEMES[pt];
              return (
                <button
                  key={`add-${pt}`}
                  type="button"
                  disabled={deck.length >= 54}
                  onClick={() => onCreateCard(pt)}
                  className="inline-flex items-center gap-0.5 hover:opacity-100 opacity-85 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-35"
                >
                  <Plus className="w-3 h-3" style={{ color: th.accentHex }} />
                  <span>{th.shortLabel}</span>
                </button>
              );
            })}
            {sep}
            {filteredDeck.map((slide) => {
              const th = CARD_BACK_THEMES[slide.payloadType];
              const inSky = horizonCardIds.has(slide.id);
              return (
                <span key={slide.id} className="inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenCard(slide)}
                    className={`inline-flex items-center gap-1 ${idleLink}`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: th.secondaryHex }}
                    />
                    <span className="max-w-[110px] truncate">{slide.front.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleHorizon(slide)}
                    title={inSky ? 'Remove from horizon sky' : 'Place in horizon sky'}
                    aria-label={inSky ? `Remove ${slide.front.title} from horizon` : `Place ${slide.front.title} in horizon`}
                    className={`cursor-pointer ${inSky ? 'text-[#44cbe0]' : 'opacity-45 hover:opacity-90'}`}
                  >
                    <Sunrise className="w-3 h-3" />
                  </button>
                  {deck.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteCard(slide.id)}
                      title={`Delete ${slide.front.title}`}
                      aria-label={`Delete ${slide.front.title}`}
                      className="opacity-35 hover:opacity-100 hover:text-[#ff6b6b] cursor-pointer transition-opacity"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              );
            })}
            {sep}
            <button
              type="button"
              onClick={onResetDeck}
              className="opacity-65 hover:opacity-100 cursor-pointer whitespace-nowrap shrink-0"
            >
              Reset Deck
            </button>
          </>
        )}

        {/* ── VIRGINIA SYLVA SPACE ADD-ONS INLINE DRILL-DOWN ── */}
        {section === 'space' && (
          <>
            {backButton}
            {sep}
            <button
              type="button"
              onClick={() =>
                onUpdateLobby({ showGlassOrbs: !(lobbyState.showGlassOrbs !== false) })
              }
              aria-pressed={lobbyState.showGlassOrbs !== false}
              className={
                lobbyState.showGlassOrbs !== false
                  ? accentText + ' cursor-pointer whitespace-nowrap shrink-0'
                  : idleLink
              }
            >
              Virginia Glass Orbs: {lobbyState.showGlassOrbs !== false ? 'On' : 'Off'}
            </button>
            {sep}
            <button
              type="button"
              onClick={() =>
                onUpdateLobby({ showPianoShrine: !(lobbyState.showPianoShrine !== false) })
              }
              aria-pressed={lobbyState.showPianoShrine !== false}
              className={
                lobbyState.showPianoShrine !== false
                  ? accentText + ' cursor-pointer whitespace-nowrap shrink-0'
                  : idleLink
              }
            >
              Far-Horizon Piano: {lobbyState.showPianoShrine !== false ? 'On' : 'Off'}
            </button>
            {sep}
            <button
              type="button"
              onClick={onCycleAmbient}
              aria-pressed={ambientTitle !== null}
              title="Shift+M to cycle ambient classics"
              className={
                ambientTitle !== null
                  ? accentText + ' cursor-pointer whitespace-nowrap shrink-0'
                  : idleLink
              }
            >
              {ambientTitle ? `♪ ${ambientTitle}` : 'Ambient: Off (Shift+M)'}
            </button>
            {sep}
            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span className="opacity-75">Chimes</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={lobbyState.chimeVolume ?? 0.45}
                onChange={(e) => onUpdateLobby({ chimeVolume: parseFloat(e.target.value) })}
                aria-label="Spatial chime volume"
                className="w-16 ona-slider"
              />
              <span className="font-mono tabular-nums text-[10.5px]">
                {Math.round((lobbyState.chimeVolume ?? 0.45) * 100)}%
              </span>
            </label>
          </>
        )}

        {/* ── EXPORT INLINE DRILL-DOWN ── */}
        {section === 'export' && (
          <>
            {backButton}
            {sep}
            <button
              type="button"
              disabled={exportBusy}
              onClick={onDownloadStandaloneHtml}
              className={accentText + ' cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45'}
            >
              {exportBusy ? 'Packaging…' : 'Download Room (.html)'}
            </button>
            {sep}
            <button type="button" onClick={onExportDeckJson} className={idleLink}>
              Backup JSON
            </button>
            {sep}
            <input
              ref={deckJsonInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportDeckJson(f);
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => deckJsonInputRef.current?.click()}
              className={idleLink}
            >
              Import JSON
            </button>
            {exportNotice && (
              <>
                {sep}
                <span className="text-[#44cbe0] font-medium whitespace-nowrap shrink-0">
                  {exportNotice}
                </span>
              </>
            )}
          </>
        )}
      </nav>
    </header>
  );
};
