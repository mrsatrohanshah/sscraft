import React, { useEffect, useState } from 'react';
import {
  Award,
  Download,
  HardDrive,
  Keyboard,
  Library,
  PackagePlus,
  RotateCcw,
  ShoppingBag,
  Smartphone,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_KEY_BINDINGS,
  DEFAULT_MOBILE_HUD,
  GameSettings,
  ItemStack,
  KeyBindings,
  PackManifest,
  RemotePlayer,
  VillagerTrade,
} from '../game/types';
import { ItemIcon } from './ItemIcon';
import { ACHIEVEMENTS, getKeyLabel, VILLAGER_TRADES } from '../game/gameplay';
import { clearAllBackups, getStorageStats, triggerDownload } from '../game/storage';
import { generateSamplePackZip } from '../game/addons';
import { registry } from '../game/registry';

function ModalFrame({ title, icon, onClose, width = 'max-w-3xl', children }: { title: string; icon: React.ReactNode; onClose: () => void; width?: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 safe-pad-modal">
      <div className={`w-full ${width} max-h-[92dvh] flex flex-col rounded-2xl border border-white/15 bg-[#10161c] text-slate-100 shadow-2xl overflow-hidden`}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5 text-sm font-semibold tracking-wide uppercase font-display">
            {icon}
            {title}
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function AchievementsModal({ unlocked, onClose }: { unlocked: Set<string>; onClose: () => void }) {
  const pct = Math.round((unlocked.size / Math.max(1, ACHIEVEMENTS.length)) * 100);
  return (
    <ModalFrame title={`Achievements · ${unlocked.size}/${ACHIEVEMENTS.length} (${pct}%)`} icon={<Award className="w-4 h-4 text-amber-400" />} onClose={onClose}>
      <div className="h-2 rounded-full bg-white/10 mb-5 overflow-hidden">
        <div className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {ACHIEVEMENTS.map((a) => {
          const done = unlocked.has(a.id);
          return (
            <div
              key={a.id}
              className={`flex items-start gap-3 p-3.5 rounded-xl border ${done ? 'border-emerald-400/40 bg-emerald-950/25' : 'border-white/10 bg-white/[0.03] opacity-70'}`}
            >
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border border-white/15"
                style={{ backgroundColor: done ? a.color : '#222b33' }}
              >
                <Award className={`w-4 h-4 ${done ? 'text-[#0e1419]' : 'text-slate-400'}`} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold truncate">{a.title}</span>
                  <span className="text-[11px] font-mono text-amber-300 tabular-nums">+{a.xpReward} XP</span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{a.description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </ModalFrame>
  );
}

export function TradingModal({
  profession,
  inventory,
  onTrade,
  onClose,
}: {
  profession: VillagerTrade['profession'];
  inventory: (ItemStack | null)[];
  onTrade: (trade: VillagerTrade) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<VillagerTrade['profession'] | 'all'>(profession);
  const countOf = (key: string) => inventory.reduce((s, st) => s + (st && st.key === key ? st.count : 0), 0);
  const rows = filter === 'all' ? VILLAGER_TRADES : VILLAGER_TRADES.filter((t) => t.profession === filter);

  return (
    <ModalFrame title={`Villager Trading · ${profession}`} icon={<ShoppingBag className="w-4 h-4 text-emerald-400" />} onClose={onClose} width="max-w-2xl">
      <div className="flex flex-wrap items-center gap-1.5 mb-4">
        {(['all', 'farmer', 'blacksmith', 'toolsmith', 'librarian', 'cleric'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setFilter(p)}
            className={`px-3 py-1 rounded-lg text-xs font-medium capitalize border ${filter === p ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'}`}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="space-y-2.5">
        {rows.map((t) => {
          const have = countOf(t.costKey);
          const canBuy = have >= t.costCount;
          const costDef = registry.getItem(t.costKey);
          const outDef = registry.getItem(t.outputKey);
          return (
            <div key={t.id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-white/10 bg-white/[0.03]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded bg-black/45 border border-white/10 flex items-center justify-center shrink-0">
                    <ItemIcon itemKey={t.costKey} size={22} />
                  </span>
                  <span className="text-xs font-mono tabular-nums">{t.costCount} {costDef?.name ?? t.costKey}</span>
                </div>
                <span className="text-slate-500 text-xs">→</span>
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded bg-black/45 border border-white/10 flex items-center justify-center shrink-0">
                    <ItemIcon itemKey={t.outputKey} size={22} />
                  </span>
                  <span className="text-xs font-semibold">{t.outputCount} {outDef?.name ?? t.outputKey}</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] text-slate-400 tabular-nums">Have {have}</span>
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onTrade(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${canBuy ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-white/5 text-slate-500 cursor-not-allowed'}`}
                >
                  Trade
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ModalFrame>
  );
}

const KEY_LABELS: Record<keyof KeyBindings, string> = {
  forward: 'Move Forward',
  backward: 'Move Backward',
  left: 'Strafe Left',
  right: 'Strafe Right',
  jump: 'Jump / Ascend',
  sneak: 'Sneak / Block',
  sprint: 'Sprint',
  inventory: 'Inventory',
  drop: 'Drop Item',
  swapOffhand: 'Swap Offhand',
  chat: 'Open Chat',
  command: 'Command Input',
  perspective: 'Camera Perspective',
  hideHud: 'Hide HUD',
  screenshot: 'Screenshot',
  debug: 'Debug Overlay',
  playerList: 'Multiplayer List',
};

export function ControlsModal({
  settings,
  onChange,
  onClose,
}: {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'keyboard' | 'mobile'>('keyboard');
  const [capturing, setCapturing] = useState<keyof KeyBindings | null>(null);

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setCapturing(null);
        return;
      }
      onChange({
        ...settings,
        keyBindings: { ...settings.keyBindings, [capturing]: e.code },
      });
      setCapturing(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturing, settings, onChange]);

  const mh = settings.mobileHud;
  const setMh = (patch: Partial<typeof mh>) => onChange({ ...settings, mobileHud: { ...mh, ...patch } });

  return (
    <ModalFrame title="Controls & Touch HUD" icon={<Keyboard className="w-4 h-4 text-sky-400" />} onClose={onClose}>
      <div className="flex items-center gap-2 mb-4">
        <button
          type="button"
          onClick={() => setTab('keyboard')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border ${tab === 'keyboard' ? 'border-sky-400 bg-sky-500/20 text-sky-200' : 'border-white/10 bg-white/5 text-slate-300'}`}
        >
          <Keyboard className="w-3.5 h-3.5" /> PC Keyboard & Mouse
        </button>
        <button
          type="button"
          onClick={() => setTab('mobile')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border ${tab === 'mobile' ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-white/10 bg-white/5 text-slate-300'}`}
        >
          <Smartphone className="w-3.5 h-3.5" /> Android Touch Layout
        </button>
      </div>

      {tab === 'keyboard' ? (
        <div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
            {(Object.keys(KEY_LABELS) as (keyof KeyBindings)[]).map((k) => (
              <div key={k} className="flex items-center justify-between px-3 py-2 rounded-lg border border-white/10 bg-white/[0.03]">
                <span className="text-xs text-slate-300">{KEY_LABELS[k]}</span>
                <button
                  type="button"
                  onClick={() => setCapturing(k)}
                  className={`min-w-[74px] px-2.5 py-1 rounded text-xs font-mono border ${capturing === k ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-white/20 bg-white/10 text-white hover:bg-white/20'}`}
                >
                  {capturing === k ? 'Press...' : getKeyLabel(settings.keyBindings[k])}
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-white/10">
            <span className="text-xs text-slate-400">Mouse wheel cycles hotbar slots 1–9 · LMB Break/Attack · RMB Place/Use</span>
            <button
              type="button"
              onClick={() => onChange({ ...settings, keyBindings: { ...DEFAULT_KEY_BINDINGS } })}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-white/15 bg-white/5 hover:bg-white/10"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between p-3 rounded-xl border border-white/10 bg-white/[0.03]">
            <span>Show On-Screen Touch Controls</span>
            <button
              type="button"
              onClick={() => onChange({ ...settings, mobileControls: !settings.mobileControls })}
              className={`px-3 py-1 rounded-lg font-semibold ${settings.mobileControls ? 'bg-emerald-600 text-white' : 'bg-white/10 text-slate-300'}`}
            >
              {settings.mobileControls ? 'Enabled' : 'Disabled'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-2 block">
              <span className="text-slate-300">Handedness</span>
              <div className="flex gap-2">
                {(['right', 'left'] as const).map((h) => (
                  <button key={h} type="button" onClick={() => setMh({ handedness: h })} className={`flex-1 py-1.5 rounded-lg capitalize border ${mh.handedness === h ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-white/10 bg-white/5'}`}>
                    {h}-Handed
                  </button>
                ))}
              </div>
            </label>
            <label className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-2 block">
              <span className="text-slate-300">Joystick Mode</span>
              <div className="flex gap-2">
                {(['fixed', 'floating'] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMh({ joystickMode: m })} className={`flex-1 py-1.5 rounded-lg capitalize border ${mh.joystickMode === m ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-white/10 bg-white/5'}`}>
                    {m}
                  </button>
                ))}
              </div>
            </label>
            <label className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-1.5 block">
              <div className="flex justify-between"><span>Joystick Size</span><span className="font-mono tabular-nums">{Math.round(mh.joystickSize * 100)}%</span></div>
              <input type="range" min={0.7} max={1.4} step={0.05} value={mh.joystickSize} onChange={(e) => setMh({ joystickSize: Number(e.target.value) })} className="w-full accent-emerald-500" />
            </label>
            <label className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-1.5 block">
              <div className="flex justify-between"><span>Button Size</span><span className="font-mono tabular-nums">{Math.round(mh.buttonSize * 100)}%</span></div>
              <input type="range" min={0.7} max={1.4} step={0.05} value={mh.buttonSize} onChange={(e) => setMh({ buttonSize: Number(e.target.value) })} className="w-full accent-emerald-500" />
            </label>
            <label className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-1.5 block">
              <div className="flex justify-between"><span>HUD Opacity</span><span className="font-mono tabular-nums">{Math.round(mh.opacity * 100)}%</span></div>
              <input type="range" min={0.25} max={1.0} step={0.05} value={mh.opacity} onChange={(e) => setMh({ opacity: Number(e.target.value) })} className="w-full accent-emerald-500" />
            </label>
            <label className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-1.5 block">
              <div className="flex justify-between"><span>Camera Touch Sensitivity</span><span className="font-mono tabular-nums">{mh.touchCameraSensitivity.toFixed(1)}×</span></div>
              <input type="range" min={0.4} max={2.0} step={0.1} value={mh.touchCameraSensitivity} onChange={(e) => setMh({ touchCameraSensitivity: Number(e.target.value) })} className="w-full accent-emerald-500" />
            </label>
          </div>
          <div className="flex justify-end pt-2 border-t border-white/10">
            <button type="button" onClick={() => onChange({ ...settings, mobileHud: { ...DEFAULT_MOBILE_HUD } })} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10">
              <RotateCcw className="w-3.5 h-3.5" /> Reset Touch Layout
            </button>
          </div>
        </div>
      )}
    </ModalFrame>
  );
}

export function StorageModal({ onClose }: { onClose: () => void }) {
  const [stats, setStats] = useState<{ worldCount: number; backupCount: number; packCount: number; approxBytes: number; quotaBytes: number } | null>(null);
  const refresh = () => getStorageStats().then(setStats).catch(() => {});
  useEffect(() => {
    refresh();
  }, []);

  const fmt = (b: number) => (b > 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(2)} MB` : `${Math.round(b / 1024)} KB`);

  return (
    <ModalFrame title="Storage Manager" icon={<HardDrive className="w-4 h-4 text-sky-400" />} onClose={onClose} width="max-w-xl">
      {!stats ? (
        <p className="text-sm text-slate-400">Calculating IndexedDB usage...</p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03]">
              <div className="text-2xl font-mono font-bold tabular-nums">{stats.worldCount}</div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400 mt-1">Worlds</div>
            </div>
            <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03]">
              <div className="text-2xl font-mono font-bold tabular-nums">{stats.backupCount}</div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400 mt-1">Backups</div>
            </div>
            <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03]">
              <div className="text-2xl font-mono font-bold tabular-nums">{stats.packCount}</div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400 mt-1">Packs</div>
            </div>
          </div>
          <div className="p-4 rounded-xl border border-white/10 bg-white/[0.03]">
            <div className="flex justify-between text-xs mb-2">
              <span className="text-slate-300">Estimated Usage</span>
              <span className="font-mono tabular-nums">{fmt(stats.approxBytes)} {stats.quotaBytes > 0 ? `/ ${fmt(stats.quotaBytes)}` : ''}</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-sky-400"
                style={{ width: `${stats.quotaBytes > 0 ? Math.min(100, (stats.approxBytes / stats.quotaBytes) * 100) : 4}%` }}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={stats.backupCount === 0}
              onClick={async () => {
                await clearAllBackups();
                refresh();
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-rose-400/30 bg-rose-950/40 text-rose-200 hover:bg-rose-900/50 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear Saved Backups
            </button>
          </div>
        </div>
      )}
    </ModalFrame>
  );
}

const STARTER_SAMPLES: { kind: 'crystal_blocks' | 'forest_texture' | 'script_welcome'; name: string; type: string; desc: string; color: string }[] = [
  {
    kind: 'crystal_blocks',
    name: 'Aether Crystal Addon',
    type: '.mcaddon',
    desc: 'Includes a custom block, shaped recipe, custom entity definition, and kit .mcfunction script.',
    color: '#5be2e8',
  },
  {
    kind: 'forest_texture',
    name: 'Emerald Meadow RP',
    type: '.mcpack',
    desc: 'Genuine Bedrock resource pack PNG override that live-patches the PBR grass_top atlas.',
    color: '#4ea88a',
  },
  {
    kind: 'script_welcome',
    name: 'Sandbox Script Demo',
    type: '.mcpack',
    desc: 'Demonstrates safe @minecraft/server-style break/place event hooks inside an isolated Web Worker.',
    color: '#c084fc',
  },
];

export function LibraryModal({
  onInstallSample,
  onClose,
}: {
  onInstallSample: (file: File) => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <ModalFrame title="Local Content Library" icon={<Library className="w-4 h-4 text-emerald-400" />} onClose={onClose} width="max-w-2xl">
      <p className="text-xs text-slate-400 mb-4">
        Generate real, standards-compliant Bedrock-format starter packages locally to test importing, live PBR texture patching, custom entities, `.mcfunction` scripts, and the Web Worker Script API sandbox.
      </p>
      <div className="space-y-3">
        {STARTER_SAMPLES.map((s) => (
          <div key={s.kind} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-white/10 bg-white/[0.03]">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg shrink-0 border border-white/20" style={{ backgroundColor: s.color }} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{s.name}</span>
                  <span className="text-[11px] font-mono text-slate-400">{s.type}</span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{s.desc}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busy === s.kind}
                onClick={async () => {
                  const { blob, fileName } = await generateSamplePackZip(s.kind);
                  triggerDownload(blob, fileName);
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs border border-white/15 bg-white/5 hover:bg-white/10"
              >
                <Download className="w-3.5 h-3.5" /> Save
              </button>
              <button
                type="button"
                disabled={busy === s.kind}
                onClick={async () => {
                  setBusy(s.kind);
                  try {
                    const { blob, fileName } = await generateSamplePackZip(s.kind);
                    await onInstallSample(new File([blob], fileName, { type: 'application/zip' }));
                    onClose();
                  } finally {
                    setBusy(null);
                  }
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
              >
                <PackagePlus className="w-3.5 h-3.5" /> {busy === s.kind ? 'Installing...' : 'Install'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </ModalFrame>
  );
}

export function PlayersListOverlay({
  roomName,
  localName,
  localHealth,
  localMode,
  remotePlayers,
  packs,
}: {
  roomName: string;
  localName: string;
  localHealth: number;
  localMode: string;
  remotePlayers: RemotePlayer[];
  packs: PackManifest[];
}) {
  return (
    <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[340px] rounded-xl border border-white/15 bg-[#0e1419]/92 text-slate-100 p-4 shadow-2xl pointer-events-none">
      <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-300 pb-2 mb-2 border-b border-white/10">
        <span className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-emerald-400" /> {roomName || 'Local Session'}</span>
        <span className="font-mono tabular-nums">{remotePlayers.length + 1} online</span>
      </div>
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between px-2 py-1 rounded bg-white/5">
          <span className="font-semibold text-emerald-300">{localName} (You)</span>
          <span className="font-mono text-slate-300 tabular-nums">{localMode} · {localHealth} HP</span>
        </div>
        {remotePlayers.map((p) => (
          <div key={p.id} className="flex items-center justify-between px-2 py-1 rounded bg-white/[0.03]">
            <span className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: p.color }} />
              {p.name} {p.role === 'admin' ? '(Host)' : ''}
            </span>
            <span className="font-mono text-slate-400 tabular-nums">{p.mode} · {p.health} HP</span>
          </div>
        ))}
      </div>
      {packs.filter((p) => p.enabled).length > 0 && (
        <div className="mt-2 pt-2 border-t border-white/10 text-[11px] text-slate-400">
          Active packs: {packs.filter((p) => p.enabled).map((p) => p.name).join(', ')}
        </div>
      )}
    </div>
  );
}
