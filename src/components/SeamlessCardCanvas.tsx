// Seamless, full-functionality collaborative Canvas2D + direct-typing editor for TALON Canvas cards.
// Supports direct color-grouped collapsible typed blocks (matching TALON's pastel pill aesthetic),
// right-click color-group extraction into a brand-new Canvas card, freehand ink, highlighter,
// geometric shapes, sticky notes, image placement, and live P2P deltas.

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Copy, ExternalLink, GripVertical, Trash2 } from 'lucide-react';
import type { CanvasDeltaPacket } from '../engine/callRoomEngine';
import {
  CANVAS_GROUP_COLORS,
  CanvasGroupColorId,
  CanvasImageItem,
  CanvasInkStroke,
  CanvasItem,
  CanvasPoint,
  CanvasShapeItem,
  CanvasTextBlockItem,
  CanvasTextNoteItem,
  CardCanvasData,
  compressImageFileToDataUrl,
  paintCanvasItemsToContext,
  renderCanvasItemsToSnapshot,
  resolveCanvasGroupColor,
} from '../engine/tradingCardDeck';

export type CanvasToolId =
  | 'type'
  | 'ink'
  | 'highlighter'
  | 'eraser'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'note'
  | 'select';

export interface SeamlessCardCanvasHandle {
  undo: () => void;
  redo: () => void;
  clear: () => void;
  deleteSelected: () => void;
  exportPng: (title: string) => void;
  addImageFile: (file: File) => Promise<void>;
  addTextBlockAtCenter: (groupColorId?: CanvasGroupColorId) => void;
  captureSnapshot: () => string;
}

export interface SeamlessCardCanvasProps {
  cardId: string;
  canvasData: CardCanvasData;
  activeTool: CanvasToolId;
  activeGroupColorId: CanvasGroupColorId;
  strokeColor: string;
  strokeWidth: number;
  noteBgColor: string;
  onChangeCanvas: (next: CardCanvasData) => void;
  onEmitDelta?: (delta: CanvasDeltaPacket) => void;
  onSelectionChange?: (hasSelection: boolean) => void;
  onSelectGroupColor?: (groupColorId: CanvasGroupColorId) => void;
  onForkColorGroup?: (groupColorId: CanvasGroupColorId, mode: 'move' | 'copy') => void;
}

const LOGICAL_W = 960;
const LOGICAL_H = 640;

function makeItemId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function getNoteHeight(note: CanvasTextNoteItem): number {
  return Math.max(84, Math.ceil((note.text.length || 1) / 22) * 24 + 34);
}

function hitTestItem(item: CanvasItem, x: number, y: number): boolean {
  if (item.kind === 'textblock') {
    const h = item.collapsed ? 48 : 132;
    return x >= item.x && x <= item.x + Math.max(220, item.width) && y >= item.y && y <= item.y + h;
  }
  if (item.kind === 'note') {
    const h = getNoteHeight(item);
    return x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + h;
  }
  if (item.kind === 'image') {
    return x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height;
  }
  if (item.kind === 'rect' || item.kind === 'ellipse') {
    const minX = Math.min(item.x1, item.x2) - 10;
    const maxX = Math.max(item.x1, item.x2) + 10;
    const minY = Math.min(item.y1, item.y2) - 10;
    const maxY = Math.max(item.y1, item.y2) + 10;
    return x >= minX && x <= maxX && y >= minY && y <= maxY;
  }
  if (item.kind === 'line' || item.kind === 'arrow') {
    const dx = item.x2 - item.x1;
    const dy = item.y2 - item.y1;
    const lenSq = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - item.x1) * dx + (y - item.y1) * dy) / lenSq));
    const px = item.x1 + t * dx;
    const py = item.y1 + t * dy;
    return Math.hypot(x - px, y - py) <= Math.max(14, item.width + 8);
  }
  if (item.kind === 'ink' || item.kind === 'highlighter') {
    for (let i = 0; i < item.points.length; i++) {
      const pt = item.points[i];
      if (Math.hypot(pt.x - x, pt.y - y) <= Math.max(14, item.width + 8)) {
        return true;
      }
    }
  }
  return false;
}

interface BlockContextMenuState {
  blockId: string;
  groupColorId: CanvasGroupColorId;
  xPct: number;
  yPct: number;
}

export const SeamlessCardCanvas = forwardRef<SeamlessCardCanvasHandle, SeamlessCardCanvasProps>(
  function SeamlessCardCanvas(
    {
      cardId,
      canvasData,
      activeTool,
      activeGroupColorId,
      strokeColor,
      strokeWidth,
      noteBgColor,
      onChangeCanvas,
      onEmitDelta,
      onSelectionChange,
      onSelectGroupColor,
      onForkColorGroup,
    },
    ref,
  ) {
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
    const [focusBlockId, setFocusBlockId] = useState<string | null>(null);
    const [blockContextMenu, setBlockContextMenu] = useState<BlockContextMenuState | null>(null);
    const [history, setHistory] = useState<CanvasItem[][]>([]);
    const [redoStack, setRedoStack] = useState<CanvasItem[][]>([]);
    const [canvasRect, setCanvasRect] = useState({ width: 960, height: 640 });
    const [imageVersion, setImageVersion] = useState(0);

    const draftItemRef = useRef<CanvasItem | null>(null);
    const draggingRef = useRef<{
      itemId: string;
      startX: number;
      startY: number;
      origItem: CanvasItem;
    } | null>(null);
    const blockDragRef = useRef<{
      blockId: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
    } | null>(null);
    const erasingRef = useRef(false);

    const itemsRef = useRef(canvasData.items);
    itemsRef.current = canvasData.items;

    const bgRef = useRef(canvasData.background || '#ffffff');
    bgRef.current = canvasData.background || '#ffffff';

    useEffect(() => {
      onSelectionChange?.(selectedId !== null);
    }, [selectedId, onSelectionChange]);

    // Close context menu on outside click or card switch
    useEffect(() => {
      setBlockContextMenu(null);
      setFocusBlockId(null);
      setSelectedId(null);
    }, [cardId]);

    useEffect(() => {
      if (!blockContextMenu) return;
      const dismiss = () => setBlockContextMenu(null);
      window.addEventListener('pointerdown', dismiss);
      return () => window.removeEventListener('pointerdown', dismiss);
    }, [blockContextMenu]);

    // Preload any image items in cache
    useEffect(() => {
      for (const item of canvasData.items) {
        if (item.kind === 'image' && item.src && !imageCacheRef.current.has(item.src)) {
          const img = new Image();
          img.onload = () => setImageVersion((v) => v + 1);
          img.src = item.src;
          imageCacheRef.current.set(item.src, img);
        }
      }
    }, [canvasData.items]);

    // Track wrapper dimensions for responsive crisp rendering
    useEffect(() => {
      const el = wrapperRef.current;
      if (!el) return;
      const syncSize = () => {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setCanvasRect({ width: rect.width, height: rect.height });
        }
      };
      syncSize();
      const ro = new ResizeObserver(syncSize);
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    const commitItems = useCallback(
      (nextItems: CanvasItem[], pushHistory = true) => {
        if (pushHistory) {
          setHistory((prev) => [...prev.slice(-24), itemsRef.current]);
          setRedoStack([]);
        }
        onChangeCanvas({
          ...canvasData,
          items: nextItems,
        });
      },
      [canvasData, onChangeCanvas],
    );

    const createTextBlockAt = useCallback(
      (x: number, y: number, colorId: CanvasGroupColorId) => {
        const clampedX = Math.max(28, Math.min(LOGICAL_W - 290, Math.round(x)));
        const clampedY = Math.max(24, Math.min(LOGICAL_H - 132, Math.round(y)));
        const newBlock: CanvasTextBlockItem = {
          id: makeItemId('tb'),
          kind: 'textblock',
          x: clampedX,
          y: clampedY,
          width: 340,
          groupColorId: colorId,
          heading: '',
          body: '',
          collapsed: false,
        };
        commitItems([...itemsRef.current, newBlock]);
        onEmitDelta?.({ cardId, op: 'add', item: newBlock, rev: Date.now() });
        setSelectedId(newBlock.id);
        setFocusBlockId(newBlock.id);
      },
      [cardId, commitItems, onEmitDelta],
    );

    const updateTextBlock = useCallback(
      (blockId: string, patch: Partial<CanvasTextBlockItem>) => {
        let updated: CanvasTextBlockItem | null = null;
        const next = itemsRef.current.map((it) => {
          if (it.kind === 'textblock' && it.id === blockId) {
            updated = { ...it, ...patch };
            return updated;
          }
          return it;
        });
        onChangeCanvas({ ...canvasData, items: next });
        if (updated) {
          onEmitDelta?.({ cardId, op: 'update', item: updated, rev: Date.now() });
        }
      },
      [cardId, canvasData, onChangeCanvas, onEmitDelta],
    );

    const removeItemById = useCallback(
      (itemId: string) => {
        const next = itemsRef.current.filter((it) => it.id !== itemId);
        commitItems(next);
        onEmitDelta?.({ cardId, op: 'remove', itemId, rev: Date.now() });
        if (selectedId === itemId) setSelectedId(null);
      },
      [cardId, commitItems, onEmitDelta, selectedId],
    );

    // Draw vector strokes, shapes, images, and sticky notes on Canvas2D.
    // Note: 'textblock' items are rendered interactively as DOM pills above this layer so users
    // can type directly, collapse/expand via the curved tab, drag, and right-click to fork —
    // while captureSnapshot() & exportPng() paint them identically via paintCanvasItemsToContext().
    const drawScene = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(canvasRect.width * dpr));
      const targetH = Math.max(1, Math.round(canvasRect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(targetW / LOGICAL_W, targetH / LOGICAL_H);

      ctx.fillStyle = bgRef.current;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Subtle drafting dot grid
      ctx.fillStyle = 'rgba(20, 26, 36, 0.052)';
      for (let gx = 32; gx < LOGICAL_W; gx += 32) {
        for (let gy = 32; gy < LOGICAL_H; gy += 32) {
          ctx.fillRect(gx - 0.75, gy - 0.75, 1.5, 1.5);
        }
      }

      const renderList = draftItemRef.current
        ? [...itemsRef.current, draftItemRef.current]
        : itemsRef.current;

      for (const item of renderList) {
        if (item.kind === 'textblock') {
          // Handled by interactive DOM overlay so there is no double rendering while editing
          continue;
        }
        if (item.kind === 'image') {
          const img = imageCacheRef.current.get(item.src);
          if (img && img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, item.x, item.y, item.width, item.height);
          } else {
            ctx.fillStyle = '#e6e8ec';
            ctx.fillRect(item.x, item.y, item.width, item.height);
          }
          if (item.id === selectedId) {
            ctx.strokeStyle = '#007aff';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([6, 4]);
            ctx.strokeRect(item.x - 3, item.y - 3, item.width + 6, item.height + 6);
            ctx.setLineDash([]);
          }
        } else if (item.kind === 'ink' || item.kind === 'highlighter') {
          if (item.points.length < 2) continue;
          ctx.save();
          ctx.globalAlpha = item.kind === 'highlighter' ? 0.32 : 1;
          ctx.strokeStyle = item.color;
          ctx.lineWidth = item.width;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(item.points[0].x, item.points[0].y);
          for (let i = 1; i < item.points.length - 1; i++) {
            const mx = (item.points[i].x + item.points[i + 1].x) * 0.5;
            const my = (item.points[i].y + item.points[i + 1].y) * 0.5;
            ctx.quadraticCurveTo(item.points[i].x, item.points[i].y, mx, my);
          }
          const last = item.points[item.points.length - 1];
          ctx.lineTo(last.x, last.y);
          ctx.stroke();
          ctx.restore();
        } else if (item.kind === 'rect') {
          const x = Math.min(item.x1, item.x2);
          const y = Math.min(item.y1, item.y2);
          const w = Math.abs(item.x2 - item.x1);
          const h = Math.abs(item.y2 - item.y1);
          if (item.fill) {
            ctx.fillStyle = item.fill;
            ctx.fillRect(x, y, w, h);
          }
          ctx.strokeStyle = item.color;
          ctx.lineWidth = item.width;
          ctx.strokeRect(x, y, w, h);
          if (item.id === selectedId) {
            ctx.strokeStyle = '#007aff';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.strokeRect(x - 5, y - 5, w + 10, h + 10);
            ctx.setLineDash([]);
          }
        } else if (item.kind === 'ellipse') {
          const cx = (item.x1 + item.x2) / 2;
          const cy = (item.y1 + item.y2) / 2;
          const rx = Math.max(2, Math.abs(item.x2 - item.x1) / 2);
          const ry = Math.max(2, Math.abs(item.y2 - item.y1) / 2);
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          if (item.fill) {
            ctx.fillStyle = item.fill;
            ctx.fill();
          }
          ctx.strokeStyle = item.color;
          ctx.lineWidth = item.width;
          ctx.stroke();
          if (item.id === selectedId) {
            ctx.strokeStyle = '#007aff';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.strokeRect(cx - rx - 5, cy - ry - 5, rx * 2 + 10, ry * 2 + 10);
            ctx.setLineDash([]);
          }
        } else if (item.kind === 'line' || item.kind === 'arrow') {
          ctx.strokeStyle = item.color;
          ctx.lineWidth = item.width;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(item.x1, item.y1);
          ctx.lineTo(item.x2, item.y2);
          ctx.stroke();
          if (item.kind === 'arrow') {
            const ang = Math.atan2(item.y2 - item.y1, item.x2 - item.x1);
            const head = 14 + item.width * 1.4;
            ctx.beginPath();
            ctx.moveTo(item.x2, item.y2);
            ctx.lineTo(
              item.x2 - head * Math.cos(ang - Math.PI / 6),
              item.y2 - head * Math.sin(ang - Math.PI / 6),
            );
            ctx.moveTo(item.x2, item.y2);
            ctx.lineTo(
              item.x2 - head * Math.cos(ang + Math.PI / 6),
              item.y2 - head * Math.sin(ang + Math.PI / 6),
            );
            ctx.stroke();
          }
        } else if (item.kind === 'note' && item.id !== editingNoteId) {
          const h = getNoteHeight(item);
          ctx.save();
          ctx.shadowColor = 'rgba(15, 20, 30, 0.12)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 4;
          ctx.fillStyle = item.bgColor || '#fef3c7';
          ctx.fillRect(item.x, item.y, item.width, h);
          ctx.restore();

          ctx.strokeStyle =
            item.id === selectedId ? '#007aff' : 'rgba(20, 24, 30, 0.15)';
          ctx.lineWidth = item.id === selectedId ? 2.5 : 1.2;
          ctx.strokeRect(item.x, item.y, item.width, h);

          ctx.fillStyle = item.inkColor || '#181a20';
          ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textBaseline = 'top';
          const words = (item.text || 'Tap to type…').split(/\s+/);
          let line = '';
          let ly = item.y + 16;
          for (const word of words) {
            const candidate = line ? `${line} ${word}` : word;
            if (ctx.measureText(candidate).width > item.width - 28 && line) {
              ctx.fillText(line, item.x + 14, ly);
              line = word;
              ly += 23;
            } else {
              line = candidate;
            }
          }
          if (line) ctx.fillText(line, item.x + 14, ly);
        }
      }

      ctx.restore();
    }, [canvasRect, selectedId, editingNoteId]);

    useEffect(() => {
      drawScene();
    }, [drawScene, canvasData.items, canvasData.background, imageVersion]);

    // Keyboard delete for selected non-focused canvas object
    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        if (editingNoteId) return;
        if ((e.key === 'Backspace' || e.key === 'Delete') && selectedId) {
          const activeTag = (document.activeElement?.tagName || '').toLowerCase();
          if (activeTag === 'input' || activeTag === 'textarea') return;
          e.preventDefault();
          removeItemById(selectedId);
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [selectedId, editingNoteId, removeItemById]);

    // Global drag handlers for dragging interactive text blocks smoothly
    useEffect(() => {
      const onMove = (e: PointerEvent) => {
        const drag = blockDragRef.current;
        const wrapper = wrapperRef.current;
        if (!drag || !wrapper) return;
        const rect = wrapper.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const dx = ((e.clientX - drag.startClientX) / rect.width) * LOGICAL_W;
        const dy = ((e.clientY - drag.startClientY) / rect.height) * LOGICAL_H;
        const nx = Math.max(12, Math.min(LOGICAL_W - 180, Math.round(drag.origX + dx)));
        const ny = Math.max(12, Math.min(LOGICAL_H - 64, Math.round(drag.origY + dy)));
        updateTextBlock(drag.blockId, { x: nx, y: ny });
      };
      const onUp = () => {
        blockDragRef.current = null;
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
    }, [updateTextBlock]);

    useImperativeHandle(
      ref,
      () => ({
        undo: () => {
          setHistory((prev) => {
            if (prev.length === 0) return prev;
            const last = prev[prev.length - 1];
            setRedoStack((r) => [...r, itemsRef.current]);
            onChangeCanvas({ ...canvasData, items: last });
            return prev.slice(0, -1);
          });
        },
        redo: () => {
          setRedoStack((prev) => {
            if (prev.length === 0) return prev;
            const next = prev[prev.length - 1];
            setHistory((h) => [...h, itemsRef.current]);
            onChangeCanvas({ ...canvasData, items: next });
            return prev.slice(0, -1);
          });
        },
        clear: () => {
          commitItems([]);
          setSelectedId(null);
          setEditingNoteId(null);
          setFocusBlockId(null);
          onEmitDelta?.({ cardId, op: 'clear', rev: Date.now() });
        },
        deleteSelected: () => {
          if (!selectedId) return;
          removeItemById(selectedId);
        },
        exportPng: (title: string) => {
          const out = document.createElement('canvas');
          out.width = 1440;
          out.height = 960;
          const ctx = out.getContext('2d');
          if (!ctx) return;
          paintCanvasItemsToContext(
            ctx,
            { background: bgRef.current, items: itemsRef.current },
            out.width,
            out.height,
            imageCacheRef.current,
          );
          const url = out.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url;
          a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'talon-canvas'}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        },
        addImageFile: async (file: File) => {
          const { dataUrl, width, height } = await compressImageFileToDataUrl(file, 760, 0.82);
          const scale = Math.min(340 / Math.max(1, width), 260 / Math.max(1, height), 1);
          const w = Math.round(width * scale);
          const h = Math.round(height * scale);
          const item: CanvasImageItem = {
            id: makeItemId('img'),
            kind: 'image',
            x: Math.round((LOGICAL_W - w) * 0.5),
            y: Math.round((LOGICAL_H - h) * 0.5),
            width: w,
            height: h,
            src: dataUrl,
            caption: file.name,
            groupColorId: activeGroupColorId,
          };
          const next = [...itemsRef.current, item];
          commitItems(next);
          setSelectedId(item.id);
          onEmitDelta?.({ cardId, op: 'add', item, rev: Date.now() });
        },
        addTextBlockAtCenter: (overrideColorId?: CanvasGroupColorId) => {
          const existingBlocks = itemsRef.current.filter((it) => it.kind === 'textblock');
          const offset = (existingBlocks.length % 5) * 44;
          createTextBlockAt(
            72 + (existingBlocks.length % 2) * 140,
            68 + offset,
            overrideColorId ?? activeGroupColorId,
          );
        },
        captureSnapshot: () =>
          renderCanvasItemsToSnapshot(
            { background: bgRef.current, items: itemsRef.current },
            imageCacheRef.current,
          ),
      }),
      [
        activeGroupColorId,
        cardId,
        canvasData,
        commitItems,
        createTextBlockAt,
        onChangeCanvas,
        onEmitDelta,
        removeItemById,
        selectedId,
      ],
    );

    const toLogicalPoint = (e: React.PointerEvent<HTMLCanvasElement>): CanvasPoint => {
      const rect = e.currentTarget.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * LOGICAL_W,
        y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * LOGICAL_H,
      };
    };

    const eraseAt = (pt: CanvasPoint) => {
      const hit = [...itemsRef.current].reverse().find((it) => hitTestItem(it, pt.x, pt.y));
      if (!hit) return;
      const next = itemsRef.current.filter((it) => it.id !== hit.id);
      commitItems(next, false);
      onEmitDelta?.({ cardId, op: 'remove', itemId: hit.id, rev: Date.now() });
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button === 2) return; // ignore right-click on bare canvas
      setBlockContextMenu(null);
      if (editingNoteId) {
        setEditingNoteId(null);
      }
      const pt = toLogicalPoint(e);

      // Direct typing mode: clicking any blank area on the canvas immediately drops & focuses a color-grouped block!
      if (activeTool === 'type') {
        createTextBlockAt(pt.x - 24, pt.y - 18, activeGroupColorId);
        return;
      }

      e.currentTarget.setPointerCapture(e.pointerId);

      if (activeTool === 'eraser') {
        setHistory((prev) => [...prev.slice(-24), itemsRef.current]);
        setRedoStack([]);
        erasingRef.current = true;
        eraseAt(pt);
        return;
      }

      if (activeTool === 'note') {
        const existingNote = [...itemsRef.current]
          .reverse()
          .find((it): it is CanvasTextNoteItem => it.kind === 'note' && hitTestItem(it, pt.x, pt.y));
        if (existingNote) {
          setSelectedId(existingNote.id);
          setEditingNoteId(existingNote.id);
          return;
        }
        const spec = resolveCanvasGroupColor(activeGroupColorId);
        const newNote: CanvasTextNoteItem = {
          id: makeItemId('note'),
          kind: 'note',
          x: Math.max(16, Math.min(LOGICAL_W - 236, pt.x - 110)),
          y: Math.max(16, Math.min(LOGICAL_H - 110, pt.y - 36)),
          width: 220,
          text: '',
          bgColor: spec.pillBgHex || noteBgColor,
          inkColor: spec.inkHex || '#181a20',
          groupColorId: activeGroupColorId,
        };
        commitItems([...itemsRef.current, newNote]);
        onEmitDelta?.({ cardId, op: 'add', item: newNote, rev: Date.now() });
        setSelectedId(newNote.id);
        setEditingNoteId(newNote.id);
        return;
      }

      if (activeTool === 'select') {
        const hit = [...itemsRef.current]
          .reverse()
          .find((it) => it.kind !== 'textblock' && hitTestItem(it, pt.x, pt.y));
        if (hit) {
          setSelectedId(hit.id);
          draggingRef.current = {
            itemId: hit.id,
            startX: pt.x,
            startY: pt.y,
            origItem: JSON.parse(JSON.stringify(hit)) as CanvasItem,
          };
        } else {
          setSelectedId(null);
        }
        return;
      }

      if (activeTool === 'ink' || activeTool === 'highlighter') {
        const stroke: CanvasInkStroke = {
          id: makeItemId(activeTool),
          kind: activeTool,
          color: strokeColor,
          groupColorId: activeGroupColorId,
          width: activeTool === 'highlighter' ? Math.max(16, strokeWidth * 3.5) : strokeWidth,
          points: [pt],
        };
        draftItemRef.current = stroke;
        drawScene();
        return;
      }

      const shape: CanvasShapeItem = {
        id: makeItemId(activeTool),
        kind: activeTool,
        color: strokeColor,
        groupColorId: activeGroupColorId,
        fill:
          activeTool === 'rect' || activeTool === 'ellipse'
            ? `${strokeColor}1c`
            : undefined,
        width: strokeWidth,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
      };
      draftItemRef.current = shape;
      drawScene();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const pt = toLogicalPoint(e);

      if (erasingRef.current) {
        eraseAt(pt);
        return;
      }

      if (draggingRef.current) {
        const { itemId, startX, startY, origItem } = draggingRef.current;
        const dx = pt.x - startX;
        const dy = pt.y - startY;
        const next = itemsRef.current.map((it) => {
          if (it.id !== itemId) return it;
          if (origItem.kind === 'note' || origItem.kind === 'image' || origItem.kind === 'textblock') {
            return { ...origItem, x: origItem.x + dx, y: origItem.y + dy };
          }
          if (
            origItem.kind === 'rect' ||
            origItem.kind === 'ellipse' ||
            origItem.kind === 'line' ||
            origItem.kind === 'arrow'
          ) {
            return {
              ...origItem,
              x1: origItem.x1 + dx,
              y1: origItem.y1 + dy,
              x2: origItem.x2 + dx,
              y2: origItem.y2 + dy,
            };
          }
          if (origItem.kind === 'ink' || origItem.kind === 'highlighter') {
            return {
              ...origItem,
              points: origItem.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
            };
          }
          return it;
        });
        onChangeCanvas({ ...canvasData, items: next });
        return;
      }

      const draft = draftItemRef.current;
      if (!draft) return;

      if (draft.kind === 'ink' || draft.kind === 'highlighter') {
        const last = draft.points[draft.points.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2.2) {
          draft.points.push(pt);
          drawScene();
        }
      } else if (
        draft.kind === 'rect' ||
        draft.kind === 'ellipse' ||
        draft.kind === 'line' ||
        draft.kind === 'arrow'
      ) {
        draft.x2 = pt.x;
        draft.y2 = pt.y;
        drawScene();
      }
    };

    const handlePointerUp = () => {
      if (erasingRef.current) {
        erasingRef.current = false;
        return;
      }

      if (draggingRef.current) {
        const moved = itemsRef.current.find((it) => it.id === draggingRef.current?.itemId);
        draggingRef.current = null;
        if (moved) {
          onEmitDelta?.({ cardId, op: 'update', item: moved, rev: Date.now() });
        }
        return;
      }

      const draft = draftItemRef.current;
      if (!draft) return;
      draftItemRef.current = null;

      if (draft.kind === 'ink' || draft.kind === 'highlighter') {
        if (draft.points.length < 2) {
          draft.points.push({
            x: draft.points[0].x + 0.5,
            y: draft.points[0].y + 0.5,
          });
        }
      } else if (
        draft.kind === 'rect' ||
        draft.kind === 'ellipse' ||
        draft.kind === 'line' ||
        draft.kind === 'arrow'
      ) {
        if (Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) < 6) {
          drawScene();
          return;
        }
      }

      commitItems([...itemsRef.current, draft]);
      onEmitDelta?.({ cardId, op: 'add', item: draft, rev: Date.now() });
    };

    const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * LOGICAL_W;
      const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * LOGICAL_H;
      const hitNote = [...itemsRef.current]
        .reverse()
        .find((it): it is CanvasTextNoteItem => it.kind === 'note' && hitTestItem(it, x, y));
      if (hitNote) {
        setSelectedId(hitNote.id);
        setEditingNoteId(hitNote.id);
        return;
      }
      // Double-clicking blank canvas in any tool drops a typed color block immediately
      if (activeTool !== 'type') {
        createTextBlockAt(x - 24, y - 18, activeGroupColorId);
      }
    };

    const activeEditingNote = editingNoteId
      ? (canvasData.items.find(
          (it): it is CanvasTextNoteItem => it.kind === 'note' && it.id === editingNoteId,
        ) ?? null)
      : null;

    const handleNoteTextChange = (text: string) => {
      if (!activeEditingNote) return;
      const updated: CanvasTextNoteItem = { ...activeEditingNote, text };
      const next = itemsRef.current.map((it) => (it.id === updated.id ? updated : it));
      onChangeCanvas({ ...canvasData, items: next });
      onEmitDelta?.({ cardId, op: 'update', item: updated, rev: Date.now() });
    };

    const handleDropFile = async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const file = e.dataTransfer.files?.[0];
      if (!file || !file.type.startsWith('image/')) return;
      const { dataUrl, width, height } = await compressImageFileToDataUrl(file, 760, 0.82);
      const scale = Math.min(340 / Math.max(1, width), 260 / Math.max(1, height), 1);
      const w = Math.round(width * scale);
      const h = Math.round(height * scale);
      const rect = e.currentTarget.getBoundingClientRect();
      const lx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * LOGICAL_W;
      const ly = ((e.clientY - rect.top) / Math.max(1, rect.height)) * LOGICAL_H;
      const item: CanvasImageItem = {
        id: makeItemId('img'),
        kind: 'image',
        x: Math.max(12, Math.min(LOGICAL_W - w - 12, Math.round(lx - w * 0.5))),
        y: Math.max(12, Math.min(LOGICAL_H - h - 12, Math.round(ly - h * 0.5))),
        width: w,
        height: h,
        src: dataUrl,
        caption: file.name,
        groupColorId: activeGroupColorId,
      };
      commitItems([...itemsRef.current, item]);
      onEmitDelta?.({ cardId, op: 'add', item, rev: Date.now() });
      setSelectedId(item.id);
    };

    const textBlocks = canvasData.items.filter(
      (it): it is CanvasTextBlockItem => it.kind === 'textblock',
    );

    const openBlockContextMenu = (
      e: React.MouseEvent,
      block: CanvasTextBlockItem,
    ) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = wrapperRef.current?.getBoundingClientRect();
      if (!rect) return;
      const xPct = Math.max(4, Math.min(68, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(6, Math.min(62, ((e.clientY - rect.top) / rect.height) * 100));
      setBlockContextMenu({
        blockId: block.id,
        groupColorId: block.groupColorId,
        xPct,
        yPct,
      });
    };

    const cursorClass =
      activeTool === 'type' || activeTool === 'note'
        ? 'cursor-text'
        : activeTool === 'select'
          ? 'cursor-default'
          : activeTool === 'eraser'
            ? 'cursor-cell'
            : 'cursor-crosshair';

    // When drawing with ink/shapes, allow pointer events to pass cleanly to the canvas underneath
    const isDrawingTool =
      activeTool === 'ink' ||
      activeTool === 'highlighter' ||
      activeTool === 'rect' ||
      activeTool === 'ellipse' ||
      activeTool === 'line' ||
      activeTool === 'arrow';

    return (
      <div
        ref={wrapperRef}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => void handleDropFile(e)}
        className="relative w-full h-full overflow-hidden touch-none select-none bg-white"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          className={`w-full h-full block ${cursorClass}`}
        />

        {/* Interactive Color-Grouped Collapsible Typed Blocks (matching Reference Image 1) */}
        <div
          className={`absolute inset-0 overflow-hidden ${
            isDrawingTool ? 'pointer-events-none' : 'pointer-events-none'
          }`}
        >
          {textBlocks.map((block) => {
            const spec = resolveCanvasGroupColor(block.groupColorId);
            const isSelected = selectedId === block.id;
            const headingChars = Math.max(12, Math.min(38, (block.heading || 'Type heading…').length + 2));
            const bodyLines = (block.body || '').split('\n');
            const longestBodyLine = Math.max(
              14,
              Math.min(44, ...bodyLines.map((l) => l.length + 3)),
            );

            return (
              <div
                key={block.id}
                onContextMenu={(e) => openBlockContextMenu(e, block)}
                style={{
                  left: `${(block.x / LOGICAL_W) * 100}%`,
                  top: `${(block.y / LOGICAL_H) * 100}%`,
                  maxWidth: `${Math.max(24, ((LOGICAL_W - block.x - 24) / LOGICAL_W) * 100)}%`,
                }}
                className={`group absolute flex flex-col items-start ${
                  isDrawingTool ? 'pointer-events-none opacity-95' : 'pointer-events-auto'
                }`}
              >
                {/* Heading Pastel Pill */}
                <div
                  onClick={() => {
                    if (activeTool === 'eraser') {
                      removeItemById(block.id);
                      return;
                    }
                    setSelectedId(block.id);
                    onSelectGroupColor?.(block.groupColorId);
                  }}
                  style={{
                    backgroundColor: spec.pillBgHex,
                    boxShadow: isSelected ? `0 0 0 2px ${spec.dotHex}` : undefined,
                  }}
                  className="relative inline-flex items-center rounded-[10px] pl-1.5 pr-3 py-1 transition-shadow max-w-full"
                >
                  {/* Subtle hover drag handle */}
                  <button
                    type="button"
                    aria-label="Move text group"
                    title="Drag to move · Right-click to turn color into new canvas"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      setSelectedId(block.id);
                      blockDragRef.current = {
                        blockId: block.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: block.x,
                        origY: block.y,
                      };
                    }}
                    style={{ color: spec.inkHex }}
                    className="w-4 h-5 flex items-center justify-center opacity-0 group-hover:opacity-55 hover:!opacity-100 cursor-grab active:cursor-grabbing shrink-0 transition-opacity"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </button>

                  <input
                    type="text"
                    autoFocus={focusBlockId === block.id}
                    value={block.heading}
                    size={headingChars}
                    placeholder="Type heading…"
                    onFocus={() => {
                      setSelectedId(block.id);
                      onSelectGroupColor?.(block.groupColorId);
                      if (focusBlockId === block.id) setFocusBlockId(null);
                    }}
                    onChange={(e) => updateTextBlock(block.id, { heading: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (block.collapsed) {
                          updateTextBlock(block.id, { collapsed: false });
                        }
                        const bodyEl = e.currentTarget
                          .closest('.group')
                          ?.querySelector('textarea') as HTMLTextAreaElement | null;
                        bodyEl?.focus();
                      }
                    }}
                    style={{ color: spec.inkHex }}
                    className="bg-transparent font-sans text-[17px] sm:text-[19px] font-bold tracking-[-0.02em] leading-tight outline-none max-w-full placeholder:opacity-40"
                  />
                </div>

                {/* Curved Left-Edge Collapsible Drop Tab (matching Reference Image 1) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (activeTool === 'eraser') {
                      removeItemById(block.id);
                      return;
                    }
                    updateTextBlock(block.id, { collapsed: !block.collapsed });
                  }}
                  title={
                    block.collapsed
                      ? 'Expand dropdown contents'
                      : 'Collapse dropdown contents (Right-click to split color)'
                  }
                  aria-expanded={!block.collapsed}
                  className="mt-1 ml-0.5 cursor-pointer group/tab focus:outline-none transition-transform active:scale-95"
                >
                  <svg
                    width="22"
                    height={block.collapsed ? '16' : '24'}
                    viewBox={block.collapsed ? '0 0 22 16' : '0 0 22 24'}
                    fill="none"
                    className="block transition-all"
                  >
                    {block.collapsed ? (
                      <path
                        d="M 0 6 C 0 2.5 2.5 0 6 0 C 9.5 0 12 2.5 12 6 L 12 9 C 12 12.5 15 15 20 15.5 L 0 15.5 Z"
                        fill={spec.pillBgHex}
                      />
                    ) : (
                      <path
                        d="M 0 6 C 0 2.5 2.6 0 6 0 C 9.4 0 12 2.5 12 6 L 12 16.5 C 12 20.5 15.2 23.2 20.5 23.8 L 0 23.8 Z"
                        fill={spec.pillBgHex}
                      />
                    )}
                    {/* Tiny intuitive fold cue visible on hover */}
                    <circle
                      cx="6"
                      cy="6"
                      r="2.1"
                      fill={spec.inkHex}
                      className={
                        block.collapsed
                          ? 'opacity-70'
                          : 'opacity-0 group-hover/tab:opacity-65 transition-opacity'
                      }
                    />
                  </svg>
                </button>

                {/* Nested Collapsible Dropdown Contents Pill */}
                {!block.collapsed && (
                  <div
                    style={{ backgroundColor: spec.pillBgHex }}
                    className="mt-1 inline-flex rounded-[10px] px-3 py-1.5 max-w-full"
                  >
                    <textarea
                      value={block.body}
                      rows={Math.max(1, Math.min(6, bodyLines.length))}
                      cols={longestBodyLine}
                      placeholder="Write nested notes…"
                      onFocus={() => {
                        setSelectedId(block.id);
                        onSelectGroupColor?.(block.groupColorId);
                      }}
                      onChange={(e) => updateTextBlock(block.id, { body: e.target.value })}
                      style={{ color: spec.inkHex }}
                      className="bg-transparent font-sans italic text-[14.5px] sm:text-[15.5px] font-medium leading-[1.35] outline-none resize-none max-w-full placeholder:opacity-40"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right-Click Context Menu for Color-Group Extraction & Color Reassignment */}
        {blockContextMenu && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: `${blockContextMenu.xPct}%`,
              top: `${blockContextMenu.yPct}%`,
            }}
            className="absolute z-30 w-56 rounded-xl bg-[#f9f8f4] border border-black/14 shadow-[0_14px_36px_rgba(12,18,28,0.24)] p-1.5 text-[#14171f]"
          >
            {(() => {
              const spec = resolveCanvasGroupColor(blockContextMenu.groupColorId);
              const groupCount = canvasData.items.filter(
                (it) =>
                  (it.kind === 'textblock' && it.groupColorId === blockContextMenu.groupColorId) ||
                  (it.kind !== 'textblock' && it.groupColorId === blockContextMenu.groupColorId),
              ).length;
              return (
                <>
                  <div className="px-2 py-1 flex items-center justify-between border-b border-black/8 mb-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: spec.dotHex }}
                      />
                      <span className="text-[11px] font-semibold">
                        {spec.label} Group ({groupCount})
                      </span>
                    </div>
                  </div>

                  {onForkColorGroup && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onForkColorGroup(blockContextMenu.groupColorId, 'move');
                          setBlockContextMenu(null);
                        }}
                        className="w-full px-2 py-1.5 rounded-lg hover:bg-black/6 text-left text-[11.5px] font-medium flex items-center gap-2 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#007aff]" />
                        <span>Turn into New Canvas</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onForkColorGroup(blockContextMenu.groupColorId, 'copy');
                          setBlockContextMenu(null);
                        }}
                        className="w-full px-2 py-1.5 rounded-lg hover:bg-black/6 text-left text-[11.5px] font-medium flex items-center gap-2 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-black/60" />
                        <span>Duplicate as New Canvas</span>
                      </button>
                    </>
                  )}

                  {/* Quick re-color dots */}
                  <div className="px-2 py-1.5 mt-0.5 border-t border-black/8 flex items-center justify-between">
                    <span className="text-[10.5px] text-black/55">Color</span>
                    <div className="flex items-center gap-1.5">
                      {CANVAS_GROUP_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          title={`Move block to ${c.label}`}
                          onClick={() => {
                            updateTextBlock(blockContextMenu.blockId, { groupColorId: c.id });
                            onSelectGroupColor?.(c.id);
                            setBlockContextMenu(null);
                          }}
                          style={{ backgroundColor: c.dotHex }}
                          className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                            c.id === blockContextMenu.groupColorId
                              ? 'scale-115 ring-2 ring-black/45'
                              : 'hover:scale-110'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      removeItemById(blockContextMenu.blockId);
                      setBlockContextMenu(null);
                    }}
                    className="w-full mt-0.5 px-2 py-1.5 rounded-lg hover:bg-[#ff2d55]/10 text-[#db1d45] text-left text-[11.5px] font-medium flex items-center gap-2 cursor-pointer border-t border-black/8"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Block</span>
                  </button>
                </>
              );
            })()}
          </div>
        )}

        {/* Inline sticky note editor positioned directly over the note */}
        {activeEditingNote && (
          <textarea
            autoFocus
            value={activeEditingNote.text}
            placeholder="Write a note…"
            onChange={(e) => handleNoteTextChange(e.target.value)}
            onBlur={() => setEditingNoteId(null)}
            style={{
              left: `${(activeEditingNote.x / LOGICAL_W) * 100}%`,
              top: `${(activeEditingNote.y / LOGICAL_H) * 100}%`,
              width: `${(activeEditingNote.width / LOGICAL_W) * 100}%`,
              minHeight: `${(getNoteHeight(activeEditingNote) / LOGICAL_H) * 100}%`,
              backgroundColor: activeEditingNote.bgColor,
              color: activeEditingNote.inkColor,
            }}
            className="absolute z-20 p-3 text-sm font-medium leading-snug border-2 border-[#007aff] shadow-lg outline-none resize-none rounded-lg"
          />
        )}

        {canvasData.items.length === 0 && !editingNoteId && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="text-xs font-medium text-[#1b2029]/36 tracking-tight">
              Click anywhere to type · Right-click a color to split into a new canvas
            </p>
          </div>
        )}
      </div>
    );
  },
);
