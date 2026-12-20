import type { GangId } from './npcSystem';

export type InterrogationMode =
  | 'leader_grills_npc'
  | 'npc_leader_grills_player'
  | 'mp_leader_grills_player'
  | 'mp_candidate_wait';

export interface InterrogationTurn {
  role: 'leader' | 'candidate' | 'system';
  speakerName: string;
  text: string;
  ts: number;
}

export interface InterrogationAiResult {
  reply: string;
  mood: 'scared' | 'nervous' | 'cocky' | 'honest' | 'lying' | 'neutral';
  scoreDelta: number;
  advisorNote: string;
  decision: 'continue' | 'accept' | 'reject' | 'attack' | 'jump';
}

export interface InterrogationSessionState {
  sessionId: string;
  mode: InterrogationMode;
  gangId: GangId;
  gangName: string;
  leaderId: string;
  leaderName: string;
  candidateId: string;
  candidateName: string;
  turns: InterrogationTurn[];
  score: number;
  mood: 'scared' | 'nervous' | 'cocky' | 'honest' | 'lying' | 'neutral';
  advisorNote: string;
  suggestedQuestion: string | null;
  aiDecision: 'continue' | 'accept' | 'reject' | 'attack' | 'jump';
  busy: boolean;
  error: string | null;
  jumpedCheck: boolean;
  hasJingled: boolean;
  npcId?: string;
}

export interface InterrogationRequestPayload {
  mode: 'leader_grills_npc' | 'npc_leader_grills_player' | 'mp_advisor';
  message: string;
  history: { role: 'leader' | 'candidate'; text: string }[];
  gangName: string;
  candidateName: string;
  leaderName: string;
  currentScore: number;
  npcTraits?: {
    districtLabel: string;
    behavior: string;
    moneyKopecks: number;
    hasJingled: boolean;
    jumpedCheck: boolean;
    personaHint: string;
  };
}

export async function requestAiInterrogation(
  payload: InterrogationRequestPayload,
): Promise<InterrogationAiResult> {
  const res = await fetch('/api/interrogation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => null)) as
    | ({ ok?: boolean; error?: string } & Partial<InterrogationAiResult>)
    | null;

  if (!res.ok || !data?.ok || typeof data.reply !== 'string') {
    throw new Error(data?.error || `Ошибка ИИ-сервера (${res.status})`);
  }

  return {
    reply: data.reply,
    mood: data.mood ?? 'neutral',
    scoreDelta: typeof data.scoreDelta === 'number' ? data.scoreDelta : 0,
    advisorNote: data.advisorNote ?? '',
    decision: data.decision ?? 'continue',
  };
}
