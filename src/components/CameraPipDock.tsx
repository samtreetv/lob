// Multi-User Resizable, Shape-Morphable, Zero-Chrome PiP Overlay for TALON LOBBY.
// Supports independent floating video windows for BOTH local user (camera & screen) and every connected peer.
// Displays ZERO UI styling (no borders, no headers, no buttons, no box) unless hovered to edit!

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Circle,
  Diamond,
  FlipHorizontal2,
  Hexagon,
  Monitor,
  MoveDiagonal2,
  RectangleHorizontal,
  Square,
  Video,
  X,
} from 'lucide-react';
import type { CallRoomSnapshot } from '../engine/callRoomEngine';

export type PipShapeId = 'rect' | 'square' | 'circle' | 'pill' | 'hex' | 'diamond';

export interface LobbyVideoFeed {
  id: string;
  label: string;
  stream: MediaStream;
  isSelfCam: boolean;
  isScreen: boolean;
  colorHex: string;
}

export interface CameraPipDockProps {
  callSnapshot: CallRoomSnapshot;
  dockedFeedIds: string[];
  showEmptyPrompt: boolean;
  fullScreen: boolean;
  onUndockFeed: (feedId: string) => void;
  onDismissEmptyPrompt: () => void;
  onToggleCam: () => void;
  onToggleScreen: () => void;
}

interface PipWindowLayout {
  x: number;
  y: number;
  width: number;
  shape: PipShapeId;
  mirrored: boolean;
}

const SHAPE_OPTIONS: {
  id: PipShapeId;
  label: string;
  icon: React.ReactNode;
}[] = [
  { id: 'rect', label: 'Rectangle', icon: <RectangleHorizontal className="w-3 h-3" /> },
  { id: 'square', label: 'Square', icon: <Square className="w-3 h-3" /> },
  { id: 'circle', label: 'Circle', icon: <Circle className="w-3 h-3" /> },
  {
    id: 'pill',
    label: 'Capsule',
    icon: <span className="w-2.5 h-3.5 rounded-full border-[1.6px] border-current inline-block" />,
  },
  { id: 'hex', label: 'Hexagon', icon: <Hexagon className="w-3 h-3" /> },
  { id: 'diamond', label: 'Diamond', icon: <Diamond className="w-3 h-3" /> },
];

function getShapeHeight(shape: PipShapeId, width: number): number {
  switch (shape) {
    case 'rect':
      return Math.round(width * 0.72);
    case 'pill':
      return Math.round(width * 1.32);
    case 'square':
    case 'circle':
    case 'hex':
    case 'diamond':
    default:
      return width;
  }
}

function getShapeVisualStyle(shape: PipShapeId): React.CSSProperties {
  switch (shape) {
    case 'circle':
      return { borderRadius: '9999px' };
    case 'pill':
      return { borderRadius: '9999px' };
    case 'square':
      return { borderRadius: '20px' };
    case 'hex':
      return {
        clipPath: 'polygon(25% 4%, 75% 4%, 99% 50%, 75% 96%, 25% 96%, 1% 50%)',
      };
    case 'diamond':
      return {
        clipPath: 'polygon(50% 1%, 99% 50%, 50% 99%, 1% 50%)',
      };
    case 'rect':
    default:
      return { borderRadius: '18px' };
  }
}

interface FloatingPipItemProps {
  feed: LobbyVideoFeed;
  index: number;
  onClose: () => void;
}

const FloatingPipItem: React.FC<FloatingPipItemProps> = ({ feed, index, onClose }) => {
  const defaultWidth = feed.isScreen ? 320 : 210;
  const defaultShape: PipShapeId = feed.isScreen ? 'rect' : 'circle';

  const [layout, setLayout] = useState<PipWindowLayout>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const x = Math.max(20, vw - defaultWidth - 22 - index * 28);
    const y = 20 + index * 240;
    return {
      x,
      y: Math.min(typeof window !== 'undefined' ? window.innerHeight - 240 : 480, y),
      width: defaultWidth,
      shape: defaultShape,
      mirrored: feed.isSelfCam,
    };
  });

  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const interactionRef = useRef<{
    mode: 'none' | 'drag' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
  }>({ mode: 'none', startX: 0, startY: 0, origX: 0, origY: 0, origW: defaultWidth });

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== feed.stream) {
      el.srcObject = feed.stream;
    }
    void el.play().catch(() => {});
  }, [feed.stream]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const st = interactionRef.current;
      if (st.mode === 'none') return;
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (st.mode === 'drag') {
        setLayout((prev) => {
          const h = getShapeHeight(prev.shape, prev.width);
          const nx = Math.max(8, Math.min(window.innerWidth - prev.width - 8, st.origX + dx));
          const ny = Math.max(8, Math.min(window.innerHeight - h - 8, st.origY + dy));
          return { ...prev, x: nx, y: ny };
        });
      } else if (st.mode === 'resize') {
        const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
        const nextW = Math.max(112, Math.min(540, Math.round(st.origW + delta)));
        setLayout((prev) => ({ ...prev, width: nextW }));
      }
    };
    const onUp = () => {
      if (interactionRef.current.mode !== 'none') {
        interactionRef.current.mode = 'none';
        setDragging(false);
        setResizing(false);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const height = getShapeHeight(layout.shape, layout.width);
  const shapeStyle = getShapeVisualStyle(layout.shape);
  const editing = hovered || dragging || resizing;

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    interactionRef.current = {
      mode: 'drag',
      startX: e.clientX,
      startY: e.clientY,
      origX: layout.x,
      origY: layout.y,
      origW: layout.width,
    };
    setDragging(true);
  };

  const startResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    interactionRef.current = {
      mode: 'resize',
      startX: e.clientX,
      startY: e.clientY,
      origX: layout.x,
      origY: layout.y,
      origW: layout.width,
    };
    setResizing(true);
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDown={startDrag}
      style={{
        left: layout.x,
        top: layout.y,
        width: layout.width,
        height,
      }}
      className="fixed z-35 select-none cursor-grab active:cursor-grabbing"
    >
      {/* Pure Zero-Chrome Video Surface (no border, no box, no shadow frame unless hovered!) */}
      <div
        style={shapeStyle}
        className="w-full h-full overflow-hidden bg-transparent"
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full ${feed.isScreen ? 'object-contain bg-black/90' : 'object-cover'} ${
            feed.isSelfCam && layout.mirrored ? '-scale-x-100' : ''
          }`}
        />
      </div>

      {/* Hover-Only Frameless Editing Icons (completely invisible when mouse is off the PiP!) */}
      {editing && (
        <>
          {/* Top frameless floating shape + mirror + close icons */}
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 flex items-center gap-1 whitespace-nowrap [filter:drop-shadow(0_2px_8px_rgba(0,0,0,0.75))]">
            {SHAPE_OPTIONS.map((sh) => (
              <button
                key={sh.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLayout((prev) => ({ ...prev, shape: sh.id }));
                }}
                title={sh.label}
                aria-label={`Shape ${sh.label}`}
                className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ${
                  layout.shape === sh.id
                    ? 'bg-[#f5c542] text-[#111318]'
                    : 'text-white/90 border border-white/35 hover:border-white'
                }`}
              >
                {sh.icon}
              </button>
            ))}

            {feed.isSelfCam && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLayout((prev) => ({ ...prev, mirrored: !prev.mirrored }));
                }}
                title="Mirror video"
                aria-label="Mirror video"
                className="w-6 h-6 rounded-full text-white/90 border border-white/35 hover:border-white flex items-center justify-center cursor-pointer ml-0.5"
              >
                <FlipHorizontal2 className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              title="Hide PiP"
              aria-label={`Hide ${feed.label} PiP`}
              className="w-6 h-6 rounded-full text-white/90 border border-white/35 hover:bg-[#e63b2e] hover:border-[#e63b2e] flex items-center justify-center cursor-pointer ml-0.5"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          {/* Bottom unboxed participant name while hovering */}
          <div className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 text-[#f6f3eb] [text-shadow:0_1px_10px_rgba(0,0,0,0.9)] text-[11px] font-medium whitespace-nowrap flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: feed.colorHex }}
            />
            <span>{feed.label}</span>
          </div>

          {/* Bottom-right smooth drag resize handle */}
          <button
            type="button"
            onPointerDown={startResize}
            title="Drag to resize PiP"
            aria-label={`Resize ${feed.label} PiP`}
            className="absolute -bottom-2 -right-2 w-7 h-7 rounded-full bg-[#f5c542] text-[#111318] flex items-center justify-center cursor-nwse-resize hover:scale-110 transition-transform [filter:drop-shadow(0_2px_6px_rgba(0,0,0,0.45))]"
          >
            <MoveDiagonal2 className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </div>
  );
};

export const CameraPipDock: React.FC<CameraPipDockProps> = ({
  callSnapshot,
  dockedFeedIds,
  showEmptyPrompt,
  fullScreen,
  onUndockFeed,
  onDismissEmptyPrompt,
  onToggleCam,
  onToggleScreen,
}) => {
  const feeds = useMemo<LobbyVideoFeed[]>(() => {
    const list: LobbyVideoFeed[] = [];
    if (callSnapshot.localCamStream) {
      list.push({
        id: 'self-cam',
        label: callSnapshot.myName || 'You',
        stream: callSnapshot.localCamStream,
        isSelfCam: true,
        isScreen: false,
        colorHex: callSnapshot.myColorHex,
      });
    }
    if (callSnapshot.localScreenStream) {
      list.push({
        id: 'self-screen',
        label: 'Your Screen',
        stream: callSnapshot.localScreenStream,
        isSelfCam: false,
        isScreen: true,
        colorHex: callSnapshot.myColorHex,
      });
    }
    callSnapshot.peers.forEach((p) => {
      if (p.camStream) {
        list.push({
          id: `${p.id}-cam`,
          label: p.name,
          stream: p.camStream,
          isSelfCam: false,
          isScreen: false,
          colorHex: p.colorHex,
        });
      }
      if (p.screenStream) {
        list.push({
          id: `${p.id}-screen`,
          label: `${p.name} Screen`,
          stream: p.screenStream,
          isSelfCam: false,
          isScreen: true,
          colorHex: p.colorHex,
        });
      }
    });
    return list;
  }, [callSnapshot]);

  const dockedSet = useMemo(() => new Set(dockedFeedIds), [dockedFeedIds]);
  const activeDockedFeeds = useMemo(
    () => feeds.filter((f) => dockedSet.has(f.id)),
    [feeds, dockedSet],
  );

  return (
    <>
      {/* Independent Zero-Chrome Resizable Shaped PiP Windows for Both Users */}
      {activeDockedFeeds.map((feed, idx) => (
        <FloatingPipItem
          key={feed.id}
          feed={feed}
          index={idx}
          onClose={() => onUndockFeed(feed.id)}
        />
      ))}

      {/* Zero-container floating action line if user tapped PiP before starting camera or screen */}
      {showEmptyPrompt && activeDockedFeeds.length === 0 && !fullScreen && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-35 flex items-center gap-3 text-xs font-semibold text-[#f6f3eb] [text-shadow:0_1px_10px_rgba(0,0,0,0.88)] whitespace-nowrap">
          <button
            type="button"
            onClick={onToggleCam}
            className="inline-flex items-center gap-1.5 text-[#f5c542] hover:opacity-80 cursor-pointer"
          >
            <Video className="w-3.5 h-3.5" />
            <span>Start Camera</span>
          </button>
          <span className="opacity-45" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onToggleScreen}
            className="inline-flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>Share Screen</span>
          </button>
          <span className="opacity-45" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onDismissEmptyPrompt}
            aria-label="Dismiss PiP prompt"
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
