import React, { useEffect, useRef, useState } from 'react';
import { Backpack, Eye, ArrowDownToLine, ArrowUp, Pickaxe, PlusSquare, Footprints, ChevronDown } from 'lucide-react';
import { MobileHudConfig } from '../game/types';

interface Props {
  config: MobileHudConfig;
  sneaking: boolean;
  sprinting: boolean;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onJumpStart: () => void;
  onJumpEnd: () => void;
  onBreakStart: () => void;
  onBreakEnd: () => void;
  onPlace: () => void;
  onToggleSneak: () => void;
  onToggleSprint: () => void;
  onDrop: () => void;
  onOpenInventory: () => void;
  onCyclePerspective: () => void;
}

export function MobileControls({
  config,
  sneaking,
  sprinting,
  onMove,
  onLook,
  onJumpStart,
  onJumpEnd,
  onBreakStart,
  onBreakEnd,
  onPlace,
  onToggleSneak,
  onToggleSprint,
  onDrop,
  onOpenInventory,
  onCyclePerspective,
}: Props) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [joyOrigin, setJoyOrigin] = useState<{ x: number; y: number } | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  const joyTouchId = useRef<number | null>(null);
  const joyCenterRef = useRef({ x: 0, y: 0 });
  const lookTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const lastTapRef = useRef(0);
  const lastActionTouchRef = useRef(0);

  // Track orientation & size changes in real time and release stuck touches
  useEffect(() => {
    const syncSize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    const resetTouches = () => {
      joyTouchId.current = null;
      lookTouchRef.current = null;
      setKnob({ x: 0, y: 0 });
      setJoyOrigin(null);
      onMove(0, 0);
      onBreakEnd();
      onJumpEnd();
    };
    const onOrient = () => {
      resetTouches();
      setTimeout(syncSize, 80);
      setTimeout(syncSize, 260);
    };
    const onVis = () => {
      if (document.hidden) resetTouches();
    };
    window.addEventListener('resize', syncSize);
    window.addEventListener('orientationchange', onOrient);
    window.visualViewport?.addEventListener('resize', syncSize);
    window.addEventListener('blur', resetTouches);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      resetTouches();
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('orientationchange', onOrient);
      window.visualViewport?.removeEventListener('resize', syncSize);
      window.removeEventListener('blur', resetTouches);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [onMove, onBreakEnd, onJumpEnd]);

  const isPortrait = viewport.h > viewport.w;
  const isCompact = viewport.w < 420 || viewport.h < 420;
  const isLeftHanded = config.handedness === 'left';

  // Clamp joystick & button sizes so portrait 320px-390px screens NEVER collide
  const rawJoy = (isCompact ? 92 : 112) * config.joystickSize;
  const baseJoySize = Math.round(Math.max(76, Math.min(isPortrait ? 116 : 138, rawJoy)));
  const knobSize = Math.round(baseJoySize * 0.4);
  const maxRadius = baseJoySize * 0.38;
  const rawBtn = (isCompact ? 42 : 48) * config.buttonSize;
  const btnPx = Math.round(Math.max(38, Math.min(isPortrait ? 52 : 58, rawBtn)));
  const utilPx = isCompact ? 34 : 38;
  const opacityStyle = { opacity: config.opacity };

  // Safe vertical offset clears the responsive hotbar + vitals bar cleanly in BOTH orientations
  const bottomOffset = isPortrait
    ? 'calc(max(0.5rem, var(--sab)) + 102px)'
    : 'calc(max(0.5rem, var(--sab)) + 74px)';
  const sideInsetLeft = 'max(0.75rem, var(--sal))';
  const sideInsetRight = 'max(0.75rem, var(--sar))';

  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    if (!t || joyTouchId.current !== null) return;
    joyTouchId.current = t.identifier;
    if (config.doubleTapSprint) {
      const now = performance.now();
      if (now - lastTapRef.current < 280) onToggleSprint();
      lastTapRef.current = now;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = config.joystickMode === 'floating' ? t.clientX : rect.left + rect.width / 2;
    const cy = config.joystickMode === 'floating' ? t.clientY : rect.top + rect.height / 2;
    joyCenterRef.current = { x: cx, y: cy };
    if (config.joystickMode === 'floating') {
      const half = baseJoySize / 2;
      setJoyOrigin({
        x: Math.max(half + 4, Math.min(viewport.w - half - 4, t.clientX)),
        y: Math.max(half + 56, Math.min(viewport.h - half - 84, t.clientY)),
      });
    }
  };

  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== joyTouchId.current) continue;
      const dx = (t.clientX - joyCenterRef.current.x) * config.joystickSensitivity;
      const dy = (t.clientY - joyCenterRef.current.y) * config.joystickSensitivity;
      const dist = Math.hypot(dx, dy);
      const scale = dist > maxRadius ? maxRadius / dist : 1;
      const nx = (dx * scale) / maxRadius;
      const ny = (dy * scale) / maxRadius;
      setKnob({ x: dx * scale, y: dy * scale });
      onMove(nx, ny);
    }
  };

  const handleJoyEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        joyTouchId.current = null;
        setKnob({ x: 0, y: 0 });
        setJoyOrigin(null);
        onMove(0, 0);
      }
    }
  };

  const handleLookStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchRef.current) return;
    // Ignore touches already captured by the joystick
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) continue;
      lookTouchRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
      break;
    }
  };

  const handleLookMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!lookTouchRef.current) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== lookTouchRef.current.id) continue;
      const dx = (t.clientX - lookTouchRef.current.x) * config.touchCameraSensitivity;
      const dy = (t.clientY - lookTouchRef.current.y) * config.touchCameraSensitivity;
      lookTouchRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
      onLook(dx, dy);
    }
  };

  const handleLookEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const active = lookTouchRef.current;
    if (!active) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === active.id) {
        lookTouchRef.current = null;
        break;
      }
    }
  };

  const preventCtx = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
  };

  const btnCls =
    'flex items-center justify-center rounded-xl border border-white/25 bg-[#0e1419]/75 text-white active:scale-95 active:bg-emerald-500/70 select-none touch-none shadow-md';

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden"
      onContextMenu={preventCtx}
    >
      {/* Full-playfield multi-touch camera look layer (sits behind buttons & joystick) */}
      <div
        className="absolute inset-0 pointer-events-auto touch-none"
        style={{
          top: 'calc(max(0.5rem, var(--sat)) + 44px)',
          bottom: 'calc(max(0.5rem, var(--sab)) + 68px)',
        }}
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      />

      {/* Quick utility buttons positioned cleanly below top-right HUD bar (never overlaps!) */}
      <div
        className="absolute flex items-center gap-1.5 pointer-events-auto"
        style={{
          top: 'calc(max(0.5rem, var(--sat)) + 46px)',
          right: sideInsetRight,
          ...opacityStyle,
        }}
      >
        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            e.preventDefault();
            lastActionTouchRef.current = performance.now();
            onCyclePerspective();
          }}
          onClick={() => {
            if (performance.now() - lastActionTouchRef.current > 400) onCyclePerspective();
          }}
          style={{ width: utilPx, height: utilPx }}
          className={btnCls}
          aria-label="Perspective"
        >
          <Eye className="w-4 h-4" />
        </button>
        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            e.preventDefault();
            lastActionTouchRef.current = performance.now();
            onDrop();
          }}
          onClick={() => {
            if (performance.now() - lastActionTouchRef.current > 400) onDrop();
          }}
          style={{ width: utilPx, height: utilPx }}
          className={btnCls}
          aria-label="Drop item"
        >
          <ArrowDownToLine className="w-4 h-4" />
        </button>
        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            e.preventDefault();
            lastActionTouchRef.current = performance.now();
            onOpenInventory();
          }}
          onClick={() => {
            if (performance.now() - lastActionTouchRef.current > 400) onOpenInventory();
          }}
          style={{ width: utilPx, height: utilPx }}
          className={btnCls}
          aria-label="Inventory"
        >
          <Backpack className="w-4 h-4" />
        </button>
      </div>

      {/* Left/Right Virtual Joystick + Stacked Sprint/Sneak directly above it (never collides horizontally!) */}
      <div
        className="absolute flex flex-col items-center gap-2 pointer-events-none"
        style={{
          bottom: bottomOffset,
          ...(isLeftHanded ? { right: sideInsetRight } : { left: sideInsetLeft }),
          ...opacityStyle,
        }}
      >
        {/* Sprint & Sneak horizontal pill pair neatly above joystick */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              e.preventDefault();
              lastActionTouchRef.current = performance.now();
              onToggleSprint();
            }}
            onClick={() => {
              if (performance.now() - lastActionTouchRef.current > 400) onToggleSprint();
            }}
            className={`${btnCls} w-9 h-9 ${sprinting ? 'bg-emerald-600/85 border-emerald-300' : ''}`}
            aria-label="Toggle sprint"
          >
            <Footprints className="w-4 h-4" />
          </button>
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              e.preventDefault();
              lastActionTouchRef.current = performance.now();
              onToggleSneak();
            }}
            onClick={() => {
              if (performance.now() - lastActionTouchRef.current > 400) onToggleSneak();
            }}
            className={`${btnCls} w-9 h-9 ${sneaking ? 'bg-amber-600/85 border-amber-300' : ''}`}
            aria-label="Toggle sneak"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>

        {/* Virtual Joystick */}
        <div
          className="pointer-events-auto touch-none"
          style={{ width: baseJoySize, height: baseJoySize }}
          onTouchStart={handleJoyStart}
          onTouchMove={handleJoyMove}
          onTouchEnd={handleJoyEnd}
          onTouchCancel={handleJoyEnd}
          onContextMenu={preventCtx}
        >
          <div
            className="relative w-full h-full rounded-full border-2 border-white/30 bg-[#0b1014]/55 flex items-center justify-center"
            style={
              config.joystickMode === 'floating' && joyOrigin
                ? {
                    position: 'fixed',
                    left: joyOrigin.x - baseJoySize / 2,
                    top: joyOrigin.y - baseJoySize / 2,
                    width: baseJoySize,
                    height: baseJoySize,
                  }
                : undefined
            }
          >
            <div
              className="rounded-full bg-white/80 border-2 border-emerald-400 shadow-lg"
              style={{
                width: knobSize,
                height: knobSize,
                transform: `translate(${knob.x}px, ${knob.y}px)`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Action buttons cluster (Break hold, Place/Use, Jump hold for fly/swim) */}
      <div
        className="absolute grid grid-cols-2 gap-2 pointer-events-auto"
        style={{
          bottom: bottomOffset,
          ...(isLeftHanded ? { left: sideInsetLeft } : { right: sideInsetRight }),
          ...opacityStyle,
        }}
      >
        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            e.preventDefault();
            lastActionTouchRef.current = performance.now();
            onBreakStart();
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onBreakEnd();
          }}
          onTouchCancel={onBreakEnd}
          onMouseDown={() => {
            if (performance.now() - lastActionTouchRef.current > 400) onBreakStart();
          }}
          onMouseUp={() => {
            if (performance.now() - lastActionTouchRef.current > 400) onBreakEnd();
          }}
          onContextMenu={preventCtx}
          style={{ width: btnPx, height: btnPx }}
          className={`${btnCls} bg-rose-950/65 border-rose-300/40`}
          aria-label="Break / Attack"
        >
          <Pickaxe className="w-5 h-5" />
        </button>
        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            e.preventDefault();
            lastActionTouchRef.current = performance.now();
            onPlace();
          }}
          onClick={() => {
            if (performance.now() - lastActionTouchRef.current > 400) onPlace();
          }}
          onContextMenu={preventCtx}
          style={{ width: btnPx, height: btnPx }}
          className={`${btnCls} bg-emerald-950/65 border-emerald-300/40`}
          aria-label="Place / Interact"
        >
          <PlusSquare className="w-5 h-5" />
        </button>
        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            e.preventDefault();
            lastActionTouchRef.current = performance.now();
            onJumpStart();
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onJumpEnd();
          }}
          onTouchCancel={onJumpEnd}
          onMouseDown={() => {
            if (performance.now() - lastActionTouchRef.current > 400) onJumpStart();
          }}
          onMouseUp={() => {
            if (performance.now() - lastActionTouchRef.current > 400) onJumpEnd();
          }}
          onContextMenu={preventCtx}
          style={{ width: btnPx * 2 + 8, height: Math.max(38, Math.round(btnPx * 0.9)) }}
          className={`${btnCls} col-span-2 bg-sky-950/65 border-sky-300/40`}
          aria-label="Jump / Ascend"
        >
          <ArrowUp className="w-5 h-5 mr-1" />
          <span className="text-[11px] font-semibold uppercase tracking-wider">Jump</span>
        </button>
      </div>
    </div>
  );
}
