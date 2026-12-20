import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Hand,
  Megaphone,
  MessageSquare,
  Shield,
  Swords,
} from 'lucide-react';
import type { WeaponId } from '../game/gameTypes';

interface MobileControlsProps {
  visible: boolean;
  fistsEquipped: boolean;
  blocking: boolean;
  crouching: boolean;
  activeWeapon: WeaponId;
  hasInteract: boolean;
  interactLabel: string;
  canAyda: boolean;
  gangFollowActive: boolean;
  onMove: (forward: number, right: number, sprint: boolean) => void;
  onJump: () => void;
  onToggleCrouch: () => void;
  onInteract: () => void;
  onToggleFists: () => void;
  onAttack: (kind: 'jab' | 'heavy' | 'kick' | 'stomp') => void;
  onBlockChange: (active: boolean) => void;
  onAyda: () => void;
}

const MAX_STICK_RADIUS = 44;

export function MobileControls({
  visible,
  fistsEquipped,
  blocking,
  crouching,
  activeWeapon,
  hasInteract,
  interactLabel,
  canAyda,
  gangFollowActive,
  onMove,
  onJump,
  onToggleCrouch,
  onInteract,
  onToggleFists,
  onAttack,
  onBlockChange,
  onAyda,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const vectorRef = useRef({ forward: 0, right: 0 });
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState(false);

  useEffect(() => {
    if (!visible) {
      pointerIdRef.current = null;
      vectorRef.current = { forward: 0, right: 0 };
      setKnobOffset({ x: 0, y: 0 });
      onMove(0, 0, false);
      onBlockChange(false);
    }
  }, [visible, onMove, onBlockChange]);

  useEffect(() => {
    return () => {
      onMove(0, 0, false);
      onBlockChange(false);
    };
  }, [onMove, onBlockChange]);

  const updateStickFromClient = (clientX: number, clientY: number, sprintNow: boolean) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_STICK_RADIUS) {
      dx = (dx / dist) * MAX_STICK_RADIUS;
      dy = (dy / dist) * MAX_STICK_RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });
    const right = dx / MAX_STICK_RADIUS;
    const forward = -dy / MAX_STICK_RADIUS;
    vectorRef.current = { forward, right };
    onMove(forward, right, sprintNow);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    vectorRef.current = { forward: 0, right: 0 };
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0, sprintLocked);
  };

  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-15 select-none">
      {/* LEFT THUMB: Sprint toggle + Analog Movement Joystick */}
      <div className="pointer-events-auto fixed bottom-4 left-3 sm:left-5 flex flex-col items-start gap-2 touch-none">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              const next = !sprintLocked;
              setSprintLocked(next);
              onMove(vectorRef.current.forward, vectorRef.current.right, next);
            }}
            className={`px-3 py-1.5 text-[11px] font-mono-tab font-semibold border transition-colors touch-none ${
              sprintLocked
                ? 'border-amber-400/80 bg-amber-500/25 text-amber-100'
                : 'border-white/20 bg-[#0c1118]/75 text-[#cbd5e1]'
            }`}
            style={{ borderRadius: '6px' }}
          >
            {sprintLocked ? 'БЕГ: ВКЛ' : 'БЕГ'}
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onToggleCrouch();
            }}
            className={`px-2.5 py-1.5 text-[11px] font-mono-tab border transition-colors touch-none ${
              crouching
                ? 'border-sky-400/80 bg-sky-500/25 text-sky-100'
                : 'border-white/20 bg-[#0c1118]/75 text-[#cbd5e1]'
            }`}
            style={{ borderRadius: '6px' }}
          >
            {crouching ? 'ПРИСЕД: ВКЛ' : 'ПРИСЕД'}
          </button>
        </div>

        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (pointerIdRef.current !== null) return;
            pointerIdRef.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateStickFromClient(e.clientX, e.clientY, sprintLocked);
          }}
          onPointerMove={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            e.stopPropagation();
            updateStickFromClient(e.clientX, e.clientY, sprintLocked);
          }}
          onPointerUp={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            e.stopPropagation();
            resetStick();
          }}
          onPointerCancel={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            e.stopPropagation();
            resetStick();
          }}
          className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full border-2 border-white/25 bg-[#0c1118]/60 flex items-center justify-center touch-none"
        >
          <div className="w-16 h-16 rounded-full border border-white/10 pointer-events-none" />
          <div
            className="absolute w-12 h-12 rounded-full border border-[#e0aa64]/80 bg-[#e0aa64]/30 shadow-lg pointer-events-none"
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
          />
        </div>
      </div>

      {/* RIGHT THUMB: Context Interact + Combat / Gang Cry + Jump */}
      <div className="pointer-events-auto fixed bottom-4 right-3 sm:right-5 flex flex-col items-end gap-2 touch-none">
        {/* Highlighted Interact Button when near NPC / shop / plaque */}
        {hasInteract && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onInteract();
            }}
            className="px-3.5 py-2 flex items-center gap-1.5 text-xs font-semibold border border-[#e0aa64] bg-[#2a1f10]/90 text-[#fff1d6] shadow-lg active:scale-95 transition-transform touch-none max-w-[190px]"
            style={{ borderRadius: '6px' }}
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#f0be7a] shrink-0" />
            <span className="truncate">{interactLabel}</span>
          </button>
        )}

        {/* Gang Shout «АЙДА!!!» for Старик / Старший */}
        {canAyda && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAyda();
            }}
            className={`px-3 py-1.5 flex items-center gap-1.5 text-xs font-bold border shadow-md active:scale-95 transition-transform touch-none ${
              gangFollowActive
                ? 'border-amber-400 bg-red-900/85 text-amber-100'
                : 'border-amber-500/60 bg-[#2b1814]/85 text-amber-200'
            }`}
            style={{ borderRadius: '6px' }}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>АЙДА!</span>
          </button>
        )}

        {fistsEquipped ? (
          <div className="grid grid-cols-3 gap-1.5 items-center">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onAttack('heavy');
              }}
              className="px-2.5 py-2.5 text-[11px] font-mono-tab font-semibold border border-orange-400/65 bg-orange-950/75 text-orange-100 active:scale-95 touch-none"
              style={{ borderRadius: '6px' }}
            >
              СИЛЬН
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onAttack('jab');
              }}
              className="px-3 py-3 text-xs font-mono-tab font-bold border-2 border-[#ef4444] bg-[#7f1d1d]/85 text-white active:scale-95 touch-none"
              style={{ borderRadius: '8px' }}
            >
              {activeWeapon === 'snowball' ? 'БРОСОК' : 'УДАР'}
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onBlockChange(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onBlockChange(false);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                onBlockChange(false);
              }}
              className={`px-2.5 py-2.5 flex items-center justify-center gap-1 text-[11px] font-mono-tab font-semibold border touch-none ${
                blocking
                  ? 'border-sky-300 bg-sky-700/80 text-white'
                  : 'border-white/25 bg-[#0c1118]/80 text-[#cbd5e1]'
              }`}
              style={{ borderRadius: '6px' }}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>БЛОК</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onAttack('kick');
              }}
              className="px-2.5 py-2 text-[11px] font-mono-tab border border-white/20 bg-[#0c1118]/80 text-[#e2e8f0] active:scale-95 touch-none"
              style={{ borderRadius: '6px' }}
            >
              ПИНОК
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onAttack('stomp');
              }}
              className="px-2.5 py-2 text-[11px] font-mono-tab border border-white/20 bg-[#0c1118]/80 text-[#e2e8f0] active:scale-95 touch-none"
              style={{ borderRadius: '6px' }}
            >
              ТОПТАТЬ
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleFists();
              }}
              className="px-2.5 py-2 flex items-center justify-center gap-1 text-[11px] font-mono-tab border border-white/25 bg-[#1a222d]/85 text-[#cbd5e1] active:scale-95 touch-none"
              style={{ borderRadius: '6px' }}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>УБРАТЬ</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleFists();
              }}
              className="px-3.5 py-3 flex items-center gap-1.5 text-xs font-semibold border border-[#e0aa64]/70 bg-[#2e2012]/85 text-[#f7ead6] active:scale-95 touch-none"
              style={{ borderRadius: '8px' }}
            >
              <Swords className="w-4 h-4 text-[#f0be7a]" />
              <span>Кулаки</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onJump();
              }}
              aria-label="Прыжок"
              className="w-12 h-12 flex items-center justify-center border border-white/25 bg-[#0c1118]/80 text-white active:scale-95 touch-none"
              style={{ borderRadius: '9999px' }}
            >
              <ArrowUp className="w-5 h-5" />
            </button>
          </div>
        )}

        {fistsEquipped && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onJump();
            }}
            aria-label="Прыжок"
            className="w-11 h-11 flex items-center justify-center border border-white/25 bg-[#0c1118]/80 text-white active:scale-95 touch-none"
            style={{ borderRadius: '9999px' }}
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
