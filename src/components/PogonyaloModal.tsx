import { useEffect, useState } from 'react';
import { Dices, Tag, X } from 'lucide-react';

export const POGONYALO_PRESETS = [
  'Марат',
  'Адидас',
  'Турбо',
  'Пальто',
  'Зима',
  'Кащей',
  'Колик',
  'Ералаш',
  'Лампа',
  'Гром',
  'Шмель',
  'Бурый',
  'Седой',
  'Кефир',
  'Волк',
  'Барон',
  'Череп',
  'Тихий',
];

interface PogonyaloModalProps {
  open: boolean;
  currentNickname: string;
  onSave: (nickname: string) => void;
  onClose: () => void;
}

export function PogonyaloModal({
  open,
  currentNickname,
  onSave,
  onClose,
}: PogonyaloModalProps) {
  const [draft, setDraft] = useState(currentNickname);

  useEffect(() => {
    if (open) setDraft(currentNickname);
  }, [open, currentNickname]);

  if (!open) return null;

  const clean = draft.trim().slice(0, 20);

  const handleRandom = () => {
    const others = POGONYALO_PRESETS.filter((p) => p !== draft.trim());
    const pick = others[Math.floor(Math.random() * others.length)] ?? POGONYALO_PRESETS[0];
    setDraft(pick);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (clean.length < 2) return;
    onSave(clean);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md border border-[#d9a268]/55 text-[#eef3f8] p-5 shadow-2xl"
        style={{ background: 'rgba(12, 17, 24, 0.96)', borderRadius: '6px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div className="text-[10px] font-mono-tab uppercase tracking-widest text-[#e0aa64]">
              Уличное имя · Казань 1989
            </div>
            <h2 className="font-display text-xl text-white">Выбор погоняла</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#9cb0c4] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="flex items-center gap-1.5 text-[11px] text-[#9cb0c4] mb-1">
              <Tag className="w-3.5 h-3.5 text-[#d9a268]" />
              <span>Своё погоняло (от 2 до 20 символов)</span>
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                maxLength={20}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Введи погоняло..."
                className="flex-1 px-3 py-2 text-sm bg-[#090d13] border border-white/20 text-white focus:outline-none focus:border-[#d9a268]"
                style={{ borderRadius: '4px' }}
              />
              <button
                type="button"
                onClick={handleRandom}
                title="Случайное погоняло"
                className="px-3 py-2 border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-[#d9a268] cursor-pointer"
                style={{ borderRadius: '4px' }}
              >
                <Dices className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono-tab uppercase tracking-wider text-[#9cb0c4] mb-1.5">
              Уличные клички района
            </div>
            <div className="flex flex-wrap gap-1.5">
              {POGONYALO_PRESETS.map((preset) => {
                const active = draft.trim() === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDraft(preset)}
                    className={`px-2 py-1 text-xs border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#d9a268] bg-[#d9a268]/25 text-[#fff2dc]'
                        : 'border-white/15 bg-white/[0.03] text-[#c7d3df] hover:bg-white/[0.08] hover:text-white'
                    }`}
                    style={{ borderRadius: '3px' }}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs text-[#9cb0c4] hover:text-white border border-white/15 cursor-pointer"
              style={{ borderRadius: '4px' }}
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={clean.length < 2}
              className="px-4 py-1.5 text-xs font-medium bg-[#b87b35] hover:bg-[#cc8b3e] text-white disabled:opacity-45 cursor-pointer"
              style={{ borderRadius: '4px' }}
            >
              Закрепить погоняло
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
