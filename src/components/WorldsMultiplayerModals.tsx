import React, { useEffect, useState } from 'react';
import { Copy, Download, Globe, Plus, RefreshCw, RotateCcw, Save, Trash2, Users, X } from 'lucide-react';
import { WorldBackupRecord } from '../game/storage';
import { Difficulty, GameMode, MultiplayerRoomInfo, WorldMetadata } from '../game/types';

interface WorldsModalProps {
  worlds: WorldMetadata[];
  backups: WorldBackupRecord[];
  activeWorldId: string | null;
  onClose: () => void;
  onCreateWorld: (name: string, seed: number, mode: GameMode, difficulty: Difficulty) => void;
  onLoadWorld: (id: string) => void;
  onDuplicateWorld: (id: string) => void;
  onDeleteWorld: (id: string) => void;
  onRenameWorld: (id: string, name: string) => void;
  onBackupWorld: (id: string) => void;
  onRestoreBackup: (backupId: string) => void;
  onExportWorld: (id: string) => void;
}

export const WorldsModal: React.FC<WorldsModalProps> = ({
  worlds,
  backups,
  activeWorldId,
  onClose,
  onCreateWorld,
  onLoadWorld,
  onDuplicateWorld,
  onDeleteWorld,
  onRenameWorld,
  onBackupWorld,
  onRestoreBackup,
  onExportWorld,
}) => {
  const [name, setName] = useState('New Frontier');
  const [seed, setSeed] = useState(String(Math.floor(Math.random() * 99999999)));
  const [mode, setMode] = useState<GameMode>('survival');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [tab, setTab] = useState<'list' | 'create' | 'backups'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/82 safe-pad-modal">
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col bg-[#11161c] border border-white/12 rounded-xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Globe className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-xl font-semibold text-white">World Manager</h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/8">
              <button onClick={() => setTab('list')} className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'list' ? 'bg-emerald-600 text-white' : 'text-slate-300'}`}>
                Saved ({worlds.length})
              </button>
              <button onClick={() => setTab('create')} className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'create' ? 'bg-emerald-600 text-white' : 'text-slate-300'}`}>
                Create New
              </button>
              <button onClick={() => setTab('backups')} className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'backups' ? 'bg-emerald-600 text-white' : 'text-slate-300'}`}>
                Backups ({backups.length})
              </button>
            </div>
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {tab === 'create' && (
            <div className="space-y-4 max-w-lg">
              <label className="block space-y-1">
                <span className="text-xs text-slate-300">World Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-black/45 border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-white"
                  placeholder="Enter world name"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-300">World Seed</span>
                <div className="flex gap-2">
                  <input
                    value={seed}
                    onChange={(e) => setSeed(e.target.value.replace(/[^0-9-]/g, ''))}
                    className="flex-1 bg-black/45 border border-white/15 rounded-lg px-3.5 py-2.5 text-sm font-mono-num text-white"
                  />
                  <button
                    onClick={() => setSeed(String(Math.floor(Math.random() * 99999999)))}
                    className="px-3 bg-white/10 hover:bg-white/15 rounded-lg text-xs text-white cursor-pointer"
                  >
                    Random
                  </button>
                </div>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">Game Mode</span>
                  <select value={mode} onChange={(e) => setMode(e.target.value as GameMode)} className="w-full bg-black/45 border border-white/15 rounded-lg px-3 py-2.5 text-xs text-white">
                    <option value="survival">Survival</option>
                    <option value="creative">Creative</option>
                    <option value="hardcore">Hardcore</option>
                    <option value="adventure">Adventure</option>
                    <option value="spectator">Spectator</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">Difficulty</span>
                  <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)} className="w-full bg-black/45 border border-white/15 rounded-lg px-3 py-2.5 text-xs text-white">
                    <option value="peaceful">Peaceful</option>
                    <option value="easy">Easy</option>
                    <option value="normal">Normal</option>
                    <option value="hard">Hard</option>
                  </select>
                </label>
              </div>
              <button
                onClick={() => {
                  onCreateWorld(name.trim() || 'New Frontier', parseInt(seed, 10) || 20260719, mode, difficulty);
                  setTab('list');
                }}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Create & Play
              </button>
            </div>
          )}

          {tab === 'list' && (
            <div className="space-y-2.5">
              {worlds.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  No saved worlds yet. Create one or import a .mcworld file.
                </div>
              ) : (
                worlds.map((w) => (
                  <div
                    key={w.id}
                    className={`flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg border ${
                      w.id === activeWorldId ? 'bg-[#172124] border-emerald-500/45' : 'bg-black/30 border-white/10'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      {editingId === w.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (editingName.trim()) onRenameWorld(w.id, editingName.trim());
                            setEditingId(null);
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onBlur={() => {
                              if (editingName.trim()) onRenameWorld(w.id, editingName.trim());
                              setEditingId(null);
                            }}
                            className="bg-black/60 border border-emerald-500/60 rounded px-2 py-0.5 text-sm text-white"
                          />
                        </form>
                      ) : (
                        <button
                          onClick={() => {
                            setEditingId(w.id);
                            setEditingName(w.name);
                          }}
                          className="text-sm font-semibold text-white hover:text-emerald-300 text-left truncate cursor-pointer"
                          title="Click to rename"
                        >
                          {w.name}
                        </button>
                      )}
                      <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
                        Seed {w.seed} · {w.mode} · {w.difficulty} · {w.modificationCount} edits
                        {w.importedFrom ? ` · from ${w.importedFrom}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button onClick={() => onLoadWorld(w.id)} className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-md cursor-pointer">
                        Play
                      </button>
                      <button onClick={() => onBackupWorld(w.id)} className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded cursor-pointer" title="Create backup">
                        <Save className="w-4 h-4" />
                      </button>
                      <button onClick={() => onExportWorld(w.id)} className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded cursor-pointer" title="Export .mcworld">
                        <Download className="w-4 h-4" />
                      </button>
                      <button onClick={() => onDuplicateWorld(w.id)} className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded cursor-pointer" title="Duplicate world">
                        <Copy className="w-4 h-4" />
                      </button>
                      <button onClick={() => onDeleteWorld(w.id)} className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded cursor-pointer" title="Delete world">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'backups' && (
            <div className="space-y-2">
              {backups.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  No backups yet. Backups are created automatically before importing packages or manually from your saved worlds list.
                </div>
              ) : (
                backups.map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-4 p-3.5 bg-black/30 border border-white/10 rounded-lg">
                    <div>
                      <div className="text-sm font-medium text-white">{b.worldName}</div>
                      <div className="text-xs text-slate-400">
                        {b.reason} · {new Date(b.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <button
                      onClick={() => onRestoreBackup(b.id)}
                      className="px-3 py-1.5 bg-white/10 hover:bg-emerald-600 text-white text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface MultiplayerModalProps {
  connected: boolean;
  roomName: string;
  playerName: string;
  playerColor: string;
  rooms: MultiplayerRoomInfo[];
  onRefreshRooms: () => void;
  onJoinRoom: (roomId: string, name: string, color: string) => void;
  onCreateRoom: (roomName: string, playerName: string, color: string) => void;
  onDisconnect: () => void;
  onChangeName: (name: string) => void;
  onChangeColor: (color: string) => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  connected,
  roomName,
  playerName,
  playerColor,
  rooms,
  onRefreshRooms,
  onJoinRoom,
  onCreateRoom,
  onDisconnect,
  onChangeName,
  onChangeColor,
  onClose,
}) => {
  const [newRoomName, setNewRoomName] = useState('');

  useEffect(() => {
    onRefreshRooms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/82 safe-pad-modal">
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col bg-[#11161c] border border-white/12 rounded-xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-xl font-semibold text-white">Multiplayer Servers</h2>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {connected && (
            <div className="flex items-center justify-between bg-emerald-600/15 border border-emerald-500/40 rounded-lg px-4 py-3">
              <div className="text-sm text-emerald-200">
                Connected live to <span className="font-semibold text-white">{roomName}</span>
              </div>
              <button onClick={onDisconnect} className="px-3 py-1.5 bg-red-600/80 hover:bg-red-500 text-white text-xs font-medium rounded-md cursor-pointer">
                Disconnect
              </button>
            </div>
          )}

          {/* Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-black/25 p-4 rounded-lg border border-white/8">
            <label className="sm:col-span-2 space-y-1">
              <span className="text-xs text-slate-400">Display Name</span>
              <input
                value={playerName}
                onChange={(e) => onChangeName(e.target.value)}
                maxLength={20}
                className="w-full bg-black/45 border border-white/15 rounded-lg px-3 py-2 text-sm text-white"
              />
            </label>
            <div className="space-y-1">
              <span className="text-xs text-slate-400">Avatar Accent</span>
              <div className="flex items-center gap-2 pt-1">
                {['#2f9e66', '#3b82f6', '#f59e0b', '#e03131', '#a855f7'].map((c) => (
                  <button
                    key={c}
                    onClick={() => onChangeColor(c)}
                    className={`w-7 h-7 rounded-md border-2 cursor-pointer ${playerColor === c ? 'border-white scale-105' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Room List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Active WebSocket Rooms</span>
              <button onClick={onRefreshRooms} className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>
            {rooms.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-4 p-4 bg-black/30 border border-white/10 rounded-lg">
                <div>
                  <div className="text-sm font-semibold text-white">{r.name}</div>
                  <div className="text-xs text-slate-400 font-mono-num">
                    {r.playerCount}/{r.maxPlayers} players · Seed {r.seed} · {r.modifications} block syncs · {r.weather}
                  </div>
                </div>
                <button
                  onClick={() => onJoinRoom(r.id, playerName, playerColor)}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-md cursor-pointer"
                >
                  Join
                </button>
              </div>
            ))}
          </div>

          {/* Create Dedicated Room */}
          <div className="pt-3 border-t border-white/10 flex gap-2">
            <input
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="New server room name..."
              className="flex-1 bg-black/45 border border-white/15 rounded-lg px-3.5 py-2 text-sm text-white"
            />
            <button
              onClick={() => {
                if (!newRoomName.trim()) return;
                onCreateRoom(newRoomName.trim(), playerName, playerColor);
                setNewRoomName('');
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Host Room
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Admin commands in chat (first player in room): <span className="font-mono-num">/weather storm</span> · <span className="font-mono-num">/time sunset</span>
          </p>
        </div>
      </div>
    </div>
  );
};
