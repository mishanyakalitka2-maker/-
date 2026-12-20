import { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';

interface HeartbeatMiniGameProps {
  open: boolean;
  onBeatThump: (strong: boolean) => void;
  onBeatCatch: () => void;
  onBeatMiss: () => void;
  onRecover: () => void;
  onTimeout: () => void;
}

interface QteKey {
  code: string;
  label: string;
  wide?: boolean;
}

const QTE_KEYS: QteKey[] = [
  { code: 'KeyW', label: 'W' },
  { code: 'KeyA', label: 'A' },
  { code: 'KeyS', label: 'S' },
  { code: 'KeyD', label: 'D' },
  { code: 'KeyE', label: 'E' },
  { code: 'KeyF', label: 'F' },
  { code: 'Space', label: 'ПРОБЕЛ', wide: true },
];

const TARGET_STEPS = 5;
const PER_KEY_SEC = 3.2;
const TOTAL_TIME_SEC = 16;

function pickNextKey(prevCode?: string): QteKey {
  const candidates = prevCode ? QTE_KEYS.filter((k) => k.code !== prevCode) : QTE_KEYS;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function HeartbeatMiniGame({
  open,
  onBeatThump,
  onBeatCatch,
  onBeatMiss,
  onRecover,
  onTimeout,
}: HeartbeatMiniGameProps) {
  const [step, setStep] = useState(0);
  const [currentKey, setCurrentKey] = useState<QteKey>(() => pickNextKey());
  const [feedback, setFeedback] = useState<'none' | 'hit' | 'miss'>('none');
  const [promptNonce, setPromptNonce] = useState(0);

  // Refs for game logic and zero-jitter 60fps DOM bar updates (no React setState per frame)
  const stepRef = useRef(0);
  const currentKeyRef = useRef<QteKey>(currentKey);
  const keyTimeRef = useRef(PER_KEY_SEC);
  const totalTimeRef = useRef(TOTAL_TIME_SEC);
  const thumpTimerRef = useRef(0.5);
  const finishingRef = useRef(false);
  const feedbackTimeoutRef = useRef<number | null>(null);
  const recoverTimeoutRef = useRef<number | null>(null);
  const lastDisplayedSecRef = useRef(-1);

  const overlayRef = useRef<HTMLDivElement | null>(null);
  const keyBarRef = useRef<HTMLDivElement | null>(null);
  const totalBarRef = useRef<HTMLDivElement | null>(null);
  const timeTextRef = useRef<HTMLSpanElement | null>(null);

  const callbacksRef = useRef({ onBeatThump, onBeatCatch, onBeatMiss, onRecover, onTimeout });
  callbacksRef.current = { onBeatThump, onBeatCatch, onBeatMiss, onRecover, onTimeout };

  const triggerFeedback = (kind: 'hit' | 'miss') => {
    if (feedbackTimeoutRef.current !== null) {
      window.clearTimeout(feedbackTimeoutRef.current);
    }
    setFeedback(kind);
    feedbackTimeoutRef.current = window.setTimeout(() => {
      setFeedback('none');
      feedbackTimeoutRef.current = null;
    }, 240);
  };

  const applyOverlayAlpha = (completedSteps: number) => {
    if (!overlayRef.current) return;
    const alpha = Math.max(0.58, 1 - (completedSteps / TARGET_STEPS) * 0.42);
    overlayRef.current.style.backgroundColor = `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
  };

  const handleCorrectPress = () => {
    if (finishingRef.current) return;
    const nextStep = stepRef.current + 1;
    stepRef.current = nextStep;
    setStep(nextStep);
    applyOverlayAlpha(nextStep);
    triggerFeedback('hit');
    callbacksRef.current.onBeatCatch();

    if (nextStep >= TARGET_STEPS) {
      finishingRef.current = true;
      if (keyBarRef.current) {
        keyBarRef.current.style.transform = 'scaleX(1)';
      }
      recoverTimeoutRef.current = window.setTimeout(() => {
        recoverTimeoutRef.current = null;
        callbacksRef.current.onRecover();
      }, 220);
      return;
    }

    const nextKey = pickNextKey(currentKeyRef.current.code);
    currentKeyRef.current = nextKey;
    keyTimeRef.current = PER_KEY_SEC;
    setCurrentKey(nextKey);
    setPromptNonce((n) => n + 1);
    if (keyBarRef.current) {
      keyBarRef.current.style.transform = 'scaleX(1)';
    }
  };

  const handleWrongOrTimeout = () => {
    if (finishingRef.current) return;
    triggerFeedback('miss');
    callbacksRef.current.onBeatMiss();

    const nextKey = pickNextKey(currentKeyRef.current.code);
    currentKeyRef.current = nextKey;
    keyTimeRef.current = PER_KEY_SEC;
    setCurrentKey(nextKey);
    setPromptNonce((n) => n + 1);
    if (keyBarRef.current) {
      keyBarRef.current.style.transform = 'scaleX(1)';
    }
  };

  useEffect(() => {
    if (!open) return;

    const initialKey = pickNextKey();
    stepRef.current = 0;
    currentKeyRef.current = initialKey;
    keyTimeRef.current = PER_KEY_SEC;
    totalTimeRef.current = TOTAL_TIME_SEC;
    thumpTimerRef.current = 0.45;
    finishingRef.current = false;
    lastDisplayedSecRef.current = TOTAL_TIME_SEC;

    setStep(0);
    setCurrentKey(initialKey);
    setFeedback('none');
    setPromptNonce(0);

    if (overlayRef.current) {
      overlayRef.current.style.backgroundColor = 'rgba(0, 0, 0, 1)';
    }
    if (keyBarRef.current) {
      keyBarRef.current.style.transform = 'scaleX(1)';
    }
    if (totalBarRef.current) {
      totalBarRef.current.style.transform = 'scaleX(1)';
    }
    if (timeTextRef.current) {
      timeTextRef.current.textContent = `${TOTAL_TIME_SEC.toFixed(1)} с.`;
      timeTextRef.current.style.color = '#9ca3af';
    }

    let last = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (!finishingRef.current) {
        totalTimeRef.current = Math.max(0, totalTimeRef.current - dt);
        keyTimeRef.current = Math.max(0, keyTimeRef.current - dt);

        if (totalBarRef.current) {
          totalBarRef.current.style.transform = `scaleX(${totalTimeRef.current / TOTAL_TIME_SEC})`;
          totalBarRef.current.style.backgroundColor =
            totalTimeRef.current < 4.5 ? '#ef4444' : '#7f1d1d';
        }
        if (keyBarRef.current) {
          const ratio = keyTimeRef.current / PER_KEY_SEC;
          keyBarRef.current.style.transform = `scaleX(${ratio})`;
          keyBarRef.current.style.backgroundColor =
            ratio < 0.28 ? '#ef4444' : ratio < 0.55 ? '#facc15' : '#22c55e';
        }

        const tenths = Math.ceil(totalTimeRef.current * 10);
        if (tenths !== lastDisplayedSecRef.current && timeTextRef.current) {
          lastDisplayedSecRef.current = tenths;
          timeTextRef.current.textContent = `${(tenths / 10).toFixed(1)} с.`;
          timeTextRef.current.style.color = totalTimeRef.current < 4.5 ? '#f87171' : '#9ca3af';
        }

        if (totalTimeRef.current <= 0) {
          finishingRef.current = true;
          callbacksRef.current.onTimeout();
          return;
        }

        if (keyTimeRef.current <= 0) {
          handleWrongOrTimeout();
        }

        thumpTimerRef.current -= dt;
        if (thumpTimerRef.current <= 0) {
          thumpTimerRef.current = 0.95;
          callbacksRef.current.onBeatThump(stepRef.current >= TARGET_STEPS - 2);
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    const onKeyDown = (e: KeyboardEvent) => {
      if (finishingRef.current) return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

      const isRelevant =
        e.code === 'Space' || e.code.startsWith('Key');
      if (!isRelevant) return;

      e.preventDefault();
      if (e.code === currentKeyRef.current.code) {
        handleCorrectPress();
      } else {
        handleWrongOrTimeout();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      if (feedbackTimeoutRef.current !== null) {
        window.clearTimeout(feedbackTimeoutRef.current);
        feedbackTimeoutRef.current = null;
      }
      if (recoverTimeoutRef.current !== null) {
        window.clearTimeout(recoverTimeoutRef.current);
        recoverTimeoutRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const isHit = feedback === 'hit';
  const isMiss = feedback === 'miss';

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center select-none transition-colors duration-200"
      style={{ backgroundColor: 'rgba(0, 0, 0, 1)' }}
    >
      {/* Subtle hit/miss vignette */}
      <div
        className="pointer-events-none fixed inset-0 transition-opacity duration-150"
        style={{
          opacity: isHit ? 0.3 : isMiss ? 0.32 : 0.06,
          background: isMiss
            ? 'radial-gradient(circle, rgba(120,10,10,0) 30%, rgba(220,38,38,0.85) 100%)'
            : 'radial-gradient(circle, rgba(34,197,94,0.28) 0%, rgba(0,0,0,0) 70%)',
        }}
      />

      <div className="relative z-10 flex flex-col items-center px-6 w-full max-w-md">
        <Heart
          className="w-11 h-11 mb-4 transition-transform duration-150"
          style={{
            color: isHit ? '#4ade80' : isMiss ? '#f87171' : '#9b2c2c',
            fill: isHit ? '#22c55e' : isMiss ? '#dc2626' : '#521518',
            transform: isHit ? 'scale(1.22)' : isMiss ? 'scale(0.9)' : 'scale(1)',
          }}
        />

        <div className="font-display text-2xl tracking-wider uppercase text-[#f0e9e6] mb-1">
          Тебя вырубили
        </div>
        <p className="text-xs text-[#a5b0a8] mb-7 text-center">
          Нажимай нужную клавишу вовремя, чтобы прийти в себя
        </p>

        {/* Big crisp keycap button (also clickable/tappable as fallback) */}
        <button
          key={promptNonce}
          type="button"
          onClick={handleCorrectPress}
          className={`flex items-center justify-center rounded-md border-2 border-b-[6px] font-mono-tab font-bold tracking-wider uppercase transition-transform duration-100 active:translate-y-0.5 cursor-pointer ${
            currentKey.wide ? 'px-10 h-24 min-w-[210px] text-2xl' : 'w-24 h-24 text-5xl'
          } ${
            isMiss
              ? 'border-[#f87171] bg-[#450a0a] text-[#fee2e2] scale-95'
              : 'border-[#d6d3d1] bg-[#1c1917] text-[#fafaf9] hover:bg-[#292524]'
          }`}
          style={{
            boxShadow: isHit
              ? '0 0 0 4px rgba(74, 222, 128, 0.55), 0 8px 24px rgba(0, 0, 0, 0.55)'
              : isMiss
                ? '0 0 24px rgba(248, 113, 113, 0.5)'
                : '0 8px 24px rgba(0, 0, 0, 0.55)',
          }}
        >
          {currentKey.label}
        </button>

        {/* Smooth per-key countdown bar driven directly via DOM ref */}
        <div
          className="mt-6 w-64 h-2.5 overflow-hidden rounded-sm border border-white/15"
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.08)' }}
        >
          <div
            ref={keyBarRef}
            className="h-full w-full origin-left will-change-transform"
            style={{
              backgroundColor: '#22c55e',
              transform: 'scaleX(1)',
            }}
          />
        </div>

        {/* Status text + remaining total seconds */}
        <div className="mt-4 w-64 flex items-center justify-between text-[11px] font-mono-tab">
          <span className={isHit ? 'text-[#4ade80]' : isMiss ? 'text-[#f87171]' : 'text-[#d6d3d1]'}>
            {isHit ? 'ВЕРНО!' : isMiss ? 'МИМО!' : `НАЖАТО: ${step} / ${TARGET_STEPS}`}
          </span>
          <span ref={timeTextRef} className="text-[#9ca3af]">
            {TOTAL_TIME_SEC.toFixed(1)} с.
          </span>
        </div>

        {/* Step dots */}
        <div className="mt-3 flex items-center gap-2.5">
          {Array.from({ length: TARGET_STEPS }).map((_, idx) => {
            const done = idx < step;
            return (
              <div
                key={idx}
                className="w-4 h-4 rounded-full border transition-colors duration-150"
                style={{
                  backgroundColor: done ? '#22c55e' : 'rgba(255, 255, 255, 0.08)',
                  borderColor: done ? '#86efac' : 'rgba(255, 255, 255, 0.22)',
                  boxShadow: done ? '0 0 10px rgba(34, 197, 94, 0.65)' : 'none',
                }}
              />
            );
          })}
        </div>

        {/* Total time left before hospital */}
        <div
          className="mt-5 w-48 h-1 overflow-hidden rounded-sm"
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.08)' }}
        >
          <div
            ref={totalBarRef}
            className="h-full w-full origin-left will-change-transform"
            style={{
              backgroundColor: '#7f1d1d',
              transform: 'scaleX(1)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
