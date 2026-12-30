import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Difficulty, DimensionId, GameMode, GameSettings, GraphicsPreset, RenderMode, WeatherType } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  mode: GameMode;
  difficulty: Difficulty;
  weather: WeatherType;
  worldTime: number;
  dimension: DimensionId;
  onChange: (next: GameSettings) => void;
  onChangeMode: (m: GameMode) => void;
  onChangeDifficulty: (d: Difficulty) => void;
  onChangeWeather: (w: WeatherType) => void;
  onChangeTime: (t: number) => void;
  onChangeDimension: (dim: DimensionId) => void;
  onOpenControls?: () => void;
  onClose: () => void;
}

const PRESETS: Record<GraphicsPreset, Partial<GameSettings>> = {
  low: { renderDistance: 3, shadowQuality: 'off', textureQuality: 16, antiAliasing: false, anisotropicFiltering: false, ambientOcclusion: false, fogDensity: 0.018 },
  medium: { renderDistance: 4, shadowQuality: 'low', textureQuality: 16, antiAliasing: true, anisotropicFiltering: false, ambientOcclusion: true, fogDensity: 0.014 },
  high: { renderDistance: 5, shadowQuality: 'medium', textureQuality: 32, antiAliasing: true, anisotropicFiltering: true, ambientOcclusion: true, fogDensity: 0.011 },
  ultra: { renderDistance: 6, shadowQuality: 'high', textureQuality: 32, antiAliasing: true, anisotropicFiltering: true, ambientOcclusion: true, bloom: true, volumetricLighting: true, fogDensity: 0.009 },
  cinematic: { renderDistance: 6, shadowQuality: 'high', textureQuality: 64, antiAliasing: true, anisotropicFiltering: true, ambientOcclusion: true, bloom: true, volumetricLighting: true, reflections: true, fogDensity: 0.008 },
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  mode,
  difficulty,
  weather,
  worldTime,
  dimension,
  onChange,
  onChangeMode,
  onChangeDifficulty,
  onChangeWeather,
  onChangeTime,
  onChangeDimension,
  onOpenControls,
  onClose,
}) => {
  const [tab, setTab] = useState<'graphics' | 'gameplay' | 'accessibility'>('graphics');

  const update = (patch: Partial<GameSettings>) => onChange({ ...settings, ...patch });

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/82 safe-pad-modal">
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col bg-[#11161c] border border-white/12 rounded-xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 className="font-display text-xl font-semibold text-white">Settings & Controls</h2>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/8">
              {(['graphics', 'gameplay', 'accessibility'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                    tab === t ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm">
          {tab === 'graphics' && (
            <>
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-400">Visual Render Mode</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: 'vanilla_plus',
                        title: 'Vanilla+',
                        desc: 'Original classic block look with cleaner sunlit lighting & soft AO.',
                        patch: { renderMode: 'vanilla_plus' as RenderMode, textureQuality: 16 as const, exposure: 1.0, shadowQuality: 'low' as const },
                      },
                      {
                        id: 'realistic',
                        title: 'Realistic',
                        desc: 'Full PBR textures, realistic shadows, clearcoat water & reflections.',
                        patch: { renderMode: 'realistic' as RenderMode, textureQuality: 32 as const, exposure: 1.1, shadowQuality: 'medium' as const },
                      },
                      {
                        id: 'pathtracing',
                        title: 'Path Tracing / Cinematic',
                        desc: 'Max PC graphics: ultra PBR relief, multi-bounce GI, bloom & glow.',
                        patch: { renderMode: 'pathtracing' as RenderMode, textureQuality: 64 as const, exposure: 1.24, shadowQuality: 'high' as const, bloom: true, volumetricLighting: true, reflections: true },
                      },
                    ]
                  ).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => update(m.patch)}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        settings.renderMode === m.id
                          ? 'bg-emerald-600/22 border-emerald-400 text-white'
                          : 'bg-black/30 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-semibold text-white">{m.title}</div>
                      <div className="text-[11px] text-slate-400 mt-1 leading-snug">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-400">Graphics Preset</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {(['low', 'medium', 'high', 'ultra', 'cinematic'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => update({ preset: p, ...PRESETS[p] })}
                      className={`py-2 text-xs font-medium rounded-lg border capitalize transition-colors cursor-pointer ${
                        settings.preset === p
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-black/30 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <label className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Render Distance</span>
                    <span className="font-mono-num text-emerald-400">{settings.renderDistance} chunks</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={6}
                    step={1}
                    value={settings.renderDistance}
                    onChange={(e) => update({ renderDistance: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Exposure (HDR)</span>
                    <span className="font-mono-num text-emerald-400">{settings.exposure.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.6}
                    step={0.05}
                    value={settings.exposure}
                    onChange={(e) => update({ exposure: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="text-xs text-slate-300">Shadow Quality</div>
                  <select
                    value={settings.shadowQuality}
                    onChange={(e) => update({ shadowQuality: e.target.value as GameSettings['shadowQuality'] })}
                    className="w-full bg-black/45 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="off">Off</option>
                    <option value="low">Low (512)</option>
                    <option value="medium">Medium (1024)</option>
                    <option value="high">High (2048)</option>
                  </select>
                </label>

                <label className="space-y-1.5">
                  <div className="text-xs text-slate-300">PBR Texture Resolution</div>
                  <select
                    value={settings.textureQuality}
                    onChange={(e) => update({ textureQuality: Number(e.target.value) as 16 | 32 | 64 })}
                    className="w-full bg-black/45 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value={16}>16× Classic</option>
                    <option value={32}>32× High Detail</option>
                    <option value={64}>64× Ultra PBR</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                {(
                  [
                    ['ambientOcclusion', 'Ambient Occlusion'],
                    ['anisotropicFiltering', 'Anisotropic Filter'],
                    ['antiAliasing', 'Anti-Aliasing'],
                    ['reflections', 'Reflections'],
                    ['volumetricLighting', 'Volumetric Haze'],
                    ['bloom', 'Bloom'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => update({ [key]: !settings[key] })}
                    className={`px-3 py-2.5 rounded-lg border text-left flex items-center justify-between cursor-pointer ${
                      settings[key]
                        ? 'bg-emerald-600/20 border-emerald-500/45 text-white'
                        : 'bg-black/25 border-white/10 text-slate-400'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="font-mono-num text-[11px]">{settings[key] ? 'ON' : 'OFF'}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {tab === 'gameplay' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5">
                  <span className="text-xs text-slate-300">Game Mode</span>
                  <select
                    value={mode}
                    onChange={(e) => onChangeMode(e.target.value as GameMode)}
                    className="w-full bg-black/45 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="survival">Survival</option>
                    <option value="creative">Creative</option>
                    <option value="hardcore">Hardcore</option>
                    <option value="adventure">Adventure</option>
                    <option value="spectator">Spectator</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-slate-300">Difficulty</span>
                  <select
                    value={difficulty}
                    onChange={(e) => onChangeDifficulty(e.target.value as Difficulty)}
                    className="w-full bg-black/45 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="peaceful">Peaceful</option>
                    <option value="easy">Easy</option>
                    <option value="normal">Normal</option>
                    <option value="hard">Hard</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-slate-300">Weather Control</span>
                  <select
                    value={weather}
                    onChange={(e) => onChangeWeather(e.target.value as WeatherType)}
                    className="w-full bg-black/45 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="clear">Clear Sky</option>
                    <option value="rain">Rain</option>
                    <option value="storm">Thunderstorm</option>
                    <option value="snow">Snowfall</option>
                    <option value="fog">Heavy Fog</option>
                    <option value="dust">Dust Storm</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-slate-300">Dimension</span>
                  <select
                    value={dimension}
                    onChange={(e) => onChangeDimension(e.target.value as DimensionId)}
                    className="w-full bg-black/45 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="overworld">Overworld</option>
                    <option value="nether">Nether Caverns</option>
                    <option value="end">End Islands</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <label className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Time of Day</span>
                    <span className="font-mono-num text-emerald-400">
                      {Math.floor(worldTime * 24).toString().padStart(2, '0')}:00
                    </span>
                  </div>
                  <input type="range" min={0} max={0.99} step={0.01} value={worldTime} onChange={(e) => onChangeTime(Number(e.target.value))} className="w-full" />
                </label>
                <label className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Field of View</span>
                    <span className="font-mono-num text-emerald-400">{settings.fov}°</span>
                  </div>
                  <input type="range" min={55} max={105} step={1} value={settings.fov} onChange={(e) => update({ fov: Number(e.target.value) })} className="w-full" />
                </label>
                <label className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Mouse Sensitivity</span>
                    <span className="font-mono-num text-emerald-400">{settings.mouseSensitivity.toFixed(1)}×</span>
                  </div>
                  <input type="range" min={0.3} max={2.5} step={0.1} value={settings.mouseSensitivity} onChange={(e) => update({ mouseSensitivity: Number(e.target.value) })} className="w-full" />
                </label>
                <label className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Master Audio Volume</span>
                    <span className="font-mono-num text-emerald-400">{Math.round(settings.soundVolume * 100)}%</span>
                  </div>
                  <input type="range" min={0} max={1} step={0.05} value={settings.soundVolume} onChange={(e) => update({ soundVolume: Number(e.target.value) })} className="w-full" />
                </label>
                <label className="space-y-1.5 sm:col-span-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Auto-Save Interval</span>
                    <span className="font-mono-num text-emerald-400">
                      {settings.autoSaveMinutes === 0 ? 'Off' : `Every ${settings.autoSaveMinutes} min`}
                    </span>
                  </div>
                  <input type="range" min={0} max={10} step={1} value={settings.autoSaveMinutes} onChange={(e) => update({ autoSaveMinutes: Number(e.target.value) })} className="w-full" />
                </label>
              </div>

              <div className="flex flex-wrap gap-3 text-xs">
                <button
                  onClick={() => update({ invertMouse: !settings.invertMouse })}
                  className={`px-3 py-2 rounded-lg border cursor-pointer ${settings.invertMouse ? 'bg-emerald-600/20 border-emerald-500/45 text-white' : 'bg-black/25 border-white/10 text-slate-300'}`}
                >
                  Invert Mouse: {settings.invertMouse ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() => update({ autoJump: !settings.autoJump })}
                  className={`px-3 py-2 rounded-lg border cursor-pointer ${settings.autoJump ? 'bg-emerald-600/20 border-emerald-500/45 text-white' : 'bg-black/25 border-white/10 text-slate-300'}`}
                >
                  Auto-Jump: {settings.autoJump ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() => update({ muted: !settings.muted })}
                  className={`px-3 py-2 rounded-lg border cursor-pointer ${settings.muted ? 'bg-red-600/20 border-red-500/45 text-red-200' : 'bg-black/25 border-white/10 text-slate-300'}`}
                >
                  Audio: {settings.muted ? 'Muted' : 'Active'}
                </button>
              </div>
            </>
          )}

          {tab === 'accessibility' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {(
                  [
                    ['mobileControls', 'Show Mobile Touch Controls'],
                    ['subtitles', 'Action & Audio Subtitles'],
                    ['reducedMotion', 'Reduced Motion'],
                    ['highContrast', 'High Contrast HUD'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => update({ [key]: !settings[key] })}
                    className={`px-4 py-3 rounded-lg border flex items-center justify-between cursor-pointer ${
                      settings[key]
                        ? 'bg-emerald-600/20 border-emerald-500/45 text-white'
                        : 'bg-black/25 border-white/10 text-slate-300'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="font-mono-num">{settings[key] ? 'ON' : 'OFF'}</span>
                  </button>
                ))}
              </div>
              <div className="bg-black/30 border border-white/8 rounded-lg p-4 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-semibold text-white">Key Bindings & Android Touch HUD</div>
                  <p>WASD Move · Q Drop · F Offhand · E Inventory · T Chat · / Command · F1 HUD · F2 Screenshot · F3 Debug · F5 View · Tab Players</p>
                </div>
                {onOpenControls && (
                  <button
                    type="button"
                    onClick={onOpenControls}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shrink-0 cursor-pointer"
                  >
                    Customize Controls
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
