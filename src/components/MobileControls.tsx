import React, { useEffect, useRef, useState } from 'react';
import { Gauge, Zap } from 'lucide-react';
import { GameStatsSnapshot } from '../types/game';

interface MobileControlsProps {
  stats: GameStatsSnapshot;
  hudScale: number;
  onTouchMove: (x: number, y: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchBoost: (active: boolean) => void;
  onTriggerOverdrive: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  stats,
  hudScale,
  onTouchMove,
  onTouchLook,
  onTouchBoost,
  onTriggerOverdrive,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [boostHeld, setBoostHeld] = useState(false);

  const stickTouchId = useRef<number | null>(null);
  const stickCenter = useRef({ x: 0, y: 0 });
  const lookTouchId = useRef<number | null>(null);
  const lastLookPos = useRef({ x: 0, y: 0 });
  const boostTouchId = useRef<number | null>(null);

  // Keep latest callbacks in refs so unmount cleanup never fires on 150ms stats re-renders
  const moveCbRef = useRef(onTouchMove);
  const boostCbRef = useRef(onTouchBoost);
  moveCbRef.current = onTouchMove;
  boostCbRef.current = onTouchBoost;

  useEffect(() => {
    const resetTouches = () => {
      stickTouchId.current = null;
      lookTouchId.current = null;
      boostTouchId.current = null;
      setStickActive(false);
      setBoostHeld(false);
      setKnobOffset({ x: 0, y: 0 });
      moveCbRef.current(0, 0);
      boostCbRef.current(false);
    };
    const onVis = () => {
      if (document.hidden) resetTouches();
    };
    window.addEventListener('blur', resetTouches);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', resetTouches);
      document.removeEventListener('visibilitychange', onVis);
      resetTouches();
    };
  }, []);

  const baseSize = Math.round(104 * hudScale);
  const knobSize = Math.round(42 * hudScale);
  const maxRadius = Math.round(36 * hudScale);
  const boostSize = Math.max(56, Math.round(68 * hudScale));
  const subBtnSize = Math.max(44, Math.round(44 * hudScale));
  const hasOverdrive = (stats.skills.skim_overdrive || 0) >= 1;
  const overdriveDisabled = stats.overdriveCooldown > 0 || stats.overdriveActive > 0;

  const updateStick = (cx: number, cy: number) => {
    const dx = cx - stickCenter.current.x;
    const dy = cy - stickCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxRadius, dist);
    const angle = Math.atan2(dy, dx);
    const nx = dist > 0 ? Math.cos(angle) * clamped : 0;
    const ny = dist > 0 ? Math.sin(angle) * clamped : 0;
    setKnobOffset({ x: nx, y: ny });
    moveCbRef.current(nx / maxRadius, -ny / maxRadius);
  };

  return (
    <>
      {/* Fullscreen Touch Camera Orbit */}
      <div
        className="fixed inset-0 z-10 touch-none"
        onTouchStart={(e) => {
          if (lookTouchId.current !== null) return;
          const t = e.changedTouches[0];
          if (!t) return;
          lookTouchId.current = t.identifier;
          lastLookPos.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchMove={(e) => {
          if (lookTouchId.current === null) return;
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === lookTouchId.current) {
              const dx = t.clientX - lastLookPos.current.x;
              const dy = t.clientY - lastLookPos.current.y;
              lastLookPos.current = { x: t.clientX, y: t.clientY };
              onTouchLook(dx, dy);
              break;
            }
          }
        }}
        onTouchEnd={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === lookTouchId.current) {
              lookTouchId.current = null;
              break;
            }
          }
        }}
        onTouchCancel={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === lookTouchId.current) {
              lookTouchId.current = null;
              break;
            }
          }
        }}
      />

      {/* Left Virtual Helm Stick */}
      <div
        role="application"
        aria-label="Movement Helm Joystick"
        className={`fixed z-30 flex touch-none items-center justify-center rounded-full border-2 border-cyan-400/45 bg-slate-950/35 backdrop-blur-[2px] transition-opacity ${
          stickActive ? 'opacity-95' : 'opacity-65'
        }`}
        style={{
          width: `${baseSize}px`,
          height: `${baseSize}px`,
          bottom: 'max(1.25rem, env(safe-area-inset-bottom))',
          left: 'max(1rem, env(safe-area-inset-left))',
        }}
        onTouchStart={(e) => {
          e.stopPropagation();
          if (stickTouchId.current !== null) return;
          const t = e.changedTouches[0];
          if (!t) return;
          const rect = e.currentTarget.getBoundingClientRect();
          stickTouchId.current = t.identifier;
          stickCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          setStickActive(true);
          updateStick(t.clientX, t.clientY);
        }}
        onTouchMove={(e) => {
          e.stopPropagation();
          if (stickTouchId.current === null) return;
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === stickTouchId.current) {
              updateStick(t.clientX, t.clientY);
              break;
            }
          }
        }}
        onTouchEnd={(e) => {
          e.stopPropagation();
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === stickTouchId.current) {
              stickTouchId.current = null;
              setStickActive(false);
              setKnobOffset({ x: 0, y: 0 });
              moveCbRef.current(0, 0);
              break;
            }
          }
        }}
        onTouchCancel={(e) => {
          e.stopPropagation();
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === stickTouchId.current) {
              stickTouchId.current = null;
              setStickActive(false);
              setKnobOffset({ x: 0, y: 0 });
              moveCbRef.current(0, 0);
              break;
            }
          }
        }}
      >
        <div
          className="rounded-full border border-cyan-200/80 bg-cyan-400/80 shadow-lg"
          style={{
            width: `${knobSize}px`,
            height: `${knobSize}px`,
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {/* Right Boost & Overdrive Controls */}
      <div
        className="fixed z-30 flex touch-none flex-col items-end gap-2.5"
        style={{
          right: 'max(1rem, env(safe-area-inset-right))',
          bottom: 'max(1.25rem, env(safe-area-inset-bottom))',
        }}
      >
        {hasOverdrive && (
          <button
            type="button"
            onTouchStart={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!overdriveDisabled) onTriggerOverdrive();
            }}
            disabled={overdriveDisabled}
            style={{ width: `${subBtnSize}px`, height: `${subBtnSize}px` }}
            className={`flex flex-col items-center justify-center rounded-full border text-[10px] font-bold shadow-lg backdrop-blur-sm transition active:scale-95 ${
              stats.overdriveActive > 0
                ? 'border-amber-300 bg-amber-500/35 text-amber-200'
                : stats.overdriveCooldown > 0
                  ? 'border-slate-700 bg-slate-900/75 text-slate-400 opacity-65'
                  : 'border-amber-400/60 bg-amber-950/70 text-amber-300 opacity-90'
            }`}
            aria-label="Trigger Turbine Overdrive"
          >
            {stats.overdriveActive > 0 ? (
              <span>{Math.ceil(stats.overdriveActive)}s</span>
            ) : stats.overdriveCooldown > 0 ? (
              <span>{Math.ceil(stats.overdriveCooldown)}s</span>
            ) : (
              <Zap className="h-4 w-4" />
            )}
          </button>
        )}

        <button
          type="button"
          aria-label="Hold to boost vessel speed"
          onTouchStart={(e) => {
            e.stopPropagation();
            if (boostTouchId.current !== null) return;
            const t = e.changedTouches[0];
            if (!t) return;
            boostTouchId.current = t.identifier;
            setBoostHeld(true);
            boostCbRef.current(true);
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            for (let i = 0; i < e.changedTouches.length; i++) {
              if (e.changedTouches[i].identifier === boostTouchId.current) {
                boostTouchId.current = null;
                setBoostHeld(false);
                boostCbRef.current(false);
                break;
              }
            }
          }}
          onTouchCancel={(e) => {
            e.stopPropagation();
            for (let i = 0; i < e.changedTouches.length; i++) {
              if (e.changedTouches[i].identifier === boostTouchId.current) {
                boostTouchId.current = null;
                setBoostHeld(false);
                boostCbRef.current(false);
                break;
              }
            }
          }}
          style={{ width: `${boostSize}px`, height: `${boostSize}px` }}
          className={`flex flex-col items-center justify-center rounded-full border-2 font-black shadow-2xl backdrop-blur-sm transition active:scale-95 ${
            boostHeld
              ? 'border-cyan-100 bg-cyan-400 text-slate-950 opacity-100'
              : 'border-cyan-300/75 bg-cyan-500/70 text-slate-950 opacity-85'
          }`}
        >
          <Gauge className="h-5 w-5" />
          <span className="mt-0.5 text-[9px] uppercase tracking-wider">Boost</span>
        </button>
      </div>
    </>
  );
};
