import React, { useRef, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, FileArchive, Trash2, Upload, X, XCircle } from 'lucide-react';
import { importMinecraftPackage } from '../game/importer';
import { ImportReport, PackManifest, WorldMetadata } from '../game/types';

interface ImportModalProps {
  activeWorldId: string | null;
  packs: PackManifest[];
  onClose: () => void;
  onPacksChanged: () => void;
  onWorldImported: (world: WorldMetadata) => void;
  onTogglePack: (id: string) => void;
  onMovePack: (id: string, dir: -1 | 1) => void;
  onDeletePack: (id: string) => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  activeWorldId,
  packs,
  onClose,
  onPacksChanged,
  onWorldImported,
  onTogglePack,
  onMovePack,
  onDeletePack,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'import' | 'installed'>('import');
  const [dragActive, setDragActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [report, setReport] = useState<ImportReport | null>(null);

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

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/82 p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-[#11161c] border border-white/12 rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight text-white">Import & Content Manager</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              .mcworld · .mcpack · .mcaddon · .mcstructure · .mctemplate · .zip
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/8">
              <button
                onClick={() => setTab('import')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'import' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Import Package
              </button>
              <button
                onClick={() => setTab('installed')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'installed' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Installed ({packs.length})
              </button>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              aria-label="Close import manager"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {tab === 'import' ? (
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
                  Archives are extracted locally in your browser with automatic manifest validation, live PBR texture patching, dependency checks, and pre-import world backups.
                </p>
              </div>

              {busy && (
                <div className="bg-black/35 border border-white/10 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200">{stage}</span>
                    <span className="font-mono-num text-emerald-400">{Math.round(progress)}%</span>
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
                <h3 className="text-xs font-semibold text-slate-300 mb-3">Format Compatibility Matrix</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-black/25 rounded-lg p-3 border border-white/8">
                    <div className="text-white font-medium">Aethercraft .mcworld / .zip</div>
                    <div className="text-slate-400 mt-0.5">Full lossless world terrain edits, inventory, chests, seed, time, and weather.</div>
                  </div>
                  <div className="bg-black/25 rounded-lg p-3 border border-white/8">
                    <div className="text-white font-medium">Bedrock & Java Resource Packs</div>
                    <div className="text-slate-400 mt-0.5">Extracts manifest.json / pack.mcmeta and patches matching PNG block textures live onto the PBR atlas.</div>
                  </div>
                  <div className="bg-black/25 rounded-lg p-3 border border-white/8">
                    <div className="text-white font-medium">Behavior Packs & .mcaddon</div>
                    <div className="text-slate-400 mt-0.5">Registers custom block definitions and shaped JSON recipes with UUID dependency validation.</div>
                  </div>
                  <div className="bg-black/25 rounded-lg p-3 border border-white/8">
                    <div className="text-white font-medium">External Java .mca / Bedrock LevelDB</div>
                    <div className="text-slate-400 mt-0.5">Extracts world name & metadata honestly; binary chunk decoding & arbitrary JS/.jar mods are reported as unsupported.</div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2.5">
              {packs.length === 0 ? (
                <div className="text-center py-14 text-slate-400 text-sm">
                  <FileArchive className="w-8 h-8 mx-auto mb-2.5 opacity-50" />
                  No content packs installed yet. Switch to Import Package to add a .mcpack, .mcaddon, or .mcworld.
                </div>
              ) : (
                packs.map((pack, idx) => (
                  <div
                    key={pack.id}
                    className={`flex items-center justify-between gap-4 p-4 rounded-lg border transition-colors ${
                      pack.enabled ? 'bg-[#171e26] border-white/14' : 'bg-black/25 border-white/6 opacity-70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white truncate">{pack.name}</span>
                        <span className="text-xs text-slate-400">
                          {pack.type} · {pack.edition} · v{pack.version}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">{pack.description}</p>
                      <p className="text-xs text-slate-500 mt-1 font-mono-num">
                        {pack.stats.fileCount} files · {pack.stats.texturesLoaded} textures · {pack.stats.recipesLoaded} recipes · {Math.max(1, Math.round(pack.fileSize / 1024))} KB
                      </p>
                      {pack.missingDependencies.length > 0 && (
                        <p className="text-xs text-amber-400 mt-1">
                          Missing {pack.missingDependencies.length} dependency UUID(s)
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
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
                        onClick={() => onMovePack(pack.id, -1)}
                        disabled={idx === 0}
                        className="p-1.5 text-slate-400 hover:text-white disabled:opacity-25 rounded hover:bg-white/10 cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onMovePack(pack.id, 1)}
                        disabled={idx === packs.length - 1}
                        className="p-1.5 text-slate-400 hover:text-white disabled:opacity-25 rounded hover:bg-white/10 cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeletePack(pack.id)}
                        className="p-1.5 text-slate-400 hover:text-red-400 rounded hover:bg-red-500/10 cursor-pointer"
                        title="Remove pack"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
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
