import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Grid3X3, Hammer, Shield, Sparkles, X } from 'lucide-react';
import { formatRoman } from '../game/gameplay';
import { recipeBook } from '../game/recipes';
import { registry } from '../game/registry';
import { ItemStack, Recipe } from '../game/types';

interface InventoryModalProps {
  station: Recipe['station'] | 'chest' | 'barrel' | 'shulker' | 'inventory';
  inventory: (ItemStack | null)[];
  armor: (ItemStack | null)[];
  offhand: ItemStack | null;
  chestSlots: (ItemStack | null)[];
  chestTitle: string;
  onClose: () => void;
  onCraft: (recipe: Recipe) => void;
  onEquipArmor: (slotIdx: number) => void;
  onSwapSlots: (fromIdx: number, toIdx: number) => void;
  onSplitStack: (idx: number) => void;
  onMergeStack: (idx: number) => void;
  onSortBackpack: () => void;
  onSwapOffhand: () => void;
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
  onSwapSlots,
  onSplitStack,
  onMergeStack,
  onSortBackpack,
  onSwapOffhand,
  onMoveChest,
  onSetActiveSlot,
  activeSlot,
}) => {
  const isContainer = station === 'chest' || station === 'barrel' || station === 'shulker';
  const [selectedStation, setSelectedStation] = useState<Recipe['station']>(
    station === 'inventory' || isContainer ? 'crafting' : station,
  );
  const [hoveredStack, setHoveredStack] = useState<ItemStack | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [showGrid, setShowGrid] = useState(false);
  const [gridSize, setGridSize] = useState<2 | 3>(3);
  const [gridKeys, setGridKeys] = useState<(string | null)[]>(() => Array(9).fill(null));

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const st of inventory) {
      if (!st) continue;
      map.set(st.key, (map.get(st.key) ?? 0) + st.count);
    }
    return map;
  }, [inventory]);

  const recipes = useMemo(() => recipeBook.getByStation(selectedStation), [selectedStation]);
  const hoveredItem = hoveredStack ? registry.getItem(hoveredStack.key) : undefined;

  const canCraft = (r: Recipe) => r.ingredients.every((ing) => (counts.get(ing.key) ?? 0) >= ing.count);

  const matchedGridRecipe = useMemo(() => {
    if (!showGrid) return null;
    const cellCount = new Map<string, number>();
    const activeCells = gridSize === 2 ? [0, 1, 3, 4] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (const i of activeCells) {
      const k = gridKeys[i];
      if (!k) continue;
      cellCount.set(k, (cellCount.get(k) ?? 0) + 1);
    }
    if (cellCount.size === 0) return null;
    const allCrafting = recipeBook.getByStation('crafting');
    return (
      allCrafting.find((r) => {
        if (r.ingredients.length !== cellCount.size) return false;
        return r.ingredients.every((ing) => (cellCount.get(ing.key) ?? 0) >= ing.count);
      }) ?? null
    );
  }, [showGrid, gridKeys, gridSize]);

  const renderSlot = (
    stack: ItemStack | null,
    keyId: string,
    opts: {
      onClick: (e: React.MouseEvent) => void;
      onContextMenu?: (e: React.MouseEvent) => void;
      onDoubleClick?: () => void;
      invIdx?: number;
      highlighted?: boolean;
      label?: string;
    },
  ) => {
    const item = stack ? registry.getItem(stack.key) : undefined;
    const pct =
      stack && item?.durability && stack.durability !== undefined
        ? Math.max(0, Math.min(1, stack.durability / item.durability))
        : null;
    const hasEnchants = Boolean(stack?.enchantments && Object.keys(stack.enchantments).length > 0);
    const draggable = opts.invIdx !== undefined && stack !== null;

    return (
      <button
        key={keyId}
        type="button"
        draggable={draggable}
        onDragStart={(e) => {
          if (opts.invIdx === undefined) return;
          setDragIdx(opts.invIdx);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(opts.invIdx));
        }}
        onDragOver={(e) => {
          if (opts.invIdx === undefined) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }}
        onDrop={(e) => {
          if (opts.invIdx === undefined) return;
          e.preventDefault();
          const from = dragIdx ?? parseInt(e.dataTransfer.getData('text/plain'), 10);
          setDragIdx(null);
          if (Number.isInteger(from) && from >= 0 && from < 36 && from !== opts.invIdx) {
            onSwapSlots(from, opts.invIdx);
            setSelectedIdx(null);
          }
        }}
        onDragEnd={() => setDragIdx(null)}
        onClick={opts.onClick}
        onContextMenu={(e) => {
          if (opts.onContextMenu) {
            e.preventDefault();
            opts.onContextMenu(e);
          }
        }}
        onDoubleClick={opts.onDoubleClick}
        onMouseEnter={() => setHoveredStack(stack)}
        onMouseLeave={() => setHoveredStack(null)}
        className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
          opts.highlighted
            ? 'bg-emerald-500/20 border-emerald-400'
            : hasEnchants
              ? 'bg-[#1c1330]/80 border-purple-400/55 hover:border-purple-300'
              : 'bg-black/45 border-white/12 hover:border-white/35'
        }`}
        title={stack?.customName ?? item?.name ?? opts.label}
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
            {hasEnchants && (
              <Sparkles className="absolute top-0.5 right-0.5 w-2.5 h-2.5 text-purple-300" />
            )}
            {stack && stack.count > 1 && (
              <span className="absolute bottom-0.5 right-1 text-[11px] font-mono tabular-nums font-bold text-white drop-shadow">
                {stack.count}
              </span>
            )}
            {pct !== null && (
              <span className="absolute bottom-0.5 left-1 right-1 h-1 bg-black/70 rounded-sm overflow-hidden">
                <span
                  className={`block h-full ${pct > 0.5 ? 'bg-emerald-400' : pct > 0.25 ? 'bg-amber-400' : 'bg-rose-400'}`}
                  style={{ width: `${pct * 100}%` }}
                />
              </span>
            )}
          </>
        ) : (
          opts.label && <span className="text-[10px] text-slate-500">{opts.label}</span>
        )}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/82 p-4">
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col bg-[#11161c] border border-white/12 rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Hammer className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-lg font-semibold text-white">
              {isContainer ? chestTitle : 'Inventory & Crafting'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSortBackpack}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
              title="Sort backpack alphabetically & merge stacks"
            >
              <ArrowUpDown className="w-3.5 h-3.5" /> Sort
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                showGrid
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/12 bg-white/5 hover:bg-white/10 text-slate-200'
              }`}
              title="Toggle 2×2 / 3×3 crafting grid"
            >
              <Grid3X3 className="w-3.5 h-3.5" /> Grid
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
              aria-label="Close inventory"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Container + Armor + Backpack + Hotbar */}
          <div className="lg:col-span-6 space-y-4">
            {isContainer && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-300">
                  {station === 'shulker' ? 'Shulker Box' : station === 'barrel' ? 'Barrel Storage' : 'Chest Storage'} (click item to transfer)
                </div>
                <div className="grid grid-cols-9 gap-1.5">
                  {chestSlots.slice(0, 27).map((st, idx) =>
                    renderSlot(st, `c_${idx}`, {
                      onClick: () => onMoveChest('chest', idx),
                    }),
                  )}
                </div>
              </div>
            )}

            {/* Armor & Offhand */}
            <div className="flex items-center gap-3 bg-black/25 p-3 rounded-lg border border-white/8">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 w-14 shrink-0">
                <Shield className="w-3.5 h-3.5 text-slate-300" />
                <span>Gear</span>
              </div>
              <div className="flex items-center gap-1.5">
                {['Head', 'Chest', 'Legs', 'Boots'].map((lbl, i) =>
                  renderSlot(armor[i], `a_${i}`, {
                    onClick: () => onEquipArmor(i),
                    label: lbl,
                  }),
                )}
              </div>
              <div className="ml-auto flex items-center gap-2">
                <span className="text-xs text-slate-500">Off</span>
                {renderSlot(offhand, 'offhand', {
                  onClick: onSwapOffhand,
                  label: 'Off',
                })}
              </div>
            </div>

            {/* Backpack (9..35) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Backpack</span>
                <span>
                  {selectedIdx !== null
                    ? 'Click destination slot to swap'
                    : 'Drag swap · Shift-click quick move · Right-click split · Double-click merge'}
                </span>
              </div>
              <div className="grid grid-cols-9 gap-1.5">
                {inventory.slice(9, 36).map((st, i) => {
                  const realIdx = i + 9;
                  return renderSlot(st, `inv_${realIdx}`, {
                    invIdx: realIdx,
                    highlighted: selectedIdx === realIdx,
                    onClick: (e) => {
                      if (e.shiftKey) {
                        if (isContainer) onMoveChest('inv', realIdx);
                        else if (st && registry.getItem(st.key)?.armorSlot) onEquipArmor(realIdx);
                        else {
                          const targetHb = inventory.slice(0, 9).findIndex((s) => !s);
                          onSwapSlots(realIdx, targetHb >= 0 ? targetHb : activeSlot);
                        }
                        setSelectedIdx(null);
                        return;
                      }
                      if (selectedIdx !== null && selectedIdx !== realIdx) {
                        onSwapSlots(selectedIdx, realIdx);
                        setSelectedIdx(null);
                        return;
                      }
                      if (isContainer) onMoveChest('inv', realIdx);
                      else if (st && registry.getItem(st.key)?.armorSlot) onEquipArmor(realIdx);
                      else setSelectedIdx(selectedIdx === realIdx ? null : realIdx);
                    },
                    onContextMenu: () => onSplitStack(realIdx),
                    onDoubleClick: () => onMergeStack(realIdx),
                  });
                })}
              </div>
            </div>

            {/* Hotbar (0..8) */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-xs text-slate-400">Hotbar (Keys 1–9 · Mouse Wheel)</div>
              <div className="grid grid-cols-9 gap-1.5">
                {inventory.slice(0, 9).map((st, idx) =>
                  renderSlot(st, `hb_${idx}`, {
                    invIdx: idx,
                    highlighted: activeSlot === idx || selectedIdx === idx,
                    label: String(idx + 1),
                    onClick: (e) => {
                      if (e.shiftKey) {
                        if (isContainer) onMoveChest('inv', idx);
                        else {
                          const targetBp = inventory.slice(9, 36).findIndex((s) => !s);
                          if (targetBp >= 0) onSwapSlots(idx, targetBp + 9);
                        }
                        return;
                      }
                      if (selectedIdx !== null && selectedIdx !== idx) {
                        onSwapSlots(selectedIdx, idx);
                        setSelectedIdx(null);
                      } else if (isContainer) {
                        onMoveChest('inv', idx);
                      } else {
                        onSetActiveSlot(idx);
                      }
                    },
                    onContextMenu: () => onSplitStack(idx),
                    onDoubleClick: () => onMergeStack(idx),
                  }),
                )}
              </div>
            </div>

            {/* Tooltip Inspector */}
            <div className="min-h-[68px] bg-black/35 border border-white/8 rounded-lg px-4 py-2.5">
              {hoveredItem ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-sm font-semibold ${hoveredStack?.enchantments && Object.keys(hoveredStack.enchantments).length > 0 ? 'text-purple-200' : 'text-white'}`}>
                      {hoveredStack?.customName ?? hoveredItem.name}
                    </span>
                    <span className="text-xs text-slate-400 capitalize">{hoveredItem.category}</span>
                    {hoveredItem.damage ? <span className="text-xs text-amber-300 tabular-nums">{hoveredItem.damage} dmg</span> : null}
                    {hoveredItem.armorPoints ? <span className="text-xs text-sky-300 tabular-nums">+{hoveredItem.armorPoints} armor</span> : null}
                    {hoveredItem.durability && hoveredStack?.durability !== undefined && (
                      <span className="text-xs text-slate-300 font-mono tabular-nums">
                        {hoveredStack.durability}/{hoveredItem.durability}
                      </span>
                    )}
                  </div>
                  {hoveredStack?.enchantments && Object.keys(hoveredStack.enchantments).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {Object.entries(hoveredStack.enchantments).map(([enchId, lvl]) => (
                        lvl !== undefined && (
                          <span key={enchId} className="text-[11px] font-medium text-purple-300 capitalize">
                            {enchId.replace('_', ' ')} {formatRoman(lvl)}
                          </span>
                        )
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-slate-400 mt-0.5">{hoveredItem.description}</p>
                </>
              ) : (
                <p className="text-xs text-slate-500 mt-2">
                  Hover any item or recipe to inspect stats, durability, and enchantments.
                </p>
              )}
            </div>
          </div>

          {/* Right: Multi-Station Crafting Panel + Optional Grid */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            {showGrid && (
              <div className="bg-black/35 border border-white/10 rounded-lg p-3.5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Interactive Crafting Grid</span>
                  <div className="flex gap-1">
                    {([2, 3] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          setGridSize(sz);
                          setGridKeys(Array(9).fill(null));
                        }}
                        className={`px-2 py-0.5 rounded border cursor-pointer ${
                          gridSize === sz ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-white/10 text-slate-400'
                        }`}
                      >
                        {sz}×{sz}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setGridKeys(Array(9).fill(null))}
                      className="px-2 py-0.5 rounded border border-white/10 text-slate-400 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className={`grid gap-1.5 ${gridSize === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                    {(gridSize === 2 ? [0, 1, 3, 4] : [0, 1, 2, 3, 4, 5, 6, 7, 8]).map((cellIdx) => {
                      const k = gridKeys[cellIdx];
                      const item = k ? registry.getItem(k) : undefined;
                      return (
                        <button
                          key={cellIdx}
                          type="button"
                          onClick={() => {
                            const heldKey = inventory[activeSlot]?.key ?? null;
                            const next = [...gridKeys];
                            next[cellIdx] = k ? null : heldKey;
                            setGridKeys(next);
                          }}
                          className="w-10 h-10 rounded border border-white/15 bg-black/50 flex items-center justify-center cursor-pointer hover:border-emerald-400"
                          title={item ? `${item.name} (click to remove)` : 'Click to place active hotbar item'}
                        >
                          {item && (
                            <span
                              className="w-6 h-6 rounded-sm border border-black/35"
                              style={{ backgroundColor: item.color }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-slate-500 text-sm">→</div>
                  <button
                    type="button"
                    disabled={!matchedGridRecipe || !canCraft(matchedGridRecipe)}
                    onClick={() => {
                      if (matchedGridRecipe && canCraft(matchedGridRecipe)) {
                        onCraft(matchedGridRecipe);
                      }
                    }}
                    className={`flex-1 p-2.5 rounded-lg border text-left text-xs ${
                      matchedGridRecipe && canCraft(matchedGridRecipe)
                        ? 'border-emerald-400 bg-emerald-500/15 text-white cursor-pointer'
                        : 'border-white/10 bg-black/30 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {matchedGridRecipe
                      ? `Craft ${registry.getItem(matchedGridRecipe.output.key)?.name ?? matchedGridRecipe.output.key} ×${matchedGridRecipe.output.count}`
                      : 'Click grid cells with a hotbar item selected to match a recipe'}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-1 bg-black/35 p-1 rounded-lg border border-white/8">
              {STATIONS.map((st) => (
                <button
                  key={st.id}
                  type="button"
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
                    type="button"
                    onClick={() => ok && onCraft(r)}
                    onMouseEnter={() => setHoveredStack({ key: r.output.key, count: r.output.count })}
                    onMouseLeave={() => setHoveredStack(null)}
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
                    <span className={`text-xs font-medium shrink-0 ${ok ? 'text-emerald-400' : 'text-slate-500'}`}>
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
