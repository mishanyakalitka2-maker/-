import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  CloudSnow,
  Map as MapIcon,
  RotateCcw,
  Shield,
  Smartphone,
  Sun,
  Sunset,
  Moon,
  Volume2,
  VolumeX,
  Wind,
  RefreshCw,
  LogOut,
  Tag,
} from 'lucide-react';
import { KazanEngine, HudSnapshot } from './game/KazanEngine';
import { formatMoney, GangId } from './game/npcSystem';
import { WEAPON_DEFS, WeaponId } from './game/gameTypes';
import {
  DISTRICTS,
  PlaqueInfo,
  RIVER_START_Z,
  ROADS,
  SurfaceType,
  TimeOfDay,
  ICE_RINK_BOUNDS,
  TUNNEL_BOUNDS,
} from './game/worldData';
import { CityMapModal } from './components/CityMapModal';
import { NpcDialogueBox } from './components/NpcDialogueBox';
import { HeartbeatMiniGame } from './components/HeartbeatMiniGame';
import { ShopModal } from './components/ShopModal';
import { GangCommandModal } from './components/GangCommandModal';
import { ArcadeMiniGame } from './components/ArcadeMiniGame';
import { StrelkaSetupModal } from './components/StrelkaSetupModal';
import { MobileControls } from './components/MobileControls';
import { MainMenuModal } from './components/MainMenuModal';
import { MultiplayerOverlay } from './components/MultiplayerOverlay';
import { PogonyaloModal } from './components/PogonyaloModal';
import { InterrogationModal } from './components/InterrogationModal';

const SURFACE_LABELS: Record<SurfaceType, string> = {
  snow: 'Снег',
  asphalt: 'Асфальт',
  ice: 'Лёд (скользко)',
  concrete: 'Бетон',
  tunnel: 'Тоннель',
};

const INITIAL_HUD: HudSnapshot = {
  x: 0,
  z: 24,
  yaw: 0,
  pitch: -0.05,
  speed: 0,
  district: DISTRICTS[0],
  surface: 'snow',
  pointerLocked: false,
  crouching: false,
  status: 'Чушпан',
  gangId: null,
  gangName: null,
  rankLabel: null,
  trust: 0,
  rankMinTrust: 0,
  nextRankTrust: null,
  moneyKopecks: 0,
  hp: 100,
  maxHp: 100,
  hitFlash: 0,
  knockedOut: false,
  inHospital: false,
  hospitalLoss: 0,
  fistsEquipped: false,
  activeWeapon: 'fists',
  ownedWeapons: ['fists', 'snowball'],
  bottleCount: 1,
  seedsCount: 1,
  bandageCount: 0,
  cigarettesCount: 1,
  beerCount: 0,
  ownedOutfits: ['default'],
  equippedOutfit: 'default',
  hasCassette: false,
  hasUshanka: false,
  blocking: false,
  nearbyNpcId: null,
  nearbyNpcNickname: null,
  nearbyNpcTrust: null,
  nearbyIsLeader: false,
  nearbyLeaderGang: null,
  nearbyPrompt: null,
  activeNpcNickname: null,
  dialogue: null,
  shoutLine: null,
  nearbyPlaque: null,
  weather: 'snow',
  autoCycle: false,
  timeOfDay: 'sunset',
  heat: 0,
  policeActive: false,
  boomboxPlaying: false,
  openShop: null,
  arcadeOpen: false,
  raidActive: false,
  exileHud: null,
  strelkaHud: null,
  gangFollowActive: false,
  gameMinutes: 16 * 60 + 15,
  gameTimeStr: '16:15',
  watchCheckActive: false,
  strelkaDraftNpc: null,
  personalDuelHud: null,
  radarDots: [],
  zeroTrustCandidates: [],
  menuOpen: true,
  playerNickname: 'Пацан',
  multiplayerConnected: false,
  multiplayerSelfId: null,
  multiplayerServer: null,
  multiplayerPlayers: [],
  multiplayerChat: [],
  pvpKills: 0,
  pvpDeaths: 0,
  multiplayerError: null,
  incomingGangJoinReq: null,
  nearbyRemoteLeader: null,
  interrogationSession: null,
};

function toMini(val: number) {
  return ((val + 225) / 450) * 100;
}

function detectIsMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobileUa =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const coarseNoHover = Boolean(
    window.matchMedia?.('(pointer: coarse) and (hover: none)').matches,
  );
  return isMobileUa || coarseNoHover;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KazanEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [mapOpen, setMapOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileMode, setMobileMode] = useState<boolean>(() => detectIsMobileDevice());
  const [dockOpen, setDockOpen] = useState<boolean>(() => !detectIsMobileDevice());
  const [timeMode, setTimeMode] = useState<TimeOfDay>('sunset');
  const [muted, setMuted] = useState(false);
  const [activePlaque, setActivePlaque] = useState<PlaqueInfo | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [pogonyaloOpen, setPogonyaloOpen] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse) and (hover: none)');
    if (!mq) return;
    const onChange = () => {
      const mobile = detectIsMobileDevice();
      setMobileMode(mobile);
      if (mobile) setDockOpen(false);
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const handleTouchMoveInput = useCallback((forward: number, right: number, sprint: boolean) => {
    engineRef.current?.setTouchMove(forward, right, sprint);
  }, []);
  const handleTouchBlockInput = useCallback((active: boolean) => {
    engineRef.current?.setTouchBlock(active);
  }, []);

  useEffect(() => {
    if (hud.menuOpen || !hud.multiplayerConnected) {
      setChatOpen(false);
      setScoreboardOpen(false);
    }
  }, [hud.menuOpen, hud.multiplayerConnected]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.code === 'Escape' && chatOpen) setChatOpen(false);
        return;
      }
      if (hud.menuOpen) return;
      if (
        e.code === 'KeyG' &&
        !hud.knockedOut &&
        !hud.inHospital &&
        !hud.dialogue &&
        !hud.openShop &&
        !hud.arcadeOpen &&
        !hud.strelkaDraftNpc
      ) {
        setCmdOpen((prev) => {
          const next = !prev;
          if (next) engineRef.current?.unlockPointer();
          return next;
        });
      } else if (e.code === 'KeyY' && hud.multiplayerConnected && !hud.knockedOut && !hud.inHospital && !hud.dialogue) {
        e.preventDefault();
        setChatOpen((prev) => {
          const next = !prev;
          if (next) engineRef.current?.unlockPointer();
          return next;
        });
      } else if (e.code === 'Tab' && hud.multiplayerConnected && !hud.knockedOut && !hud.inHospital) {
        e.preventDefault();
        setScoreboardOpen((prev) => !prev);
      } else if (e.code === 'Escape') {
        if (cmdOpen) setCmdOpen(false);
        if (pogonyaloOpen) setPogonyaloOpen(false);
        if (chatOpen) setChatOpen(false);
        if (scoreboardOpen) setScoreboardOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    cmdOpen,
    pogonyaloOpen,
    chatOpen,
    scoreboardOpen,
    hud.menuOpen,
    hud.multiplayerConnected,
    hud.knockedOut,
    hud.inHospital,
    hud.dialogue,
    hud.openShop,
    hud.arcadeOpen,
    hud.strelkaDraftNpc,
  ]);

  const handleResetClick = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = window.setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    setConfirmReset(false);
    engineRef.current?.resetProgress();
  };

  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const engine = new KazanEngine({
      mountEl,
      onHudUpdate: (snap) => {
        setHud(snap);
      },
      onInspectPlaque: (plaque) => {
        setActivePlaque(plaque);
      },
      onToggleMap: () => {
        setMapOpen((prev) => {
          const next = !prev;
          if (next) engine.unlockPointer();
          return next;
        });
      },
      onToggleHud: () => {
        setDockOpen((prev) => !prev);
      },
    });
    engineRef.current = engine;

    return () => {
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!activePlaque) return;
    const t = window.setTimeout(() => setActivePlaque(null), 6000);
    return () => window.clearTimeout(t);
  }, [activePlaque]);

  const handleTimeChange = (mode: TimeOfDay) => {
    setTimeMode(mode);
    engineRef.current?.setTimeOfDay(mode);
  };

  const handleMuteToggle = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const headingDeg = (-hud.yaw * 180) / Math.PI;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0e141b]">
      {/* Dedicated WebGL Mount Container — click anywhere to lock mouse */}
      <div
        ref={mountRef}
        className="w-full h-full cursor-crosshair"
      />

      {/* Main Menu & Public Servers Browser */}
      <MainMenuModal
        open={hud.menuOpen}
        initialNickname={hud.playerNickname}
        savedGangName={hud.gangName}
        savedStatus={hud.status}
        savedMoneyKopecks={hud.moneyKopecks}
        error={hud.multiplayerError}
        onClearError={() => engineRef.current?.clearMultiplayerError()}
        onNicknameChange={(n) => engineRef.current?.setPlayerNickname(n)}
        onStartSolo={() => engineRef.current?.startSoloPlay()}
        onJoinServer={(roomId, nick) => engineRef.current?.joinPublicServer(roomId, nick)}
      />

      {/* Top-Left Status & District Corner (Status: Чушпан + Money) */}
      {!hud.menuOpen && (
      <div className="pointer-events-none fixed top-3 left-3 sm:top-4 sm:left-4 z-10 max-w-[235px] sm:max-w-[360px]">
        <div
          className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 border border-white/15"
          style={{ background: 'rgba(12, 17, 24, 0.86)', borderRadius: '4px' }}
        >
          <div className="flex items-baseline gap-2">
            <span className="font-display text-lg font-semibold tracking-wide text-[#f4f7fa]">
              Казань 1989
            </span>
            <span className="text-[#6e8296]" aria-hidden="true">·</span>
            <span className="text-xs font-medium text-[#d9a268] truncate">
              {hud.district.shortName}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#e4ecf3]">
            <span>
              Статус:{' '}
              <strong className="font-semibold text-[#f5f8fb]">
                {hud.rankLabel ? `${hud.status} · ${hud.rankLabel}` : hud.status}
              </strong>
            </span>
            <span className="text-[#6e8296]" aria-hidden="true">·</span>
            <span className="font-mono-tab text-[#9fd4a8]">
              {formatMoney(hud.moneyKopecks)}
            </span>
            <button
              type="button"
              onClick={() => {
                engineRef.current?.unlockPointer();
                setPogonyaloOpen(true);
              }}
              title="Выбрать или сменить погоняло"
              className="pointer-events-auto inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#d9a268]/40 bg-[#d9a268]/10 hover:bg-[#d9a268]/22 text-[10px] text-[#f4cfa0] transition-colors cursor-pointer"
              style={{ borderRadius: '3px' }}
            >
              <Tag className="w-2.5 h-2.5" />
              <span>{hud.playerNickname}</span>
            </button>
          </div>

          {hud.gangName && (
            <div className="mt-1 flex items-center gap-2">
              <span className="text-[10px] text-[#e0b06e] whitespace-nowrap">
                {hud.gangName}
              </span>
              <div
                className="w-24 h-1.5 overflow-hidden border border-white/15"
                style={{ background: 'rgba(255,255,255,0.08)', borderRadius: '2px' }}
              >
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.min(100, hud.trust)}%`,
                    background: '#e0a54e',
                  }}
                />
              </div>
              <span className="text-[10px] font-mono-tab text-[#d4c4a8]">
                {hud.trust}%
              </span>
            </div>
          )}

          {/* Player Health Bar */}
          <div className="mt-1.5 flex items-center gap-2">
            <div
              className="w-28 h-2 overflow-hidden border border-white/15"
              style={{ background: 'rgba(255,255,255,0.08)', borderRadius: '2px' }}
            >
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100))}%`,
                  background:
                    hud.hp > 55 ? '#cf4242' : hud.hp > 25 ? '#d96934' : '#ff2e2e',
                }}
              />
            </div>
            <span className="text-[10px] font-mono-tab text-[#d4dce5]">
              {hud.hp} HP
            </span>
          </div>

          {/* Police Heat / Wanted Bar */}
          {(hud.heat > 0 || hud.policeActive) && (
            <div className="mt-1.5 flex items-center gap-2">
              <span className={`text-[10px] font-mono-tab ${hud.policeActive ? 'text-blue-300 animate-pulse' : 'text-amber-300'}`}>
                {hud.policeActive ? 'ОБЛАВА' : 'Розыск'}
              </span>
              <div
                className="w-24 h-1.5 overflow-hidden border border-blue-400/40"
                style={{ background: 'rgba(255,255,255,0.08)', borderRadius: '2px' }}
              >
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${hud.heat}%`,
                    background: hud.policeActive ? '#3b82f6' : '#f59e0b',
                  }}
                />
              </div>
              <span className="text-[10px] font-mono-tab text-[#b8c7d9]">
                {hud.heat}%
              </span>
            </div>
          )}

          {/* Compact weapon hotbar & consumables (tap/click works on phone too) */}
          <div className="pointer-events-auto mt-1.5 flex flex-wrap items-center gap-1 text-[10px] font-mono-tab">
            {(['fists', 'rebar', 'board', 'bottle', 'snowball'] as WeaponId[]).map((wId) => {
              const owned = hud.ownedWeapons.includes(wId);
              if (!owned) return null;
              const active = hud.activeWeapon === wId && hud.fistsEquipped;
              const def = WEAPON_DEFS[wId];
              return (
                <button
                  key={wId}
                  type="button"
                  onClick={() => engineRef.current?.selectWeapon(wId)}
                  className={`px-1.5 py-0.5 rounded border cursor-pointer transition-colors ${
                    active
                      ? 'border-[#f0be7a] bg-[#f0be7a]/20 text-[#fff1d6]'
                      : 'border-white/15 bg-white/[0.04] text-[#9cb0c4] hover:text-white'
                  }`}
                >
                  {mobileMode ? '' : `[${def.key}] `}{def.shortLabel}{wId === 'bottle' ? `×${hud.bottleCount}` : ''}
                </button>
              );
            })}
            {hud.seedsCount > 0 && (
              <button
                type="button"
                onClick={() => engineRef.current?.useSeeds()}
                className="px-1.5 py-0.5 rounded border border-emerald-500/35 bg-emerald-950/55 text-emerald-200 hover:bg-emerald-900/65 cursor-pointer"
              >
                {mobileMode ? '' : '[C] '}Сем×{hud.seedsCount}
              </button>
            )}
            {hud.bandageCount > 0 && (
              <button
                type="button"
                onClick={() => engineRef.current?.useBandage()}
                className="px-1.5 py-0.5 rounded border border-emerald-500/35 bg-emerald-950/55 text-emerald-200 hover:bg-emerald-900/65 cursor-pointer"
              >
                {mobileMode ? '' : '[V] '}Бинт×{hud.bandageCount}
              </button>
            )}
            {hud.cigarettesCount > 0 && (
              <button
                type="button"
                onClick={() => engineRef.current?.useCigarettes()}
                className="px-1.5 py-0.5 rounded border border-amber-500/35 bg-amber-950/55 text-amber-200 hover:bg-amber-900/65 cursor-pointer"
              >
                {mobileMode ? '' : '[I] '}Сиг×{hud.cigarettesCount}
              </button>
            )}
            {hud.beerCount > 0 && (
              <button
                type="button"
                onClick={() => engineRef.current?.useBeer()}
                className="px-1.5 py-0.5 rounded border border-yellow-500/35 bg-yellow-950/55 text-yellow-200 hover:bg-yellow-900/65 cursor-pointer"
              >
                {mobileMode ? '' : '[O] '}Пиво×{hud.beerCount}
              </button>
            )}
          </div>

          <div className="mt-1 flex items-center gap-2 text-[11px] text-[#9cb0c4] font-mono-tab">
            <span>{SURFACE_LABELS[hud.surface]}</span>
            <span aria-hidden="true">/</span>
            <span>X:{Math.round(hud.x)} Z:{Math.round(hud.z)}</span>
            {hud.crouching && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-[#e2c28a]">Присед</span>
              </>
            )}
            {hud.fistsEquipped && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-[#e88a6a]">
                  {hud.blocking ? 'Блок' : WEAPON_DEFS[hud.activeWeapon].shortLabel}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Compact Top-Right Minimap (click opens reference map) */}
      {!hud.menuOpen && (
      <button
        type="button"
        onClick={() => {
          engineRef.current?.unlockPointer();
          setMapOpen(true);
        }}
        className="fixed top-3 right-3 sm:top-4 sm:right-4 z-10 w-24 h-24 sm:w-32 sm:h-32 p-1 sm:p-1.5 border border-white/15 hover:border-white/35 transition-colors cursor-pointer"
        style={{ background: 'rgba(12, 17, 24, 0.86)', borderRadius: '4px' }}
        title="Открыть карту города (M)"
      >
        <svg viewBox="0 0 100 100" className="w-full h-full bg-[#1a2430]">
          <rect x={0} y={0} width={100} height={toMini(RIVER_START_Z + 12)} fill="#2a475d" />
          {ROADS.map((r, i) => (
            <rect
              key={i}
              x={toMini(r.x - r.w * 0.5)}
              y={toMini(r.z - r.d * 0.5)}
              width={(r.w / 450) * 100}
              height={(r.d / 450) * 100}
              fill="#42505f"
            />
          ))}
          <rect
            x={toMini(ICE_RINK_BOUNDS.minX)}
            y={toMini(ICE_RINK_BOUNDS.minZ)}
            width={((ICE_RINK_BOUNDS.maxX - ICE_RINK_BOUNDS.minX) / 450) * 100}
            height={((ICE_RINK_BOUNDS.maxZ - ICE_RINK_BOUNDS.minZ) / 450) * 100}
            fill="#88c2e6"
          />
          <rect
            x={toMini(TUNNEL_BOUNDS.minX)}
            y={toMini(TUNNEL_BOUNDS.minZ)}
            width={((TUNNEL_BOUNDS.maxX - TUNNEL_BOUNDS.minX) / 450) * 100}
            height={((TUNNEL_BOUNDS.maxZ - TUNNEL_BOUNDS.minZ) / 450) * 100}
            fill="#d9a14a"
          />
          {DISTRICTS.map((d) => (
            <circle key={d.id} cx={toMini(d.center.x)} cy={toMini(d.center.z)} r={2.2} fill={d.color} opacity={0.55} />
          ))}
          {hud.radarDots.map((dot, idx) => {
            const color =
              dot.kind === 'player' ? '#22d3ee'
              : dot.kind === 'duel' ? '#f97316'
              : dot.kind === 'ally' ? '#4ade80'
              : dot.kind === 'enemy' ? '#ef4444'
              : dot.kind === 'leader' ? '#facc15'
              : dot.kind === 'police' ? '#38bdf8'
              : dot.kind === 'ambulance' ? '#ffffff'
              : dot.kind === 'shop' ? '#f59e0b'
              : dot.kind === 'pickup' ? '#67e8f9'
              : dot.kind === 'exile' ? '#fb7185'
              : '#cbd5e1';
            const r =
              dot.kind === 'player' ? 2.5
              : dot.kind === 'duel' ? 2.6
              : dot.kind === 'police' || dot.kind === 'ambulance' ? 2.4
              : dot.kind === 'leader' || dot.kind === 'exile' ? 1.9
              : dot.kind === 'shop' ? 1.7
              : 1.15;
            return (
              <circle
                key={idx}
                cx={toMini(dot.x)}
                cy={toMini(dot.z)}
                r={r}
                fill={color}
                stroke={
                  dot.kind === 'ambulance' ? '#ef4444'
                  : dot.kind === 'player' || dot.kind === 'duel' || dot.kind === 'leader' || dot.kind === 'police' ? '#0c1118'
                  : 'none'
                }
                strokeWidth={dot.kind === 'player' || dot.kind === 'ambulance' || dot.kind === 'duel' ? 0.85 : 0.4}
              />
            );
          })}
          <g transform={`translate(${toMini(hud.x)}, ${toMini(hud.z)}) rotate(${headingDeg})`}>
            <polygon points="0,-4.8 3.2,3.4 0,1.6 -3.2,3.4" fill="#ffffff" stroke="#0c1118" strokeWidth={0.7} />
          </g>
        </svg>
        <span className="absolute bottom-1 right-1.5 text-[10px] font-mono-tab text-[#c5d2de]">
          M
        </span>
      </button>
      )}

      {/* Multiplayer Room Badge, Chat & PvP Scoreboard */}
      {!hud.menuOpen && (
        <MultiplayerOverlay
          connected={hud.multiplayerConnected}
          selfId={hud.multiplayerSelfId}
          server={hud.multiplayerServer}
          players={hud.multiplayerPlayers}
          chat={hud.multiplayerChat}
          pvpKills={hud.pvpKills}
          pvpDeaths={hud.pvpDeaths}
          chatOpen={chatOpen}
          scoreboardOpen={scoreboardOpen}
          mobileMode={mobileMode}
          onToggleChat={() => setChatOpen((v) => !v)}
          onToggleScoreboard={() => setScoreboardOpen((v) => !v)}
          onSendChat={(text) => engineRef.current?.sendRoomChat(text)}
          onCloseChat={() => setChatOpen(false)}
          onCloseScoreboard={() => setScoreboardOpen(false)}
        />
      )}

      {/* Subtle First-Person Crosshair (hidden during menu, dialogue & interrogation) */}
      {!hud.menuOpen && !hud.dialogue && !hud.interrogationSession && !mapOpen && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div
            className="w-1.5 h-1.5 bg-white/75 border border-black/50"
            style={{ borderRadius: '50%' }}
          />
        </div>
      )}

      {/* Nearby World Prop / Shop / Pickup Prompt */}
      {hud.nearbyPrompt && !hud.dialogue && !hud.interrogationSession && !hud.openShop && !hud.arcadeOpen && !hud.inHospital && !mapOpen && (
        <div className={`fixed left-1/2 -translate-x-1/2 z-10 ${mobileMode ? 'bottom-14' : 'pointer-events-none bottom-24'}`}>
          <button
            type="button"
            onClick={() => engineRef.current?.triggerTouchInteract()}
            className="px-3.5 py-1.5 border border-[#74c69d]/60 text-xs text-[#e8f8ee] cursor-pointer"
            style={{ background: 'rgba(12, 22, 18, 0.92)', borderRadius: '4px' }}
          >
            {hud.nearbyPrompt}
          </button>
        </div>
      )}

      {/* Nearby NPC Interact Prompt (shows trust % for patsans!) */}
      {hud.nearbyNpcId && !hud.nearbyPrompt && !hud.dialogue && !hud.interrogationSession && !hud.openShop && !hud.arcadeOpen && !hud.inHospital && !mapOpen && (
        <div className={`fixed left-1/2 -translate-x-1/2 z-10 ${mobileMode ? 'bottom-14' : 'pointer-events-none bottom-24'}`}>
          <button
            type="button"
            onClick={() => engineRef.current?.triggerTouchInteract()}
            className="px-3.5 py-1.5 border border-[#d9a268]/60 text-xs text-[#f4f7fa] cursor-pointer whitespace-nowrap"
            style={{ background: 'rgba(12, 17, 24, 0.9)', borderRadius: '4px' }}
          >
            <span className="font-mono-tab text-[#f0be7a] mr-1.5">[E]</span>
            {hud.nearbyIsLeader && hud.nearbyLeaderGang
              ? `${hud.nearbyNpcNickname ? `${hud.nearbyNpcNickname} · ` : ''}Старший · ${hud.nearbyLeaderGang}`
              : hud.nearbyNpcNickname
                ? `Поговорить · ${hud.nearbyNpcNickname}`
                : 'Поговорить'}
            {hud.nearbyNpcTrust !== null && (
              <span
                className={`ml-2 font-mono-tab text-[10px] ${
                  hud.nearbyNpcTrust <= 0 ? 'text-red-400 font-bold' : hud.nearbyNpcTrust <= 25 ? 'text-amber-300' : 'text-[#9fd4a8]'
                }`}
              >
                доверие {hud.nearbyNpcTrust}%
              </span>
            )}
          </button>
        </div>
      )}

      {/* Subtle Fighting Stance Legend when fists equipped (desktop only) */}
      {!hud.menuOpen && !mobileMode && hud.fistsEquipped && !hud.dialogue && !mapOpen && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-10">
          <div
            className="px-3.5 py-1.5 border border-[#e88a6a]/45 text-[11px] text-[#f0d9cf] font-mono-tab whitespace-nowrap"
            style={{ background: 'rgba(12, 17, 24, 0.86)', borderRadius: '4px' }}
          >
            ЛКМ удар · R сильный · ПКМ блок · Z пинок · X топтать · F убрать
          </div>
        </div>
      )}

      {/* Unobtrusive pointer-lock hint when unlocked (desktop only) */}
      {!hud.menuOpen && !mobileMode && !hud.pointerLocked && !hud.fistsEquipped && !hud.nearbyNpcId && !hud.dialogue && !mapOpen && !activePlaque && !hud.nearbyPlaque && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-10">
          <div
            className="px-3.5 py-1.5 border border-white/15 text-[11px] text-[#c9d5e1]"
            style={{ background: 'rgba(12, 17, 24, 0.78)', borderRadius: '4px' }}
          >
            Клик — захват мыши · WASD · E разговор · F кулаки · Z пинок · X топтать
          </div>
        </div>
      )}

      {/* Nearby Landmark Interaction Prompt */}
      {hud.nearbyPlaque && !hud.nearbyNpcId && !hud.dialogue && !activePlaque && !mapOpen && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-10">
          <div
            className="px-3.5 py-1.5 border border-white/20 text-xs text-[#f4f7fa]"
            style={{ background: 'rgba(12, 17, 24, 0.88)', borderRadius: '4px' }}
          >
            <span className="font-mono-tab text-[#e0aa64] mr-1.5">[E]</span>
            {hud.nearbyPlaque.title}
          </div>
        </div>
      )}

      {/* Landmark Lore Toast */}
      {activePlaque && !hud.dialogue && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-20 max-w-md w-[90vw]">
          <div
            className="px-4 py-3 border border-[#d9a268]/50 text-[#f4f7fa]"
            style={{ background: 'rgba(12, 17, 24, 0.94)', borderRadius: '4px' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-base tracking-wide text-[#e8b674]">
                {activePlaque.title}
              </span>
              <button
                type="button"
                onClick={() => setActivePlaque(null)}
                className="text-xs text-[#9cb0c4] hover:text-white cursor-pointer"
              >
                Закрыть
              </button>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#d4dde6]">{activePlaque.text}</p>
          </div>
        </div>
      )}

      {/* Interactive NPC Dialogue Context Window (1, 2, 3, 4) */}
      {hud.dialogue && !mapOpen && (
        <NpcDialogueBox
          dialogue={hud.dialogue}
          nickname={hud.activeNpcNickname}
          onSelect={(key) => engineRef.current?.selectDialogueOption(key)}
          onSendFree={(text) => {
            void engineRef.current?.sendFreeMessage(text);
          }}
        />
      )}

      {/* Active Exile («Отшивание») Ritual Banner */}
      {hud.exileHud && !hud.knockedOut && (
        <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-20">
          <div
            className="px-4 py-2 border border-red-500/80 text-center"
            style={{ background: 'rgba(42, 10, 12, 0.94)', borderRadius: '4px' }}
          >
            <div className="text-[10px] font-mono-tab uppercase tracking-widest text-red-300">
              Отшивание · «{hud.exileHud.gangName}»
            </div>
            <div className="text-sm font-medium text-white">
              {hud.exileHud.targetName} · Ударили: {hud.exileHud.hitCount} / {hud.exileHud.totalRequired}
            </div>
            {hud.exileHud.playerNeedsHit && !hud.exileHud.playerDidHit && (
              <div className="text-[11px] font-mono-tab text-amber-300 mt-0.5">
                Подойди и ударь его [ЛКМ], чтобы завершить круг!
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active Strelka 1v1 Banner (Gang leader or Personal scheduled duel) */}
      {hud.strelkaHud && !hud.exileHud && !hud.dialogue && !hud.knockedOut && (
        <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-20">
          <div
            className="px-4 py-1.5 border border-[#e0aa64]/70 text-xs text-[#f5dec0]"
            style={{ background: 'rgba(30, 22, 12, 0.92)', borderRadius: '4px' }}
          >
            Стрелка с <strong className="text-white">{hud.strelkaHud.rivalGangName}</strong> ({hud.strelkaHud.leaderName}) у катка — подойди и нажми [E]
          </div>
        </div>
      )}

      {hud.personalDuelHud && !hud.exileHud && !hud.strelkaHud && !hud.dialogue && !hud.knockedOut && (
        <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-20">
          <div
            className="px-4 py-1.5 border border-[#f97316]/80 text-xs text-[#ffedd5]"
            style={{ background: 'rgba(34, 18, 10, 0.92)', borderRadius: '4px' }}
          >
            {hud.personalDuelHud.phase === 'fighting' ? (
              <span>
                Махач 1 на 1 с <strong className="text-white">{hud.personalDuelHud.opponentName}</strong> — без подмоги!
              </span>
            ) : (
              <span>
                Стрела 1 на 1: <strong className="text-white">{hud.personalDuelHud.opponentName}</strong> ·{' '}
                <span className="font-mono-tab text-[#fbbf24]">{hud.personalDuelHud.targetTimeStr}</span> · {hud.personalDuelHud.spotLabel}
              </span>
            )}
          </div>
        </div>
      )}

      {hud.gangFollowActive && !hud.dialogue && !hud.knockedOut && (
        <div className="pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-20">
          <div
            className="px-3.5 py-1 border border-emerald-400/60 text-xs text-emerald-100"
            style={{ background: 'rgba(12, 34, 22, 0.9)', borderRadius: '4px' }}
          >
            Вся банда за тобой · Наведи взгляд на цель и жми <span className="font-mono-tab text-amber-300">[N] АЙДА!!!</span>
          </div>
        </div>
      )}

      {/* Incoming Multiplayer Gang Join Request (when player is Старший / Авторитет) */}
      {hud.incomingGangJoinReq && !hud.menuOpen && !hud.knockedOut && !hud.inHospital && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 w-[min(390px,92vw)]">
          <div
            className="px-4 py-3 border border-[#e0aa64]/75 shadow-2xl text-[#f4f7fa]"
            style={{ background: 'rgba(14, 20, 28, 0.95)', borderRadius: '6px' }}
          >
            <div className="text-[10px] font-mono-tab uppercase tracking-widest text-[#e0aa64]">
              Просится в «{hud.incomingGangJoinReq.gangName}»
            </div>
            <div className="mt-1 text-xs leading-snug">
              Игрок <strong className="text-white">{hud.incomingGangJoinReq.requesterName}</strong> хочет пришиться к твоей группировке.
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.startRemoteInterrogation()}
                className="flex-1 px-3 py-1.5 text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white cursor-pointer"
                style={{ borderRadius: '4px' }}
              >
                {mobileMode ? 'Допросить' : '[7] Начать допрос'}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.respondRemoteJoinRequest(false)}
                className="flex-1 px-3 py-1.5 text-xs font-medium border border-white/20 bg-white/[0.06] hover:bg-white/[0.12] text-[#d4dce5] cursor-pointer"
                style={{ borderRadius: '4px' }}
              >
                {mobileMode ? 'Отказать' : '[8] Отказать'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Soviet Wristwatch Dial Overlay ([K]) */}
      {hud.watchCheckActive && !hud.knockedOut && !hud.inHospital && (
        <div
          className={`pointer-events-none fixed z-30 flex items-center gap-3.5 px-4 py-3 border border-[#e0aa64]/65 ${
            mobileMode ? 'bottom-44 left-3' : 'bottom-28 left-8'
          }`}
          style={{ background: 'rgba(12, 17, 24, 0.93)', borderRadius: '8px' }}
        >
          {(() => {
            const mins = hud.gameMinutes;
            const hourAngle = ((mins % 720) / 720) * 360;
            const minAngle = ((mins % 60) / 60) * 360;
            return (
              <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0">
                <circle cx="40" cy="40" r="36" fill="#e8e2d0" stroke="#a67c38" strokeWidth="4" />
                <circle cx="40" cy="40" r="31" fill="none" stroke="#8c7a56" strokeWidth="0.8" />
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                  <line
                    key={deg}
                    x1="40"
                    y1="11"
                    x2="40"
                    y2={deg % 90 === 0 ? '16' : '13.5'}
                    stroke="#1f242c"
                    strokeWidth={deg % 90 === 0 ? '2.4' : '1.3'}
                    transform={`rotate(${deg} 40 40)`}
                  />
                ))}
                <line
                  x1="40"
                  y1="40"
                  x2="40"
                  y2="22"
                  stroke="#181c22"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  transform={`rotate(${hourAngle} 40 40)`}
                />
                <line
                  x1="40"
                  y1="40"
                  x2="40"
                  y2="14"
                  stroke="#b91c1c"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  transform={`rotate(${minAngle} 40 40)`}
                />
                <circle cx="40" cy="40" r="2.8" fill="#a67c38" />
              </svg>
            );
          })()}
          <div>
            <div className="text-[10px] font-mono-tab uppercase tracking-widest text-[#e0aa64]">
              Часы на руке · [K]
            </div>
            <div className="font-mono-tab text-2xl font-bold text-[#f7f2e8] leading-tight">
              {hud.gameTimeStr}
            </div>
            {hud.personalDuelHud && hud.personalDuelHud.phase === 'scheduled' && (
              <div className="text-[11px] text-[#fbbf24] mt-0.5">
                Стрела в {hud.personalDuelHud.targetTimeStr} (ост. {hud.personalDuelHud.minutesLeft} мин)
              </div>
            )}
          </div>
        </div>
      )}

      {/* Brief angry shout toast when a patsan snaps and swings first */}
      {hud.shoutLine && !hud.dialogue && !hud.knockedOut && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-20">
          <div
            className="px-4 py-1.5 border border-[#e85a4f]/70 text-sm font-medium text-[#ffded8]"
            style={{ background: 'rgba(26, 10, 10, 0.92)', borderRadius: '4px' }}
          >
            {hud.shoutLine}
          </div>
        </div>
      )}

      {/* Minimal Collapsible Bottom Utility Bar (hidden in menu, dialogue or interrogation) */}
      {!hud.menuOpen && !hud.dialogue && !hud.interrogationSession && (
        <div className={`fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center ${mobileMode ? 'bottom-2' : 'bottom-4'}`}>
          <button
            type="button"
            onClick={() => setDockOpen((prev) => !prev)}
            className="mb-1 px-3 py-1 flex items-center gap-1.5 text-[11px] font-medium border border-white/15 text-[#c8d4e0] hover:text-white transition-colors cursor-pointer"
            style={{ background: 'rgba(12, 17, 24, 0.88)', borderRadius: '4px' }}
            title="Показать / скрыть панель (H)"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Скрыть</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Панель</span>
              </>
            )}
          </button>

          {dockOpen && (
            <div
              className="flex flex-wrap justify-center max-w-[94vw] items-center gap-1.5 px-2.5 py-1.5 border border-white/15"
              style={{ background: 'rgba(12, 17, 24, 0.94)', borderRadius: '6px' }}
            >
              {/* Time of Day Switcher */}
              <div className="flex items-center gap-0.5 bg-white/5 p-0.5" style={{ borderRadius: '4px' }}>
                {(
                  [
                    { id: 'day', Icon: Sun, title: 'Морозный день' },
                    { id: 'sunset', Icon: Sunset, title: 'Зимний закат' },
                    { id: 'twilight', Icon: Moon, title: 'Сумерки / Ночь' },
                  ] as const
                ).map(({ id, Icon, title }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleTimeChange(id)}
                    title={title}
                    className={`p-1.5 transition-colors cursor-pointer ${
                      timeMode === id ? 'bg-white/20 text-white' : 'text-[#9cb0c4] hover:text-white'
                    }`}
                    style={{ borderRadius: '3px' }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>

              <div className="w-px h-5 bg-white/15 mx-0.5" />

              {/* Auto-cycle & Weather toggles */}
              <button
                type="button"
                onClick={() => engineRef.current?.toggleAutoCycle()}
                title="Автосмена дня и ночи"
                className={`p-1.5 transition-colors cursor-pointer ${
                  hud.autoCycle ? 'bg-amber-500/30 text-amber-200' : 'text-[#9cb0c4] hover:text-white'
                }`}
                style={{ borderRadius: '3px' }}
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleWeather()}
                title={`Погода: ${hud.weather === 'clear' ? 'Ясно' : hud.weather === 'snow' ? 'Снег' : 'Вьюга'}`}
                className={`p-1.5 transition-colors cursor-pointer ${
                  hud.weather === 'blizzard' ? 'bg-sky-500/30 text-sky-200' : 'text-[#9cb0c4] hover:text-white'
                }`}
                style={{ borderRadius: '3px' }}
              >
                {hud.weather === 'blizzard' ? <Wind className="w-3.5 h-3.5" /> : <CloudSnow className="w-3.5 h-3.5" />}
              </button>

              <div className="w-px h-5 bg-white/15 mx-0.5" />

              {/* Watch Check [K] */}
              <button
                type="button"
                onClick={() => engineRef.current?.toggleWatchCheck()}
                title="Посмотреть на часы [K]"
                className={`px-2 py-1.5 flex items-center gap-1 text-xs font-mono-tab transition-colors cursor-pointer whitespace-nowrap ${
                  hud.watchCheckActive
                    ? 'bg-[#e0aa64]/25 text-[#f7dfb8]'
                    : 'text-[#c9d5e1] hover:bg-white/10 hover:text-white'
                }`}
                style={{ borderRadius: '4px' }}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>[K]</span>
              </button>

              {/* Gang Commands [G] */}
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.unlockPointer();
                  setCmdOpen(true);
                }}
                title="Команды группировки (G)"
                className="px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-medium text-[#f0be7a] hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                style={{ borderRadius: '4px' }}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Банда</span>
              </button>

              {/* Map Button */}
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.unlockPointer();
                  setMapOpen(true);
                }}
                title="Карта города (M)"
                className="px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-medium text-[#c9d5e1] hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                style={{ borderRadius: '4px' }}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Карта</span>
              </button>

              {/* Mobile Touch Controls Toggle */}
              <button
                type="button"
                onClick={() => setMobileMode((v) => !v)}
                title={mobileMode ? 'Отключить экранное управление' : 'Управление на телефоне'}
                className={`p-1.5 transition-colors cursor-pointer ${
                  mobileMode ? 'bg-[#e0aa64]/25 text-[#f7dfb8]' : 'text-[#c9d5e1] hover:bg-white/10 hover:text-white'
                }`}
                style={{ borderRadius: '4px' }}
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>

              {/* Audio Mute */}
              <button
                type="button"
                onClick={handleMuteToggle}
                title={muted ? 'Включить звук' : 'Выключить звук'}
                className="p-1.5 text-[#c9d5e1] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                style={{ borderRadius: '4px' }}
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              {/* Return to Main Menu */}
              <div className="w-px h-5 bg-white/15 mx-0.5" />
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMainMenu()}
                title="Выйти в главное меню"
                className="px-2 py-1.5 flex items-center gap-1 text-[11px] font-medium text-[#d9a268] hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                style={{ borderRadius: '4px' }}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Меню</span>
              </button>

              {/* Reset Saved Progress (2-click inline confirm, no browser alert) */}
              {(hud.gangName || hud.moneyKopecks > 0) && (
                <>
                  <div className="w-px h-5 bg-white/15 mx-0.5" />
                  <button
                    type="button"
                    onClick={handleResetClick}
                    title="Сбросить сохранение (группировку и деньги)"
                    className={`px-2 py-1.5 flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      confirmReset
                        ? 'bg-[#8f282e]/80 text-[#ffdede]'
                        : 'text-[#9cb0c4] hover:bg-white/10 hover:text-white'
                    }`}
                    style={{ borderRadius: '4px' }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{confirmReset ? 'Точно?' : 'Сброс'}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mobile Touch Controls (auto-enabled on phones/tablets, toggleable via dock) */}
      <MobileControls
        visible={
          mobileMode &&
          !hud.menuOpen &&
          !hud.dialogue &&
          !hud.interrogationSession &&
          !hud.knockedOut &&
          !hud.inHospital &&
          !hud.openShop &&
          !hud.arcadeOpen &&
          !hud.strelkaDraftNpc &&
          !mapOpen &&
          !cmdOpen &&
          !pogonyaloOpen
        }
        fistsEquipped={hud.fistsEquipped}
        blocking={hud.blocking}
        crouching={hud.crouching}
        activeWeapon={hud.activeWeapon}
        hasInteract={Boolean(hud.nearbyNpcId || hud.nearbyPrompt || hud.nearbyPlaque)}
        interactLabel={
          hud.nearbyPrompt
            ? hud.nearbyPrompt.replace(/^\[E\]\s*/i, '')
            : hud.nearbyNpcNickname
              ? `Говорить · ${hud.nearbyNpcNickname}`
              : hud.nearbyNpcId
                ? 'Поговорить'
                : hud.nearbyPlaque
                  ? hud.nearbyPlaque.title
                  : 'Действие'
        }
        canAyda={Boolean(hud.gangId && hud.trust >= 65)}
        gangFollowActive={hud.gangFollowActive}
        onMove={handleTouchMoveInput}
        onJump={() => engineRef.current?.triggerTouchJump()}
        onToggleCrouch={() => engineRef.current?.toggleTouchCrouch()}
        onInteract={() => engineRef.current?.triggerTouchInteract()}
        onToggleFists={() => engineRef.current?.toggleFists()}
        onAttack={(k) => engineRef.current?.triggerTouchAttack(k)}
        onBlockChange={handleTouchBlockInput}
        onAyda={() => engineRef.current?.triggerAydaCommand()}
      />

      {/* Subtle Crimson Hit Vignette Pulse */}
      {!hud.knockedOut && (hud.hitFlash > 0.02 || hud.hp < 35) && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            opacity: Math.max(hud.hitFlash * 0.65, hud.hp < 35 ? ((35 - hud.hp) / 35) * 0.35 : 0),
            background:
              'radial-gradient(circle, rgba(160,12,16,0) 42%, rgba(168,14,18,0.88) 100%)',
          }}
        />
      )}

      {/* Full Read-Only City Reference Map */}
      <CityMapModal
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        playerX={hud.x}
        playerZ={hud.z}
        playerYaw={hud.yaw}
        currentDistrictId={hud.district.id}
      />

      {/* Instant Black-Screen Heartbeat Rhythm Mini-Game on Knockout */}
      <HeartbeatMiniGame
        open={hud.knockedOut}
        onBeatThump={(strong) => engineRef.current?.playHeartbeatThump(strong)}
        onBeatCatch={() => engineRef.current?.playHeartbeatCatch()}
        onBeatMiss={() => engineRef.current?.playHeartbeatMiss()}
        onRecover={() => engineRef.current?.recoverFromKnockout()}
        onTimeout={() => engineRef.current?.sendToHospital()}
      />

      {/* Soviet Kiosk & Komissionka Shop Modal */}
      <ShopModal
        shopId={hud.openShop}
        moneyKopecks={hud.moneyKopecks}
        ownedOutfits={hud.ownedOutfits}
        equippedOutfit={hud.equippedOutfit}
        hasCassette={hud.hasCassette}
        hasUshanka={hud.hasUshanka}
        onBuy={(item) => engineRef.current?.buyShopItem(item)}
        onEquipOutfit={(o) => engineRef.current?.equipOutfit(o)}
        onClose={() => engineRef.current?.closeShop()}
      />

      {/* Gang Commands [G]: Rally / Follow / Raid / Strelka 1v1 / Exile 0%-trust */}
      <GangCommandModal
        open={cmdOpen}
        playerGangId={(hud.gangId as GangId | null) ?? null}
        playerGangName={hud.gangName}
        playerTrust={hud.trust}
        rankLabel={hud.rankLabel}
        raidActive={hud.raidActive}
        exileActive={Boolean(hud.exileHud)}
        gangFollowActive={hud.gangFollowActive}
        zeroTrustCandidates={hud.zeroTrustCandidates}
        onRally={() => engineRef.current?.commandRally()}
        onToggleFollow={() => engineRef.current?.toggleGangFollow()}
        onStartRaid={(g) => engineRef.current?.commandRaid(g)}
        onStartStrelka={(g) => engineRef.current?.commandStrelka(g)}
        onStartExile={(id) => engineRef.current?.startExileRitual(id)}
        onClose={() => setCmdOpen(false)}
      />

      {/* In-game Pogonyalo (Street Nickname) Selection Modal */}
      <PogonyaloModal
        open={pogonyaloOpen}
        currentNickname={hud.playerNickname}
        onSave={(n) => engineRef.current?.setPlayerNickname(n)}
        onClose={() => setPogonyaloOpen(false)}
      />

      {/* Live AI & Multiplayer Gang Interrogation Window */}
      <InterrogationModal
        session={hud.interrogationSession}
        onSendMessage={(text) => {
          void engineRef.current?.sendInterrogationMessage(text);
        }}
        onJumpCheck={() => engineRef.current?.triggerInterrogationJumpCheck(false)}
        onFinishDecision={(accept) => engineRef.current?.finishInterrogationDecision(accept)}
        onCancel={() => engineRef.current?.cancelInterrogation()}
      />

      {/* Personal 1-on-1 «Стрела по-мужски» Location & Time Picker */}
      <StrelkaSetupModal
        draftNpc={hud.strelkaDraftNpc}
        gameMinutes={hud.gameMinutes}
        onConfirm={(npcId, spotId, delay) =>
          engineRef.current?.confirmPersonalStrelka(npcId, spotId, delay)
        }
        onClose={() => engineRef.current?.closePersonalStrelkaSetup()}
      />

      {/* Cinema «Победа» Arcade Mini-Game */}
      <ArcadeMiniGame
        open={hud.arcadeOpen}
        onWin={(reward) => engineRef.current?.finishArcade(true, reward)}
        onLose={() => engineRef.current?.finishArcade(false, 0)}
        onClose={() => engineRef.current?.closeArcade()}
      />

      {/* Hospital Recovery Screen when Heartbeat Mini-Game Times Out */}
      {hud.inHospital && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6"
          style={{
            background:
              'radial-gradient(circle, rgba(226,236,232,0.96) 0%, rgba(164,184,178,0.98) 65%, rgba(92,108,104,1) 100%)',
          }}
        >
          <div
            className="max-w-sm w-full p-6 border border-[#2c423c]/30 text-center"
            style={{ background: 'rgba(244, 248, 246, 0.94)', borderRadius: '6px' }}
          >
            <div className="text-[11px] font-mono-tab uppercase tracking-widest text-[#3b6e60] mb-1">
              Городская больница №1 · Казань
            </div>
            <h2 className="font-display text-2xl text-[#1b2925] mb-2">
              Ты очнулся в палате
            </h2>
            <p className="text-xs leading-relaxed text-[#3c4d48] mb-5">
              Пульс не удалось поймать вовремя — тебя подобрали и откачали врачи.
              {hud.hospitalLoss > 0
                ? ` На перевязку ушло ${formatMoney(hud.hospitalLoss)}.`
                : ' Здоровье восстановлено.'}
            </p>
            <button
              type="button"
              onClick={() => engineRef.current?.leaveHospital()}
              className="px-5 py-2 text-sm font-medium text-white cursor-pointer transition-colors"
              style={{ background: '#2f6a5a', borderRadius: '4px' }}
            >
              Выписаться в город
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
