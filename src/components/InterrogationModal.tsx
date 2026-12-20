import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Footprints, Send, Shield, Sparkles, X, XCircle } from 'lucide-react';
import type { InterrogationSessionState } from '../game/interrogationClient';

interface InterrogationModalProps {
  session: InterrogationSessionState | null;
  onSendMessage: (text: string) => void;
  onJumpCheck: () => void;
  onFinishDecision: (accept: boolean) => void;
  onCancel: () => void;
}

const MOOD_LABELS: Record<InterrogationSessionState['mood'], { text: string; cls: string }> = {
  scared: { text: 'Боится', cls: 'text-amber-300 border-amber-400/40 bg-amber-950/50' },
  nervous: { text: 'Нервничает', cls: 'text-amber-200 border-amber-300/35 bg-amber-950/40' },
  cocky: { text: 'Дерзкий', cls: 'text-rose-300 border-rose-400/40 bg-rose-950/50' },
  honest: { text: 'Держится ровно', cls: 'text-emerald-300 border-emerald-400/40 bg-emerald-950/50' },
  lying: { text: 'Юлит / Врёт', cls: 'text-red-300 border-red-400/50 bg-red-950/60' },
  neutral: { text: 'Спокойный', cls: 'text-slate-300 border-white/20 bg-white/5' },
};

const LEADER_QUICK_QUESTIONS = [
  'Откуда сам и зачем в нашу банду лезешь?',
  'Слово пацана даёшь? За своих до конца встанешь?',
  'Если мусора прижмут или в отделе бить будут — сдашь?',
  'А если мелочь с чушпана снимешь — себе или в общак?',
];

const CANDIDATE_QUICK_REPLIES = [
  'Я с соседнего двора. Слово пацана — за своих встану до конца!',
  'Никого никогда не сдам, даже под прессом мусоров.',
  'Всё по понятиям, любую добычу — в общий общак!',
];

export function InterrogationModal({
  session,
  onSendMessage,
  onJumpCheck,
  onFinishDecision,
  onCancel,
}: InterrogationModalProps) {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [session?.turns.length, session?.busy]);

  useEffect(() => {
    if (!session) setDraft('');
  }, [session]);

  if (!session) return null;

  const isLeaderPlayer =
    session.mode === 'leader_grills_npc' || session.mode === 'mp_leader_grills_player';
  const isNpcLeaderGrilling = session.mode === 'npc_leader_grills_player';
  const isMp = session.mode === 'mp_leader_grills_player' || session.mode === 'mp_candidate_wait';
  const finishedNpcOutcome =
    isNpcLeaderGrilling && (session.aiDecision === 'accept' || session.aiDecision === 'reject');

  const moodMeta = MOOD_LABELS[session.mood] ?? MOOD_LABELS.neutral;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || session.busy || finishedNpcOutcome) return;
    setDraft('');
    onSendMessage(cleaned);
  };

  const quickItems = isLeaderPlayer ? LEADER_QUICK_QUESTIONS : CANDIDATE_QUICK_REPLIES;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(640px,95vw)]">
      <div
        className="border border-[#d9a268]/65 text-[#eef3f8] shadow-2xl overflow-hidden"
        style={{ background: 'rgba(10, 15, 22, 0.94)', borderRadius: '8px' }}
      >
        {/* Top Header */}
        <div className="px-4 py-2.5 border-b border-white/12 flex items-center justify-between gap-3 bg-black/25">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-mono-tab uppercase tracking-wider text-[#e0aa64]">
                <Shield className="w-3 h-3" />
                {isMp
                  ? 'Живой допрос · Мультиплеер + ИИ'
                  : isLeaderPlayer
                    ? 'Допрос кандидата · ИИ'
                    : 'Допрос от Старшего · ИИ'}
              </span>
              <span className={`px-1.5 py-0.5 text-[10px] border rounded ${moodMeta.cls}`}>
                {moodMeta.text}
              </span>
            </div>
            <div className="text-sm font-medium text-white truncate mt-0.5">
              Банда «{session.gangName}» · {session.leaderName} → {session.candidateName}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="text-right">
              <div className="text-[10px] font-mono-tab text-[#9cb0c4]">Доверие</div>
              <div className="flex items-center gap-1.5">
                <div className="w-16 h-1.5 bg-white/10 rounded overflow-hidden">
                  <div
                    className="h-full transition-all duration-200"
                    style={{
                      width: `${session.score}%`,
                      background:
                        session.score >= 70
                          ? '#4ade80'
                          : session.score >= 45
                            ? '#f59e0b'
                            : '#ef4444',
                    }}
                  />
                </div>
                <span className="text-xs font-mono-tab text-white">{session.score}%</span>
              </div>
            </div>
            {!isMp && (
              <button
                type="button"
                onClick={onCancel}
                title="Прервать допрос"
                className="p-1 text-[#9cb0c4] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* AI Advisor / Evaluation Line */}
        {session.advisorNote && (
          <div className="px-4 py-1.5 border-b border-white/10 bg-[#141d29]/80 flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 text-[#c9d7e6] min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-[#e0aa64] shrink-0" />
              <span className="truncate">{session.advisorNote}</span>
            </div>
            {session.mode === 'mp_leader_grills_player' && session.suggestedQuestion && (
              <button
                type="button"
                onClick={() => onSendMessage(session.suggestedQuestion!)}
                className="px-2 py-0.5 text-[10px] border border-[#d9a268]/50 bg-[#d9a268]/15 hover:bg-[#d9a268]/25 text-[#f7d8ac] rounded shrink-0 cursor-pointer"
              >
                Спросить совет ИИ
              </button>
            )}
          </div>
        )}

        {/* Transcript */}
        <div
          ref={scrollRef}
          className="px-4 py-2.5 max-h-44 overflow-y-auto space-y-2 text-xs"
        >
          {session.turns.map((turn, idx) => {
            if (turn.role === 'system') {
              return (
                <div
                  key={idx}
                  className="px-2.5 py-1 rounded bg-white/[0.04] border border-white/10 text-[11px] text-[#b4c4d4]"
                >
                  {turn.text}
                </div>
              );
            }
            const fromLeader = turn.role === 'leader';
            return (
              <div
                key={idx}
                className={`flex flex-col ${fromLeader ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[10px] text-[#8fa4b8] mb-0.5">
                  {fromLeader ? `Старший · ${turn.speakerName}` : `Кандидат · ${turn.speakerName}`}
                </span>
                <div
                  className={`px-3 py-1.5 rounded max-w-[88%] leading-relaxed ${
                    fromLeader
                      ? 'bg-[#2a2216] border border-[#d9a268]/40 text-[#fbead2]'
                      : 'bg-[#17212e] border border-white/15 text-[#eef3f8]'
                  }`}
                >
                  «{turn.text}»
                </div>
              </div>
            );
          })}
          {session.busy && (
            <div className="text-[11px] text-[#9cb0c4] italic">
              {isMp ? 'ИИ оценивает ответ...' : 'Собеседник думает над ответом...'}
            </div>
          )}
        </div>

        {/* Inline Error Banner (if Gemini API unavailable or failed) */}
        {session.error && (
          <div className="mx-4 mb-2 px-3 py-1.5 rounded border border-red-500/50 bg-red-950/60 flex items-center gap-2 text-[11px] text-red-200">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-300" />
            <span>{session.error}</span>
          </div>
        )}

        {/* Quick Prompts + Jump Check */}
        {!finishedNpcOutcome && (
          <div className="px-3 py-2 border-t border-white/10 flex flex-wrap gap-1.5 bg-black/20">
            {quickItems.map((q, idx) => (
              <button
                key={idx}
                type="button"
                disabled={session.busy}
                onClick={() => onSendMessage(q)}
                className="px-2 py-1 text-[11px] border border-white/15 bg-white/[0.04] hover:bg-white/[0.11] text-[#d6e1ec] rounded disabled:opacity-45 cursor-pointer text-left"
              >
                {q}
              </button>
            ))}
            {session.mode === 'leader_grills_npc' && !session.jumpedCheck && (
              <button
                type="button"
                disabled={session.busy}
                onClick={onJumpCheck}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-amber-400/50 bg-amber-950/45 hover:bg-amber-900/60 text-amber-200 rounded disabled:opacity-45 cursor-pointer"
              >
                <Footprints className="w-3 h-3" />
                <span>Заставить попрыгать!</span>
              </button>
            )}
          </div>
        )}

        {/* Input Form OR Final Outcome */}
        {!finishedNpcOutcome ? (
          <form
            onSubmit={handleSubmit}
            className="px-3 py-2 border-t border-white/10 flex items-center gap-2"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={session.busy}
              maxLength={240}
              placeholder={
                isLeaderPlayer
                  ? 'Задай свой вопрос на допросе...'
                  : 'Ответь своими словами...'
              }
              className="flex-1 min-w-0 px-3 py-1.5 text-xs text-white placeholder-[#7f92a6] bg-[#070b10] border border-white/20 focus:outline-none focus:border-[#d9a268]"
              style={{ borderRadius: '4px' }}
            />
            <button
              type="submit"
              disabled={!draft.trim() || session.busy}
              className="px-3 py-1.5 inline-flex items-center gap-1 text-xs font-medium bg-[#b87b35] hover:bg-[#cc8b3e] text-white disabled:opacity-40 cursor-pointer shrink-0"
              style={{ borderRadius: '4px' }}
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isLeaderPlayer ? 'Спросить' : 'Ответить'}</span>
            </button>
          </form>
        ) : null}

        {/* Leader Verdict Controls / Candidate Finish Controls */}
        <div className="px-3 py-2 border-t border-white/12 bg-black/35 flex flex-wrap items-center justify-between gap-2">
          {isLeaderPlayer ? (
            <>
              <span className="text-[11px] text-[#9cb0c4]">
                {session.aiDecision === 'accept'
                  ? 'Советник: можно пришивать.'
                  : session.aiDecision === 'reject'
                    ? 'Советник: лучше отказать.'
                    : 'Решение за тобой, Старший:'}
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => onFinishDecision(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-600 text-white rounded cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Пришить в «{session.gangName}»</span>
                </button>
                <button
                  type="button"
                  onClick={() => onFinishDecision(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-red-500/45 bg-red-950/55 hover:bg-red-900/70 text-red-100 rounded cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Отказать и прогнать</span>
                </button>
              </div>
            </>
          ) : finishedNpcOutcome ? (
            <div className="w-full flex items-center justify-between gap-2">
              <span
                className={`text-xs font-medium ${
                  session.aiDecision === 'accept' ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {session.aiDecision === 'accept'
                  ? `Допрос пройден! Ты пришит в «${session.gangName}» (Скорлупа).`
                  : `Старший отказал принимать тебя в «${session.gangName}».`}
              </span>
              <button
                type="button"
                onClick={() => onFinishDecision(session.aiDecision === 'accept')}
                className="px-3.5 py-1.5 text-xs font-medium bg-[#b87b35] hover:bg-[#cc8b3e] text-white rounded cursor-pointer"
              >
                {session.aiDecision === 'accept' ? 'Вступить в банду' : 'Уйти'}
              </button>
            </div>
          ) : (
            <div className="w-full flex items-center justify-between gap-2 text-[11px] text-[#9cb0c4]">
              <span>
                {isMp
                  ? 'Старший решает, пришить ли тебя после допроса...'
                  : 'Отвечай Старшему, пока не вынесет вердикт.'}
              </span>
              {!isMp && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-2.5 py-1 border border-white/15 hover:bg-white/10 text-[#c9d5e1] rounded cursor-pointer"
                >
                  Сбежать с допроса
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
