import { FormEvent, useState } from 'react';
import { Send } from 'lucide-react';
import { DialogueOption, DialogueState } from '../game/KazanEngine';
import { formatMoney } from '../game/npcSystem';

interface NpcDialogueBoxProps {
  dialogue: DialogueState;
  nickname?: string | null;
  onSelect: (key: string) => void;
  onSendFree: (text: string) => void;
}

export function NpcDialogueBox({ dialogue, nickname, onSelect, onSendFree }: NpcDialogueBoxProps) {
  const [freeText, setFreeText] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = freeText.trim();
    if (!cleaned || dialogue.chatBusy || dialogue.isJumping) return;
    setFreeText('');
    onSendFree(cleaned);
  };

  return (
    <div
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 w-[min(560px,94vw)] border border-white/20 text-[#f1f5f9] shadow-2xl"
      style={{ background: 'rgba(11, 16, 23, 0.92)', borderRadius: '6px' }}
    >
      {/* NPC speech line */}
      <div className="px-4 pt-3.5 pb-3 border-b border-white/10">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#9cb0c4]">
          <span className="font-semibold text-[#e6b373]">
            {nickname ? `Разговор · ${nickname}` : 'Разговор'}
          </span>
          {dialogue.jumpSoundHint === 'jingle' && (
            <span className="font-mono-tab text-[#f4c66a]">
              *Звон монет в кармане*
            </span>
          )}
          {dialogue.jumpSoundHint === 'silent' && (
            <span className="font-mono-tab text-[#9cb0c4]">
              *Тихо, карманы пустые*
            </span>
          )}
          {dialogue.lastPayout > 0 && (
            <span className="font-mono-tab text-[#86d19a]">
              +{formatMoney(dialogue.lastPayout)}
            </span>
          )}
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-[#f5f8fa]">
          {dialogue.chatBusy ? '…' : `«${dialogue.npcLine}»`}
        </p>
      </div>

      {/* Numbered preset context buttons (1, 2, 3, 4) */}
      <div className="p-2 flex flex-col gap-1">
        {dialogue.options.map((opt: DialogueOption) => (
          <button
            key={opt.key}
            type="button"
            disabled={opt.disabled || dialogue.chatBusy}
            onClick={() => onSelect(opt.key)}
            className={`w-full text-left px-3 py-1.5 flex items-center gap-2.5 text-xs font-medium transition-colors ${
              opt.disabled || dialogue.chatBusy
                ? 'text-[#5b6978] cursor-not-allowed'
                : 'text-[#e9eff5] hover:bg-white/12 cursor-pointer'
            }`}
            style={{ borderRadius: '4px' }}
          >
            <span
              className={`font-mono-tab w-5 h-5 flex items-center justify-center border shrink-0 text-[11px] ${
                opt.disabled || dialogue.chatBusy
                  ? 'border-white/10 text-[#5b6978]'
                  : 'border-[#d9a268]/60 text-[#f0be7a]'
              }`}
              style={{ borderRadius: '3px' }}
            >
              {opt.key}
            </span>
            <span>{opt.label}</span>
          </button>
        ))}
      </div>

      {/* Free-form text message input */}
      <form
        onSubmit={handleSubmit}
        className="px-2.5 pb-2.5 pt-1 border-t border-white/10 flex items-center gap-1.5"
      >
        <input
          type="text"
          value={freeText}
          onChange={(e) => setFreeText(e.target.value)}
          disabled={dialogue.chatBusy || dialogue.isJumping}
          maxLength={240}
          placeholder="Или напиши свою фразу..."
          className="flex-1 min-w-0 px-3 py-1.5 text-xs text-[#f5f8fb] placeholder-[#7f92a6] bg-white/8 border border-white/15 focus:outline-none focus:border-[#d9a268]/70"
          style={{ borderRadius: '4px' }}
        />
        <button
          type="submit"
          disabled={!freeText.trim() || dialogue.chatBusy || dialogue.isJumping}
          aria-label="Отправить"
          className="px-2.5 py-1.5 flex items-center gap-1 text-xs font-medium border border-[#d9a268]/50 text-[#f0be7a] hover:bg-[#d9a268]/15 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
          style={{ borderRadius: '4px' }}
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
