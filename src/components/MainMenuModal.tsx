import { useCallback, useEffect, useState } from 'react';
import { Dices, Globe, Plus, RefreshCw, Shield, Swords, User, Users } from 'lucide-react';
import { createPublicServer, fetchPublicServers } from '../game/multiplayerClient';
import type { PublicServerInfo } from '../game/multiplayerTypes';
import { formatMoney } from '../game/npcSystem';
import { POGONYALO_PRESETS } from './PogonyaloModal';

interface MainMenuModalProps {
  open: boolean;
  initialNickname: string;
  savedGangName: string | null;
  savedStatus: string;
  savedMoneyKopecks: number;
  error: string | null;
  onClearError: () => void;
  onNicknameChange: (name: string) => void;
  onStartSolo: () => void;
  onJoinServer: (roomId: string, playerName: string) => void;
}

export function MainMenuModal({
  open,
  initialNickname,
  savedGangName,
  savedStatus,
  savedMoneyKopecks,
  error,
  onClearError,
  onNicknameChange,
  onStartSolo,
  onJoinServer,
}: MainMenuModalProps) {
  const [nickname, setNickname] = useState(initialNickname);
  const [servers, setServers] = useState<PublicServerInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchErr, setFetchErr] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPvp, setNewPvp] = useState(true);
  const [newMax, setNewMax] = useState(12);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setNickname(initialNickname);
  }, [initialNickname]);

  const loadServers = useCallback(async () => {
    setLoading(true);
    setFetchErr(null);
    try {
      const list = await fetchPublicServers();
      setServers(list);
    } catch {
      setFetchErr('Не удалось загрузить список серверов');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setJoiningId(null);
      return;
    }
    void loadServers();
    const timer = window.setInterval(() => {
      void loadServers();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [open, loadServers]);

  useEffect(() => {
    if (error) setJoiningId(null);
  }, [error]);

  if (!open) return null;

  const trimmedNick = nickname.trim().slice(0, 20) || 'Пацан';

  const handleJoin = (roomId: string) => {
    onClearError();
    setJoiningId(roomId);
    onNicknameChange(trimmedNick);
    onJoinServer(roomId, trimmedNick);
  };

  const handleCreateServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setFetchErr(null);
    onClearError();
    try {
      const created = await createPublicServer({
        name: newName.trim() || `Двор · ${trimmedNick}`,
        pvpEnabled: newPvp,
        maxPlayers: newMax,
      });
      setNewName('');
      setCreateOpen(false);
      await loadServers();
      handleJoin(created.id);
    } catch (err) {
      setFetchErr(err instanceof Error ? err.message : 'Ошибка создания сервера');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      style={{
        background:
          'linear-gradient(135deg, rgba(10,15,22,0.82) 0%, rgba(14,20,29,0.68) 55%, rgba(20,16,14,0.78) 100%)',
        backdropFilter: 'blur(3px)',
      }}
    >
      <div
        className="w-full max-w-4xl border border-white/15 text-[#eef3f8] shadow-2xl my-auto overflow-hidden"
        style={{ background: 'rgba(11, 16, 23, 0.92)', borderRadius: '6px' }}
      >
        {/* Top Editorial Banner */}
        <div className="px-5 py-4 sm:px-7 sm:py-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-end justify-between gap-3 bg-white/[0.02]">
          <div>
            <div className="text-[11px] font-mono-tab uppercase tracking-[0.22em] text-[#d9a268]">
              Татарская АССР · Зима 1989
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-wide text-white mt-0.5 leading-none">
              КАЗАНЬ 1989
            </h1>
            <p className="text-xs sm:text-sm text-[#9bb0c4] mt-1">
              Улицы, группировки, каток «Универсам», стрелки и сетевые PvP-махачи
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#c7d4e2] font-mono-tab">
            <div
              className="px-2.5 py-1.5 border border-white/15 bg-white/[0.03]"
              style={{ borderRadius: '4px' }}
            >
              {savedGangName ? `«${savedGangName}»` : savedStatus} ·{' '}
              <span className="text-[#9fd4a8]">{formatMoney(savedMoneyKopecks)}</span>
            </div>
          </div>
        </div>

        {/* Main 2-Column Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Nickname & Solo CTA */}
          <div className="lg:col-span-5 p-5 sm:p-6 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-mono-tab uppercase tracking-wider text-[#9cb0c4] mb-1.5">
                  <User className="w-3.5 h-3.5 text-[#d9a268]" />
                  <span>Выбор погоняла</span>
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    maxLength={20}
                    value={nickname}
                    onChange={(e) => {
                      setNickname(e.target.value);
                      onNicknameChange(e.target.value);
                    }}
                    placeholder="Например, Марат"
                    className="flex-1 min-w-0 px-3 py-2 text-sm bg-[#0b1017] border border-white/20 text-white focus:outline-none focus:border-[#d9a268]"
                    style={{ borderRadius: '4px' }}
                  />
                  <button
                    type="button"
                    title="Случайное погоняло"
                    onClick={() => {
                      const pool = POGONYALO_PRESETS.filter((p) => p !== nickname.trim());
                      const pick = pool[Math.floor(Math.random() * pool.length)] ?? POGONYALO_PRESETS[0];
                      setNickname(pick);
                      onNicknameChange(pick);
                    }}
                    className="px-2.5 py-2 border border-white/20 bg-white/[0.04] hover:bg-white/[0.1] text-[#d9a268] cursor-pointer"
                    style={{ borderRadius: '4px' }}
                  >
                    <Dices className="w-4 h-4" />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {POGONYALO_PRESETS.slice(0, 10).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setNickname(preset);
                        onNicknameChange(preset);
                      }}
                      className={`px-1.5 py-0.5 text-[10px] border transition-colors cursor-pointer ${
                        nickname.trim() === preset
                          ? 'border-[#d9a268] bg-[#d9a268]/25 text-[#fff2dc]'
                          : 'border-white/12 bg-white/[0.03] text-[#9cb0c4] hover:text-white hover:bg-white/[0.08]'
                      }`}
                      style={{ borderRadius: '3px' }}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onNicknameChange(trimmedNick);
                  onStartSolo();
                }}
                className="w-full py-3 px-4 text-left border border-[#d9a268]/60 bg-[#d9a268]/15 hover:bg-[#d9a268]/25 transition-colors cursor-pointer"
                style={{ borderRadius: '4px' }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg tracking-wide text-[#ffe8cc]">
                    ОДИНОЧНАЯ ИГРА
                  </span>
                  <span className="text-[11px] font-mono-tab text-[#f0be7a]">ОФФЛАЙН</span>
                </div>
                <div className="text-xs text-[#cbb89e] mt-0.5">
                  Сюжет районов, пришивание, стрелки с NPC, скорая и милиция
                </div>
              </button>
            </div>

            <div
              className="p-3 border border-white/10 bg-white/[0.02] text-[11px] leading-relaxed text-[#95a8bb]"
              style={{ borderRadius: '4px' }}
            >
              <div className="text-[#dce5ee] font-medium mb-1">Правила PvP на серверах</div>
              Кулаки, арматура, доска, бутылка, пинок <span className="font-mono-tab text-[#f0be7a]">[Z]</span> и снежки работают по другим игрокам на PvP-серверах. Блок{' '}
              <span className="font-mono-tab text-[#f0be7a]">[ПКМ]</span> срезает 65% урона.
            </div>
          </div>

          {/* Right Column: Public Servers & Custom Room Creation */}
          <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#74c69d]" />
                <h2 className="font-display text-lg tracking-wide text-white">
                  ПУБЛИЧНЫЕ СЕРВЕРЫ
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadServers()}
                  disabled={loading}
                  className="px-2.5 py-1.5 text-xs border border-white/15 text-[#c8d4e0] hover:text-white hover:bg-white/5 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  style={{ borderRadius: '4px' }}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Обновить</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen((v) => !v)}
                  className="px-2.5 py-1.5 text-xs border border-[#74c69d]/50 bg-[#74c69d]/15 text-[#c7f2d8] hover:bg-[#74c69d]/25 flex items-center gap-1 cursor-pointer"
                  style={{ borderRadius: '4px' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Создать свой</span>
                </button>
              </div>
            </div>

            {(error || fetchErr) && (
              <div
                className="px-3 py-2 text-xs border border-red-500/50 bg-red-950/50 text-red-200"
                style={{ borderRadius: '4px' }}
              >
                {error ?? fetchErr}
              </div>
            )}

            {createOpen && (
              <form
                onSubmit={handleCreateServer}
                className="p-3 border border-[#74c69d]/40 bg-[#0d1815] space-y-2.5"
                style={{ borderRadius: '4px' }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    maxLength={32}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Название комнаты (напр. Замес у ДК)"
                    className="sm:col-span-6 px-2.5 py-1.5 text-xs bg-[#0b1017] border border-white/20 text-white focus:outline-none focus:border-[#74c69d]"
                    style={{ borderRadius: '4px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setNewPvp((v) => !v)}
                    className={`sm:col-span-3 px-2.5 py-1.5 text-xs font-mono-tab border cursor-pointer ${
                      newPvp
                        ? 'border-red-500/60 bg-red-950/50 text-red-200'
                        : 'border-emerald-500/60 bg-emerald-950/50 text-emerald-200'
                    }`}
                    style={{ borderRadius: '4px' }}
                  >
                    {newPvp ? 'PvP ВКЛ' : 'МИРНЫЙ'}
                  </button>
                  <select
                    value={newMax}
                    onChange={(e) => setNewMax(Number(e.target.value))}
                    className="sm:col-span-3 px-2 py-1.5 text-xs font-mono-tab bg-[#0b1017] border border-white/20 text-white focus:outline-none"
                    style={{ borderRadius: '4px' }}
                  >
                    <option value={6}>6 мест</option>
                    <option value={12}>12 мест</option>
                    <option value={20}>20 мест</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="px-3 py-1 text-xs text-[#9cb0c4] hover:text-white cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="px-3.5 py-1 text-xs font-medium bg-[#2f6a5a] hover:bg-[#3a806d] text-white cursor-pointer disabled:opacity-50"
                    style={{ borderRadius: '4px' }}
                  >
                    {creating ? 'Создаём...' : 'Открыть и войти'}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {servers.length === 0 && !loading && (
                <div className="py-8 text-center text-xs text-[#889db2] border border-white/10" style={{ borderRadius: '4px' }}>
                  Публичные серверы не найдены
                </div>
              )}
              {servers.map((srv) => {
                const full = srv.playerCount >= srv.maxPlayers;
                const isJoining = joiningId === srv.id;
                return (
                  <div
                    key={srv.id}
                    className="px-3.5 py-2.5 border border-white/12 bg-white/[0.03] hover:bg-white/[0.06] flex items-center justify-between gap-3 transition-colors"
                    style={{ borderRadius: '4px' }}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm text-white truncate">
                          {srv.name}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-mono-tab border inline-flex items-center gap-1 ${
                            srv.pvpEnabled
                              ? 'border-red-500/45 bg-red-950/50 text-red-200'
                              : 'border-emerald-500/45 bg-emerald-950/50 text-emerald-200'
                          }`}
                          style={{ borderRadius: '3px' }}
                        >
                          {srv.pvpEnabled ? (
                            <>
                              <Swords className="w-2.5 h-2.5" />
                              <span>PvP</span>
                            </>
                          ) : (
                            <>
                              <Shield className="w-2.5 h-2.5" />
                              <span>Мирный</span>
                            </>
                          )}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#8fa5ba] truncate mt-0.5">
                        {srv.districtHint}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center gap-1 text-xs font-mono-tab text-[#c5d4e2]">
                        <Users className="w-3.5 h-3.5 text-[#7c94ab]" />
                        <span>
                          {srv.playerCount}/{srv.maxPlayers}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={full || isJoining}
                        onClick={() => handleJoin(srv.id)}
                        className="px-3 py-1.5 text-xs font-medium bg-[#274c6b] hover:bg-[#326187] text-white disabled:opacity-45 cursor-pointer"
                        style={{ borderRadius: '4px' }}
                      >
                        {isJoining ? 'Вход...' : full ? 'Полон' : 'Войти'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
