import { formatMoney, GANG_NAMES, GangId, NpcProfile } from './npcSystem';

export type NpcChatAction =
  | 'none'
  | 'scared'
  | 'cocky'
  | 'give_money'
  | 'jump'
  | 'attack'
  | 'accept_pass'
  | 'reject_go'
  | 'start_raid'
  | 'rally_rink'
  | 'follow_player'
  | 'give_trust';

export type NpcTargetGang = GangId;

export interface NpcChatHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

export interface NpcChatContext {
  npc: NpcProfile;
  playerStatus: string;
  playerGangName: string | null;
  playerRankLabel: string | null;
  playerTrust: number;
  history: NpcChatHistoryItem[];
}

export interface NpcChatResult {
  reply: string;
  action: NpcChatAction;
  targetGang?: NpcTargetGang | null;
  mode: 'groq' | 'local';
}

const VALID_ACTIONS = new Set<NpcChatAction>([
  'none',
  'scared',
  'cocky',
  'give_money',
  'jump',
  'attack',
  'accept_pass',
  'reject_go',
  'start_raid',
  'rally_rink',
  'follow_player',
  'give_trust',
]);

const VALID_GANGS = new Set<NpcTargetGang>([
  'universam',
  'khadi_taktash',
  'razyezd',
  'chainiki',
  'dom_byta',
  'sovetskie',
  'tyap_lyap',
]);

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => text.includes(w));
}

export function generateLocalNpcReply(message: string, ctx: NpcChatContext): NpcChatResult {
  const t = message.toLowerCase().trim();
  const { npc } = ctx;
  const isPatsan = npc.role === 'patsan';
  const isSameGang = Boolean(npc.gangName && ctx.playerGangName === npc.gangName);
  const nick = npc.nickname ?? '';

  const wantsInsult = hasAny(t, [
    'лох', 'чмо', 'дебил', 'дурак', 'туп', 'нах', 'хуй', 'пизд', 'сук', 'бля',
    'ебл', 'урод', 'козёл', 'козел', 'тварь', 'мудак', 'гнид', 'ссыш', 'трус',
    'чё смотришь', 'че смотришь', 'уставился', 'попутал', 'заткнись', 'вали', 'пошёл', 'пошел',
  ]);
  const wantsFight = hasAny(t, [
    'удар', 'бью', 'вдарю', 'убью', 'вырублю', 'драть', 'драк', 'махач',
    'раз на раз', 'выйдем', 'набью', 'разобью', 'вмажу', 'щас получишь', 'по лицу',
  ]);
  const wantsMoney = hasAny(t, [
    'деньг', 'бабк', 'рубл', 'копе', 'мелоч', 'гони', 'скинь', 'отдай',
    'дай ', 'есть чё', 'есть че', 'есть деньги', 'карман', 'поделись',
  ]);
  const wantsJump = hasAny(t, ['прыг', 'попрыг', 'подпрыг', 'звенит', 'провер']);
  const wantsDistrict = hasAny(t, ['откуда', 'район', 'двор', 'где жив', 'чей']);
  const wantsPrishit = hasAny(t, ['пришит', 'пацан', 'чушпан', 'банд', 'группиров', 'скорлуп', 'улиц']);
  const wantsJoin = hasAny(t, ['пришить', 'прими', 'возьми', 'в банду', 'хочу к вам', 'попасть']);
  const wantsApology = hasAny(t, ['прости', 'извини', 'ладно', 'спокойно', 'мир', 'не трогаю', 'забей']);
  const wantsGreet = hasAny(t, ['привет', 'салам', 'здорово', 'здаров', 'хай', 'добр']);
  const wantsThanks = hasAny(t, ['спасибо', 'красава', 'уважаю', 'брат', 'чётко', 'четко', 'молодец']);

  const wantsRaid = hasAny(t, [
    'напали', 'побили', 'отпиз', 'наехал', 'рейд', 'стрелк', 'отомст', 'разнес', 'толпой',
    'собирай', 'сбор', 'на каток', 'пойдём бить', 'пойдем бить', 'разборк', 'гасить',
  ]);
  const mentionsRazyezd = hasAny(t, ['разъезд', 'разьезд', 'гараж']);
  const mentionsKhadi = hasAny(t, ['хади', 'такташ', 'тоннел', 'тунел']);
  const mentionsUni = hasAny(t, ['универсам', 'маг', 'каток']);
  const mentionsChainiki = hasAny(t, ['чайник', 'дк', 'ленин']);
  const mentionsDomByta = hasAny(t, ['дом быт', 'быт', 'побед', 'кино']);
  const mentionsSovetskie = hasAny(t, ['советск', 'школ']);
  const mentionsTyapLyap = hasAny(t, ['тяп', 'ляп', 'набереж', 'реч']);

  if (wantsRaid && isSameGang && isPatsan) {
    const targetGang: NpcTargetGang | null =
      mentionsRazyezd && npc.squadId !== 'razyezd'
        ? 'razyezd'
        : mentionsKhadi && npc.squadId !== 'khadi_taktash'
          ? 'khadi_taktash'
          : mentionsUni && npc.squadId !== 'universam'
            ? 'universam'
            : mentionsChainiki && npc.squadId !== 'chainiki'
              ? 'chainiki'
              : mentionsDomByta && npc.squadId !== 'dom_byta'
                ? 'dom_byta'
                : mentionsSovetskie && npc.squadId !== 'sovetskie'
                  ? 'sovetskie'
                  : mentionsTyapLyap && npc.squadId !== 'tyap_lyap'
                    ? 'tyap_lyap'
                    : null;
    if (targetGang) {
      const label = GANG_NAMES[targetGang];
      return {
        reply: `Всё, пацаны, сбор у своих! Погнали толпой на «${label}», разнесём!`,
        action: 'start_raid',
        targetGang,
        mode: 'local',
      };
    }
    return {
      reply: 'Понял тебя! Все свои на точку сбора, ща решим вопрос!',
      action: 'rally_rink',
      mode: 'local',
    };
  }

  if (wantsFight || wantsInsult) {
    if (isPatsan) {
      if (isSameGang) {
        return {
          reply: 'Э, тормози, мы ж с одной улицы! Остынь давай.',
          action: 'cocky',
          mode: 'local',
        };
      }
      return {
        reply: pick([
          'Ты как базаришь?! Ща ответишь за слова!',
          'Берега попутал? Ну держи!',
          'Всё, хватит болтать — получай!',
        ]),
        action: 'attack',
        mode: 'local',
      };
    }
    return {
      reply: pick([
        'П-прости... не бей, пожалуйста, я ничего не делал!',
        'Эй, тише, тише... я просто мимо шёл!',
        'Не трогай меня, ладно? Мне домой надо...',
      ]),
      action: 'scared',
      mode: 'local',
    };
  }

  if (wantsJump && !isPatsan) {
    if (npc.gaveMoney) {
      return {
        reply: 'Я же всё уже отдал, пусто у меня...',
        action: 'scared',
        mode: 'local',
      };
    }
    return {
      reply: pick(['Ладно, ладно, прыгаю...', 'Ой, хорошо, сейчас попрыгаю...']),
      action: 'jump',
      mode: 'local',
    };
  }

  if (wantsMoney) {
    if (isPatsan) {
      return {
        reply: pick([
          'Ты попутал?! У своих ищи, а не у меня!',
          'Чё?! Деньги у пацана спрашиваешь? Получай!',
        ]),
        action: 'attack',
        mode: 'local',
      };
    }
    if (npc.gaveMoney) {
      return {
        reply: 'Я же отдал всё, правда больше ни копейки нет!',
        action: 'scared',
        mode: 'local',
      };
    }
    if (npc.moneyKopecks > 0 && (npc.hasJingled || npc.behavior === 'give_honestly')) {
      return {
        reply: `Вот, держи ${formatMoney(npc.moneyKopecks)}, только не трогай!`,
        action: 'give_money',
        mode: 'local',
      };
    }
    if (npc.moneyKopecks > 0 && npc.behavior === 'lie_no_money') {
      return {
        reply: pick([
          'Нету... честно говорю, пусто в карманах!',
          'Клянусь, ни копейки с собой не взял...',
        ]),
        action: 'scared',
        mode: 'local',
      };
    }
    return {
      reply: 'Правда пусто, хоть выворачивай карманы.',
      action: 'scared',
      mode: 'local',
    };
  }

  if (wantsJoin && isPatsan) {
    if (npc.isLeader && npc.gangName) {
      if (isSameGang) {
        return {
          reply: `Ты уже наш, ${ctx.playerRankLabel ?? 'Скорлупа'}. Зарабатывай доверие на районе.`,
          action: 'none',
          mode: 'local',
        };
      }
      return {
        reply: 'К нам так просто не попадают. Жми заготовленный ответ на допросе — посмотрим, кто ты.',
        action: 'cocky',
        mode: 'local',
      };
    }
    return {
      reply: 'Это не ко мне, иди со старшим перетри.',
      action: 'none',
      mode: 'local',
    };
  }

  if (wantsDistrict) {
    if (isPatsan) {
      const cap = npc.districtLabel.charAt(0).toUpperCase() + npc.districtLabel.slice(1);
      return {
        reply: nick ? `${cap}, зовут ${nick}. А ты чей будешь?` : `${cap}. А сам откуда?`,
        action: 'cocky',
        mode: 'local',
      };
    }
    return {
      reply: `Я ${npc.districtLabel}... просто по делам иду.`,
      action: 'scared',
      mode: 'local',
    };
  }

  if (wantsPrishit) {
    if (isPatsan) {
      return {
        reply: npc.gangName
          ? `Да, пришит. «${npc.gangName}». Вопросы есть?`
          : `Пришит, ${npc.districtLabel}. А ты?`,
        action: 'cocky',
        mode: 'local',
      };
    }
    return {
      reply: pick([
        'Не-нет, не пришит я, я сам по себе...',
        'Чушпан я... не в группировке, правда.',
      ]),
      action: 'scared',
      mode: 'local',
    };
  }

  if (wantsApology) {
    return isPatsan
      ? {
          reply: pick(['Ладно, проехали. Не борзей больше.', 'Ну и правильно. Иди своей дорогой.']),
          action: 'none',
          mode: 'local',
        }
      : {
          reply: 'Фух... спасибо, я пойду тогда.',
          action: 'none',
          mode: 'local',
        };
  }

  if (wantsThanks || (isSameGang && wantsGreet)) {
    if (isSameGang) {
      return {
        reply: pick([
          `Здорово, ${ctx.playerRankLabel ?? 'брат'}. Всё ровно на районе.`,
          'Салам, свой! Если кто наедет — свистни.',
        ]),
        action: 'none',
        mode: 'local',
      };
    }
    return {
      reply: isPatsan ? 'Добро, держись ровно.' : 'Спасибо большое!',
      action: 'none',
      mode: 'local',
    };
  }

  if (wantsGreet) {
    if (isPatsan) {
      return {
        reply: pick([
          'Здорово. Ты сам откуда?',
          'Ну салам. Чё надо?',
          nick ? `Здорово, я ${nick}. По делу подошёл?` : 'Салам. По делу?',
        ]),
        action: 'none',
        mode: 'local',
      };
    }
    return {
      reply: pick(['П-привет...', 'Здравствуй... я просто мимо шёл.']),
      action: 'none',
      mode: 'local',
    };
  }

  return isPatsan
    ? {
        reply: pick([
          'Короче, по делу говори — чё надо?',
          'Не мямли, скажи нормально: откуда и зачем подошёл?',
          'Ну-ну, допустим. Дальше что?',
        ]),
        action: 'cocky',
        mode: 'local',
      }
    : {
        reply: pick([
          'Я... я не совсем понял, мне идти можно?',
          'Не знаю даже что сказать... я домой тороплюсь.',
          'Да я обычный, просто гуляю...',
        ]),
        action: 'scared',
        mode: 'local',
      };
}

export async function sendNpcFreeChat(
  message: string,
  ctx: NpcChatContext,
): Promise<NpcChatResult> {
  try {
    const res = await fetch('/api/npc-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        history: ctx.history.slice(-6),
        npc: {
          role: ctx.npc.role,
          isLeader: ctx.npc.isLeader,
          nickname: ctx.npc.nickname,
          districtLabel: ctx.npc.districtLabel,
          gangName: ctx.npc.gangName,
          expression: ctx.npc.expression,
          hasMoney: !ctx.npc.gaveMoney && ctx.npc.moneyKopecks > 0,
          moneyKopecks: ctx.npc.moneyKopecks,
          gaveMoney: ctx.npc.gaveMoney,
          hasJingled: ctx.npc.hasJingled,
          behavior: ctx.npc.behavior,
        },
        player: {
          status: ctx.playerStatus,
          gangName: ctx.playerGangName,
          rankLabel: ctx.playerRankLabel,
          trust: ctx.playerTrust,
        },
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        mode?: string;
        reply?: string;
        action?: string;
        targetGang?: string | null;
      };
      if (data.mode === 'groq' && typeof data.reply === 'string' && data.reply.trim()) {
        const act = VALID_ACTIONS.has(data.action as NpcChatAction)
          ? (data.action as NpcChatAction)
          : 'none';
        const tGang =
          typeof data.targetGang === 'string' && VALID_GANGS.has(data.targetGang as NpcTargetGang)
            ? (data.targetGang as NpcTargetGang)
            : null;
        return { reply: data.reply.trim(), action: act, targetGang: tGang, mode: 'groq' };
      }
    }
  } catch {
    // Network unavailable or server fallback — run local intent AI seamlessly!
  }
  return generateLocalNpcReply(message, ctx);
}
