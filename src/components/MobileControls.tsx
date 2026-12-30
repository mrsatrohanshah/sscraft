import React, { useRef, useState } from 'react';
import { Backpack, Camera, ArrowDownToLine, ArrowUp, Pickaxe, PlusSquare, Footprints, Eye } from 'lucide-react';
import { MobileHudConfig } from '../game/types';

interface Props {
  config: MobileHudConfig;
  sneaking: boolean;
  sprinting: boolean;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onJump: () => void;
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
  onJump,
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
  const joyTouchId = useRef<number | null>(null);
  const joyCenterRef = useRef({ x: 0, y: 0 });
  const lookTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const lastTapRef = useRef(0);

  const isLeftHanded = config.handedness === 'left';
  const baseJoySize = Math.round(112 * config.joystickSize);
  const maxRadius = baseJoySize * 0.4;
  const btnPx = Math.round(48 * config.buttonSize);
  const opacityStyle = { opacity: config.opacity };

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
    if (config.joystickMode === 'floating') setJoyOrigin({ x: t.clientX, y: t.clientY });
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
    const t = e.changedTouches[0];
    if (!t || lookTouchRef.current) return;
    lookTouchRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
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

  const btnCls =
    'flex items-center justify-center rounded-xl border border-white/25 bg-[#0e1419]/75 text-white active:scale-95 active:bg-emerald-500/70 select-none touch-none shadow-md';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Multi-touch camera drag region (upper 65% of viewport away from HUD buttons) */}
      <div
        className={`absolute top-14 bottom-24 pointer-events-auto touch-none ${isLeftHanded ? 'left-0 right-1/3' : 'left-1/3 right-0'}`}
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      />

      {/* Top quick utility bar */}
      <div
        className="absolute top-14 right-3 flex items-center gap-2 pointer-events-auto"
        style={opacityStyle}
      >
        <button type="button" onClick={onCyclePerspective} className={`${btnCls} w-10 h-10`} aria-label="Perspective">
          <Eye className="w-4 h-4" />
        </button>
        <button type="button" onClick={onDrop} className={`${btnCls} w-10 h-10`} aria-label="Drop item">
          <ArrowDownToLine className="w-4 h-4" />
        </button>
        <button type="button" onClick={onOpenInventory} className={`${btnCls} w-10 h-10`} aria-label="Inventory">
          <Backpack className="w-4 h-4" />
        </button>
      </div>

      {/* Virtual Joystick */}
      <div
        className={`absolute bottom-20 pointer-events-auto touch-none ${isLeftHanded ? 'right-6' : 'left-6'}`}
        style={{ width: baseJoySize, height: baseJoySize, ...opacityStyle }}
        onTouchStart={handleJoyStart}
        onTouchMove={handleJoyMove}
        onTouchEnd={handleJoyEnd}
        onTouchCancel={handleJoyEnd}
      >
        <div
          className="relative w-full h-full rounded-full border-2 border-white/30 bg-[#0b1014]/55 flex items-center justify-center"
          style={
            config.joystickMode === 'floating' && joyOrigin
              ? { position: 'fixed', left: joyOrigin.x - baseJoySize / 2, top: joyOrigin.y - baseJoySize / 2, width: baseJoySize, height: baseJoySize }
              : undefined
          }
        >
          <div
            className="w-11 h-11 rounded-full bg-white/80 border border-emerald-400 shadow-lg"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          />
        </div>
      </div>

      {/* Sprint / Sneak toggles next to joystick */}
      <div
        className={`absolute bottom-20 flex flex-col gap-2 pointer-events-auto ${isLeftHanded ? 'right-36' : 'left-36'}`}
        style={opacityStyle}
      >
        <button
          type="button"
          onClick={onToggleSprint}
          className={`${btnCls} w-10 h-10 ${sprinting ? 'bg-emerald-600/85 border-emerald-300' : ''}`}
          aria-label="Toggle sprint"
        >
          <Footprints className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onToggleSneak}
          className={`${btnCls} w-10 h-10 ${sneaking ? 'bg-amber-600/85 border-amber-300' : ''}`}
          aria-label="Toggle sneak"
        >
          <Camera className="w-4 h-4" />
        </button>
      </div>

      {/* Action buttons cluster (Break hold, Place/Use, Jump) */}
      <div
        className={`absolute bottom-20 grid grid-cols-2 gap-2.5 pointer-events-auto ${isLeftHanded ? 'left-5' : 'right-5'}`}
        style={opacityStyle}
      >
        <button
          type="button"
          onTouchStart={(e) => { e.preventDefault(); onBreakStart(); }}
          onTouchEnd={(e) => { e.preventDefault(); onBreakEnd(); }}
          onTouchCancel={onBreakEnd}
          onMouseDown={onBreakStart}
          onMouseUp={onBreakEnd}
          style={{ width: btnPx, height: btnPx }}
          className={`${btnCls} bg-rose-950/65 border-rose-300/40`}
          aria-label="Break / Attack"
        >
          <Pickaxe className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onPlace}
          style={{ width: btnPx, height: btnPx }}
          className={`${btnCls} bg-emerald-950/65 border-emerald-300/40`}
          aria-label="Place / Interact"
        >
          <PlusSquare className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onJump}
          style={{ width: btnPx * 2 + 10, height: btnPx }}
          className={`${btnCls} col-span-2 bg-sky-950/65 border-sky-300/40`}
          aria-label="Jump"
        >
          <ArrowUp className="w-5 h-5 mr-1" />
          <span className="text-xs font-semibold uppercase tracking-wider">Jump</span>
        </button>
      </div>
    </div>
  );
}
