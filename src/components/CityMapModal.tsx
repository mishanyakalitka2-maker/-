import { X } from 'lucide-react';
import {
  DISTRICTS,
  ICE_RINK_BOUNDS,
  RIVER_START_Z,
  ROADS,
  TUNNEL_BOUNDS,
} from '../game/worldData';

interface CityMapModalProps {
  open: boolean;
  onClose: () => void;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  currentDistrictId: string;
}

const MAP_MIN = -225;
const MAP_MAX = 225;
const MAP_SPAN = MAP_MAX - MAP_MIN;

function toPct(val: number) {
  return ((val - MAP_MIN) / MAP_SPAN) * 100;
}

export function CityMapModal({
  open,
  onClose,
  playerX,
  playerZ,
  playerYaw,
  currentDistrictId,
}: CityMapModalProps) {
  if (!open) return null;

  const headingDeg = (-playerYaw * 180) / Math.PI;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ background: 'rgba(8, 12, 18, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Карта Казани 1989"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl border border-white/15 bg-[#121922] text-[#edf2f7] shadow-2xl overflow-hidden"
        style={{ borderRadius: '6px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-wide">
              Карта районов Казани · 1989
            </h2>
            <p className="text-xs text-[#9cb0c4]">
              Белая стрелка показывает ваше текущее положение и направление взгляда
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center w-9 h-9 border border-white/15 text-[#c8d4e0] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            style={{ borderRadius: '4px' }}
            aria-label="Закрыть карту"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Read-only SVG Map */}
          <div className="md:col-span-7 p-4 border-b md:border-b-0 md:border-r border-white/10">
            <div className="relative aspect-square w-full bg-[#1a232e] border border-white/10 overflow-hidden">
              <svg viewBox="0 0 100 100" className="w-full h-full">
                {/* Frozen Kazanka river */}
                <rect
                  x={0}
                  y={0}
                  width={100}
                  height={toPct(RIVER_START_Z + 12)}
                  fill="#29465c"
                />
                <text
                  x={50}
                  y={4.2}
                  textAnchor="middle"
                  fill="#9bc0d8"
                  fontSize="2.7"
                  fontWeight="600"
                >
                  Река Казанка (лёд)
                </text>

                {/* Subtle grid lines */}
                {[20, 40, 60, 80].map((g) => (
                  <g key={g} opacity={0.1}>
                    <line x1={g} y1={0} x2={g} y2={100} stroke="#ffffff" strokeWidth={0.25} />
                    <line x1={0} y1={g} x2={100} y2={g} stroke="#ffffff" strokeWidth={0.25} />
                  </g>
                ))}

                {/* Roads */}
                {ROADS.map((r, i) => (
                  <rect
                    key={i}
                    x={toPct(r.x - r.w * 0.5)}
                    y={toPct(r.z - r.d * 0.5)}
                    width={(r.w / MAP_SPAN) * 100}
                    height={(r.d / MAP_SPAN) * 100}
                    fill="#3a4552"
                  />
                ))}

                {/* Universam Hockey Rink */}
                <rect
                  x={toPct(ICE_RINK_BOUNDS.minX)}
                  y={toPct(ICE_RINK_BOUNDS.minZ)}
                  width={((ICE_RINK_BOUNDS.maxX - ICE_RINK_BOUNDS.minX) / MAP_SPAN) * 100}
                  height={((ICE_RINK_BOUNDS.maxZ - ICE_RINK_BOUNDS.minZ) / MAP_SPAN) * 100}
                  fill="#78b1d4"
                  stroke="#f0f5f9"
                  strokeWidth={0.35}
                />

                {/* Khadi Taktash Railway Embankment */}
                <rect
                  x={toPct(10)}
                  y={toPct(88)}
                  width={(204 / MAP_SPAN) * 100}
                  height={(44 / MAP_SPAN) * 100}
                  fill="#4e3d36"
                  opacity={0.75}
                />
                {/* Tunnel opening */}
                <rect
                  x={toPct(TUNNEL_BOUNDS.minX)}
                  y={toPct(TUNNEL_BOUNDS.minZ)}
                  width={((TUNNEL_BOUNDS.maxX - TUNNEL_BOUNDS.minX) / MAP_SPAN) * 100}
                  height={((TUNNEL_BOUNDS.maxZ - TUNNEL_BOUNDS.minZ) / MAP_SPAN) * 100}
                  fill="#d9a14a"
                  opacity={0.8}
                />

                {/* District Markers & Labels */}
                {DISTRICTS.map((d) => {
                  const cx = toPct(d.center.x);
                  const cy = toPct(d.center.z);
                  const active = d.id === currentDistrictId;
                  return (
                    <g key={d.id}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={active ? 4.4 : 3.2}
                        fill={d.color}
                        fillOpacity={active ? 0.45 : 0.22}
                        stroke={d.color}
                        strokeWidth={active ? 0.7 : 0.4}
                      />
                      <circle cx={cx} cy={cy} r={1.15} fill={d.color} />
                      <text
                        x={cx}
                        y={cy + 6.4}
                        textAnchor="middle"
                        fill="#f4f7fa"
                        fontSize="2.9"
                        fontWeight="700"
                      >
                        {d.shortName}
                      </text>
                    </g>
                  );
                })}

                {/* Player marker */}
                <g transform={`translate(${toPct(playerX)}, ${toPct(playerZ)}) rotate(${headingDeg})`}>
                  <polygon points="0,-3.2 2.1,2.2 0,1.1 -2.1,2.2" fill="#ffffff" stroke="#0c1118" strokeWidth={0.45} />
                </g>
              </svg>
            </div>
          </div>

          {/* District Reference List (no teleport) */}
          <div className="md:col-span-5 flex flex-col max-h-[60vh] md:max-h-[460px] overflow-y-auto divide-y divide-white/10">
            {DISTRICTS.map((d) => {
              const active = d.id === currentDistrictId;
              return (
                <div
                  key={d.id}
                  className={`w-full text-left px-4 py-3 ${active ? 'bg-white/10' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#f4f7fa]">{d.name}</span>
                    {active && (
                      <span className="text-[11px] font-medium" style={{ color: d.color }}>
                        Вы здесь
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#9cb0c4] mt-0.5">{d.subtitle}</p>
                  <p className="text-xs text-[#c7d2de] mt-1 leading-relaxed">{d.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
