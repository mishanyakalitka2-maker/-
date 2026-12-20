import { SHOP_ITEMS, ShopId, ShopItem, OutfitId } from '../game/gameTypes';
import { formatMoney } from '../game/npcSystem';

interface ShopModalProps {
  shopId: ShopId | null;
  moneyKopecks: number;
  ownedOutfits: OutfitId[];
  equippedOutfit: OutfitId;
  hasCassette: boolean;
  hasUshanka: boolean;
  onBuy: (item: ShopItem) => void;
  onEquipOutfit: (outfitId: OutfitId) => void;
  onClose: () => void;
}

export function ShopModal({
  shopId,
  moneyKopecks,
  ownedOutfits,
  equippedOutfit,
  hasCassette,
  hasUshanka,
  onBuy,
  onEquipOutfit,
  onClose,
}: ShopModalProps) {
  if (!shopId) return null;

  const isKiosk = shopId === 'kiosk';
  const items = SHOP_ITEMS.filter((i) => i.shop === shopId);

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
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-[10px] font-mono-tab uppercase tracking-widest text-[#e0aa64]">
              {isKiosk ? 'Торговая точка · Двор' : 'Комиссионный магазин · Проспект'}
            </div>
            <h2 className="font-display text-xl text-[#f7f2e8]">
              {isKiosk ? 'Ларёк «Универсам»' : 'Комиссионка'}
            </h2>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-[#9cb0c4]">В кармане</div>
            <div className="font-mono-tab text-sm text-[#9fd4a8]">
              {formatMoney(moneyKopecks)}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {items.map((item) => {
            const isOwnedOutfit = item.outfitId ? ownedOutfits.includes(item.outfitId) : false;
            const isEquipped = item.outfitId ? equippedOutfit === item.outfitId : false;
            const isOwnedUnique =
              isOwnedOutfit ||
              (item.kind === 'cassette' && hasCassette) ||
              (item.kind === 'ushanka' && hasUshanka);
            const canAfford = moneyKopecks >= item.priceKopecks;

            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 p-3 border border-white/12 bg-white/[0.03]"
                style={{ borderRadius: '4px' }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#f2f5f8]">{item.label}</div>
                  <div className="text-[11px] text-[#9cb0c4] mt-0.5">{item.description}</div>
                </div>
                {isOwnedOutfit ? (
                  <button
                    type="button"
                    disabled={isEquipped}
                    onClick={() => item.outfitId && onEquipOutfit(item.outfitId)}
                    className={`shrink-0 px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      isEquipped
                        ? 'bg-emerald-900/50 text-emerald-300 border border-emerald-500/40 cursor-default'
                        : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
                    }`}
                    style={{ borderRadius: '4px' }}
                  >
                    {isEquipped ? 'Надето' : 'Надеть'}
                  </button>
                ) : isOwnedUnique ? (
                  <span className="shrink-0 px-3 py-1.5 text-[11px] font-mono-tab text-emerald-300">
                    Есть
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuy(item)}
                    className={`shrink-0 px-3 py-1.5 text-xs font-mono-tab font-medium transition-colors ${
                      canAfford
                        ? 'bg-[#b46a2c] hover:bg-[#cc7a34] text-white cursor-pointer'
                        : 'bg-white/5 text-white/35 cursor-not-allowed'
                    }`}
                    style={{ borderRadius: '4px' }}
                  >
                    {formatMoney(item.priceKopecks)}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs text-[#cbd5e1] hover:text-white border border-white/15 hover:bg-white/10 cursor-pointer"
            style={{ borderRadius: '4px' }}
          >
            Закрыть [Esc]
          </button>
        </div>
      </div>
    </div>
  );
}
