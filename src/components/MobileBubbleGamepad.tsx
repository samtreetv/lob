// Mobile-Only Wordless Liquid-Glass Iridescent Bubble Gamepad for TALON LOBBY.
// Strictly touch & mobile viewports only — 0 words, 0 letters, pure sculptural glass geometry:
// Left thumb: Classic 4-way D-pad bubble (moves orb horizontally) + twin ▲/▼ altitude droplets.
// Right thumb: Spring-centered analog joystick bubble (smoothly orbits 360° camera).
// Zero CSS backdrop-filter (pure layered specular/prismatic gradients) so WebGL stays 60fps.

import React, { useEffect, useRef, useState } from 'react';
import type { SpatialInputState } from '../engine/virginiaSylvaArtifacts';

export interface MobileBubbleGamepadProps {
  spatialInputRef: React.MutableRefObject<SpatialInputState>;
  hidden: boolean;
}

function detectTouchMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const narrow = window.innerWidth <= 960;
  return coarse || (hasTouch && narrow);
}

export const MobileBubbleGamepad: React.FC<MobileBubbleGamepadProps> = ({
  spatialInputRef,
  hidden,
}) => {
  const [isTouchMobile, setIsTouchMobile] = useState<boolean>(() => detectTouchMobileViewport());
  const [dpadDir, setDpadDir] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const [altDir, setAltDir] = useState<number>(0);

  const dpadElRef = useRef<HTMLDivElement | null>(null);
  const dpadPointerIdRef = useRef<number | null>(null);

  const joyElRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    const sync = () => setIsTouchMobile(detectTouchMobileViewport());
    window.addEventListener('resize', sync);
    mq?.addEventListener?.('change', sync);
    return () => {
      window.removeEventListener('resize', sync);
      mq?.removeEventListener?.('change', sync);
    };
  }, []);

  // Ensure all movement stops cleanly whenever gamepad hides or unmounts
  useEffect(() => {
    if (hidden || !isTouchMobile) {
      spatialInputRef.current.moveX = 0;
      spatialInputRef.current.moveY = 0;
      spatialInputRef.current.moveZ = 0;
      spatialInputRef.current.lookX = 0;
      spatialInputRef.current.lookY = 0;
      setDpadDir({ x: 0, z: 0 });
      setAltDir(0);
    }
  }, [hidden, isTouchMobile, spatialInputRef]);

  if (!isTouchMobile || hidden) return null;

  // ── Left Classic 4-Way D-Pad Bubble (Direct Multi-Touch + Thumb Slide) ──
  const updateDpadFromPointer = (clientX: number, clientY: number) => {
    const el = dpadElRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = (clientX - cx) / (rect.width * 0.5);
    const dy = (clientY - cy) / (rect.height * 0.5);
    const dist = Math.hypot(dx, dy);

    if (dist < 0.16) {
      spatialInputRef.current.moveX = 0;
      spatialInputRef.current.moveZ = 0;
      setDpadDir({ x: 0, z: 0 });
      return;
    }

    // Classic tactile 8-way/4-way snapped D-pad feel
    const sx = Math.abs(dx) > 0.28 ? Math.sign(dx) : 0;
    const sz = Math.abs(dy) > 0.28 ? -Math.sign(dy) : 0; // Up = +Z forward
    spatialInputRef.current.moveX = sx;
    spatialInputRef.current.moveZ = sz;
    setDpadDir({ x: sx, z: sz });
  };

  const onDpadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    dpadPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateDpadFromPointer(e.clientX, e.clientY);
  };

  const onDpadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateDpadFromPointer(e.clientX, e.clientY);
  };

  const onDpadUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    dpadPointerIdRef.current = null;
    spatialInputRef.current.moveX = 0;
    spatialInputRef.current.moveZ = 0;
    setDpadDir({ x: 0, z: 0 });
  };

  // ── Altitude Droplets (Up / Down Orb Flight) ──
  const bindAltitude = (dir: 1 | -1) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      spatialInputRef.current.moveY = dir;
      setAltDir(dir);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      spatialInputRef.current.moveY = 0;
      setAltDir(0);
    },
    onPointerCancel: () => {
      spatialInputRef.current.moveY = 0;
      setAltDir(0);
    },
  });

  // ── Right Analog Joystick Bubble (360° Camera Orbit, Zero React Re-Renders on Move) ──
  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const el = joyElRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxR = rect.width * 0.34;
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    const nx = dx / maxR;
    const ny = dy / maxR;
    spatialInputRef.current.lookX = Math.abs(nx) > 0.08 ? nx : 0;
    spatialInputRef.current.lookY = Math.abs(ny) > 0.08 ? ny : 0;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }
  };

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    joyPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerIdRef.current = null;
    spatialInputRef.current.lookX = 0;
    spatialInputRef.current.lookY = 0;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
  };

  return (
    <>
      {/* ── LEFT THUMB ZONE: CLASSIC 4-WAY D-PAD LIQUID-GLASS BUBBLE + TWIN ALTITUDE DROPLETS (0 WORDS) ── */}
      <div className="pointer-events-none fixed bottom-16 left-3.5 z-30 flex items-end gap-2 touch-none select-none">
        <div
          ref={dpadElRef}
          role="application"
          aria-label="Orb flight directional pad"
          onPointerDown={onDpadDown}
          onPointerMove={onDpadMove}
          onPointerUp={onDpadUp}
          onPointerCancel={onDpadUp}
          className="pointer-events-auto relative w-[114px] h-[114px] rounded-full liquid-bubble-shell flex items-center justify-center touch-none cursor-pointer"
        >
          {/* Classic sculpted cross D-pad inside the liquid-glass bubble */}
          <svg
            viewBox="0 0 100 100"
            className="w-[74px] h-[74px] pointer-events-none"
            aria-hidden="true"
          >
            {/* Cross body */}
            <path
              d="M38 12 H62 V38 H88 V62 H62 V88 H38 V62 H12 V38 H38 Z"
              fill="rgba(255,255,255,0.22)"
              stroke="rgba(255,255,255,0.68)"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Up chevron */}
            <path
              d="M44 27 L50 20 L56 27"
              fill="none"
              stroke={dpadDir.z > 0 ? '#f5c542' : 'rgba(255,255,255,0.92)'}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Down chevron */}
            <path
              d="M44 73 L50 80 L56 73"
              fill="none"
              stroke={dpadDir.z < 0 ? '#f5c542' : 'rgba(255,255,255,0.92)'}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Left chevron */}
            <path
              d="M27 44 L20 50 L27 56"
              fill="none"
              stroke={dpadDir.x < 0 ? '#f5c542' : 'rgba(255,255,255,0.92)'}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Right chevron */}
            <path
              d="M73 44 L80 50 L73 56"
              fill="none"
              stroke={dpadDir.x > 0 ? '#f5c542' : 'rgba(255,255,255,0.92)'}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Center dimple */}
            <circle cx="50" cy="50" r="5.5" fill="rgba(255,255,255,0.45)" />
          </svg>
        </div>

        {/* Twin satellite liquid-glass droplets for vertical orb altitude (▲ / ▼ — 0 words) */}
        <div className="pointer-events-auto flex flex-col gap-2 pb-1">
          <button
            type="button"
            aria-label="Ascend orb"
            {...bindAltitude(1)}
            className={`w-10 h-10 rounded-full liquid-bubble-shell flex items-center justify-center touch-none transition-transform active:scale-90 ${
              altDir === 1 ? 'ring-2 ring-[#f5c542]' : ''
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 pointer-events-none" aria-hidden="true">
              <path
                d="M7 14.5 L12 9 L17 14.5"
                fill="none"
                stroke={altDir === 1 ? '#f5c542' : 'rgba(255,255,255,0.95)'}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Descend orb"
            {...bindAltitude(-1)}
            className={`w-10 h-10 rounded-full liquid-bubble-shell flex items-center justify-center touch-none transition-transform active:scale-90 ${
              altDir === -1 ? 'ring-2 ring-[#f5c542]' : ''
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 pointer-events-none" aria-hidden="true">
              <path
                d="M7 9.5 L12 15 L17 9.5"
                fill="none"
                stroke={altDir === -1 ? '#f5c542' : 'rgba(255,255,255,0.95)'}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* ── RIGHT THUMB ZONE: LIQUID-GLASS IRIDESCENT ANALOG JOYSTICK BUBBLE (0 WORDS) ── */}
      <div className="pointer-events-none fixed bottom-16 right-3.5 z-30 touch-none select-none">
        <div
          ref={joyElRef}
          role="application"
          aria-label="Camera orbit analog joystick"
          onPointerDown={onJoyDown}
          onPointerMove={onJoyMove}
          onPointerUp={onJoyUp}
          onPointerCancel={onJoyUp}
          className="pointer-events-auto relative w-[114px] h-[114px] rounded-full liquid-bubble-shell flex items-center justify-center touch-none cursor-pointer"
        >
          {/* Subtle inner orbit guide ring */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-full border border-white/25"
          />
          {/* Spring-centered iridescent glass pearl thumbstick */}
          <div
            ref={joyKnobRef}
            aria-hidden="true"
            className="pointer-events-none w-12 h-12 rounded-full liquid-bubble-knob transition-transform duration-75 ease-out will-change-transform"
          />
        </div>
      </div>
    </>
  );
};
