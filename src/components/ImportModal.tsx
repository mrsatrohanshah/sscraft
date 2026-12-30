import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Code2,
  Download,
  FileArchive,
  Library,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { detectPackConflicts, exportAddonConfigJson } from '../game/addons';
import { importMinecraftPackage } from '../game/importer';
import { triggerDownload } from '../game/storage';
import { ImportReport, PackManifest, WorldMetadata } from '../game/types';

interface ImportModalProps {
  activeWorldId: string | null;
  packs: PackManifest[];
  scriptLogCount?: number;
  onClose: () => void;
  onOpenLibrary: () => void;
  onPacksChanged: () => void;
  onWorldImported: (world: WorldMetadata) => void;
  onTogglePack: (id: string) => void;
  onMovePack: (id: string, dir: -1 | 1) => void;
  onDeletePack: (id: string) => void;
}

type ImportTab = 'import' | 'resource' | 'behavior' | 'addons';

export const ImportModal: React.FC<ImportModalProps> = ({
  activeWorldId,
  packs,
  scriptLogCount = 0,
  onClose,
  onOpenLibrary,
  onPacksChanged,
  onWorldImported,
  onTogglePack,
  onMovePack,
  onDeletePack,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<ImportTab>('import');
  const [dragActive, setDragActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [report, setReport] = useState<ImportReport | null>(null);

  const conflicts = useMemo(() => detectPackConflicts(packs), [packs]);
  const resourcePacks = useMemo(() => packs.filter((p) => p.type === 'resource'), [packs]);
  const behaviorPacks = useMemo(() => packs.filter((p) => p.type === 'behavior'), [packs]);
  const addonPacks = useMemo(() => packs.filter((p) => p.type === 'addon' || (p.scripts?.length ?? 0) > 0 || (p.customEntities?.length ?? 0) > 0), [packs]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setBusy(true);
    setProgress(5);
    setStage('Starting import...');
    setReport(null);
    try {
      const result = await importMinecraftPackage(file, activeWorldId, (pct, msg) => {
        setProgress(pct);
        setStage(msg);
      });
      setReport(result);
      onPacksChanged();
      if (result.worldCreated) {
        onWorldImported(result.worldCreated);
      }
    } catch (err) {
      setReport({
        success: false,
        fileName: file.name,
        detectedType: 'resource',
        edition: 'unknown',
        summary: [],
        warnings: [],
        errors: [err instanceof Error ? err.message : 'Unexpected import error.'],
        unsupported: [],
      });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const renderPackList = (list: PackManifest[], emptyMsg: string) => {
    if (list.length === 0) {
      return (
        <div className="text-center py-12 text-slate-400 text-sm">
          <FileArchive className="w-8 h-8 mx-auto mb-2.5 opacity-50" />
          {emptyMsg}
        </div>
      );
    }
    return (
      <div className="space-y-2.5">
        {list.map((pack) => {
          const globalIdx = packs.findIndex((x) => x.id === pack.id);
          return (
            <div
              key={pack.id}
              className={`flex items-center justify-between gap-4 p-4 rounded-lg border transition-colors ${
                pack.enabled ? 'bg-[#171e26] border-white/14' : 'bg-black/25 border-white/6 opacity-70'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-white truncate">{pack.name}</span>
                  <span className="text-xs text-slate-400">
                    {pack.type} · {pack.edition} · v{pack.version}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5 truncate">{pack.description}</p>
                <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                  {pack.stats.fileCount} files · {pack.stats.texturesLoaded} textures · {pack.stats.recipesLoaded} recipes
                  {pack.stats.entitiesDetected > 0 ? ` · ${pack.stats.entitiesDetected} entities` : ''}
                  {pack.stats.scriptsDetected ? ` · ${pack.stats.scriptsDetected} scripts` : ''}
                  {pack.stats.functionsDetected ? ` · ${pack.stats.functionsDetected} mcfunctions` : ''}
                  {` · ${Math.max(1, Math.round(pack.fileSize / 1024))} KB`}
                </p>
                {pack.missingDependencies.length > 0 && (
                  <p className="text-xs text-amber-400 mt-1">
                    Missing {pack.missingDependencies.length} dependency UUID(s)
                  </p>
                )}
                {pack.customEntities && pack.customEntities.length > 0 && (
                  <p className="text-[11px] text-sky-300 mt-1 truncate">
                    Entities: {pack.customEntities.map((e) => e.name).join(', ')}
                  </p>
                )}
                {pack.functions && Object.keys(pack.functions).length > 0 && (
                  <p className="text-[11px] text-emerald-300 mt-1 truncate">
                    Functions: {Object.keys(pack.functions).map((f) => `/function ${f}`).join(', ')}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onTogglePack(pack.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    pack.enabled
                      ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                      : 'bg-white/5 text-slate-300 border border-white/12 hover:bg-white/10'
                  }`}
                >
                  {pack.enabled ? 'Enabled' : 'Disabled'}
                </button>
                <button
                  type="button"
                  onClick={() => onMovePack(pack.id, -1)}
                  disabled={globalIdx <= 0}
                  className="p-1.5 text-slate-400 hover:text-white disabled:opacity-25 rounded hover:bg-white/10 cursor-pointer"
                  title="Move up"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onMovePack(pack.id, 1)}
                  disabled={globalIdx >= packs.length - 1}
                  className="p-1.5 text-slate-400 hover:text-white disabled:opacity-25 rounded hover:bg-white/10 cursor-pointer"
                  title="Move down"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePack(pack.id)}
                  className="p-1.5 text-slate-400 hover:text-red-400 rounded hover:bg-red-500/10 cursor-pointer"
                  title="Remove pack"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/82 safe-pad-modal">
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col bg-[#11161c] border border-white/12 rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight text-white">Import & Content Manager</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              .mcworld · .mcpack · .mcaddon · .mcstructure · .mctemplate · .zip
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenLibrary}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
            >
              <Library className="w-3.5 h-3.5 text-emerald-400" /> Sample Library
            </button>
            <button
              type="button"
              disabled={packs.length === 0}
              onClick={() => {
                const json = exportAddonConfigJson(packs);
                triggerDownload(new Blob([json], { type: 'application/json' }), 'aethercraft-addon-config.json');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 disabled:opacity-40 cursor-pointer"
              title="Export active pack & addon configuration"
            >
              <Download className="w-3.5 h-3.5" /> Export Config
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              aria-label="Close import manager"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-1 px-6 py-2.5 border-b border-white/8 bg-black/25">
          {(
            [
              { id: 'import', label: 'Import' },
              { id: 'resource', label: `Resource Packs (${resourcePacks.length})` },
              { id: 'behavior', label: `Behavior Packs (${behaviorPacks.length})` },
              { id: 'addons', label: `Add-ons & Scripts (${addonPacks.length})` },
            ] as { id: ImportTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Conflict Warning Banner */}
        {conflicts.length > 0 && (
          <div className="mx-6 mt-4 p-3 rounded-lg border border-amber-500/35 bg-amber-950/25 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5" /> {conflicts.length} Addon Compatibility Notice{conflicts.length > 1 ? 's' : ''}
            </div>
            {conflicts.map((c, idx) => (
              <p key={idx} className="text-[11px] text-amber-100/85">
                • {c.detail} ({c.packNames.join(', ')})
              </p>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {tab === 'import' && (
            <>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handleFiles(e.dataTransfer.files);
                }}
                onClick={() => fileRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-emerald-400 bg-emerald-500/10'
                    : 'border-white/15 bg-black/25 hover:border-emerald-500/60 hover:bg-black/35'
                }`}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept=".mcworld,.mcpack,.mcaddon,.mcstructure,.mctemplate,.zip,.json"
                  className="hidden"
                  onChange={(e) => handleFiles(e.target.files)}
                />
                <Upload className="w-9 h-9 text-emerald-400 mx-auto mb-3" />
                <p className="text-sm font-medium text-white">Drop a Minecraft package here or browse files</p>
                <p className="text-xs text-slate-400 mt-1.5 max-w-lg mx-auto leading-relaxed">
                  Archives are extracted locally in your browser with path-traversal guards, manifest validation, real NBT/Anvil inspection, live PBR texture patching, and pre-import world backups.
                </p>
              </div>

              {busy && (
                <div className="bg-black/35 border border-white/10 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200">{stage}</span>
                    <span className="font-mono tabular-nums text-emerald-400">{Math.round(progress)}%</span>
                  </div>
                  <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-transform duration-150 origin-left"
                      style={{ transform: `scaleX(${Math.max(0.02, progress / 100)})` }}
                    />
                  </div>
                </div>
              )}

              {report && (
                <div className="bg-[#0b0f14] border border-white/12 rounded-xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      {report.success ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-5 h-5 text-red-400 shrink-0" />
                      )}
                      <div>
                        <h3 className="text-sm font-semibold text-white">{report.fileName}</h3>
                        <p className="text-xs text-slate-400">
                          Type: {report.detectedType} · Edition: {report.edition}
                          {report.backupCreated ? ' · Pre-import backup saved' : ''}
                        </p>
                      </div>
                    </div>
                  </div>

                  {report.summary.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-emerald-400">Loaded & Adapted</div>
                      {report.summary.map((s, i) => (
                        <p key={i} className="text-xs text-slate-200 leading-relaxed">• {s}</p>
                      ))}
                    </div>
                  )}

                  {report.warnings.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-amber-400 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" /> Compatibility Warnings
                      </div>
                      {report.warnings.map((w, i) => (
                        <p key={i} className="text-xs text-amber-200/90 leading-relaxed">• {w}</p>
                      ))}
                    </div>
                  )}

                  {report.unsupported.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-slate-300">Unsupported Features Detected</div>
                      {report.unsupported.map((u, i) => (
                        <p key={i} className="text-xs text-slate-400 leading-relaxed">• {u}</p>
                      ))}
                    </div>
                  )}

                  {report.errors.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-red-400">Errors</div>
                      {report.errors.map((e, i) => (
                        <p key={i} className="text-xs text-red-300 leading-relaxed">• {e}</p>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Honest Compatibility Matrix */}
              <div className="pt-2 border-t border-white/10">
                <h3 className="text-xs font-semibold text-slate-300 mb-3">Honest Format Compatibility Matrix</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-black/25 rounded-lg p-3 border border-white/8">
                    <div className="text-white font-medium">Aethercraft .mcworld / .zip</div>
                    <div className="text-slate-400 mt-0.5">Full lossless world edits across dimensions, inventory, chests, spawn, seed, time, and weather.</div>
                  </div>
                  <div className="bg-black/25 rounded-lg p-3 border border-white/8">
                    <div className="text-white font-medium">Bedrock & Java Resource Packs</div>
                    <div className="text-slate-400 mt-0.5">Extracts manifest.json / pack.mcmeta and patches matching PNG block textures live onto the PBR atlas.</div>
                  </div>
                  <div className="bg-black/25 rounded-lg p-3 border border-white/8">
                    <div className="text-white font-medium">Behavior Packs, Add-ons & Scripts</div>
                    <div className="text-slate-400 mt-0.5">Loads custom blocks, entities, recipes, `.mcfunction` scripts, and runs a safe sandboxed `@minecraft/server` JS subset in an isolated Web Worker.</div>
                  </div>
                  <div className="bg-black/25 rounded-lg p-3 border border-white/8">
                    <div className="text-white font-medium">External Java .mca / Bedrock LevelDB</div>
                    <div className="text-slate-400 mt-0.5">Reads real gzip/deflate NBT `level.dat` metadata and `.mca` chunk/biome counts. Full LevelDB `.ldb` binary chunk decoding and native `.jar` Forge/Fabric mods are not supported.</div>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'resource' && renderPackList(resourcePacks, 'No resource packs installed yet. Import a .mcpack or try the Sample Library.')}
          {tab === 'behavior' && renderPackList(behaviorPacks, 'No behavior packs installed yet. Import a Bedrock behavior pack to load custom blocks, entities, recipes, or .mcfunction scripts.')}
          {tab === 'addons' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 rounded-lg border border-sky-400/25 bg-sky-950/20 text-xs">
                <div className="flex items-center gap-2 text-sky-200">
                  <Code2 className="w-4 h-4 shrink-0" />
                  <span>
                    Sandboxed Web Worker Script API active · blocks network, storage, and DOM access with rate-limiting.
                  </span>
                </div>
                <span className="font-mono tabular-nums text-sky-300">{scriptLogCount} events</span>
              </div>
              {renderPackList(addonPacks, 'No .mcaddon packages or scripted packs installed yet.')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
