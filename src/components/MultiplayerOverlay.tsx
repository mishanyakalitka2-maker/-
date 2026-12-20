import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, Shield, Swords, Trophy, Users, X } from 'lucide-react';
import type { PublicServerInfo, RemotePlayerState, RoomChatMessage } from '../game/multiplayerTypes';

interface MultiplayerOverlayProps {
  connected: boolean;
  selfId: string | null;
  server: PublicServerInfo | null;
  players: RemotePlayerState[];
  chat: RoomChatMessage[];
  pvpKills: number;
  pvpDeaths: number;
  chatOpen: boolean;
  scoreboardOpen: boolean;
  mobileMode: boolean;
  onToggleChat: () => void;
  onToggleScoreboard: () => void;
  onSendChat: (text: string) => void;
  onCloseChat: () => void;
  onCloseScoreboard: () => void;
}

export function MultiplayerOverlay({
  connected,
  selfId,
  server,
  players,
  chat,
  pvpKills,
  pvpDeaths,
  chatOpen,
  scoreboardOpen,
  mobileMode,
  onToggleChat,
  onToggleScoreboard,
  onSendChat,
  onCloseChat,
  onCloseScoreboard,
}: MultiplayerOverlayProps) {
  const [draft, setDraft] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (chatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [chatOpen, chat.length]);

  if (!connected || !server) return null;

  const sortedPlayers = [...players].sort((a, b) => {
    if (b.kills !== a.kills) return b.kills - a.kills;
    return a.deaths - b.deaths;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onSendChat(clean);
    setDraft('');
  };

  return (
    <>
      {/* Compact Room Badge & Quick Chat / Scoreboard Buttons below top-right Minimap */}
      <div className="fixed top-[112px] sm:top-[150px] right-3 sm:right-4 z-20 flex flex-col items-end gap-1.5">
        <div
          className="px-2.5 py-1.5 border border-white/15 text-right max-w-[190px] sm:max-w-[230px]"
          style={{ background: 'rgba(12, 17, 24, 0.88)', borderRadius: '4px' }}
        >
          <div className="flex items-center justify-end gap-1.5 text-[11px] font-medium text-white truncate">
            {server.pvpEnabled ? (
              <Swords className="w-3 h-3 text-red-400 shrink-0" />
            ) : (
              <Shield className="w-3 h-3 text-emerald-400 shrink-0" />
            )}
            <span className="truncate">{server.name}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-end gap-2 text-[10px] font-mono-tab text-[#9cb0c4]">
            <span className="inline-flex items-center gap-1">
              <Users className="w-2.5 h-2.5" />
              {players.length}/{server.maxPlayers}
            </span>
            <span className={server.pvpEnabled ? 'text-red-300' : 'text-emerald-300'}>
              {server.pvpEnabled ? 'PvP' : 'Мир'}
            </span>
            <span className="text-[#f0be7a]">
              {pvpKills}/{pvpDeaths}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleChat}
            className={`px-2 py-1 text-[11px] border flex items-center gap-1 cursor-pointer transition-colors ${
              chatOpen
                ? 'border-[#d9a268]/70 bg-[#d9a268]/20 text-white'
                : 'border-white/15 bg-[#0c1118]/85 text-[#c8d4e0] hover:text-white'
            }`}
            style={{ borderRadius: '4px' }}
            title="Чат комнаты (Y)"
          >
            <MessageSquare className="w-3 h-3" />
            <span>{mobileMode ? 'Чат' : 'Чат [Y]'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleScoreboard}
            className={`px-2 py-1 text-[11px] border flex items-center gap-1 cursor-pointer transition-colors ${
              scoreboardOpen
                ? 'border-[#d9a268]/70 bg-[#d9a268]/20 text-white'
                : 'border-white/15 bg-[#0c1118]/85 text-[#c8d4e0] hover:text-white'
            }`}
            style={{ borderRadius: '4px' }}
            title="Таблица игроков (Tab)"
          >
            <Trophy className="w-3 h-3" />
            <span>{mobileMode ? 'Счёт' : '[Tab]'}</span>
          </button>
        </div>
      </div>

      {/* Live Passive Chat Preview (last 3 messages when chat drawer is closed) */}
      {!chatOpen && chat.length > 0 && !mobileMode && (
        <div className="pointer-events-none fixed left-4 bottom-20 z-10 w-72 space-y-1">
          {chat.slice(-3).map((m) => (
            <div
              key={m.id}
              className="px-2.5 py-1 text-[11px] leading-snug border border-white/10 text-[#e4ecf3]"
              style={{ background: 'rgba(12, 17, 24, 0.72)', borderRadius: '4px' }}
            >
              {m.system ? (
                <span className="text-[#f0be7a]">{m.text}</span>
              ) : (
                <>
                  <span className="font-semibold text-[#74c69d]">{m.senderName}: </span>
                  <span>{m.text}</span>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Interactive Room Chat Panel */}
      {chatOpen && (
        <div
          className={`fixed z-30 border border-white/20 flex flex-col ${
            mobileMode ? 'left-3 right-3 bottom-16 max-h-60' : 'left-4 bottom-20 w-80 max-h-72'
          }`}
          style={{ background: 'rgba(11, 16, 23, 0.94)', borderRadius: '6px' }}
        >
          <div className="px-3 py-1.5 border-b border-white/10 flex items-center justify-between text-xs">
            <span className="font-medium text-[#e4ecf3]">Чат · {server.name}</span>
            <button
              type="button"
              onClick={onCloseChat}
              className="p-0.5 text-[#9cb0c4] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5 text-xs">
            {chat.length === 0 && (
              <div className="text-[#7c92a8] text-[11px]">Сообщений пока нет</div>
            )}
            {chat.map((m) => (
              <div key={m.id} className="leading-snug break-words">
                {m.system ? (
                  <span className="text-[#f0be7a] text-[11px]">{m.text}</span>
                ) : (
                  <>
                    <span className="font-semibold text-[#84d8ad]">
                      {m.senderName}
                      {m.gangName ? ` [${m.gangName}]` : ''}:
                    </span>{' '}
                    <span className="text-[#e6edf5]">{m.text}</span>
                  </>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleSubmit} className="p-2 border-t border-white/10 flex gap-1.5">
            <input
              ref={inputRef}
              type="text"
              maxLength={160}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Написать в район..."
              className="flex-1 px-2.5 py-1 text-xs bg-[#080c11] border border-white/15 text-white focus:outline-none focus:border-[#d9a268]"
              style={{ borderRadius: '4px' }}
            />
            <button
              type="submit"
              className="px-2.5 py-1 bg-[#274c6b] hover:bg-[#326187] text-white cursor-pointer"
              style={{ borderRadius: '4px' }}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* PvP Player Scoreboard Modal ([Tab]) */}
      {scoreboardOpen && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/50"
          onClick={onCloseScoreboard}
        >
          <div
            className="w-full max-w-lg border border-white/20 text-[#eef3f8] overflow-hidden"
            style={{ background: 'rgba(11, 16, 23, 0.96)', borderRadius: '6px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono-tab uppercase tracking-widest text-[#d9a268]">
                  {server.pvpEnabled ? 'PvP Схватка' : 'Мирный сервер'} · {players.length}/{server.maxPlayers}
                </div>
                <h3 className="font-display text-xl text-white">{server.name}</h3>
              </div>
              <button
                type="button"
                onClick={onCloseScoreboard}
                className="p-1 text-[#9cb0c4] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10px] font-mono-tab uppercase text-[#8ba1b7] bg-white/[0.02]">
                  <tr>
                    <th className="px-4 py-2">Игрок</th>
                    <th className="px-3 py-2">Группировка</th>
                    <th className="px-3 py-2 text-right">HP</th>
                    <th className="px-3 py-2 text-right">Фраги</th>
                    <th className="px-4 py-2 text-right">Нокауты</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {sortedPlayers.map((p) => {
                    const isSelf = p.id === selfId;
                    return (
                      <tr key={p.id} className={isSelf ? 'bg-[#d9a268]/10' : ''}>
                        <td className="px-4 py-2 font-medium text-white">
                          {p.name}
                          {isSelf && (
                            <span className="ml-1.5 text-[10px] font-mono-tab text-[#f0be7a]">(ты)</span>
                          )}
                          {p.knockedOut && (
                            <span className="ml-1.5 text-[10px] font-mono-tab text-red-400">KO</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-[#cbd6e2]">
                          {p.gangName ? `«${p.gangName}»` : 'Уличный'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tab text-[#9fd4a8]">
                          {Math.round(p.hp)}/{p.maxHp}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tab text-[#f0be7a] font-semibold">
                          {p.kills}
                        </td>
                        <td className="px-4 py-2 text-right font-mono-tab text-[#9cb0c4]">
                          {p.deaths}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
