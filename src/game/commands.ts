import {
  Difficulty,
  DimensionId,
  EffectType,
  EnchantmentId,
  GameMode,
  GameRules,
  MobKind,
  ScoreboardState,
  WeatherType,
} from './types';
import { registry } from './registry';
import { EFFECT_META, ENCHANTMENTS } from './gameplay';

export interface CommandContext {
  playerName: string;
  playerPos: { x: number; y: number; z: number };
  dimension: DimensionId;
  gameRules: GameRules;
  scoreboard: ScoreboardState | null;
  tags: Set<string>;
  functions: Record<string, string>;
  isAdmin: boolean;
  setMode: (mode: GameMode) => void;
  setDifficulty: (diff: Difficulty) => void;
  setTime: (t: number) => void;
  setWeather: (w: WeatherType) => void;
  setDimension: (d: DimensionId) => void;
  giveItem: (key: string, count: number) => boolean;
  clearInventory: (key?: string) => number;
  teleport: (x: number, y: number, z: number) => void;
  setSpawnPoint: (x: number, y: number, z: number) => void;
  summonMob: (kind: MobKind, x: number, y: number, z: number) => boolean;
  killEntities: (target: string) => number;
  fillBlocks: (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, blockKey: string) => number;
  setBlockAt: (x: number, y: number, z: number, blockKey: string) => boolean;
  cloneBlocks: (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, dx: number, dy: number, dz: number) => number;
  applyEffect: (effect: EffectType, duration: number, amplifier: number) => void;
  clearEffects: () => void;
  enchantHeld: (id: EnchantmentId, level: number) => boolean;
  addXp: (amount: number, levels?: boolean) => void;
  updateGameRule: (rule: keyof GameRules, value: boolean | number) => void;
  setScoreboard: (sb: ScoreboardState | null) => void;
  playSound: (kind: string) => void;
  spawnParticles: (x: number, y: number, z: number, color: string) => void;
  showTitle: (title: string, subtitle?: string) => void;
  broadcast: (text: string, color?: string) => void;
  locateNearest: (query: string) => { x: number; y: number; z: number; label: string } | null;
}

export interface CommandSpec {
  name: string;
  usage: string;
  description: string;
  aliases?: string[];
  adminOnly?: boolean;
}

export const COMMAND_SPECS: CommandSpec[] = [
  { name: 'help', usage: '/help', description: 'List available commands.' },
  { name: 'gamemode', usage: '/gamemode <survival|creative|hardcore|adventure|spectator>', description: 'Switch game mode.' },
  { name: 'give', usage: '/give <item> [count]', description: 'Add items to your inventory.' },
  { name: 'clear', usage: '/clear [item]', description: 'Clear inventory or a specific item.' },
  { name: 'tp', usage: '/tp <x> <y> <z>', aliases: ['teleport'], description: 'Teleport player (~ relative coords supported).' },
  { name: 'time', usage: '/time set <day|noon|night|midnight|ticks>', description: 'Set world time.' },
  { name: 'weather', usage: '/weather <clear|rain|storm|snow|fog|dust>', description: 'Change world weather.' },
  { name: 'difficulty', usage: '/difficulty <peaceful|easy|normal|hard>', description: 'Set game difficulty.' },
  { name: 'dimension', usage: '/dimension <overworld|nether|end>', description: 'Travel to another dimension.' },
  { name: 'effect', usage: '/effect <give|clear> [effect] [seconds] [amp]', description: 'Apply or clear potion effects.' },
  { name: 'enchant', usage: '/enchant <enchantment> [level]', description: 'Enchant held tool or weapon.' },
  { name: 'summon', usage: '/summon <mob> [x] [y] [z]', description: 'Summon a creature or boss.' },
  { name: 'kill', usage: '/kill [@e|@s|hostile|passive]', description: 'Remove entities or respawn.' },
  { name: 'fill', usage: '/fill <x1> <y1> <z1> <x2> <y2> <z2> <block>', description: 'Fill region (max 4096 blocks).' },
  { name: 'setblock', usage: '/setblock <x> <y> <z> <block>', description: 'Place a single block.' },
  { name: 'clone', usage: '/clone <x1> <y1> <z1> <x2> <y2> <z2> <dx> <dy> <dz>', description: 'Clone region (max 2048 blocks).' },
  { name: 'locate', usage: '/locate <village|outpost|portal|boss>', description: 'Locate nearest structure.' },
  { name: 'spawnpoint', usage: '/spawnpoint [x] [y] [z]', description: 'Set respawn coordinates.' },
  { name: 'gamerule', usage: '/gamerule <rule> <true|false|num>', description: 'Toggle world game rules.' },
  { name: 'experience', usage: '/experience add <amount> [levels]', aliases: ['xp'], description: 'Grant XP or levels.' },
  { name: 'scoreboard', usage: '/scoreboard <objective|set|clear> ...', description: 'Manage on-screen scoreboard.' },
  { name: 'tag', usage: '/tag <add|remove|list> [tag]', description: 'Manage player entity tags.' },
  { name: 'execute', usage: '/execute at @s run <command>', description: 'Run command in player context.' },
  { name: 'function', usage: '/function <name|list>', description: 'Run an imported .mcfunction script.' },
  { name: 'playsound', usage: '/playsound <click|thunder|enchant|anvil|note|explosion>', description: 'Play procedural audio cue.' },
  { name: 'particle', usage: '/particle <colorHex> [x] [y] [z]', description: 'Spawn particle burst.' },
  { name: 'title', usage: '/title <text>', description: 'Show center-screen banner title.' },
  { name: 'say', usage: '/say <message>', description: 'Broadcast a message to chat.' },
  { name: 'tell', usage: '/tell <player> <message>', aliases: ['msg', 'w'], description: 'Send a direct whisper.' },
];

const MOB_KINDS: MobKind[] = [
  'pig', 'cow', 'sheep', 'chicken', 'villager', 'zombie', 'skeleton', 'creeper', 'spider', 'squid', 'bird', 'golem', 'aether_dragon', 'warden',
];

function parseCoord(raw: string | undefined, base: number): number | null {
  if (raw === undefined) return null;
  if (raw === '~') return Math.floor(base);
  if (raw.startsWith('~')) {
    const off = Number(raw.slice(1));
    return Number.isFinite(off) ? Math.floor(base + off) : null;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? Math.floor(n) : null;
}

export function getCommandSuggestions(input: string, extraFunctions: string[] = []): string[] {
  if (!input.startsWith('/')) return [];
  const raw = input.slice(1);
  const parts = raw.split(/\s+/);
  const cmd = (parts[0] ?? '').toLowerCase();

  if (parts.length <= 1) {
    const names = COMMAND_SPECS.flatMap((c) => [c.name, ...(c.aliases ?? [])]);
    return names.filter((n) => n.startsWith(cmd)).slice(0, 8).map((n) => `/${n} `);
  }

  const last = (parts[parts.length - 1] ?? '').toLowerCase();
  if (cmd === 'gamemode') {
    return ['survival', 'creative', 'hardcore', 'adventure', 'spectator'].filter((m) => m.startsWith(last)).map((m) => `/gamemode ${m}`);
  }
  if (cmd === 'weather') {
    return ['clear', 'rain', 'storm', 'snow', 'fog', 'dust'].filter((w) => w.startsWith(last)).map((w) => `/weather ${w}`);
  }
  if (cmd === 'difficulty') {
    return ['peaceful', 'easy', 'normal', 'hard'].filter((d) => d.startsWith(last)).map((d) => `/difficulty ${d}`);
  }
  if (cmd === 'dimension') {
    return ['overworld', 'nether', 'end'].filter((d) => d.startsWith(last)).map((d) => `/dimension ${d}`);
  }
  if (cmd === 'time' && parts.length === 2) return ['/time set day', '/time set noon', '/time set night', '/time set midnight'];
  if (cmd === 'time' && parts.length === 3) {
    return ['day', 'noon', 'night', 'midnight', '0', '6000', '13000', '18000'].filter((v) => v.startsWith(last)).map((v) => `/time set ${v}`);
  }
  if (cmd === 'give' && parts.length === 2) {
    return registry.getAllItems().map((i) => i.key).filter((k) => k.includes(last)).slice(0, 8).map((k) => `/give ${k} 16`);
  }
  if (cmd === 'summon' && parts.length === 2) {
    return MOB_KINDS.filter((k) => k.includes(last)).slice(0, 8).map((k) => `/summon ${k}`);
  }
  if (cmd === 'effect' && parts.length === 3) {
    return Object.keys(EFFECT_META).filter((k) => k.includes(last)).slice(0, 8).map((k) => `/effect give ${k} 60 0`);
  }
  if (cmd === 'enchant' && parts.length === 2) {
    return Object.keys(ENCHANTMENTS).filter((k) => k.includes(last)).slice(0, 8).map((k) => `/enchant ${k} 2`);
  }
  if (cmd === 'gamerule' && parts.length === 2) {
    const rules = ['keepInventory', 'doDaylightCycle', 'doWeatherCycle', 'doMobSpawning', 'mobGriefing', 'fallDamage', 'pvp', 'naturalRegeneration', 'showCoordinates'];
    return rules.filter((r) => r.toLowerCase().includes(last)).slice(0, 8).map((r) => `/gamerule ${r} true`);
  }
  if (cmd === 'locate' && parts.length === 2) {
    return ['village', 'outpost', 'portal', 'boss'].filter((s) => s.startsWith(last)).map((s) => `/locate ${s}`);
  }
  if (cmd === 'function' && parts.length === 2) {
    return ['list', ...extraFunctions].filter((s) => s.toLowerCase().includes(last)).slice(0, 8).map((s) => `/function ${s}`);
  }
  if ((cmd === 'setblock' || cmd === 'fill') && parts.length >= 4) {
    return registry.getAllBlocks().map((b) => b.key).filter((k) => k.includes(last)).slice(0, 6).map((k) => `${parts.slice(0, -1).join(' ').replace(/^\//, '/')} ${k}`.replace(/^/, cmd === 'setblock' ? '/' : '/'));
  }
  return [];
}

export function executeCommand(rawLine: string, ctx: CommandContext): { ok: boolean; message: string } {
  const line = rawLine.trim();
  if (!line.startsWith('/')) return { ok: false, message: 'Commands must start with /' };
  const tokens = line.slice(1).trim().split(/\s+/);
  const rawCmd = (tokens[0] ?? '').toLowerCase();
  const args = tokens.slice(1);
  const cmd = rawCmd === 'teleport' ? 'tp' : rawCmd === 'xp' ? 'experience' : rawCmd === 'msg' || rawCmd === 'w' ? 'tell' : rawCmd;

  switch (cmd) {
    case 'help': {
      return {
        ok: true,
        message: `Commands: ${COMMAND_SPECS.map((s) => `/${s.name}`).join(', ')}`,
      };
    }

    case 'gamemode': {
      const m = (args[0] ?? '').toLowerCase() as GameMode;
      if (!['survival', 'creative', 'hardcore', 'adventure', 'spectator'].includes(m)) {
        return { ok: false, message: 'Usage: /gamemode <survival|creative|hardcore|adventure|spectator>' };
      }
      ctx.setMode(m);
      return { ok: true, message: `Game mode set to ${m}.` };
    }

    case 'difficulty': {
      const d = (args[0] ?? '').toLowerCase() as Difficulty;
      if (!['peaceful', 'easy', 'normal', 'hard'].includes(d)) {
        return { ok: false, message: 'Usage: /difficulty <peaceful|easy|normal|hard>' };
      }
      ctx.setDifficulty(d);
      return { ok: true, message: `Difficulty set to ${d}.` };
    }

    case 'dimension': {
      const dim = (args[0] ?? '').toLowerCase() as DimensionId;
      if (!['overworld', 'nether', 'end'].includes(dim)) {
        return { ok: false, message: 'Usage: /dimension <overworld|nether|end>' };
      }
      ctx.setDimension(dim);
      return { ok: true, message: `Traveled to ${dim}.` };
    }

    case 'time': {
      const sub = (args[0] ?? '').toLowerCase();
      const val = (sub === 'set' ? args[1] : sub)?.toLowerCase();
      const map: Record<string, number> = { day: 1500, noon: 6000, sunset: 12000, night: 14500, midnight: 18000 };
      const ticks = val in map ? map[val] : Number(val);
      if (!Number.isFinite(ticks)) return { ok: false, message: 'Usage: /time set <day|noon|night|midnight|0-24000>' };
      ctx.setTime(((ticks % 24000) + 24000) % 24000);
      return { ok: true, message: `World time set to ${Math.floor(ticks)}.` };
    }

    case 'weather': {
      const w = (args[0] ?? '').toLowerCase() as WeatherType;
      if (!['clear', 'rain', 'storm', 'snow', 'fog', 'dust'].includes(w)) {
        return { ok: false, message: 'Usage: /weather <clear|rain|storm|snow|fog|dust>' };
      }
      ctx.setWeather(w);
      return { ok: true, message: `Weather changed to ${w}.` };
    }

    case 'give': {
      const rawKey = (args[0] ?? '').replace(/^minecraft:/, '').toLowerCase();
      const count = Math.max(1, Math.min(256, Math.floor(Number(args[1] ?? 1) || 1)));
      if (!rawKey) return { ok: false, message: 'Usage: /give <item> [count]' };
      const ok = ctx.giveItem(rawKey, count);
      return ok
        ? { ok: true, message: `Gave ${count} × ${rawKey}.` }
        : { ok: false, message: `Unknown item "${rawKey}" or inventory full.` };
    }

    case 'clear': {
      const key = args[0]?.replace(/^minecraft:/, '').toLowerCase();
      const removed = ctx.clearInventory(key);
      return { ok: true, message: `Cleared ${removed} item stack(s).` };
    }

    case 'tp': {
      const x = parseCoord(args[0], ctx.playerPos.x);
      const y = parseCoord(args[1], ctx.playerPos.y);
      const z = parseCoord(args[2], ctx.playerPos.z);
      if (x === null || y === null || z === null) return { ok: false, message: 'Usage: /tp <x> <y> <z>' };
      ctx.teleport(x + 0.5, Math.max(2, Math.min(92, y)), z + 0.5);
      return { ok: true, message: `Teleported to ${x}, ${y}, ${z}.` };
    }

    case 'spawnpoint': {
      const x = args.length >= 3 ? (parseCoord(args[0], ctx.playerPos.x) ?? Math.floor(ctx.playerPos.x)) : Math.floor(ctx.playerPos.x);
      const y = args.length >= 3 ? (parseCoord(args[1], ctx.playerPos.y) ?? Math.floor(ctx.playerPos.y)) : Math.floor(ctx.playerPos.y);
      const z = args.length >= 3 ? (parseCoord(args[2], ctx.playerPos.z) ?? Math.floor(ctx.playerPos.z)) : Math.floor(ctx.playerPos.z);
      ctx.setSpawnPoint(x, y, z);
      return { ok: true, message: `Spawn point set to ${x}, ${y}, ${z}.` };
    }

    case 'effect': {
      const sub = (args[0] ?? '').toLowerCase();
      if (sub === 'clear') {
        ctx.clearEffects();
        return { ok: true, message: 'Cleared all active effects.' };
      }
      const eff = (sub === 'give' ? args[1] : sub)?.toLowerCase() as EffectType;
      if (!(eff in EFFECT_META)) {
        return { ok: false, message: `Usage: /effect give <${Object.keys(EFFECT_META).join('|')}> [sec] [amp]` };
      }
      const dur = Math.max(1, Math.min(600, Number(sub === 'give' ? args[2] : args[1]) || 60));
      const amp = Math.max(0, Math.min(4, Math.floor(Number(sub === 'give' ? args[3] : args[2]) || 0)));
      ctx.applyEffect(eff, dur, amp);
      return { ok: true, message: `Applied ${EFFECT_META[eff].name} ${amp + 1} for ${dur}s.` };
    }

    case 'enchant': {
      const ench = (args[0] ?? '').toLowerCase() as EnchantmentId;
      if (!(ench in ENCHANTMENTS)) {
        return { ok: false, message: `Usage: /enchant <${Object.keys(ENCHANTMENTS).join('|')}> [level]` };
      }
      const lvl = Math.max(1, Math.min(ENCHANTMENTS[ench].maxLevel, Math.floor(Number(args[1]) || 1)));
      const ok = ctx.enchantHeld(ench, lvl);
      return ok
        ? { ok: true, message: `Enchanted held item with ${ENCHANTMENTS[ench].name} ${lvl}.` }
        : { ok: false, message: 'Hold an enchantable tool, weapon, or armor piece.' };
    }

    case 'summon': {
      const kind = (args[0] ?? '').replace(/^minecraft:/, '').toLowerCase() as MobKind;
      if (!MOB_KINDS.includes(kind)) {
        return { ok: false, message: `Usage: /summon <${MOB_KINDS.join('|')}> [x] [y] [z]` };
      }
      const x = args[1] ? (parseCoord(args[1], ctx.playerPos.x) ?? ctx.playerPos.x) : ctx.playerPos.x + 2;
      const y = args[2] ? (parseCoord(args[2], ctx.playerPos.y) ?? ctx.playerPos.y) : ctx.playerPos.y + 1;
      const z = args[3] ? (parseCoord(args[3], ctx.playerPos.z) ?? ctx.playerPos.z) : ctx.playerPos.z + 2;
      const ok = ctx.summonMob(kind, x, y, z);
      return ok ? { ok: true, message: `Summoned ${kind} at ${Math.floor(x)}, ${Math.floor(y)}, ${Math.floor(z)}.` } : { ok: false, message: 'Failed to summon mob.' };
    }

    case 'kill': {
      const target = (args[0] ?? '@e').toLowerCase();
      const count = ctx.killEntities(target);
      return { ok: true, message: `Removed ${count} target(s).` };
    }

    case 'setblock': {
      const x = parseCoord(args[0], ctx.playerPos.x);
      const y = parseCoord(args[1], ctx.playerPos.y);
      const z = parseCoord(args[2], ctx.playerPos.z);
      const blockKey = (args[3] ?? '').replace(/^minecraft:/, '').toLowerCase();
      if (x === null || y === null || z === null || !blockKey) {
        return { ok: false, message: 'Usage: /setblock <x> <y> <z> <block>' };
      }
      const ok = ctx.setBlockAt(x, y, z, blockKey);
      return ok ? { ok: true, message: `Set (${x},${y},${z}) to ${blockKey}.` } : { ok: false, message: `Unknown block "${blockKey}".` };
    }

    case 'fill': {
      const x1 = parseCoord(args[0], ctx.playerPos.x);
      const y1 = parseCoord(args[1], ctx.playerPos.y);
      const z1 = parseCoord(args[2], ctx.playerPos.z);
      const x2 = parseCoord(args[3], ctx.playerPos.x);
      const y2 = parseCoord(args[4], ctx.playerPos.y);
      const z2 = parseCoord(args[5], ctx.playerPos.z);
      const blockKey = (args[6] ?? '').replace(/^minecraft:/, '').toLowerCase();
      if ([x1, y1, z1, x2, y2, z2].some((v) => v === null) || !blockKey) {
        return { ok: false, message: 'Usage: /fill <x1> <y1> <z1> <x2> <y2> <z2> <block>' };
      }
      const count = ctx.fillBlocks(x1!, y1!, z1!, x2!, y2!, z2!, blockKey);
      return count >= 0
        ? { ok: true, message: `Filled ${count} blocks with ${blockKey}.` }
        : { ok: false, message: 'Region too large (max 4096 blocks) or invalid block.' };
    }

    case 'clone': {
      const coords = args.slice(0, 9).map((a, i) => parseCoord(a, i % 3 === 0 ? ctx.playerPos.x : i % 3 === 1 ? ctx.playerPos.y : ctx.playerPos.z));
      if (coords.length < 9 || coords.some((c) => c === null)) {
        return { ok: false, message: 'Usage: /clone <x1> <y1> <z1> <x2> <y2> <z2> <dx> <dy> <dz>' };
      }
      const n = ctx.cloneBlocks(coords[0]!, coords[1]!, coords[2]!, coords[3]!, coords[4]!, coords[5]!, coords[6]!, coords[7]!, coords[8]!);
      return n >= 0 ? { ok: true, message: `Cloned ${n} blocks.` } : { ok: false, message: 'Clone region too large (max 2048 blocks).' };
    }

    case 'locate': {
      const q = (args[0] ?? 'village').toLowerCase();
      const found = ctx.locateNearest(q);
      return found
        ? { ok: true, message: `Nearest ${found.label}: ${found.x}, ${found.y}, ${found.z}` }
        : { ok: false, message: `Could not locate "${q}". Try village, outpost, portal, or boss.` };
    }

    case 'gamerule': {
      const key = args[0] as keyof GameRules | undefined;
      if (!key || !(key in ctx.gameRules)) {
        return { ok: false, message: `Rules: ${Object.keys(ctx.gameRules).join(', ')}` };
      }
      if (args[1] === undefined) {
        return { ok: true, message: `${key} = ${String(ctx.gameRules[key])}` };
      }
      if (key === 'randomTickSpeed') {
        const n = Math.max(0, Math.min(20, Math.floor(Number(args[1]) || 3)));
        ctx.updateGameRule(key, n);
        return { ok: true, message: `Rule ${key} set to ${n}.` };
      }
      const val = args[1].toLowerCase() === 'true' || args[1] === '1';
      ctx.updateGameRule(key, val);
      return { ok: true, message: `Rule ${key} set to ${val}.` };
    }

    case 'experience': {
      const isAdd = args[0]?.toLowerCase() === 'add';
      const amt = Math.floor(Number(isAdd ? args[1] : args[0]) || 0);
      const isLevels = (isAdd ? args[2] : args[1])?.toLowerCase().startsWith('l');
      if (!amt) return { ok: false, message: 'Usage: /xp add <amount> [levels]' };
      ctx.addXp(Math.max(-1000, Math.min(5000, amt)), isLevels);
      return { ok: true, message: `Added ${amt} ${isLevels ? 'level(s)' : 'XP'}.` };
    }

    case 'scoreboard': {
      const sub = (args[0] ?? '').toLowerCase();
      if (sub === 'clear') {
        ctx.setScoreboard(null);
        return { ok: true, message: 'Scoreboard cleared.' };
      }
      if (sub === 'objective' && args[1]) {
        const title = args.slice(1).join(' ');
        ctx.setScoreboard({ objective: title.slice(0, 28), entries: ctx.scoreboard?.entries ?? [] });
        return { ok: true, message: `Scoreboard objective set to "${title}".` };
      }
      if (sub === 'set' && args[1] && args[2] !== undefined) {
        const name = args[1].slice(0, 20);
        const score = Math.floor(Number(args[2]) || 0);
        const cur = ctx.scoreboard ?? { objective: 'Score', entries: [] };
        const entries = [...cur.entries.filter((e) => e.name !== name), { name, score }].sort((a, b) => b.score - a.score).slice(0, 6);
        ctx.setScoreboard({ objective: cur.objective, entries });
        return { ok: true, message: `Set ${name} = ${score}.` };
      }
      return { ok: false, message: 'Usage: /scoreboard <objective <title>|set <name> <score>|clear>' };
    }

    case 'tag': {
      const sub = (args[0] ?? 'list').toLowerCase();
      if (sub === 'list') return { ok: true, message: `Tags: ${Array.from(ctx.tags).join(', ') || '(none)'}` };
      if (sub === 'add' && args[1]) {
        ctx.tags.add(args[1].slice(0, 24));
        return { ok: true, message: `Added tag "${args[1]}".` };
      }
      if (sub === 'remove' && args[1]) {
        ctx.tags.delete(args[1]);
        return { ok: true, message: `Removed tag "${args[1]}".` };
      }
      return { ok: false, message: 'Usage: /tag <add|remove|list> [tag]' };
    }

    case 'execute': {
      const runIdx = args.indexOf('run');
      if (runIdx < 0 || !args[runIdx + 1]) {
        return { ok: false, message: 'Usage: /execute at @s run <command>' };
      }
      return executeCommand('/' + args.slice(runIdx + 1).join(' '), ctx);
    }

    case 'function': {
      const fnName = args[0];
      if (!fnName || fnName === 'list') {
        const names = Object.keys(ctx.functions);
        return { ok: true, message: names.length ? `Functions: ${names.join(', ')}` : 'No .mcfunction files loaded from behavior packs.' };
      }
      const script = ctx.functions[fnName] ?? ctx.functions[fnName.replace(/\.mcfunction$/, '')];
      if (!script) return { ok: false, message: `Function "${fnName}" not found.` };
      const lines = script.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).slice(0, 32);
      let okCount = 0;
      for (const l of lines) {
        const res = executeCommand(l.startsWith('/') ? l : `/${l}`, ctx);
        if (res.ok) okCount++;
      }
      return { ok: true, message: `Executed ${okCount}/${lines.length} lines from ${fnName}.` };
    }

    case 'playsound': {
      const s = (args[0] ?? 'click').toLowerCase();
      ctx.playSound(s);
      return { ok: true, message: `Played sound "${s}".` };
    }

    case 'particle': {
      const col = /^#[0-9a-fA-F]{6}$/.test(args[0] ?? '') ? args[0]! : '#38bdf8';
      const x = args[1] ? (parseCoord(args[1], ctx.playerPos.x) ?? ctx.playerPos.x) : ctx.playerPos.x;
      const y = args[2] ? (parseCoord(args[2], ctx.playerPos.y) ?? ctx.playerPos.y) : ctx.playerPos.y + 1.5;
      const z = args[3] ? (parseCoord(args[3], ctx.playerPos.z) ?? ctx.playerPos.z) : ctx.playerPos.z;
      ctx.spawnParticles(x, y, z, col);
      return { ok: true, message: `Spawned particles at ${Math.floor(x)}, ${Math.floor(y)}, ${Math.floor(z)}.` };
    }

    case 'title': {
      const text = args.join(' ').trim();
      if (!text) return { ok: false, message: 'Usage: /title <text>' };
      const [main, sub] = text.split('|');
      ctx.showTitle(main.trim().slice(0, 48), sub?.trim().slice(0, 64));
      return { ok: true, message: `Displayed title "${main.trim()}".` };
    }

    case 'say': {
      const text = args.join(' ').trim();
      if (!text) return { ok: false, message: 'Usage: /say <message>' };
      ctx.broadcast(`[${ctx.playerName}] ${text.slice(0, 180)}`, '#f5cb42');
      return { ok: true, message: '' };
    }

    case 'tell': {
      const target = args[0] ?? '';
      const msg = args.slice(1).join(' ').trim();
      if (!target || !msg) return { ok: false, message: 'Usage: /tell <player> <message>' };
      ctx.broadcast(`[whisper → ${target}] ${msg.slice(0, 180)}`, '#c084fc');
      return { ok: true, message: '' };
    }

    default:
      return { ok: false, message: `Unknown command "/${rawCmd}". Type /help for list.` };
  }
}
