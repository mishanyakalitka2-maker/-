import { useEffect, useRef, useState } from 'react';

interface ArcadeMiniGameProps {
  open: boolean;
  onWin: (kopecks: number) => void;
  onLose: () => void;
  onClose: () => void;
}

const KEYS = [
  { code: 'KeyW', label: 'W' },
  { code: 'KeyA', label: 'A' },
  { code: 'KeyS', label: 'S' },
  { code: 'KeyD', label: 'D' },
  { code: 'Space', label: 'ПРОБЕЛ' },
];

const TARGET = 6;
const PER_KEY = 2.0;

export function ArcadeMiniGame({ open, onWin, onLose, onClose }: ArcadeMiniGameProps) {
  const [hits, setHits] = useState(0);
  const [prompt, setPrompt] = useState(KEYS[0]);
  const [flash, setFlash] = useState<'none' | 'ok' | 'bad'>('none');
  const barRef = useRef<HTMLDivElement | null>(null);
  const hitsRef = useRef(0);
  const promptRef = useRef(KEYS[0]);
  const timerRef = useRef(PER_KEY);
  const doneRef = useRef(false);

  const pick = (prev: string) => {
    const list = KEYS.filter((k) => k.code !== prev);
    return list[Math.floor(Math.random() * list.length)];
  };

  const handleHit = () => {
    if (doneRef.current) return;
    const next = hitsRef.current + 1;
    hitsRef.current = next;
    setHits(next);
    setFlash('ok');
    window.setTimeout(() => setFlash('none'), 140);
    if (next >= TARGET) {
      doneRef.current = true;
      window.setTimeout(() => onWin(55), 180);
      return;
    }
    const np = pick(promptRef.current.code);
    promptRef.current = np;
    timerRef.current = PER_KEY;
    setPrompt(np);
  };

  useEffect(() => {
    if (!open) return;
    const first = KEYS[Math.floor(Math.random() * KEYS.length)];
    hitsRef.current = 0;
    promptRef.current = first;
    timerRef.current = PER_KEY;
    doneRef.current = false;
    setHits(0);
    setPrompt(first);
    setFlash('none');

    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!doneRef.current) {
        timerRef.current -= dt;
        if (barRef.current) {
          barRef.current.style.transform = `scaleX(${Math.max(0, timerRef.current / PER_KEY)})`;
        }
        if (timerRef.current <= 0) {
          doneRef.current = true;
          setFlash('bad');
          window.setTimeout(() => onLose(), 260);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        onClose();
        return;
      }
      if (doneRef.current || e.repeat) return;
      if (e.code === 'Space' || e.code.startsWith('Key')) {
        e.preventDefault();
        if (e.code === promptRef.current.code) {
          handleHit();
        } else {
          doneRef.current = true;
          setFlash('bad');
          window.setTimeout(() => onLose(), 260);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
      <div
        className="w-full max-w-sm border-2 border-[#6b9e78] p-6 text-center text-[#d8f3dc]"
        style={{ background: '#0c1a12', borderRadius: '6px' }}
      >
        <div className="text-[10px] font-mono-tab uppercase tracking-widest text-[#74c69d]">
          Автомат · 15 коп. · Кинотеатр «Победа»
        </div>
        <h2 className="font-display text-2xl mt-1 mb-4 text-[#b7e4c7]">
          МОРСКОЙ БОЙ-89
        </h2>

        <button
          type="button"
          onClick={handleHit}
          className={`mx-auto flex items-center justify-center min-w-[140px] px-6 h-20 border-2 font-mono-tab font-bold text-3xl cursor-pointer transition-transform active:scale-95 ${
            flash === 'ok'
              ? 'border-[#74c69d] bg-[#1b4332] text-white'
              : flash === 'bad'
                ? 'border-red-400 bg-red-950 text-red-100'
                : 'border-[#95d5b2] bg-[#12261b] text-[#e8f8ee]'
          }`}
          style={{ borderRadius: '6px' }}
        >
          {prompt.label}
        </button>

        <div className="mt-5 h-2.5 w-full bg-white/10 overflow-hidden rounded-sm">
          <div
            ref={barRef}
            className="h-full w-full origin-left bg-[#52b788]"
            style={{ transform: 'scaleX(1)' }}
          />
        </div>

        <div className="mt-3 text-xs font-mono-tab text-[#95d5b2]">
          ПОПАДАНИЯ: {hits} / {TARGET} · Приз 55 к.
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 px-3 py-1 text-[11px] text-[#8eb89c] hover:text-white cursor-pointer"
        >
          Выйти [Esc]
        </button>
      </div>
    </div>
  );
}
