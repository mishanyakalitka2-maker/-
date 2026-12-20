import type { GangId } from '../game/npcSystem';
import { GANG_NAMES } from '../game/npcSystem';

export interface ExileCandidate {
  id: string;
  nickname: string;
  trust: number;
}

interface GangCommandModalProps {
  open: boolean;
  playerGangId: GangId | null;
  playerGangName: string | null;
  playerTrust: number;
  rankLabel: string | null;
  raidActive: boolean;
  exileActive: boolean;
  gangFollowActive: boolean;
  zeroTrustCandidates: ExileCandidate[];
  onRally: () => void;
  onToggleFollow: () => void;
  onStartRaid: (target: GangId) => void;
  onStartStrelka: (target: GangId) => void;
  onStartExile: (npcId: string) => void;
  onClose: () => void;
}

export function GangCommandModal({
  open,
  playerGangId,
  playerGangName,
  playerTrust,
  rankLabel,
  raidActive,
  exileActive,
  gangFollowActive,
  zeroTrustCandidates,
  onRally,
  onToggleFollow,
  onStartRaid,
  onStartStrelka,
  onStartExile,
  onClose,
}: GangCommandModalProps) {
  if (!open) return null;

  const isSenior = playerTrust >= 65;
  const rivals: GangId[] = (Object.keys(GANG_NAMES) as GangId[]).filter(
    (g) => g !== playerGangId,
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md border border-[#d9a268]/50 text-[#f4f7fa] p-5"
        style={{ background: 'rgba(13, 18, 25, 0.96)', borderRadius: '6px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4">
          <div className="text-[10px] font-mono-tab uppercase tracking-widest text-[#e0aa64]">
            Сбор и слово улицы · [G]
          </div>
          <h2 className="font-display text-xl text-[#f7f2e8]">
            {playerGangName ? `Группировка «${playerGangName}»` : 'Ты пока не пришит'}
          </h2>
          {playerGangName && (
            <div className="text-xs text-[#9cb0c4] mt-0.5">
              Ранг: <span className="text-[#f3d19a]">{rankLabel}</span> · Доверие:{' '}
              <span className="font-mono-tab text-[#f3d19a]">{playerTrust}%</span>
            </div>
          )}
        </div>

        {!playerGangId ? (
          <p className="text-xs text-[#c7d3df] leading-relaxed">
            Подойди к старшему любого района (Универсам, Хади Такташ, Разъезд, Чайники, Дом Быта, Советские или Тяп-Ляп) и пришейся, чтобы собирать пацанов, ходить в рейды и отшивать крыс.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  onRally();
                  onClose();
                }}
                className="w-full text-left px-3.5 py-2 border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] cursor-pointer transition-colors"
                style={{ borderRadius: '4px' }}
              >
                <div className="text-sm font-medium text-white">Созвать своих к точке сбора</div>
                <div className="text-[11px] text-[#9cb0c4]">Ближайшие пацаны подтянутся и встанут рядом</div>
              </button>

              <button
                type="button"
                disabled={!isSenior}
                onClick={() => {
                  onToggleFollow();
                  onClose();
                }}
                className={`w-full text-left px-3.5 py-2 border transition-colors ${
                  !isSenior
                    ? 'border-white/10 bg-white/[0.03] text-white/35 cursor-not-allowed'
                    : gangFollowActive
                      ? 'border-emerald-400/70 bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-100 cursor-pointer'
                      : 'border-[#e0aa64]/45 bg-[#3b2c1a]/50 hover:bg-[#523d23] text-[#f7ead6] cursor-pointer'
                }`}
                style={{ borderRadius: '4px' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">
                    {gangFollowActive ? 'Отпустить группировку по местам' : 'Вести всю группировку за собой'}
                  </span>
                  <span className="font-mono-tab text-[10px] px-1.5 py-0.5 rounded bg-black/35 text-[#f0be7a]">
                    [N] АЙДА!!!
                  </span>
                </div>
                <div className="text-[11px] opacity-80">
                  {isSenior
                    ? 'Наведи взгляд на чушпана/пацана — налетят на него; на старшего — пойдёт общий замес!'
                    : 'Доступно со статуса Старик (65% доверия)'}
                </div>
              </button>
            </div>

            <div className="border-t border-white/10 pt-2.5">
              <div className="text-[10px] font-mono-tab uppercase tracking-wider text-[#9cb0c4] mb-1.5">
                {isSenior ? 'Рейды и стрелки с бандами' : 'Рейд и стрелка (нужно 65% — Старик)'}
              </div>
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {rivals.map((g) => (
                  <div key={g} className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!isSenior || raidActive}
                      onClick={() => {
                        onStartRaid(g);
                        onClose();
                      }}
                      className={`flex-1 px-3 py-2 text-xs font-medium text-left border transition-colors ${
                        isSenior && !raidActive
                          ? 'border-[#e85a4f]/50 bg-[#5c1e1a]/70 hover:bg-[#7a2923] text-[#ffded8] cursor-pointer'
                          : 'border-white/10 bg-white/[0.03] text-white/35 cursor-not-allowed'
                      }`}
                      style={{ borderRadius: '4px' }}
                    >
                      Рейд на {GANG_NAMES[g]}
                    </button>
                    <button
                      type="button"
                      disabled={raidActive}
                      onClick={() => {
                        onStartStrelka(g);
                        onClose();
                      }}
                      className={`px-3 py-2 text-xs font-medium border transition-colors ${
                        !raidActive
                          ? 'border-[#e0aa64]/50 bg-[#4f3a1e]/70 hover:bg-[#6e4f26] text-[#f5dec0] cursor-pointer'
                          : 'border-white/10 bg-white/[0.03] text-white/35 cursor-not-allowed'
                      }`}
                      style={{ borderRadius: '4px' }}
                    >
                      Стрелка
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-white/10 pt-2.5">
              <div className="text-[10px] font-mono-tab uppercase tracking-wider text-[#f87171] mb-1.5">
                Отшить (доверие 0%)
              </div>
              {zeroTrustCandidates.length === 0 ? (
                <div className="text-[11px] text-[#9cb0c4]">
                  Сейчас у всех своих доверие выше нуля. Поговори с подозрительным пацаном и прижми его за косяк.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {zeroTrustCandidates.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      disabled={exileActive}
                      onClick={() => {
                        onStartExile(c.id);
                        onClose();
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs border transition-colors ${
                        !exileActive
                          ? 'border-red-500/50 bg-red-950/60 hover:bg-red-900/70 text-red-100 cursor-pointer'
                          : 'border-white/10 bg-white/[0.03] text-white/35 cursor-not-allowed'
                      }`}
                      style={{ borderRadius: '4px' }}
                    >
                      <span>Отшить: {c.nickname}</span>
                      <span className="font-mono-tab text-red-300">{c.trust}%</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs text-[#cbd5e1] hover:text-white border border-white/15 hover:bg-white/10 cursor-pointer"
            style={{ borderRadius: '4px' }}
          >
            Закрыть [G / Esc]
          </button>
        </div>
      </div>
    </div>
  );
}
