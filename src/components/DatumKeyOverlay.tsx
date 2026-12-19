// Containerless architectural Datum-Line UI Key overlay toggled via the "I" key.
// Uses pure color-coded SVG leader lines, precision arrowheads, and oversized crisp typography
// floating directly over the live 3D TALON space with zero cards, boxes, or modal frames.

import React from 'react';

interface DatumKeyOverlayProps {
  visible: boolean;
  hasOpenCanvas: boolean;
  ambientTitle: string | null;
  instrumentPresetName?: string;
  onDismiss: () => void;
}

interface DatumCallout {
  id: string;
  color: string;
  /** Target point in SVG 1440x900 space where the arrow points */
  tx: number;
  ty: number;
  /** Elbow point for clean orthogonal/45° architectural datum routing */
  mx: number;
  my: number;
  /** Label anchor start point in SVG 1440x900 space */
  lx: number;
  ly: number;
  align: 'left' | 'right' | 'center';
  tag: string;
  headline: string;
  detail: string;
}

export const DatumKeyOverlay: React.FC<DatumKeyOverlayProps> = ({
  visible,
  hasOpenCanvas,
  ambientTitle,
  instrumentPresetName,
  onDismiss,
}) => {
  if (!visible) return null;

  const callouts: DatumCallout[] = [
    {
      id: 'export',
      color: '#ffd166',
      tx: 118,
      ty: 28,
      mx: 118,
      my: 116,
      lx: 58,
      ly: 122,
      align: 'left',
      tag: '01 · PORTABLE ROOM',
      headline: 'EXPORT HTML',
      detail: 'SAVE ENTIRE 3D ROOM + DECK AS ONE FILE',
    },
    {
      id: 'skydock',
      color: '#5be8ff',
      tx: 640,
      ty: 30,
      mx: 640,
      my: 108,
      lx: 640,
      ly: 116,
      align: 'center',
      tag: '02 · SINGLE-LINE SKY MENU',
      headline: 'CALL · CARDS · 9 WORLDS · DECK · SPACE',
      detail: 'INLINE DRILL-DOWN · CLICK ANY WORD · ‹ BACK TO RETURN',
    },
    {
      id: 'callicons',
      color: '#4ade80',
      tx: 1210,
      ty: 28,
      mx: 1210,
      my: 116,
      lx: 1380,
      ly: 122,
      align: 'right',
      tag: '03 · LIVE MEDIA & SCREEN',
      headline: 'MIC · CAM · SCREEN · PIP · FULL [F]',
      detail: 'HOVER ANY PIP WINDOW TO RESIZE OR CHANGE SHAPE',
    },
    ...(hasOpenCanvas
      ? [
          {
            id: 'left-wing',
            color: '#c5a3ff',
            tx: 340,
            ty: 430,
            mx: 210,
            my: 430,
            lx: 54,
            ly: 430,
            align: 'left' as const,
            tag: '04 · COLOR GROUPS',
            headline: '5 COLOR DOTS',
            detail: 'CLICK TO GROUP · RIGHT-CLICK TO FORK INTO NEW CANVAS',
          },
          {
            id: 'right-wing',
            color: '#fb7185',
            tx: 1100,
            ty: 430,
            mx: 1230,
            my: 430,
            lx: 1386,
            ly: 430,
            align: 'right' as const,
            tag: '05 · CANVAS TOOLS',
            headline: 'TYPE · INK · SHAPE · DOCK',
            detail: 'CLICK CANVAS TO TYPE · CLICK CURVED TAB TO FOLD',
          },
        ]
      : [
          {
            id: 'horizon',
            color: '#fb7185',
            tx: 1080,
            ty: 268,
            mx: 1175,
            my: 268,
            lx: 1384,
            ly: 268,
            align: 'right' as const,
            tag: '04 · FIXED HORIZON (6 SLOTS)',
            headline: 'SHIFT + CLICK TO DOCK',
            detail: 'CLICK DOCKED MURAL ONCE TO EDIT & BLOOM · FULL ASKS SWITCH',
          },
          {
            id: 'cards',
            color: '#c5a3ff',
            tx: 575,
            ty: 458,
            mx: 370,
            my: 458,
            lx: 56,
            ly: 458,
            align: 'left' as const,
            tag: '05 · 360° DECK CARDS',
            headline: 'CLICK CARD TO EXPAND',
            detail: 'CANVASES · WIKI · VIDEO · RIGHT-CLICK COLOR TO FORK',
          },
        ]),
    {
      id: 'orb-flight',
      color: '#60a5fa',
      tx: 720,
      ty: 675,
      mx: 435,
      my: 748,
      lx: 56,
      ly: 748,
      align: 'left',
      tag: '06 · ORB FLIGHT & FAR HORIZON',
      headline: 'ARROWS FLY · SPACE UP · SPACE+↓ DOWN',
      detail: 'DRAG SKY TO ORBIT · FLY PAST HORIZON FOR FAR PIANO RING',
    },
    {
      id: 'ambient-key',
      color: '#fdba74',
      tx: 1080,
      ty: 760,
      mx: 1175,
      my: 748,
      lx: 1384,
      ly: 748,
      align: 'right',
      tag: '07 · MUSIC · PRESETS · KEY',
      headline: ambientTitle
        ? `♪ ${ambientTitle.toUpperCase()}`
        : 'SHIFT+M MUSIC · SHIFT+P PRESETS',
      detail: `${(instrumentPresetName || '07 GLASS MARIMBA').toUpperCase()} · VOLUME UNDER AUDIO · [I] CLOSES`,
    },
  ];

  return (
    <div
      role="region"
      aria-label="TALON Spatial UI Datum Key"
      onPointerDown={onDismiss}
      className="fixed inset-0 z-40 select-none cursor-pointer overflow-hidden"
      style={{
        background:
          'radial-gradient(circle at 50% 50%, rgba(7,12,24,0.38) 0%, rgba(5,10,20,0.62) 100%)',
      }}
    >
      {/* Full-viewport color-coded architectural datum lines, ticks, target reticles, and arrowheads */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          {callouts.map((c) => (
            <marker
              key={`mk-${c.id}`}
              id={`datum-arrow-${c.id}`}
              viewBox="0 0 12 12"
              refX="10"
              refY="6"
              markerWidth="9"
              markerHeight="9"
              orient="auto-start-reverse"
            >
              <path d="M 1 1.5 L 11 6 L 1 10.5 L 3.4 6 Z" fill={c.color} />
            </marker>
          ))}
        </defs>

        {/* Subtle architectural horizon datum hairline across the middle */}
        <line
          x1="0"
          y1="305"
          x2="1440"
          y2="305"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
          strokeDasharray="6 10"
        />
        <line
          x1="720"
          y1="56"
          x2="720"
          y2="860"
          stroke="rgba(255,255,255,0.09)"
          strokeWidth="1"
          strokeDasharray="4 12"
        />

        {callouts.map((c) => {
          const lineStartX =
            c.align === 'left' ? c.lx + 275 : c.align === 'right' ? c.lx - 275 : c.mx;
          const lineStartY = c.align === 'center' ? c.my - 2 : c.my;
          return (
            <g key={c.id}>
              {/* Outer halo stroke for crisp contrast over bright open-sky worlds */}
              <polyline
                points={`${lineStartX},${lineStartY} ${c.mx},${c.my} ${c.tx},${c.ty}`}
                fill="none"
                stroke="rgba(5,10,22,0.58)"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Main color-coded datum leader line + arrowhead */}
              <polyline
                points={`${lineStartX},${lineStartY} ${c.mx},${c.my} ${c.tx},${c.ty}`}
                fill="none"
                stroke={c.color}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                markerEnd={`url(#datum-arrow-${c.id})`}
              />
              {/* Precision elbow tick */}
              <circle cx={c.mx} cy={c.my} r="4.5" fill={c.color} />
              {/* Target datum reticle ring */}
              <circle
                cx={c.tx}
                cy={c.ty}
                r="11"
                fill="none"
                stroke={c.color}
                strokeWidth="1.6"
                strokeDasharray="3 3"
              />
            </g>
          );
        })}
      </svg>

      {/* Giant crisp color-coded architectural typography — zero containers or boxes */}
      {callouts.map((c) => {
        const leftPct = (c.lx / 1440) * 100;
        const topPct = (c.ly / 900) * 100;
        const translate =
          c.align === 'right'
            ? 'translate(-100%, -50%)'
            : c.align === 'center'
              ? 'translate(-50%, 0%)'
              : 'translate(0%, -50%)';
        const textAlignClass =
          c.align === 'right'
            ? 'text-right items-end'
            : c.align === 'center'
              ? 'text-center items-center'
              : 'text-left items-start';

        return (
          <div
            key={`lbl-${c.id}`}
            className={`absolute pointer-events-none flex flex-col max-w-[36vw] sm:max-w-[30vw] ${textAlignClass}`}
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: translate,
            }}
          >
            <span
              className="font-mono text-[11px] sm:text-xs font-bold tracking-[0.22em] uppercase"
              style={{
                color: c.color,
                textShadow: '0 2px 10px rgba(0,0,0,0.92), 0 0 18px rgba(0,0,0,0.75)',
              }}
            >
              {c.tag}
            </span>
            <span
              className="font-sans text-lg sm:text-2xl md:text-[26px] font-black tracking-tight leading-[1.05] text-white mt-0.5"
              style={{
                textShadow: `0 3px 16px rgba(0,0,0,0.95), 0 0 24px ${c.color}66`,
              }}
            >
              {c.headline}
            </span>
            <span
              className="font-mono text-[10px] sm:text-[11px] font-semibold tracking-[0.08em] text-white/90 mt-1 leading-snug"
              style={{
                textShadow: '0 2px 10px rgba(0,0,0,0.95)',
              }}
            >
              {c.detail}
            </span>
          </div>
        );
      })}
    </div>
  );
};
