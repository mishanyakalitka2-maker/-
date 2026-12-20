import { useState } from 'react';
import { Clock, MapPin } from 'lucide-react';
import { DUEL_SPOTS } from '../game/gameTypes';

interface StrelkaSetupModalProps {
  draftNpc: { id: string; nickname: string; gangName: string | null } | null;
  gameMinutes: number;
  onConfirm: (npcId: string, spotId: string, delayMinutes: number) => void;
  onClose: () => void;
}

const TIME_OFFSETS = [
  { mins: 20, label: '+20 мин' },
  { mins: 40, label: '+40 мин' },
  { mins: 60, label: '+1 час' },
  { mins: 120, label: '+2 часа' },
];

function formatWatchTime(totalMins: number): string {
  const wrapped = ((Math.floor(totalMins) % 1440) + 1440) % 1440;
  const hh = Math.floor(wrapped / 60);
  const mm = wrapped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function StrelkaSetupModal({
  draftNpc,
  gameMinutes,
  onConfirm,
  onClose,
}: StrelkaSetupModalProps) {
  const [selectedSpotId, setSelectedSpotId] = useState<string>(DUEL_SPOTS[0].id);
  const [delayMins, setDelayMins] = useState<number>(20);

  if (!draftNpc) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md border border-[#e0aa64]/60 text-[#f4f7fa] p-5"
        style={{ background: 'rgba(13, 18, 25, 0.96)', borderRadius: '6px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3">
          <div className="text-[10px] font-mono-tab uppercase tracking-widest text-[#e0aa64]">
            Стрела 1 на 1 · По-мужски
          </div>
          <h2 className="font-display text-xl text-[#f7f2e8]">
            Вызвать {draftNpc.nickname} на махач
          </h2>
          <p className="text-xs text-[#9cb0c4] mt-0.5">
            {draftNpc.gangName ? `Группировка «${draftNpc.gangName}»` : 'Уличный пацан'} · без толпы, раз на раз. На часах сейчас{' '}
            <span className="font-mono-tab text-[#f3d19a]">{formatWatchTime(gameMinutes)}</span>.
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono-tab uppercase tracking-wider text-[#cbd5e1] mb-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#e0aa64]" />
              <span>Выбери место встречи</span>
            </div>
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {DUEL_SPOTS.map((spot) => {
                const active = spot.id === selectedSpotId;
                return (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => setSelectedSpotId(spot.id)}
                    className={`w-full text-left px-3 py-2 border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#e0aa64] bg-[#e0aa64]/15 text-white'
                        : 'border-white/12 bg-white/[0.03] hover:bg-white/[0.08] text-[#cbd5e1]'
                    }`}
                    style={{ borderRadius: '4px' }}
                  >
                    <div className="text-xs font-medium">{spot.label}</div>
                    <div className="text-[11px] text-[#9cb0c4]">{spot.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono-tab uppercase tracking-wider text-[#cbd5e1] mb-1.5">
              <Clock className="w-3.5 h-3.5 text-[#e0aa64]" />
              <span>На какое время забиваем?</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {TIME_OFFSETS.map((opt) => {
                const active = opt.mins === delayMins;
                return (
                  <button
                    key={opt.mins}
                    type="button"
                    onClick={() => setDelayMins(opt.mins)}
                    className={`px-2 py-2 text-center border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#e0aa64] bg-[#e0aa64]/20 text-[#fff3dd]'
                        : 'border-white/12 bg-white/[0.03] hover:bg-white/[0.08] text-[#cbd5e1]'
                    }`}
                    style={{ borderRadius: '4px' }}
                  >
                    <div className="text-xs font-medium">{opt.label}</div>
                    <div className="text-[10px] font-mono-tab text-[#f0be7a]">
                      в {formatWatchTime(gameMinutes + opt.mins)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs text-[#cbd5e1] hover:text-white border border-white/15 hover:bg-white/10 cursor-pointer"
            style={{ borderRadius: '4px' }}
          >
            Отмена [Esc]
          </button>
          <button
            type="button"
            onClick={() => onConfirm(draftNpc.id, selectedSpotId, delayMins)}
            className="px-4 py-2 text-xs font-semibold text-[#17120c] bg-[#e0aa64] hover:bg-[#eab876] cursor-pointer transition-colors"
            style={{ borderRadius: '4px' }}
          >
            Забить стрелу на {formatWatchTime(gameMinutes + delayMins)}
          </button>
        </div>
      </div>
    </div>
  );
}
