import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minimize2, Sunrise, X } from 'lucide-react';
import { CameraPipDock } from './components/CameraPipDock';
import { DatumKeyOverlay } from './components/DatumKeyOverlay';
import { MobileBubbleGamepad } from './components/MobileBubbleGamepad';
import { PaperSky3DStage } from './components/PaperSky3DStage';
import type { SeamlessCardCanvasHandle } from './components/SeamlessCardCanvas';
import { SkyDockSection, SkyLineDock } from './components/SkyLineDock';
import { TradingCardSlideStage } from './components/TradingCardSlideStage';
import { sharedAmbientClassics } from './engine/ambientClassicsSynth';
import { sharedKeyboardPresets } from './engine/keyboardPresetsSynth';
import {
  CallRoomEngine,
  CallRoomSnapshot,
  CanvasDeltaPacket,
  randomVirginiaRoomCode,
} from './engine/callRoomEngine';
import { sharedHorizonAudioHub } from './engine/horizonAudioHub';
import {
  DEFAULT_ONAROOM_LOBBY_STATE,
  HorizonEditorLock,
  HorizonPlacement,
  MAX_HORIZON_SLOTS,
  OnaroomLobbyState,
  resolveActiveStyleScheme,
} from './engine/onaroomPaperSkyLobby';
import { buildStandaloneOnaroomHtml } from './engine/standaloneExporter';
import {
  CARD_BACK_THEMES,
  CanvasGroupColorId,
  CanvasItem,
  CardPayloadType,
  TradingCardSlide,
  createBlankTradingCard,
  createStarterDeck,
  loadPersistedDeck,
  renderCanvasItemsToSnapshot,
  resolveCanvasGroupColor,
  savePersistedDeck,
} from './engine/tradingCardDeck';
import { createSpatialInputState } from './engine/virginiaSylvaArtifacts';

const MAX_HORIZON_EDITORS = 4;

function fixedSlotAzimuth(slotIndex: number): number {
  const safeIdx = ((slotIndex % MAX_HORIZON_SLOTS) + MAX_HORIZON_SLOTS) % MAX_HORIZON_SLOTS;
  return (safeIdx / MAX_HORIZON_SLOTS) * Math.PI * 2;
}

/**
 * Deterministic horizon state reconciler:
 * - Guarantees at most MAX_HORIZON_SLOTS (6) unique fixed world slots (0..5) and unique cardIds.
 * - Guarantees strictly 1 active editable horizon asset per lobby member (up to 4 concurrent members).
 * - Automatically prunes locks referencing undocked/deleted cards so horizon disputes never occur.
 */
function reconcileHorizonState(
  rawCards: HorizonPlacement[] | undefined,
  rawEditors: Record<string, HorizonEditorLock> | undefined,
  validCardIds?: Set<string>,
): { horizonCards: HorizonPlacement[]; horizonEditors: Record<string, HorizonEditorLock> } {
  const usedSlots = new Set<number>();
  const usedCardIds = new Set<string>();
  const cleanCards: HorizonPlacement[] = [];

  for (const raw of rawCards ?? []) {
    if (!raw?.cardId) continue;
    if (validCardIds && !validCardIds.has(raw.cardId)) continue;
    if (usedCardIds.has(raw.cardId)) continue;
    if (cleanCards.length >= MAX_HORIZON_SLOTS) break;

    let slot =
      typeof raw.slotIndex === 'number' && raw.slotIndex >= 0 && raw.slotIndex < MAX_HORIZON_SLOTS
        ? Math.floor(raw.slotIndex)
        : -1;
    if (slot < 0 || usedSlots.has(slot)) {
      slot = Array.from({ length: MAX_HORIZON_SLOTS }, (_, i) => i).find((i) => !usedSlots.has(i)) ?? -1;
    }
    if (slot < 0) break;

    usedSlots.add(slot);
    usedCardIds.add(raw.cardId);
    cleanCards.push({
      slotIndex: slot,
      cardId: raw.cardId,
      azimuth: fixedSlotAzimuth(slot),
      elevation: typeof raw.elevation === 'number' ? raw.elevation : 0.08,
      opacity: typeof raw.opacity === 'number' ? raw.opacity : 0.92,
      dockedAt: raw.dockedAt ?? Date.now(),
    });
  }
  cleanCards.sort((a, b) => a.slotIndex - b.slotIndex);

  const dockedSet = new Set(cleanCards.map((c) => c.cardId));
  const editorEntries = Object.entries(rawEditors ?? {})
    .filter(([, lock]) => lock && lock.cardId && dockedSet.has(lock.cardId))
    .sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0))
    .slice(0, MAX_HORIZON_EDITORS);

  const cleanEditors: Record<string, HorizonEditorLock> = {};
  for (const [key, lock] of editorEntries) {
    cleanEditors[key] = lock;
  }

  return { horizonCards: cleanCards, horizonEditors: cleanEditors };
}

function triggerFileDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1800);
}

export default function App() {
  const [lobbyState, setLobbyState] = useState<OnaroomLobbyState>(DEFAULT_ONAROOM_LOBBY_STATE);
  const [deck, setDeck] = useState<TradingCardSlide[]>(() => loadPersistedDeck());

  // Elevated in-space widescreen card (strictly backloaded; WebGL 360° sky stays live around it)
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const cardAnchorElRef = useRef<HTMLDivElement | null>(null);
  const cameraAzimuthGetterRef = useRef<() => number>(() => 0);
  const canvasRef = useRef<SeamlessCardCanvasHandle | null>(null);

  // Imperative mobile touch gamepad input ref (zero React re-renders during flight/orbit)
  const spatialInputRef = useRef(createSpatialInputState());

  // Transparent Single-Line Top Sky Dock, Full Screen, Datum Key ("I"), Ambient Classics ("Shift+M") & Presets ("Shift+P") state
  const [skySection, setSkySection] = useState<SkyDockSection>('root');
  const [fullScreen, setFullScreen] = useState(false);
  const [showDatumKey, setShowDatumKey] = useState(false);
  const [ambientTitle, setAmbientTitle] = useState<string | null>(null);
  const [musicVolume, setMusicVolume] = useState<number>(0.45);
  const [instrumentPreset, setInstrumentPreset] = useState(() => sharedKeyboardPresets.getPreset());
  const [ambientWhisper, setAmbientWhisper] = useState<string | null>(null);
  const ambientWhisperTimerRef = useRef<number | null>(null);

  // Export, Horizon-Full Switcher & Multi-User Floating PiP state
  const [exportBusy, setExportBusy] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [pendingHorizonSwitchCard, setPendingHorizonSwitchCard] = useState<TradingCardSlide | null>(
    null,
  );
  const [dockedFeedIds, setDockedFeedIds] = useState<string[]>([]);
  const [showPipEmptyPrompt, setShowPipEmptyPrompt] = useState(false);
  const seenRemoteFeedIdsRef = useRef<Set<string>>(new Set());
  const localMemberKeyRef = useRef<string>(
    `member-${Math.random().toString(36).slice(2, 8)}`,
  );

  // Refs for voice-first P2P sync without stale closures
  const lobbyRef = useRef(lobbyState);
  lobbyRef.current = lobbyState;
  const deckRef = useRef(deck);
  deckRef.current = deck;

  // Always-mounted CallRoomEngine (Opus 32 kbps voice priority + Closed-Loop Governor + P2P sync)
  const callEngine = useMemo(() => new CallRoomEngine(sharedHorizonAudioHub), []);
  const [callSnapshot, setCallSnapshot] = useState<CallRoomSnapshot>(() =>
    callEngine.getSnapshot(),
  );
  const callSnapRef = useRef(callSnapshot);
  callSnapRef.current = callSnapshot;

  useEffect(() => {
    const unsub = callEngine.subscribe(setCallSnapshot);
    void callEngine.refreshAudioDevices();
    callEngine.setSyncCallbacks({
      getSyncSnapshot: () => ({
        stage: lobbyRef.current,
        deck: deckRef.current,
      }),
      onStageSync: (incoming) => {
        setLobbyState((prev) => {
          if (incoming.version < prev.version) return prev;
          const reconciled = reconcileHorizonState(
            incoming.horizonCards ?? prev.horizonCards,
            incoming.horizonEditors ?? prev.horizonEditors,
          );
          return {
            ...prev,
            ...incoming,
            ...reconciled,
          };
        });
      },
      onCardSync: (incomingCard) => {
        setDeck((prev) => {
          const exists = prev.some((c) => c.id === incomingCard.id);
          if (!exists) return [...prev, incomingCard];
          return prev.map((c) =>
            c.id === incomingCard.id && incomingCard.revision >= c.revision
              ? {
                  ...incomingCard,
                  canvas: {
                    ...incomingCard.canvas,
                    snapshotDataUrl: c.canvas.snapshotDataUrl,
                  },
                }
              : c,
          );
        });
      },
      onDeckSync: (incomingDeck, incomingStage) => {
        if (incomingStage) {
          setLobbyState((prev) => {
            if (incomingStage.version <= prev.version) return prev;
            const reconciled = reconcileHorizonState(
              incomingStage.horizonCards ?? prev.horizonCards,
              incomingStage.horizonEditors ?? prev.horizonEditors,
            );
            return {
              ...prev,
              ...incomingStage,
              ...reconciled,
            };
          });
        }
        setDeck((prev) => {
          const byId = new Map<string, TradingCardSlide>(prev.map((c) => [c.id, c]));
          for (const remote of incomingDeck) {
            const local = byId.get(remote.id);
            if (!local || remote.revision > local.revision) {
              byId.set(remote.id, remote);
            }
          }
          return Array.from(byId.values()).sort((a, b) => a.slotNumber - b.slotNumber);
        });
      },
      onCanvasDelta: (delta) => {
        setDeck((prev) =>
          prev.map((c) => {
            if (c.id !== delta.cardId) return c;
            if (delta.op === 'clear') {
              return { ...c, canvas: { ...c.canvas, items: [] }, updatedAt: Date.now() };
            }
            if (delta.op === 'remove' && delta.itemId) {
              return {
                ...c,
                canvas: {
                  ...c.canvas,
                  items: c.canvas.items.filter((it) => it.id !== delta.itemId),
                },
                updatedAt: Date.now(),
              };
            }
            if (delta.op === 'add' && delta.item) {
              if (c.canvas.items.some((it) => it.id === delta.item?.id)) return c;
              return {
                ...c,
                canvas: { ...c.canvas, items: [...c.canvas.items, delta.item] },
                updatedAt: Date.now(),
              };
            }
            if (delta.op === 'update' && delta.item) {
              return {
                ...c,
                canvas: {
                  ...c.canvas,
                  items: c.canvas.items.map((it) =>
                    it.id === delta.item?.id ? delta.item : it,
                  ),
                },
                updatedAt: Date.now(),
              };
            }
            return c;
          }),
        );
      },
    });
    return () => {
      unsub();
      callEngine.dispose();
    };
  }, [callEngine]);

  // Auto-dock newly arriving remote peer camera/screen streams so BOTH users get borderless PiPs
  useEffect(() => {
    const liveIds = new Set<string>();
    if (callSnapshot.localCamStream) liveIds.add('self-cam');
    if (callSnapshot.localScreenStream) liveIds.add('self-screen');
    const newlyArrivedRemote: string[] = [];

    callSnapshot.peers.forEach((p) => {
      if (p.camStream) {
        const id = `${p.id}-cam`;
        liveIds.add(id);
        if (!seenRemoteFeedIdsRef.current.has(id)) {
          seenRemoteFeedIdsRef.current.add(id);
          newlyArrivedRemote.push(id);
        }
      }
      if (p.screenStream) {
        const id = `${p.id}-screen`;
        liveIds.add(id);
        if (!seenRemoteFeedIdsRef.current.has(id)) {
          seenRemoteFeedIdsRef.current.add(id);
          newlyArrivedRemote.push(id);
        }
      }
    });

    for (const id of Array.from(seenRemoteFeedIdsRef.current)) {
      if (!liveIds.has(id)) seenRemoteFeedIdsRef.current.delete(id);
    }

    setDockedFeedIds((prev) => {
      const cleaned = prev.filter((id) => liveIds.has(id));
      const merged = [...cleaned];
      for (const id of newlyArrivedRemote) {
        if (!merged.includes(id)) merged.push(id);
      }
      if (merged.length === prev.length && merged.every((v, i) => v === prev[i])) {
        return prev;
      }
      return merged;
    });
  }, [callSnapshot]);

  // Persist deck edits locally (debounced softly)
  useEffect(() => {
    const t = window.setTimeout(() => savePersistedDeck(deck), 450);
    return () => window.clearTimeout(t);
  }, [deck]);

  const activeCard = useMemo(
    () => (activeCardId ? deck.find((c) => c.id === activeCardId) ?? null : null),
    [deck, activeCardId],
  );

  const horizonCardIds = useMemo(
    () => new Set((lobbyState.horizonCards ?? []).map((h) => h.cardId)),
    [lobbyState.horizonCards],
  );

  const activeScheme = resolveActiveStyleScheme(lobbyState);
  const isDarkUi = activeScheme.dark;

  const updateLobby = useCallback(
    (patch: Partial<OnaroomLobbyState>) => {
      setLobbyState((prev) => {
        const next: OnaroomLobbyState = {
          ...prev,
          ...patch,
          version: prev.version + 1,
        };
        callEngine.broadcastStage(next);
        return next;
      });
    },
    [callEngine],
  );

  const updateActiveCard = useCallback(
    (patch: Partial<TradingCardSlide>, broadcast = true) => {
      if (!activeCardId) return;
      setDeck((prev) =>
        prev.map((card) => {
          if (card.id !== activeCardId) return card;
          const updated: TradingCardSlide = {
            ...card,
            ...patch,
            revision: card.revision + 1,
            updatedAt: Date.now(),
          };
          if (broadcast) {
            callEngine.broadcastCard(updated);
          }
          return updated;
        }),
      );
    },
    [activeCardId, callEngine],
  );

  const handleEmitCanvasDelta = useCallback(
    (delta: CanvasDeltaPacket) => {
      callEngine.broadcastCanvasDelta(delta);
    },
    [callEngine],
  );

  const snapshotActiveCanvas = useCallback(() => {
    if (activeCard && activeCard.payloadType === 'canvas' && canvasRef.current) {
      const snap = canvasRef.current.captureSnapshot();
      if (snap) {
        setDeck((prev) =>
          prev.map((c) =>
            c.id === activeCard.id
              ? { ...c, canvas: { ...c.canvas, snapshotDataUrl: snap } }
              : c,
          ),
        );
      }
    }
  }, [activeCard]);

  const showQuietNotice = useCallback((msg: string, ms = 2600) => {
    setExportNotice(msg);
    window.setTimeout(() => {
      setExportNotice((cur) => (cur === msg ? null : cur));
    }, ms);
  }, []);

  const releaseMyHorizonEditLock = useCallback(() => {
    const myKey = localMemberKeyRef.current;
    const editors = lobbyRef.current.horizonEditors ?? {};
    if (!editors[myKey]) return;
    const nextEditors = { ...editors };
    delete nextEditors[myKey];
    updateLobby({ horizonEditors: nextEditors });
  }, [updateLobby]);

  const handleCardTriggered = useCallback(
    (card: TradingCardSlide) => {
      if (activeCardId && activeCardId !== card.id) {
        snapshotActiveCanvas();
      }
      // Opening a card from the deck releases any horizon-slot bloom lock unless that card is docked
      if (!horizonCardIds.has(card.id)) {
        releaseMyHorizonEditLock();
      }
      setActiveCardId(card.id);
    },
    [activeCardId, horizonCardIds, releaseMyHorizonEditLock, snapshotActiveCanvas],
  );

  // Clicking a docked horizon card ONCE claims this lobby member's single active edit slot + triggers reactive bloom!
  const handleClickHorizonCard = useCallback(
    (card: TradingCardSlide, slotIndex: number) => {
      if (activeCardId && activeCardId !== card.id) {
        snapshotActiveCanvas();
      }
      const myKey = localMemberKeyRef.current;
      const snap = callSnapRef.current;
      const existingEditors = lobbyRef.current.horizonEditors ?? {};
      const nextEditors: Record<string, HorizonEditorLock> = {
        ...existingEditors,
        [myKey]: {
          peerId: myKey,
          name: snap.myName || 'You',
          colorHex: snap.myColorHex || '#5be8ff',
          cardId: card.id,
          updatedAt: Date.now(),
        },
      };
      const reconciled = reconcileHorizonState(lobbyRef.current.horizonCards, nextEditors);
      updateLobby(reconciled);
      setActiveCardId(card.id);
      showQuietNotice(`Editing Horizon #${slotIndex + 1} · ${card.front.title}`, 2200);
    },
    [activeCardId, showQuietNotice, snapshotActiveCanvas, updateLobby],
  );

  const handleDismissActiveCard = useCallback(() => {
    snapshotActiveCanvas();
    releaseMyHorizonEditLock();
    setActiveCardId(null);
  }, [releaseMyHorizonEditLock, snapshotActiveCanvas]);

  const handleToggleHorizon = useCallback(
    (card: TradingCardSlide) => {
      const existing = lobbyRef.current.horizonCards ?? [];
      const alreadyPlaced = existing.find((h) => h.cardId === card.id);
      if (alreadyPlaced) {
        const nextCards = existing.filter((h) => h.cardId !== card.id);
        const reconciled = reconcileHorizonState(nextCards, lobbyRef.current.horizonEditors);
        updateLobby(reconciled);
        showQuietNotice(`Undocked ${card.front.title} from horizon`, 2000);
        return;
      }

      // If all 6 fixed horizon slots are occupied, open the conflict-free Horizon Switcher!
      if (existing.length >= MAX_HORIZON_SLOTS) {
        setPendingHorizonSwitchCard(card);
        return;
      }

      // Choose the nearest unoccupied fixed world slot (0..5) to current camera facing
      const usedSlots = new Set(existing.map((h) => h.slotIndex));
      const camYaw = cameraAzimuthGetterRef.current();
      let bestSlot = 0;
      let bestDist = Infinity;
      for (let s = 0; s < MAX_HORIZON_SLOTS; s++) {
        if (usedSlots.has(s)) continue;
        const az = fixedSlotAzimuth(s);
        const d = Math.abs(Math.atan2(Math.sin(az - camYaw), Math.cos(az - camYaw)));
        if (d < bestDist) {
          bestDist = d;
          bestSlot = s;
        }
      }

      const nextCards: HorizonPlacement[] = [
        ...existing,
        {
          slotIndex: bestSlot,
          cardId: card.id,
          azimuth: fixedSlotAzimuth(bestSlot),
          elevation: 0.08,
          opacity: 0.92,
          dockedAt: Date.now(),
        },
      ];
      const reconciled = reconcileHorizonState(nextCards, lobbyRef.current.horizonEditors);
      updateLobby(reconciled);
      showQuietNotice(`Docked to Horizon #${bestSlot + 1} · Click mural to edit`, 2400);
    },
    [showQuietNotice, updateLobby],
  );

  const handleConfirmHorizonSwitch = useCallback(
    (targetSlotIndex: number) => {
      if (!pendingHorizonSwitchCard) return;
      const existing = lobbyRef.current.horizonCards ?? [];
      const nextCards: HorizonPlacement[] = [
        ...existing.filter(
          (h) => h.slotIndex !== targetSlotIndex && h.cardId !== pendingHorizonSwitchCard.id,
        ),
        {
          slotIndex: targetSlotIndex,
          cardId: pendingHorizonSwitchCard.id,
          azimuth: fixedSlotAzimuth(targetSlotIndex),
          elevation: 0.08,
          opacity: 0.92,
          dockedAt: Date.now(),
        },
      ];
      const reconciled = reconcileHorizonState(nextCards, lobbyRef.current.horizonEditors);
      updateLobby(reconciled);
      showQuietNotice(
        `Switched Horizon #${targetSlotIndex + 1} to ${pendingHorizonSwitchCard.front.title}`,
        2400,
      );
      setPendingHorizonSwitchCard(null);
    },
    [pendingHorizonSwitchCard, showQuietNotice, updateLobby],
  );

  const handleRemoveHorizonCard = useCallback(
    (cardId: string) => {
      const existing = lobbyRef.current.horizonCards ?? [];
      const reconciled = reconcileHorizonState(
        existing.filter((h) => h.cardId !== cardId),
        lobbyRef.current.horizonEditors,
      );
      updateLobby(reconciled);
    },
    [updateLobby],
  );

  // Right-click a color group inside any canvas -> turns that color & its dropdown contents into a new Canvas card!
  const handleForkColorGroup = useCallback(
    (sourceCardId: string, groupColorId: CanvasGroupColorId, mode: 'move' | 'copy') => {
      const source = deckRef.current.find((c) => c.id === sourceCardId);
      if (!source || source.payloadType !== 'canvas') return;

      const belongsToGroup = (it: CanvasItem) =>
        it.kind === 'textblock'
          ? it.groupColorId === groupColorId
          : it.groupColorId === groupColorId;

      const matched = source.canvas.items.filter(belongsToGroup);
      if (matched.length === 0) return;

      // Normalize extracted items cleanly near top-left of the new canvas
      let minX = Infinity;
      let minY = Infinity;
      for (const it of matched) {
        if (it.kind === 'textblock' || it.kind === 'note' || it.kind === 'image') {
          minX = Math.min(minX, it.x);
          minY = Math.min(minY, it.y);
        } else if (it.kind === 'ink' || it.kind === 'highlighter') {
          for (const p of it.points) {
            minX = Math.min(minX, p.x);
            minY = Math.min(minY, p.y);
          }
        } else if (
          it.kind === 'rect' ||
          it.kind === 'ellipse' ||
          it.kind === 'line' ||
          it.kind === 'arrow'
        ) {
          minX = Math.min(minX, it.x1, it.x2);
          minY = Math.min(minY, it.y1, it.y2);
        }
      }
      const shiftX = Number.isFinite(minX) ? Math.max(0, minX - 58) : 0;
      const shiftY = Number.isFinite(minY) ? Math.max(0, minY - 46) : 0;

      const clonedItems: CanvasItem[] = matched.map((it, idx) => {
        const clone = JSON.parse(JSON.stringify(it)) as CanvasItem;
        clone.id = `fork-${Date.now().toString(36)}-${idx}`;
        if (clone.kind === 'textblock' || clone.kind === 'note' || clone.kind === 'image') {
          clone.x = Math.max(24, Math.round(clone.x - shiftX));
          clone.y = Math.max(24, Math.round(clone.y - shiftY));
        } else if (clone.kind === 'ink' || clone.kind === 'highlighter') {
          clone.points = clone.points.map((p) => ({
            x: Math.max(8, p.x - shiftX),
            y: Math.max(8, p.y - shiftY),
          }));
        } else if (
          clone.kind === 'rect' ||
          clone.kind === 'ellipse' ||
          clone.kind === 'line' ||
          clone.kind === 'arrow'
        ) {
          clone.x1 = Math.max(8, clone.x1 - shiftX);
          clone.y1 = Math.max(8, clone.y1 - shiftY);
          clone.x2 = Math.max(8, clone.x2 - shiftX);
          clone.y2 = Math.max(8, clone.y2 - shiftY);
        }
        return clone;
      });

      const spec = resolveCanvasGroupColor(groupColorId);
      const firstHeading = clonedItems.find(
        (it) => it.kind === 'textblock' && it.heading.trim().length > 0,
      );
      const newTitle =
        firstHeading && firstHeading.kind === 'textblock'
          ? firstHeading.heading.trim().slice(0, 36)
          : `${spec.label} Canvas`;

      const nextSlot = deckRef.current.length + 1;
      const baseCard = createBlankTradingCard(nextSlot, 'canvas', 'thumbnail');
      const newCanvasData = {
        background: '#ffffff',
        items: clonedItems,
        snapshotDataUrl: renderCanvasItemsToSnapshot({
          background: '#ffffff',
          items: clonedItems,
        }),
      };
      const newCard: TradingCardSlide = {
        ...baseCard,
        front: {
          ...baseCard.front,
          eyebrow: `${spec.label.toUpperCase()} GROUP`,
          title: newTitle,
          subtitle: `Split from ${source.front.title}`,
          accentHex: spec.dotHex,
        },
        canvas: newCanvasData,
      };

      setDeck((prev) => {
        const updatedList =
          mode === 'move'
            ? prev.map((c) => {
                if (c.id !== sourceCardId) return c;
                const remaining = c.canvas.items.filter((it) => !belongsToGroup(it));
                const nextSource: TradingCardSlide = {
                  ...c,
                  canvas: {
                    ...c.canvas,
                    items: remaining,
                    snapshotDataUrl: renderCanvasItemsToSnapshot({
                      background: c.canvas.background,
                      items: remaining,
                    }),
                  },
                  revision: c.revision + 1,
                  updatedAt: Date.now(),
                };
                callEngine.broadcastCard(nextSource);
                return nextSource;
              })
            : prev;
        return [...updatedList, newCard];
      });

      callEngine.broadcastCard(newCard);
      setActiveCardId(newCard.id);
      showQuietNotice(`Created "${newTitle}" canvas from ${spec.label} group`, 2800);
    },
    [callEngine, showQuietNotice],
  );

  const handleCreateCard = useCallback(
    (payloadType: CardPayloadType) => {
      const nextSlot = deckRef.current.length + 1;
      const newCard = createBlankTradingCard(nextSlot, payloadType, 'thumbnail');
      setDeck((prev) => [...prev, newCard]);
      callEngine.broadcastCard(newCard);
      setActiveCardId(newCard.id);
      setSkySection('root');
    },
    [callEngine],
  );

  const handleDeleteCard = useCallback(
    (cardId: string) => {
      if (deckRef.current.length <= 1) return;
      setDeck((prev) =>
        prev
          .filter((c) => c.id !== cardId)
          .map((c, idx) => ({ ...c, slotNumber: idx + 1 })),
      );
      setActiveCardId((cur) => (cur === cardId ? null : cur));
      const existingHorizon = lobbyRef.current.horizonCards ?? [];
      if (existingHorizon.some((h) => h.cardId === cardId)) {
        const reconciled = reconcileHorizonState(
          existingHorizon.filter((h) => h.cardId !== cardId),
          lobbyRef.current.horizonEditors,
        );
        updateLobby(reconciled);
      }
    },
    [updateLobby],
  );

  const handleResetDeck = useCallback(() => {
    const fresh = createStarterDeck();
    setDeck(fresh);
    setActiveCardId(null);
    if ((lobbyRef.current.horizonCards ?? []).length > 0) {
      updateLobby({ horizonCards: [], horizonEditors: {} });
    }
    showQuietNotice('Deck reset to starter cards');
  }, [showQuietNotice, updateLobby]);

  const handlePrimaryCallShutter = useCallback(async () => {
    if (callSnapshot.mode === 'local') {
      const hashCode = window.location.hash.replace(/^#/, '').trim();
      const targetRoom = hashCode || randomVirginiaRoomCode();
      await callEngine.joinWithMedia({
        roomCode: targetRoom,
        startMuted: false,
      });
      return;
    }
    await callEngine.toggleMic();
  }, [callEngine, callSnapshot.mode]);

  const handleToggleCam = useCallback(async () => {
    const enabled = await callEngine.toggleCam();
    if (enabled) {
      setShowPipEmptyPrompt(false);
      setDockedFeedIds((prev) => (prev.includes('self-cam') ? prev : [...prev, 'self-cam']));
    } else {
      setDockedFeedIds((prev) => prev.filter((id) => id !== 'self-cam'));
    }
  }, [callEngine]);

  const handleToggleScreen = useCallback(async () => {
    const enabled = await callEngine.toggleScreen();
    if (enabled) {
      setShowPipEmptyPrompt(false);
      setDockedFeedIds((prev) => (prev.includes('self-screen') ? prev : [...prev, 'self-screen']));
    } else {
      setDockedFeedIds((prev) => prev.filter((id) => id !== 'self-screen'));
    }
  }, [callEngine]);

  const getAllLiveFeedIds = useCallback((): string[] => {
    const ids: string[] = [];
    if (callSnapshot.localCamStream) ids.push('self-cam');
    if (callSnapshot.localScreenStream) ids.push('self-screen');
    callSnapshot.peers.forEach((p) => {
      if (p.camStream) ids.push(`${p.id}-cam`);
      if (p.screenStream) ids.push(`${p.id}-screen`);
    });
    return ids;
  }, [callSnapshot]);

  const handleTogglePipDock = useCallback(() => {
    const liveIds = getAllLiveFeedIds();
    if (dockedFeedIds.length > 0) {
      setDockedFeedIds([]);
      setShowPipEmptyPrompt(false);
    } else if (liveIds.length > 0) {
      setDockedFeedIds(liveIds);
      setShowPipEmptyPrompt(false);
    } else {
      setShowPipEmptyPrompt((v) => !v);
    }
  }, [dockedFeedIds.length, getAllLiveFeedIds]);

  const handleToggleDockFeed = useCallback((feedId: string) => {
    setShowPipEmptyPrompt(false);
    setDockedFeedIds((prev) =>
      prev.includes(feedId) ? prev.filter((id) => id !== feedId) : [...prev, feedId],
    );
  }, []);

  const handleDockAllFeeds = useCallback(() => {
    setShowPipEmptyPrompt(false);
    setDockedFeedIds(getAllLiveFeedIds());
  }, [getAllLiveFeedIds]);

  const handleToggleFullScreen = useCallback(() => {
    setFullScreen((prev) => {
      const next = !prev;
      if (next) {
        setSkySection('root');
        setShowPipEmptyPrompt(false);
        try {
          if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
            void document.documentElement.requestFullscreen().catch(() => {});
          }
        } catch {
          // ignore iframe fullscreen restriction
        }
      } else {
        try {
          if (document.fullscreenElement && document.exitFullscreen) {
            void document.exitFullscreen().catch(() => {});
          }
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, []);

  const handleJoinRoomCode = useCallback(
    async (code: string) => {
      await callEngine.joinWithMedia({
        roomCode: code,
        startMuted: false,
      });
    },
    [callEngine],
  );

  const handleCreateNewRoom = useCallback(async () => {
    const code = randomVirginiaRoomCode();
    await callEngine.joinWithMedia({
      roomCode: code,
      startMuted: false,
    });
  }, [callEngine]);

  const handleLocalOrbMove = useCallback(
    (x: number, y: number, z: number) => {
      callEngine.broadcastOrbPos(x, y, z);
    },
    [callEngine],
  );

  const handleDownloadStandaloneHtml = useCallback(async () => {
    if (exportBusy) return;
    setExportBusy(true);
    setExportNotice(null);
    try {
      const html = await buildStandaloneOnaroomHtml(
        lobbyRef.current,
        deckRef.current,
        callSnapshot.roomId,
      );
      const roomSlug = callSnapshot.roomId ? `-${callSnapshot.roomId}` : '';
      triggerFileDownload(
        `talon${roomSlug}.html`,
        html,
        'text/html;charset=utf-8',
      );
      setExportNotice(`Saved talon${roomSlug}.html (${(html.length / 1024).toFixed(0)} KB)`);
      window.setTimeout(() => setExportNotice(null), 3600);
    } catch {
      setExportNotice('Export failed');
    } finally {
      setExportBusy(false);
    }
  }, [exportBusy, callSnapshot.roomId]);

  const handleExportDeckJson = useCallback(() => {
    const payload = JSON.stringify({ stage: lobbyRef.current, deck: deckRef.current }, null, 2);
    triggerFileDownload('talon-deck.json', payload, 'application/json;charset=utf-8');
    setExportNotice('Saved talon-deck.json');
    window.setTimeout(() => setExportNotice(null), 2800);
  }, []);

  const handleImportDeckJson = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.deck) && parsed.deck.length > 0) {
          setDeck(parsed.deck as TradingCardSlide[]);
          if (parsed.stage) setLobbyState((prev) => ({ ...prev, ...parsed.stage }));
          setExportNotice(`Imported ${parsed.deck.length} cards`);
          window.setTimeout(() => setExportNotice(null), 2800);
        }
      } catch {
        setExportNotice('Invalid JSON file');
      }
    };
    reader.readAsText(file);
  }, []);

  // Keep ambient classics & far-horizon keyboard synth synced with dedicated Music volume & mute
  useEffect(() => {
    sharedKeyboardPresets.setMusicVolume(musicVolume);
    sharedKeyboardPresets.setMasterMuted(callSnapshot.masterMuted);
    sharedAmbientClassics.setVolume(musicVolume, callSnapshot.masterMuted);
  }, [musicVolume, callSnapshot.masterMuted]);

  useEffect(() => {
    return () => {
      sharedAmbientClassics.stop();
      if (ambientWhisperTimerRef.current !== null) {
        window.clearTimeout(ambientWhisperTimerRef.current);
      }
    };
  }, []);

  const showEphemeralAudioWhisper = useCallback((msg: string) => {
    setAmbientWhisper(msg);
    if (ambientWhisperTimerRef.current !== null) {
      window.clearTimeout(ambientWhisperTimerRef.current);
    }
    ambientWhisperTimerRef.current = window.setTimeout(() => {
      setAmbientWhisper(null);
    }, 2600);
  }, []);

  const handleCycleAmbient = useCallback(() => {
    const snap = sharedAmbientClassics.cycle();
    setAmbientTitle(snap.track ? snap.track.title : null);
    const preset = sharedKeyboardPresets.getPreset();
    showEphemeralAudioWhisper(
      snap.track
        ? `♪ ${snap.track.title} · ${preset.patchNum} ${preset.name} (Shift+M track · Shift+P voice)`
        : '♪ Ambient Classics Off',
    );
  }, [showEphemeralAudioWhisper]);

  const handleCycleInstrumentPreset = useCallback(() => {
    const nextPreset = sharedKeyboardPresets.cyclePreset();
    setInstrumentPreset(nextPreset);
    // If ambient music isn't already playing, play a gentle preview fifth so you hear the preset right away
    if (!sharedAmbientClassics.getSnapshot().playing) {
      sharedKeyboardPresets.playPresetPreview();
    }
    showEphemeralAudioWhisper(
      `♪ ${nextPreset.patchNum} · ${nextPreset.name} (${nextPreset.family}) · Shift+P next`,
    );
  }, [showEphemeralAudioWhisper]);

  // Global keyboard shortcuts (I = Datum Key, Shift+M = Ambient Classics, Shift+P = Keyboard Presets, F = Full Screen, Escape = dismiss, M = mute)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const tag = (el?.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || el?.isContentEditable;
      if (e.key === 'Escape') {
        if (showDatumKey) {
          e.preventDefault();
          setShowDatumKey(false);
        } else if (fullScreen) {
          e.preventDefault();
          handleToggleFullScreen();
        } else if (skySection !== 'root') {
          e.preventDefault();
          setSkySection('root');
        } else if (activeCard) {
          e.preventDefault();
          handleDismissActiveCard();
        }
      } else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setShowDatumKey((prev) => !prev);
      } else if (
        !typing &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.shiftKey &&
        e.key.toLowerCase() === 'm'
      ) {
        e.preventDefault();
        handleCycleAmbient();
      } else if (
        !typing &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.shiftKey &&
        e.key.toLowerCase() === 'p'
      ) {
        e.preventDefault();
        handleCycleInstrumentPreset();
      } else if (!typing && e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        handleToggleFullScreen();
      } else if (!typing && !e.shiftKey && e.key.toLowerCase() === 'm' && callSnapshot.mode === 'room') {
        e.preventDefault();
        void callEngine.toggleMic();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    showDatumKey,
    fullScreen,
    skySection,
    activeCard,
    handleToggleFullScreen,
    handleDismissActiveCard,
    handleCycleAmbient,
    handleCycleInstrumentPreset,
    callSnapshot.mode,
    callEngine,
  ]);

  return (
    <main className="relative w-full h-full overflow-hidden select-none">
      {/* ── LAYER 1: ALWAYS-LIVE 360° PAPER SKY CARD LOBBY + VIRGINIA SYLVA ORBS & PERIMETER PIANO + CALL-FIRST GOVERNOR ── */}
      <PaperSky3DStage
        lobbyState={lobbyState}
        deck={deck}
        callSnapshot={callSnapshot}
        callEngine={callEngine}
        spatialInputRef={spatialInputRef}
        activeCardId={activeCardId}
        fullScreen={fullScreen}
        cardAnchorElRef={cardAnchorElRef}
        cameraAzimuthGetterRef={cameraAzimuthGetterRef}
        onCardTriggered={handleCardTriggered}
        onShiftClickCard={handleToggleHorizon}
        onClickHorizonCard={handleClickHorizonCard}
        onDismissActiveCard={handleDismissActiveCard}
        onLocalOrbMove={handleLocalOrbMove}
      />

      {/* ── LAYER 2: ELEVATED IN-SPACE WIDESCREEN CARD ── */}
      {activeCard && (
        <TradingCardSlideStage
          card={activeCard}
          anchorElRef={cardAnchorElRef}
          isInHorizon={horizonCardIds.has(activeCard.id)}
          isActiveHorizonEditor={Object.values(lobbyState.horizonEditors ?? {}).some(
            (ed) => ed.cardId === activeCard.id,
          )}
          canvasRef={canvasRef}
          onUpdateCard={updateActiveCard}
          onEmitCanvasDelta={handleEmitCanvasDelta}
          onToggleHorizon={handleToggleHorizon}
          onForkColorGroup={handleForkColorGroup}
          onClose={handleDismissActiveCard}
        />
      )}

      {/* ── HORIZON FULL (6/6) CONFLICT-FREE SLOT SWITCHER ── */}
      {pendingHorizonSwitchCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Horizon Full — Choose a slot to switch"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35"
          onPointerDown={() => setPendingHorizonSwitchCard(null)}
        >
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#f8f7f3] text-[#14171f] border border-black/14 shadow-[0_24px_64px_rgba(8,14,26,0.38)] p-4 flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0a8f88]">
                  <Sunrise className="w-3.5 h-3.5" />
                  <span>Horizon Full ({MAX_HORIZON_SLOTS}/{MAX_HORIZON_SLOTS})</span>
                </div>
                <h2 className="mt-0.5 font-serif text-base font-semibold leading-snug">
                  Switch a docked card with “{pendingHorizonSwitchCard.front.title}”
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPendingHorizonSwitchCard(null)}
                aria-label="Cancel switch"
                className="w-7 h-7 rounded-full hover:bg-black/8 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: MAX_HORIZON_SLOTS }, (_, slotIdx) => {
                const placement = (lobbyState.horizonCards ?? []).find(
                  (h) => h.slotIndex === slotIdx,
                );
                const dockedCard = placement
                  ? deck.find((c) => c.id === placement.cardId)
                  : undefined;
                const editors = placement
                  ? Object.values(lobbyState.horizonEditors ?? {}).filter(
                      (ed) => ed.cardId === placement.cardId,
                    )
                  : [];
                const th = dockedCard ? CARD_BACK_THEMES[dockedCard.payloadType] : null;
                return (
                  <button
                    key={slotIdx}
                    type="button"
                    onClick={() => handleConfirmHorizonSwitch(slotIdx)}
                    className="p-2.5 rounded-xl bg-white hover:bg-[#e6f7f5] border border-black/10 hover:border-[#0a8f88] text-left flex flex-col gap-1 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-black/50">
                      <span>SLOT #{slotIdx + 1}</span>
                      {th && (
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: th.secondaryHex }}
                        />
                      )}
                    </div>
                    <span className="text-xs font-semibold truncate">
                      {dockedCard?.front.title || 'Empty Slot'}
                    </span>
                    {editors.length > 0 && (
                      <span className="text-[10px] font-medium text-[#0a8f88] truncate">
                        Editing: {editors.map((e) => e.name).join(', ')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── LAYER 3: TOP-OF-SCREEN TRANSPARENT SINGLE-LINE SKY DOCK (Farthest-Left Export · TALON · Controls) ── */}
      <SkyLineDock
        section={skySection}
        isDarkUi={isDarkUi}
        fullScreen={fullScreen}
        hasElevatedCard={activeCard !== null}
        pipCount={dockedFeedIds.length}
        lobbyState={lobbyState}
        deck={deck}
        callSnapshot={callSnapshot}
        callEngine={callEngine}
        dockedFeedIds={dockedFeedIds}
        horizonCardIds={horizonCardIds}
        exportBusy={exportBusy}
        exportNotice={exportNotice}
        onSelectSection={setSkySection}
        onUpdateLobby={updateLobby}
        onRemoveHorizonCard={handleRemoveHorizonCard}
        onPrimaryCallShutter={() => void handlePrimaryCallShutter()}
        onToggleCam={() => void handleToggleCam()}
        onToggleScreen={() => void handleToggleScreen()}
        onTogglePipDock={handleTogglePipDock}
        onToggleFullScreen={handleToggleFullScreen}
        onDismissElevatedCard={handleDismissActiveCard}
        onJoinRoomCode={(code) => void handleJoinRoomCode(code)}
        onCreateNewRoom={() => void handleCreateNewRoom()}
        onLeaveRoom={() => callEngine.leave()}
        onToggleDockFeed={handleToggleDockFeed}
        onDockAllFeeds={handleDockAllFeeds}
        onChangeName={(name) => callEngine.setMyName(name)}
        onChangeVoiceColor={(hex) => callEngine.setMyColor(hex)}
        onSendChat={(text) => callEngine.sendChatMessage(text)}
        onSetMasterVolume={(v) => callEngine.setMasterVolume(v)}
        onToggleMasterMute={() => callEngine.toggleMasterMute()}
        onSetMicGain={(g) => callEngine.setMicGain(g)}
        onToggleSpatialAudio={() => callEngine.toggleSpatialAudio()}
        onSetAudioProcessing={(opts) => void callEngine.setAudioProcessing(opts)}
        onSelectMicDevice={(id) => void callEngine.selectMicDevice(id)}
        onTogglePeerMute={(id) => callEngine.togglePeerMute(id)}
        onTogglePeerSolo={(id) => callEngine.togglePeerSolo(id)}
        onSetPeerVolume={(id, vol) => callEngine.setPeerVolume(id, vol)}
        onOpenCard={handleCardTriggered}
        onCreateCard={handleCreateCard}
        onDeleteCard={handleDeleteCard}
        onResetDeck={handleResetDeck}
        onToggleHorizon={handleToggleHorizon}
        onDownloadStandaloneHtml={() => void handleDownloadStandaloneHtml()}
        onExportDeckJson={handleExportDeckJson}
        onImportDeckJson={handleImportDeckJson}
        ambientTitle={ambientTitle}
        onCycleAmbient={handleCycleAmbient}
        musicVolume={musicVolume}
        onSetMusicVolume={setMusicVolume}
        instrumentPresetLabel={instrumentPreset.shortLabel}
        onCycleInstrumentPreset={handleCycleInstrumentPreset}
      />

      {/* ── LAYER 4: ZERO-CHROME RESIZABLE SHAPED MULTI-USER VIDEO PiPs ── */}
      <CameraPipDock
        callSnapshot={callSnapshot}
        dockedFeedIds={dockedFeedIds}
        showEmptyPrompt={showPipEmptyPrompt}
        fullScreen={fullScreen}
        onUndockFeed={(id) => setDockedFeedIds((prev) => prev.filter((x) => x !== id))}
        onDismissEmptyPrompt={() => setShowPipEmptyPrompt(false)}
        onToggleCam={() => void handleToggleCam()}
        onToggleScreen={() => void handleToggleScreen()}
      />

      {/* ── LAYER 5: MOBILE-ONLY WORDLESS LIQUID-GLASS IRIDESCENT BUBBLE GAMEPAD ── */}
      <MobileBubbleGamepad
        spatialInputRef={spatialInputRef}
        hidden={fullScreen || activeCard !== null || showDatumKey}
      />

      {/* ── LAYER 6: CONTAINERLESS COLOR-CODED DATUM KEY OVERLAY ("I" KEY) ── */}
      <DatumKeyOverlay
        visible={showDatumKey}
        hasOpenCanvas={activeCard?.payloadType === 'canvas'}
        ambientTitle={ambientTitle}
        instrumentPresetName={`${instrumentPreset.patchNum} ${instrumentPreset.name}`}
        onDismiss={() => setShowDatumKey(false)}
      />

      {/* ── EPHEMERAL CONTAINERLESS AMBIENT TRACK WHISPER ("SHIFT+M") ── */}
      {ambientWhisper && (
        <div
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 pointer-events-none font-mono text-xs sm:text-[13px] font-semibold tracking-wider text-white/95 whitespace-nowrap"
          style={{
            textShadow: '0 2px 12px rgba(0,0,0,0.9), 0 0 20px rgba(91,232,255,0.45)',
          }}
        >
          {ambientWhisper}
        </div>
      )}

      {/* ── LAYER 7: FULL SCREEN INVISIBLE-UNTIL-HOVER EXIT ICON (Frameless) ── */}
      {fullScreen && (
        <button
          type="button"
          onClick={handleToggleFullScreen}
          aria-label="Exit Full Screen"
          title="Exit Full Screen (Esc or F)"
          className="fixed top-3 right-3 z-50 w-9 h-9 rounded-full text-[#f6f3eb] border border-white/35 flex items-center justify-center opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity duration-200 cursor-pointer [filter:drop-shadow(0_2px_8px_rgba(0,0,0,0.75))]"
        >
          <Minimize2 className="w-4 h-4" />
        </button>
      )}
    </main>
  );
}
