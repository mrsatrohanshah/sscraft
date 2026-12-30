import React, { useMemo, useState } from 'react';
import { Hammer, Shield, X } from 'lucide-react';
import { recipeBook } from '../game/recipes';
import { registry } from '../game/registry';
import { ItemStack, Recipe } from '../game/types';

interface InventoryModalProps {
  station: Recipe['station'] | 'chest' | 'inventory';
  inventory: (ItemStack | null)[];
  armor: (ItemStack | null)[];
  offhand: ItemStack | null;
  chestSlots: (ItemStack | null)[];
  chestTitle: string;
  onClose: () => void;
  onCraft: (recipe: Recipe) => void;
  onEquipArmor: (slotIdx: number) => void;
  onSwapToHotbar: (invIdx: number, hotbarIdx: number) => void;
  onMoveChest: (from: 'inv' | 'chest', idx: number) => void;
  onSetActiveSlot: (slot: number) => void;
  activeSlot: number;
}

const STATIONS: { id: Recipe['station']; label: string }[] = [
  { id: 'crafting', label: 'Crafting' },
  { id: 'furnace', label: 'Furnace' },
  { id: 'blast_furnace', label: 'Blast' },
  { id: 'smoker', label: 'Smoker' },
  { id: 'stonecutter', label: 'Cutter' },
  { id: 'smithing', label: 'Smithing' },
  { id: 'anvil', label: 'Anvil' },
  { id: 'enchanting', label: 'Enchant' },
  { id: 'brewing', label: 'Brewing' },
];

export const InventoryModal: React.FC<InventoryModalProps> = ({
  station,
  inventory,
  armor,
  offhand,
  chestSlots,
  chestTitle,
  onClose,
  onCraft,
  onEquipArmor,
  onSwapToHotbar,
  onMoveChest,
  onSetActiveSlot,
  activeSlot,
}) => {
  const [selectedStation, setSelectedStation] = useState<Recipe['station']>(
    station === 'inventory' || station === 'chest' ? 'crafting' : station,
  );
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const st of inventory) {
      if (!st) continue;
      map.set(st.key, (map.get(st.key) ?? 0) + st.count);
    }
    return map;
  }, [inventory]);

  const recipes = useMemo(() => recipeBook.getByStation(selectedStation), [selectedStation]);
  const hoveredItem = hoveredKey ? registry.getItem(hoveredKey) : undefined;

  const canCraft = (r: Recipe) => r.ingredients.every((ing) => (counts.get(ing.key) ?? 0) >= ing.count);

  const renderSlot = (
    stack: ItemStack | null,
    keyId: string,
    onClick: () => void,
    highlighted = false,
    label?: string,
  ) => {
    const item = stack ? registry.getItem(stack.key) : undefined;
    const pct = stack && item?.durability && stack.durability !== undefined ? Math.max(0, stack.durability / item.durability) : null;
    return (
      <button
        key={keyId}
        onClick={onClick}
        onMouseEnter={() => setHoveredKey(stack?.key ?? null)}
        onMouseLeave={() => setHoveredKey(null)}
        className={`relative w-12 h-12 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
          highlighted
            ? 'bg-emerald-500/20 border-emerald-400'
            : 'bg-black/45 border-white/12 hover:border-white/35'
        }`}
        title={item?.name ?? label}
      >
        {item ? (
          <>
            <span
              className="w-7 h-7 rounded-sm border border-black/30 shadow-inner"
              style={{
                background: item.accent
                  ? `linear-gradient(135deg, ${item.color} 55%, ${item.accent} 100%)`
                  : item.color,
              }}
            />
            {stack && stack.count > 1 && (
              <span className="absolute bottom-0.5 right-1 text-[11px] font-mono-num font-bold text-white drop-shadow">
                {stack.count}
              </span>
            )}
            {pct !== null && (
              <span className="absolute bottom-0.5 left-1 right-1 h-1 bg-black/70 rounded-sm overflow-hidden">
                <span className="block h-full bg-emerald-400" style={{ width: `${pct * 100}%` }} />
              </span>
            )}
          </>
        ) : (
          label && <span className="text-[10px] text-slate-600">{label}</span>
        )}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/80 p-4">
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col bg-[#11161c] border border-white/12 rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Hammer className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-lg font-semibold text-white">
              {station === 'chest' ? chestTitle : 'Inventory & Crafting'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Armor + Inventory + Hotbar (or Chest) */}
          <div className="lg:col-span-6 space-y-4">
            {station === 'chest' && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-300">Chest Storage (click item to transfer)</div>
                <div className="grid grid-cols-9 gap-1.5">
                  {chestSlots.slice(0, 27).map((st, idx) =>
                    renderSlot(st, `c_${idx}`, () => onMoveChest('chest', idx)),
                  )}
                </div>
              </div>
            )}

            {/* Armor & Offhand */}
            <div className="flex items-center gap-4 bg-black/25 p-3 rounded-lg border border-white/8">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 w-16 shrink-0">
                <Shield className="w-3.5 h-3.5 text-slate-300" />
                <span>Gear</span>
              </div>
              <div className="flex items-center gap-1.5">
                {['Head', 'Chest', 'Legs', 'Boots'].map((lbl, i) =>
                  renderSlot(armor[i], `a_${i}`, () => onEquipArmor(i), false, lbl),
                )}
              </div>
              <div className="ml-auto flex items-center gap-2">
                <span className="text-xs text-slate-500">Offhand</span>
                {renderSlot(offhand, 'offhand', () => {}, false, 'Off')}
              </div>
            </div>

            {/* Backpack (9..35) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Backpack</span>
                <span>{selectedIdx !== null ? 'Click a hotbar slot to swap' : 'Click to equip or move'}</span>
              </div>
              <div className="grid grid-cols-9 gap-1.5">
                {inventory.slice(9, 36).map((st, i) => {
                  const realIdx = i + 9;
                  return renderSlot(
                    st,
                    `inv_${realIdx}`,
                    () => {
                      if (station === 'chest') {
                        onMoveChest('inv', realIdx);
                      } else if (st && registry.getItem(st.key)?.armorSlot) {
                        onEquipArmor(realIdx);
                      } else {
                        setSelectedIdx(selectedIdx === realIdx ? null : realIdx);
                      }
                    },
                    selectedIdx === realIdx,
                  );
                })}
              </div>
            </div>

            {/* Hotbar (0..8) */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-xs text-slate-400">Hotbar (Keys 1–9)</div>
              <div className="grid grid-cols-9 gap-1.5">
                {inventory.slice(0, 9).map((st, idx) =>
                  renderSlot(
                    st,
                    `hb_${idx}`,
                    () => {
                      if (selectedIdx !== null) {
                        onSwapToHotbar(selectedIdx, idx);
                        setSelectedIdx(null);
                      } else if (station === 'chest') {
                        onMoveChest('inv', idx);
                      } else {
                        onSetActiveSlot(idx);
                      }
                    },
                    activeSlot === idx,
                    String(idx + 1),
                  ),
                )}
              </div>
            </div>

            {/* Tooltip Inspector */}
            <div className="min-h-[60px] bg-black/35 border border-white/8 rounded-lg px-4 py-2.5">
              {hoveredItem ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{hoveredItem.name}</span>
                    <span className="text-xs text-slate-400">{hoveredItem.category}</span>
                    {hoveredItem.damage ? <span className="text-xs text-amber-300">{hoveredItem.damage} dmg</span> : null}
                    {hoveredItem.armorPoints ? <span className="text-xs text-sky-300">+{hoveredItem.armorPoints} armor</span> : null}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{hoveredItem.description}</p>
                </>
              ) : (
                <p className="text-xs text-slate-500 mt-2">Hover over any item or recipe to inspect stats and descriptions.</p>
              )}
            </div>
          </div>

          {/* Right: Multi-Station Crafting Panel */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="flex flex-wrap gap-1 bg-black/35 p-1 rounded-lg border border-white/8">
              {STATIONS.map((st) => (
                <button
                  key={st.id}
                  onClick={() => setSelectedStation(st.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedStation === st.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex-1 max-h-[390px] overflow-y-auto space-y-1.5 pr-1">
              {recipes.map((r) => {
                const out = registry.getItem(r.output.key);
                const ok = canCraft(r);
                return (
                  <button
                    key={r.id}
                    onClick={() => ok && onCraft(r)}
                    onMouseEnter={() => setHoveredKey(r.output.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    disabled={!ok}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-left transition-colors ${
                      ok
                        ? 'bg-[#171f27] border-emerald-500/35 hover:border-emerald-400 cursor-pointer'
                        : 'bg-black/25 border-white/6 opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-8 h-8 rounded-sm border border-black/30 shrink-0"
                        style={{ backgroundColor: out?.color ?? '#64748b' }}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">
                          {out?.name ?? r.output.key}
                          {r.output.count > 1 ? ` ×${r.output.count}` : ''}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {r.ingredients
                            .map((ing) => `${ing.count}× ${registry.getItem(ing.key)?.name ?? ing.key}`)
                            .join(' + ')}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        ok ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {ok ? 'Craft' : 'Missing'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
