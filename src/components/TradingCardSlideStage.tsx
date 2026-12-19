// Floating In-Space Widescreen Interactive Card for TALON.
// Anchored directly to the elevated 3D card position inside the live 360° Paper Sky space —
// Canvas cards are pure headerless white sheets flanked by 2 perspective-skewed vertical side wings
// (left: 5 tactile color dots with right-click split-to-new-canvas; right: intuitive visual tool cues).

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Circle,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  FileText,
  Film,
  Highlighter,
  Image as ImageIcon,
  Layers,
  MousePointer2,
  PenTool,
  Play,
  Plus,
  Redo2,
  Square,
  Sunrise,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type { CanvasDeltaPacket } from '../engine/callRoomEngine';
import {
  ARCHIVE_APPLE_PRESETS,
  CANVAS_GROUP_COLORS,
  CARD_BACK_THEMES,
  CARD_FRONT_TEMPLATES,
  CanvasGroupColorId,
  CardCanvasData,
  CardFrontTemplate,
  CardPayloadType,
  TradingCardSlide,
  compressImageFileToDataUrl,
  formatBytes,
  normalizeEmbedUrl,
  resolveCanvasGroupColor,
} from '../engine/tradingCardDeck';
import {
  CanvasToolId,
  SeamlessCardCanvas,
  SeamlessCardCanvasHandle,
} from './SeamlessCardCanvas';

export type SpatialCardTab = 'primary' | 'wiki' | 'card';

export interface TradingCardSlideStageProps {
  card: TradingCardSlide;
  anchorElRef: React.RefObject<HTMLDivElement | null>;
  isInHorizon: boolean;
  isActiveHorizonEditor?: boolean;
  canvasRef: React.RefObject<SeamlessCardCanvasHandle | null>;
  onUpdateCard: (patch: Partial<TradingCardSlide>, broadcast?: boolean) => void;
  onEmitCanvasDelta: (delta: CanvasDeltaPacket) => void;
  onToggleHorizon: (card: TradingCardSlide) => void;
  onForkColorGroup: (
    sourceCardId: string,
    groupColorId: CanvasGroupColorId,
    mode: 'move' | 'copy',
  ) => void;
  onClose: () => void;
}

function isYouTubeEmbed(url: string): boolean {
  return /youtube\.com\/embed\/|youtube-nocookie\.com\/embed\//i.test(url);
}

function toExternalMediaUrl(embedUrl: string): string {
  const ytMatch = embedUrl.match(/youtube(?:-nocookie)?\.com\/embed\/([a-zA-Z0-9_-]+)/i);
  if (ytMatch) return `https://www.youtube.com/watch?v=${ytMatch[1]}`;
  if (/archive\.org\/embed\//i.test(embedUrl)) {
    return embedUrl.replace('/embed/', '/details/');
  }
  return embedUrl;
}

const SHAPE_CYCLE: CanvasToolId[] = ['rect', 'ellipse', 'arrow'];

export const TradingCardSlideStage: React.FC<TradingCardSlideStageProps> = ({
  card,
  anchorElRef,
  isInHorizon,
  isActiveHorizonEditor = false,
  canvasRef,
  onUpdateCard,
  onEmitCanvasDelta,
  onToggleHorizon,
  onForkColorGroup,
  onClose,
}) => {
  const theme = CARD_BACK_THEMES[card.payloadType];

  const [activeTab, setActiveTab] = useState<SpatialCardTab>('primary');
  const [embedDraft, setEmbedDraft] = useState(card.embed.url || '');
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);

  // Integrated in-card Canvas editor state — defaults to direct typing in Cobalt Blue (Image 1)
  const [canvasTool, setCanvasTool] = useState<CanvasToolId>('type');
  const [activeGroupColorId, setActiveGroupColorId] = useState<CanvasGroupColorId>('blue');
  const [canvasWidth, setCanvasWidth] = useState(4);
  const [lastShapeTool, setLastShapeTool] = useState<CanvasToolId>('rect');
  const [railContextColorId, setRailContextColorId] = useState<CanvasGroupColorId | null>(null);

  const frontImgInputRef = useRef<HTMLInputElement | null>(null);
  const canvasImgInputRef = useRef<HTMLInputElement | null>(null);
  const fileAttachInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab('primary');
    setEmbedDraft(card.embed.url || '');
    setShowUrlBar(false);
    setImageBroken(false);
    setRailContextColorId(null);
  }, [card.id]);

  useEffect(() => {
    setEmbedDraft(card.embed.url || '');
  }, [card.embed.url]);

  useEffect(() => {
    if (!railContextColorId) return;
    const dismiss = () => setRailContextColorId(null);
    window.addEventListener('pointerdown', dismiss);
    return () => window.removeEventListener('pointerdown', dismiss);
  }, [railContextColorId]);

  const activeColorSpec = resolveCanvasGroupColor(activeGroupColorId);

  const updateFront = (patch: Partial<TradingCardSlide['front']>) => {
    onUpdateCard({ front: { ...card.front, ...patch } });
  };

  const handleFrontImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl } = await compressImageFileToDataUrl(file, 960, 0.84);
      setImageBroken(false);
      updateFront({ imageSrc: dataUrl, imageCaption: file.name });
    } catch {
      // ignore
    }
    e.target.value = '';
  };

  const handlePayloadFileAttach = (file: File) => {
    const reader = new FileReader();
    const isText =
      file.type.startsWith('text/') ||
      /\.(md|txt|json|csv|js|ts|html|css|svg)$/i.test(file.name);
    if (isText) {
      reader.onload = () => {
        onUpdateCard({
          file: {
            name: file.name,
            mimeType: file.type || 'text/plain',
            sizeBytes: file.size,
            textContent: String(reader.result || ''),
            dataUrl: undefined,
          },
        });
      };
      reader.readAsText(file);
    } else if (file.type.startsWith('image/')) {
      void compressImageFileToDataUrl(file, 1080, 0.84).then(({ dataUrl }) => {
        onUpdateCard({
          file: {
            name: file.name,
            mimeType: 'image/jpeg',
            sizeBytes: file.size,
            dataUrl,
            textContent: undefined,
          },
        });
      });
    } else {
      reader.onload = () => {
        onUpdateCard({
          file: {
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            dataUrl: String(reader.result || ''),
            textContent: undefined,
          },
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDownloadAttachedFile = () => {
    const f = card.file;
    if (!f.name) return;
    let href = f.dataUrl || '';
    let revoke = false;
    if (!href && typeof f.textContent === 'string') {
      const blob = new Blob([f.textContent], { type: f.mimeType || 'text/plain;charset=utf-8' });
      href = URL.createObjectURL(blob);
      revoke = true;
    }
    if (!href) return;
    const a = document.createElement('a');
    a.href = href;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (revoke) window.setTimeout(() => URL.revokeObjectURL(href), 1500);
  };

  const handleCommitEmbedUrl = (rawUrl: string) => {
    const clean = normalizeEmbedUrl(rawUrl);
    setEmbedDraft(clean || rawUrl);
    onUpdateCard({
      embed: {
        ...card.embed,
        url: clean,
      },
    });
    setShowUrlBar(false);
  };

  const handleCanvasUpdate = (nextCanvas: CardCanvasData) => {
    const snap = canvasRef.current?.captureSnapshot();
    onUpdateCard(
      {
        canvas: {
          ...nextCanvas,
          snapshotDataUrl: snap || nextCanvas.snapshotDataUrl,
        },
      },
      false,
    );
  };

  const handleSwitchPayloadType = (nextType: CardPayloadType) => {
    const nextTheme = CARD_BACK_THEMES[nextType];
    onUpdateCard({
      payloadType: nextType,
      front: {
        ...card.front,
        accentHex: nextTheme.secondaryHex,
      },
    });
    setActiveTab('primary');
  };

  const isFramelessCanvasMode = card.payloadType === 'canvas' && activeTab === 'primary';
  const safeEmbedUrl = normalizeEmbedUrl(card.embed.url);
  const safeWikiUrl = normalizeEmbedUrl(card.embed.wikiUrl);
  const embedIsYouTube = isYouTubeEmbed(safeEmbedUrl);
  const heroImageUrl =
    card.front.imageSrc ||
    (card.payloadType === 'canvas' ? card.canvas.snapshotDataUrl : undefined) ||
    (card.payloadType === 'file' && card.file.mimeType.startsWith('image/')
      ? card.file.dataUrl
      : undefined);

  // Count how many items belong to each of the 5 color groups on this canvas
  const colorGroupCounts: Record<CanvasGroupColorId, number> = {
    purple: 0,
    rose: 0,
    amber: 0,
    mint: 0,
    blue: 0,
  };
  if (card.payloadType === 'canvas') {
    for (const item of card.canvas.items) {
      if (item.kind === 'textblock') {
        colorGroupCounts[item.groupColorId] = (colorGroupCounts[item.groupColorId] ?? 0) + 1;
      } else if (item.groupColorId) {
        colorGroupCounts[item.groupColorId] = (colorGroupCounts[item.groupColorId] ?? 0) + 1;
      }
    }
  }

  const isShapeActive =
    canvasTool === 'rect' || canvasTool === 'ellipse' || canvasTool === 'arrow';

  const handleCycleShapeTool = () => {
    if (!isShapeActive) {
      setCanvasTool(lastShapeTool);
      return;
    }
    const nextIdx = (SHAPE_CYCLE.indexOf(canvasTool) + 1) % SHAPE_CYCLE.length;
    const nextShape = SHAPE_CYCLE[nextIdx];
    setLastShapeTool(nextShape);
    setCanvasTool(nextShape);
  };

  const renderShapeIcon = () => {
    const activeShape = isShapeActive ? canvasTool : lastShapeTool;
    if (activeShape === 'ellipse') return <Circle className="w-4 h-4" />;
    if (activeShape === 'arrow') return <ArrowUpRight className="w-4 h-4" />;
    return <Square className="w-4 h-4" />;
  };

  return (
    <div
      ref={anchorElRef}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        transform: 'translate3d(50vw, 42vh, 0) translate(-50%, -50%)',
        willChange: 'transform, opacity',
      }}
      className="z-20 w-[min(680px,82vw)] h-[min(435px,56vh)] min-h-[310px] overflow-visible transition-opacity duration-200"
    >
      <input
        ref={frontImgInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFrontImageUpload(e)}
        className="hidden"
      />
      <input
        ref={canvasImgInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void canvasRef.current?.addImageFile(f);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={fileAttachInputRef}
        type="file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handlePayloadFileAttach(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* ═══════════════════════════════════════════════════════════════════════════
          LEFT PERSPECTIVE-SKEWED VERTICAL WING (5 Color Dots Rail — Reference Image 2)
          Attached behind the left edge of headerless Canvas cards with 3D depth skew
         ═══════════════════════════════════════════════════════════════════════════ */}
      {isFramelessCanvasMode && (
        <aside
          aria-label="Canvas color groups"
          style={{
            transform: 'perspective(680px) rotateY(24deg)',
            transformOrigin: 'right center',
          }}
          className="absolute top-5 bottom-5 -left-[46px] sm:-left-[52px] w-[48px] sm:w-[54px] z-0 rounded-l-[18px] bg-[#f7f6f2] border border-r-0 border-black/14 shadow-[-10px_14px_28px_rgba(10,16,28,0.24)] flex flex-col overflow-visible"
        >
          {CANVAS_GROUP_COLORS.map((col, idx) => {
            const isSelected = activeGroupColorId === col.id;
            const count = colorGroupCounts[col.id];
            return (
              <div
                key={col.id}
                className={`relative flex-1 flex items-center justify-center ${
                  idx < CANVAS_GROUP_COLORS.length - 1 ? 'border-b border-black/10' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveGroupColorId(col.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setActiveGroupColorId(col.id);
                    setRailContextColorId(col.id);
                  }}
                  title={`${col.label} group (${count}) · Click to select · Right-click to make into new canvas`}
                  aria-label={`${col.label} color group`}
                  aria-pressed={isSelected}
                  className="w-full h-full flex items-center justify-center cursor-pointer group/dot focus:outline-none hover:bg-black/[0.03] transition-colors"
                >
                  <span
                    style={{
                      backgroundColor: col.dotHex,
                      boxShadow: isSelected
                        ? `0 0 0 3px #f7f6f2, 0 0 0 5px ${col.dotHex}`
                        : '0 2px 5px rgba(0,0,0,0.16)',
                    }}
                    className={`w-[22px] h-[22px] sm:w-[25px] sm:h-[25px] rounded-full transition-transform ${
                      isSelected ? 'scale-105' : 'group-hover/dot:scale-110'
                    }`}
                  />
                  {count > 0 && (
                    <span
                      style={{ color: col.inkHex }}
                      className="absolute bottom-1 right-1.5 text-[9px] font-mono font-bold tabular-nums opacity-70 pointer-events-none"
                    >
                      {count}
                    </span>
                  )}
                </button>

                {/* Right-click popover directly beside the color dot */}
                {railContextColorId === col.id && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    style={{
                      transform: 'rotateY(-24deg)',
                      transformOrigin: 'left center',
                    }}
                    className="absolute left-full top-1/2 -translate-y-1/2 ml-2 z-40 w-56 rounded-xl bg-[#faf9f5] border border-black/15 shadow-[0_14px_34px_rgba(10,16,28,0.28)] p-1.5 text-[#14171f]"
                  >
                    <div className="px-2 py-1 flex items-center gap-1.5 border-b border-black/8 mb-1">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: col.dotHex }}
                      />
                      <span className="text-[11px] font-semibold">
                        {col.label} ({count} {count === 1 ? 'item' : 'items'})
                      </span>
                    </div>
                    {count > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onForkColorGroup(card.id, col.id, 'move');
                            setRailContextColorId(null);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg hover:bg-black/6 text-left text-[11.5px] font-medium flex items-center gap-2 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-[#007aff]" />
                          <span>Make into New Canvas</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onForkColorGroup(card.id, col.id, 'copy');
                            setRailContextColorId(null);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg hover:bg-black/6 text-left text-[11.5px] font-medium flex items-center gap-2 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5 text-black/60" />
                          <span>Duplicate as New Canvas</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveGroupColorId(col.id);
                          setCanvasTool('type');
                          canvasRef.current?.addTextBlockAtCenter(col.id);
                          setRailContextColorId(null);
                        }}
                        className="w-full px-2 py-1.5 rounded-lg hover:bg-black/6 text-left text-[11.5px] font-medium flex items-center gap-2 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" style={{ color: col.inkHex }} />
                        <span>Add {col.label} Text Group</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Bottom quick '+' cell to drop a new typed block in active color */}
          <button
            type="button"
            onClick={() => {
              setCanvasTool('type');
              canvasRef.current?.addTextBlockAtCenter(activeGroupColorId);
            }}
            title={`New ${activeColorSpec.label} text block`}
            aria-label="New typed text block"
            className="h-10 border-t border-black/10 flex items-center justify-center text-black/55 hover:text-black hover:bg-black/[0.04] rounded-bl-[18px] cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </aside>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          RIGHT PERSPECTIVE-SKEWED VERTICAL WING (Intuitive Visual Canvas Tool Cues)
          Attached behind the right edge of headerless Canvas cards with 3D depth skew
         ═══════════════════════════════════════════════════════════════════════════ */}
      {isFramelessCanvasMode && (
        <aside
          aria-label="Canvas tools"
          style={{
            transform: 'perspective(680px) rotateY(-24deg)',
            transformOrigin: 'left center',
          }}
          className="absolute top-3 bottom-3 -right-[46px] sm:-right-[52px] w-[48px] sm:w-[54px] z-0 rounded-r-[18px] bg-[#f7f6f2] border border-l-0 border-black/14 shadow-[10px_14px_28px_rgba(10,16,28,0.24)] flex flex-col overflow-hidden text-[#1a1d24]"
        >
          {/* Close card */}
          <button
            type="button"
            onClick={onClose}
            title="Fold card back into space"
            aria-label="Fold card back into space"
            className="h-9 border-b border-black/10 flex items-center justify-center text-black/65 hover:text-black hover:bg-black/[0.05] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Type (Primary Tool) */}
          <button
            type="button"
            onClick={() => setCanvasTool('type')}
            title="Type · Click anywhere to add a collapsible color pill"
            aria-label="Type tool"
            style={
              canvasTool === 'type'
                ? { backgroundColor: activeColorSpec.pillBgHex, color: activeColorSpec.inkHex }
                : undefined
            }
            className={`flex-1 border-b border-black/10 flex items-center justify-center cursor-pointer transition-colors ${
              canvasTool === 'type' ? 'font-bold' : 'text-black/65 hover:bg-black/[0.04]'
            }`}
          >
            <Type className="w-4 h-4" />
          </button>

          {/* Ink (click again when active to cycle weight 2/5/9px) */}
          <button
            type="button"
            onClick={() => {
              if (canvasTool === 'ink') {
                setCanvasWidth((w) => (w >= 9 ? 2 : w + 3));
              } else {
                setCanvasTool('ink');
              }
            }}
            title={`Draw Ink (${canvasWidth}px · Click again to change weight)`}
            aria-label="Ink draw tool"
            style={
              canvasTool === 'ink'
                ? { backgroundColor: activeColorSpec.pillBgHex, color: activeColorSpec.inkHex }
                : undefined
            }
            className={`relative flex-1 border-b border-black/10 flex items-center justify-center cursor-pointer transition-colors ${
              canvasTool === 'ink' ? '' : 'text-black/65 hover:bg-black/[0.04]'
            }`}
          >
            <PenTool className="w-4 h-4" />
            <span
              style={{
                width: `${Math.min(8, Math.max(3, canvasWidth * 0.85))}px`,
                height: `${Math.min(8, Math.max(3, canvasWidth * 0.85))}px`,
                backgroundColor: activeColorSpec.dotHex,
              }}
              className="absolute bottom-1 right-1.5 rounded-full"
            />
          </button>

          {/* Highlighter */}
          <button
            type="button"
            onClick={() => setCanvasTool('highlighter')}
            title="Highlighter"
            aria-label="Highlighter tool"
            style={
              canvasTool === 'highlighter'
                ? { backgroundColor: activeColorSpec.pillBgHex, color: activeColorSpec.inkHex }
                : undefined
            }
            className={`flex-1 border-b border-black/10 flex items-center justify-center cursor-pointer transition-colors ${
              canvasTool === 'highlighter' ? '' : 'text-black/65 hover:bg-black/[0.04]'
            }`}
          >
            <Highlighter className="w-4 h-4" />
          </button>

          {/* Shapes (cycles Rect → Oval → Arrow) */}
          <button
            type="button"
            onClick={handleCycleShapeTool}
            title="Shapes (Click repeatedly: Rectangle → Oval → Arrow)"
            aria-label="Shape tool"
            style={
              isShapeActive
                ? { backgroundColor: activeColorSpec.pillBgHex, color: activeColorSpec.inkHex }
                : undefined
            }
            className={`flex-1 border-b border-black/10 flex items-center justify-center cursor-pointer transition-colors ${
              isShapeActive ? '' : 'text-black/65 hover:bg-black/[0.04]'
            }`}
          >
            {renderShapeIcon()}
          </button>

          {/* Move / Select */}
          <button
            type="button"
            onClick={() => setCanvasTool('select')}
            title="Move & Select"
            aria-label="Move tool"
            style={
              canvasTool === 'select'
                ? { backgroundColor: activeColorSpec.pillBgHex, color: activeColorSpec.inkHex }
                : undefined
            }
            className={`flex-1 border-b border-black/10 flex items-center justify-center cursor-pointer transition-colors ${
              canvasTool === 'select' ? '' : 'text-black/65 hover:bg-black/[0.04]'
            }`}
          >
            <MousePointer2 className="w-4 h-4" />
          </button>

          {/* Eraser */}
          <button
            type="button"
            onClick={() => setCanvasTool('eraser')}
            title="Erase stroke or block"
            aria-label="Eraser tool"
            style={
              canvasTool === 'eraser'
                ? { backgroundColor: '#ffe2e9', color: '#db1d45' }
                : undefined
            }
            className={`flex-1 border-b border-black/10 flex items-center justify-center cursor-pointer transition-colors ${
              canvasTool === 'eraser' ? '' : 'text-black/65 hover:bg-black/[0.04]'
            }`}
          >
            <Eraser className="w-4 h-4" />
          </button>

          {/* Insert Image */}
          <button
            type="button"
            onClick={() => canvasImgInputRef.current?.click()}
            title="Drop or insert photo"
            aria-label="Insert photo"
            className="flex-1 border-b border-black/10 flex items-center justify-center text-black/65 hover:text-black hover:bg-black/[0.04] cursor-pointer transition-colors"
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          {/* Undo / Redo split cell */}
          <div className="h-9 border-b border-black/10 grid grid-cols-2">
            <button
              type="button"
              onClick={() => canvasRef.current?.undo()}
              title="Undo"
              aria-label="Undo"
              className="flex items-center justify-center text-black/60 hover:text-black hover:bg-black/[0.04] border-r border-black/8 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => canvasRef.current?.redo()}
              title="Redo"
              aria-label="Redo"
              className="flex items-center justify-center text-black/60 hover:text-black hover:bg-black/[0.04] cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Dock to Horizon */}
          <button
            type="button"
            onClick={() => onToggleHorizon(card)}
            title={
              isInHorizon
                ? 'Docked in Horizon · Click to undock'
                : 'Dock to Fixed Sky Horizon (or Shift+Click card)'
            }
            aria-pressed={isInHorizon}
            aria-label="Toggle sky horizon dock"
            className={`h-9 border-b border-black/10 flex items-center justify-center cursor-pointer transition-colors ${
              isInHorizon
                ? 'bg-[#d4f7f4] text-[#0a8f88]'
                : 'text-black/65 hover:text-black hover:bg-black/[0.04]'
            }`}
          >
            <Sunrise className="w-4 h-4" />
          </button>

          {/* Card Details / PNG Export */}
          <div className="h-9 grid grid-cols-2">
            <button
              type="button"
              onClick={() => setActiveTab('card')}
              title="Card Details & Template"
              aria-label="Card details"
              className="flex items-center justify-center text-black/60 hover:text-black hover:bg-black/[0.04] border-r border-black/8 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => canvasRef.current?.exportPng(card.front.title || 'talon-canvas')}
              title="Save Canvas PNG"
              aria-label="Download Canvas PNG"
              className="flex items-center justify-center text-black/60 hover:text-black hover:bg-black/[0.04] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          MAIN WIDESCREEN FLOATING SPATIAL CARD BODY
         ═══════════════════════════════════════════════════════════════════════════ */}
      <article
        className={`relative z-10 w-full h-full rounded-[20px] overflow-hidden text-[#17191f] flex flex-col transition-shadow ${
          isFramelessCanvasMode
            ? isActiveHorizonEditor
              ? 'bg-white border border-[#22d3ee]/70 shadow-[0_0_52px_rgba(56,232,255,0.42),0_26px_68px_rgba(8,12,20,0.34)]'
              : 'bg-white border border-black/10 shadow-[0_24px_64px_rgba(8,12,20,0.34)]'
            : isActiveHorizonEditor
              ? 'bg-[#fcfaf4] border-2 shadow-[0_0_52px_rgba(56,232,255,0.42),0_24px_64px_rgba(8,12,20,0.42)]'
              : 'bg-[#fcfaf4] border-2 shadow-[0_24px_64px_rgba(8,12,20,0.42)]'
        }`}
        style={isFramelessCanvasMode ? undefined : { borderColor: theme.accentHex }}
      >
        {/* ── HEADER ONLY FOR NON-CANVAS VIEWS (Embed / File / Card Settings) ── */}
        {!isFramelessCanvasMode && (
          <header
            className="h-10 px-3 flex items-center justify-between gap-2 shrink-0"
            style={{
              background: `linear-gradient(90deg, ${theme.primaryHex} 0%, ${theme.secondaryHex} 100%)`,
              color: theme.inkHex,
            }}
          >
            {/* Left: Editable card title */}
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {card.payloadType === 'canvas' && activeTab === 'card' ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('primary')}
                  className="h-6 px-2 rounded-full bg-black/25 hover:bg-black/40 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Canvas</span>
                </button>
              ) : (
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/50"
                  style={{ backgroundColor: theme.accentHex }}
                />
              )}
              <input
                type="text"
                value={card.front.title}
                onChange={(e) => updateFront({ title: e.target.value })}
                aria-label="Card title"
                className="bg-transparent font-serif text-sm font-semibold tracking-tight text-white outline-none min-w-0 flex-1 truncate placeholder:text-white/50"
                placeholder="Card Title"
              />
            </div>

            {/* Center: Mode Switcher inside Card */}
            <div className="flex items-center gap-0.5 bg-black/25 p-0.5 rounded-full shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('primary')}
                className={`h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  activeTab === 'primary'
                    ? 'bg-white text-[#14171f]'
                    : 'text-white/82 hover:text-white'
                }`}
              >
                {card.payloadType === 'canvas' ? (
                  <>
                    <PenTool className="w-3 h-3" />
                    <span>Canvas</span>
                  </>
                ) : card.payloadType === 'embed' ? (
                  embedIsYouTube ? (
                    <>
                      <Play className="w-3 h-3" />
                      <span>Video</span>
                    </>
                  ) : (
                    <>
                      <Film className="w-3 h-3" />
                      <span>Archive</span>
                    </>
                  )
                ) : (
                  <>
                    <FileText className="w-3 h-3" />
                    <span>File</span>
                  </>
                )}
              </button>

              {card.payloadType === 'embed' && safeWikiUrl && (
                <button
                  type="button"
                  onClick={() => setActiveTab('wiki')}
                  className={`h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    activeTab === 'wiki'
                      ? 'bg-white text-[#14171f]'
                      : 'text-white/82 hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Wiki</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('card')}
                className={`h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  activeTab === 'card'
                    ? 'bg-white text-[#14171f]'
                    : 'text-white/82 hover:text-white'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>Card</span>
              </button>
            </div>

            {/* Right: Dock in Horizon + Close */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleHorizon(card)}
                aria-pressed={isInHorizon}
                title={
                  isInHorizon
                    ? 'Remove this card from the sky horizon'
                    : 'Dock this card to a fixed 360° horizon point (or Shift+Click card)'
                }
                className={`h-7 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  isInHorizon
                    ? 'bg-[#67e8f9] text-[#0b131e]'
                    : 'bg-black/28 text-white hover:bg-black/45'
                }`}
              >
                <Sunrise className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {isInHorizon ? 'Docked' : 'Dock Horizon'}
                </span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fold card back into space"
                className="w-7 h-7 rounded-full bg-black/25 hover:bg-black/45 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>
        )}

        {/* ── MAIN INTERACTIVE WIDESCREEN BODY ── */}
        <div
          className={`flex-1 min-h-0 flex flex-col overflow-hidden relative ${
            isFramelessCanvasMode ? 'bg-white' : 'bg-[#faf7f0]'
          }`}
        >
          {/* 1. HEADERLESS INTEGRATED CANVAS EDITOR */}
          {isFramelessCanvasMode && (
            <div className="flex-1 min-h-0 relative">
              <SeamlessCardCanvas
                ref={canvasRef}
                cardId={card.id}
                canvasData={card.canvas}
                activeTool={canvasTool}
                activeGroupColorId={activeGroupColorId}
                strokeColor={activeColorSpec.strokeHex}
                strokeWidth={canvasWidth}
                noteBgColor={activeColorSpec.pillBgHex}
                onChangeCanvas={handleCanvasUpdate}
                onEmitDelta={onEmitCanvasDelta}
                onSelectGroupColor={setActiveGroupColorId}
                onForkColorGroup={(groupColorId, mode) =>
                  onForkColorGroup(card.id, groupColorId, mode)
                }
              />

              {/* Whisper-quiet inline editable canvas name in top-right (zero header bar) */}
              <input
                type="text"
                value={card.front.title}
                onChange={(e) => updateFront({ title: e.target.value })}
                aria-label="Canvas title"
                placeholder="Untitled Canvas"
                className="absolute top-2.5 right-3 z-20 max-w-[190px] bg-transparent text-right text-[11px] font-medium text-black/28 hover:text-black/65 focus:text-black/85 border-b border-transparent focus:border-black/20 outline-none truncate transition-colors"
              />
            </div>
          )}

          {/* 2. YOUTUBE / INTERNET ARCHIVE EMBEDDED VIDEO & MANUAL VIEW */}
          {activeTab === 'primary' && card.payloadType === 'embed' && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="px-3 py-1.5 bg-[#f3efe5] border-b border-[#151820]/10 flex items-center justify-between gap-2 text-[11px] shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-medium text-[#151820]/78 truncate">
                    {card.embed.label || (embedIsYouTube ? 'YouTube Video' : 'Internet Archive')}
                  </span>
                  {safeWikiUrl && (
                    <a
                      href={safeWikiUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1b3f9e] hover:underline inline-flex items-center gap-1 font-medium whitespace-nowrap shrink-0"
                    >
                      <span>Wikipedia</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowUrlBar((v) => !v)}
                    className="text-[10.5px] font-semibold text-[#1b3f9e] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {showUrlBar ? 'Hide URL' : 'Change Embed'}
                  </button>
                  {safeEmbedUrl && (
                    <a
                      href={toExternalMediaUrl(safeEmbedUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10.5px] text-[#151820]/65 hover:text-[#151820] inline-flex items-center gap-0.5 whitespace-nowrap"
                    >
                      <span>{embedIsYouTube ? 'YouTube' : 'Archive'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {showUrlBar && (
                <div className="px-3 py-2 bg-white border-b border-[#151820]/10 flex flex-col gap-1.5 shrink-0">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCommitEmbedUrl(embedDraft);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="url"
                      value={embedDraft}
                      onChange={(e) => setEmbedDraft(e.target.value)}
                      placeholder="Paste YouTube or Internet Archive URL…"
                      className="flex-1 h-7 px-2.5 rounded-lg bg-[#f3f0e8] text-[11px] font-mono text-[#151820] outline-none"
                    />
                    <button
                      type="submit"
                      className="h-7 px-3 rounded-lg bg-[#2563eb] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Load
                    </button>
                  </form>
                  <div className="flex items-center gap-2 overflow-x-auto ona-no-scrollbar">
                    {ARCHIVE_APPLE_PRESETS.map((p) => (
                      <button
                        key={p.url}
                        type="button"
                        onClick={() => handleCommitEmbedUrl(p.url)}
                        className="text-[10.5px] font-medium text-[#1b3f9e] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {safeEmbedUrl ? (
                embedIsYouTube ? (
                  <iframe
                    src={safeEmbedUrl}
                    title={card.embed.label || card.front.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="flex-1 w-full h-full border-0 bg-[#0d1017]"
                  />
                ) : (
                  <iframe
                    src={safeEmbedUrl}
                    title={card.embed.label || card.front.title}
                    allow="autoplay; fullscreen"
                    allowFullScreen
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-presentation"
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="flex-1 w-full h-full border-0 bg-[#0d1017]"
                  />
                )
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 p-6 text-center text-[#151820]/65">
                  <Film className="w-8 h-8 text-[#2563eb]" />
                  <p className="text-xs font-medium">
                    Paste any YouTube or Internet Archive URL, or pick an early Apple preset above.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* 3. WIKIPEDIA ARTICLE VIEW */}
          {activeTab === 'wiki' && safeWikiUrl && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="px-3 py-1.5 bg-[#f3efe5] border-b border-[#151820]/10 flex items-center justify-between gap-2 text-[11px] shrink-0">
                <span className="font-mono text-[#151820]/70 truncate">{safeWikiUrl}</span>
                <a
                  href={safeWikiUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1b3f9e] font-semibold hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span>Open Wikipedia</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <iframe
                src={safeWikiUrl}
                title={`${card.front.title} Wikipedia`}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                referrerPolicy="no-referrer"
                className="flex-1 w-full h-full border-0 bg-white"
              />
            </div>
          )}

          {/* 4. FILE CAPSULE VIEW */}
          {activeTab === 'primary' && card.payloadType === 'file' && (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) handlePayloadFileAttach(f);
              }}
              className="flex-1 min-h-0 flex flex-col"
            >
              <div className="px-3 py-1.5 border-b border-[#151820]/10 bg-white flex items-center justify-between gap-2 shrink-0 text-xs">
                <span className="truncate font-medium">
                  {card.file.name || 'Drop a file or attach'}
                  {card.file.sizeBytes > 0 ? ` · ${formatBytes(card.file.sizeBytes)}` : ''}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileAttachInputRef.current?.click()}
                    className="h-7 px-2.5 rounded-lg bg-[#dc6324] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Attach</span>
                  </button>
                  {(card.file.dataUrl || card.file.textContent) && (
                    <button
                      type="button"
                      onClick={handleDownloadAttachedFile}
                      className="h-7 px-2.5 rounded-lg border border-[#151820]/15 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Save</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-auto p-4 flex flex-col">
                {card.file.dataUrl && card.file.mimeType.startsWith('image/') ? (
                  <img
                    src={card.file.dataUrl}
                    alt={card.file.name}
                    className="max-w-full max-h-full object-contain mx-auto rounded-lg"
                  />
                ) : typeof card.file.textContent === 'string' && card.file.textContent.length > 0 ? (
                  <textarea
                    value={card.file.textContent}
                    onChange={(e) =>
                      onUpdateCard({
                        file: {
                          ...card.file,
                          textContent: e.target.value,
                          sizeBytes: new TextEncoder().encode(e.target.value).length,
                        },
                      })
                    }
                    className="flex-1 w-full p-3 rounded-lg bg-white border border-[#151820]/10 font-mono text-xs outline-none resize-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => fileAttachInputRef.current?.click()}
                    className="m-auto px-6 py-8 rounded-xl border-2 border-dashed border-[#dc6324]/35 hover:border-[#dc6324] flex flex-col items-center gap-2 text-center cursor-pointer"
                  >
                    <Upload className="w-6 h-6 text-[#dc6324]" />
                    <span className="text-xs font-semibold">Drop any file or click to attach</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 5. EDITABLE TRADING CARD FRONT / TEMPLATE / TYPE EDITOR */}
          {activeTab === 'card' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-[1fr_1.15fr] gap-4">
              {/* Left column: Visual / Stats */}
              <div className="flex flex-col gap-3">
                <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#ebe5d9] border border-[#151820]/10">
                  {heroImageUrl && !imageBroken ? (
                    <img
                      src={heroImageUrl}
                      alt={card.front.title}
                      onError={() => setImageBroken(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-center p-4"
                      style={{
                        background: `linear-gradient(135deg, ${theme.primaryHex}, ${theme.secondaryHex})`,
                        color: theme.inkHex,
                      }}
                    >
                      <Layers className="w-6 h-6 opacity-80" />
                      <span className="text-[11px] font-medium opacity-90">{theme.label}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => frontImgInputRef.current?.click()}
                    className="absolute bottom-2 right-2 h-7 px-2.5 rounded-full bg-[#101216]/80 text-white text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ImageIcon className="w-3 h-3" />
                    <span>Photo</span>
                  </button>
                </div>

                {/* Front Template & Payload Type selectors */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-1 flex-wrap">
                    {CARD_FRONT_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => onUpdateCard({ template: tpl.id as CardFrontTemplate })}
                        className={`h-6 px-2.5 rounded-full text-[10.5px] font-medium cursor-pointer ${
                          card.template === tpl.id
                            ? 'bg-[#151820] text-white'
                            : 'bg-[#151820]/8 text-[#151820]/75 hover:bg-[#151820]/15'
                        }`}
                      >
                        {tpl.shortLabel}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    {(['canvas', 'embed', 'file'] as CardPayloadType[]).map((pt) => {
                      const ptTheme = CARD_BACK_THEMES[pt];
                      return (
                        <button
                          key={pt}
                          type="button"
                          onClick={() => handleSwitchPayloadType(pt)}
                          className={`h-6 px-2.5 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                            card.payloadType === pt
                              ? 'bg-[#151820] text-white'
                              : 'bg-[#151820]/8 text-[#151820]/75 hover:bg-[#151820]/15'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: ptTheme.secondaryHex }}
                          />
                          <span>{ptTheme.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right column: Copy, Wikipedia link & Tabular Stats */}
              <div className="flex flex-col gap-2.5 min-w-0">
                <input
                  type="text"
                  value={card.front.subtitle}
                  onChange={(e) => updateFront({ subtitle: e.target.value })}
                  className="bg-transparent text-xs font-medium text-[#151820]/70 outline-none border-b border-[#151820]/10 pb-1"
                  placeholder="Subtitle"
                />
                <textarea
                  value={card.front.bodyText}
                  onChange={(e) => updateFront({ bodyText: e.target.value })}
                  rows={3}
                  className="bg-transparent text-xs leading-relaxed text-[#151820]/85 outline-none resize-none"
                  placeholder="Card notes…"
                />

                {safeWikiUrl && (
                  <a
                    href={safeWikiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-[#1b3f9e] hover:underline inline-flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Wikipedia · {card.front.title}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}

                <div className="border-t border-[#151820]/10 pt-2 flex flex-col gap-1">
                  {card.front.stats.slice(0, 4).map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-[11px]">
                      <input
                        type="text"
                        value={row.label}
                        onChange={(e) => {
                          const next = card.front.stats.map((r, i) =>
                            i === idx ? { ...r, label: e.target.value } : r,
                          );
                          updateFront({ stats: next });
                        }}
                        className="w-1/2 bg-transparent text-[#151820]/60 outline-none"
                      />
                      <input
                        type="text"
                        value={row.value}
                        onChange={(e) => {
                          const next = card.front.stats.map((r, i) =>
                            i === idx ? { ...r, value: e.target.value } : r,
                          );
                          updateFront({ stats: next });
                        }}
                        className="flex-1 bg-transparent text-right font-mono tabular-nums font-semibold outline-none"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      updateFront({ stats: [...card.front.stats, { label: 'Stat', value: '—' }] })
                    }
                    className="mt-1 text-[10.5px] font-medium text-[#151820]/55 hover:text-[#151820] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add stat row</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </article>
    </div>
  );
};
