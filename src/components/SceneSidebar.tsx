import { CheckCircle2, FileText, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { POSE_ASSETS } from '../data/defaultScenes';
import type { AudioStatus, ProgramId, SceneAudioClip, SceneItem } from '../types/studio';

interface SceneSidebarProps {
  program: ProgramId;
  onProgramChange: (program: ProgramId) => void;
  scenes: SceneItem[];
  activeSceneId: string;
  audioClips: Record<string, SceneAudioClip>;
  audioStatus: Record<string, AudioStatus>;
  onSelectScene: (sceneId: string) => void;
  onOpenAdaptModal: () => void;
  onResetScenes: () => void;
  isBatchGenerating: boolean;
}

export function SceneSidebar({
  program,
  onProgramChange,
  scenes,
  activeSceneId,
  audioClips,
  audioStatus,
  onSelectScene,
  onOpenAdaptModal,
  onResetScenes,
  isBatchGenerating,
}: SceneSidebarProps) {
  const readyCount = scenes.filter((s) => Boolean(audioClips[s.id])).length;

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-800/90 bg-[#0E151D] lg:w-[300px] lg:shrink-0">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Urutan Adegan</h2>
          <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
            {scenes.length} adegan · {readyCount}/{scenes.length} audio siap
          </p>
        </div>
        <button
          type="button"
          onClick={onResetScenes}
          disabled={isBatchGenerating}
          title="Kembalikan ke template awal"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 text-slate-400 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Program Module Switcher */}
      <div className="border-b border-slate-800/80 p-3 space-y-2">
        <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#0B1117] p-1">
          <button
            type="button"
            disabled={isBatchGenerating}
            onClick={() => onProgramChange('larangan')}
            className={`rounded-md px-2 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
              program === 'larangan'
                ? 'bg-red-500/20 text-red-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            10 Larangan
          </button>
          <button
            type="button"
            disabled={isBatchGenerating}
            onClick={() => onProgramChange('shisa-kanko')}
            className={`rounded-md px-2 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
              program === 'shisa-kanko'
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Shisa Kanko
          </button>
        </div>

        {program === 'larangan' && (
          <button
            type="button"
            onClick={onOpenAdaptModal}
            disabled={isBatchGenerating}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-teal-500/35 bg-teal-500/10 px-3 py-2 text-xs font-semibold text-teal-300 transition-colors hover:bg-teal-500/20 disabled:opacity-50 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span>Tempel SOP 10 Larangan</span>
          </button>
        )}
      </div>

      <nav className="studio-scroll flex-1 overflow-y-auto p-2" aria-label="Daftar adegan video">
        <ul className="space-y-1">
          {scenes.map((scene) => {
            const isActive = scene.id === activeSceneId;
            const pose = POSE_ASSETS[scene.pose];
            const clip = audioClips[scene.id];
            const status = audioStatus[scene.id] ?? 'idle';
            const duration = clip?.durationSec ?? scene.defaultDurationSec;

            return (
              <li key={scene.id}>
                <button
                  type="button"
                  onClick={() => onSelectScene(scene.id)}
                  className={`group flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors ${
                    isActive
                      ? 'bg-slate-800/90 text-white ring-1 ring-teal-500/45'
                      : 'text-slate-300 hover:bg-slate-800/45 hover:text-white'
                  }`}
                >
                  <div className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-md bg-slate-900 ring-1 ring-slate-700/60">
                    <img
                      src={pose.imageUrl}
                      alt={pose.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-0.5 left-1 font-mono text-[10px] font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] tabular-nums">
                      {scene.kind === 'intro' ? 'IN' : scene.kind === 'closing' ? 'OUT' : scene.indexLabel}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold leading-snug">
                      {scene.title}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums">
                      <span>{duration.toFixed(1)} dtk</span>
                      <span aria-hidden="true">·</span>
                      {status === 'generating' ? (
                        <span className="inline-flex items-center gap-1 text-teal-300">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Proses
                        </span>
                      ) : status === 'error' ? (
                        <span className="text-red-400">Gagal</span>
                      ) : clip ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" />
                          Audio
                        </span>
                      ) : (
                        <span>Tanpa audio</span>
                      )}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-slate-800/80 px-4 py-3 text-xs text-slate-400">
        <div className="flex items-center justify-between">
          <span>Kesiapan Narasi</span>
          <span className="font-mono text-slate-200 tabular-nums">
            {Math.round((readyCount / Math.max(1, scenes.length)) * 100)}%
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-teal-500 transition-[width] duration-300"
            style={{ width: `${(readyCount / Math.max(1, scenes.length)) * 100}%` }}
          />
        </div>
        {readyCount < scenes.length && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Sparkles className="h-3 w-3 shrink-0 text-teal-400" />
            <span>Buat narasi di tab Ekspor atau langsung per adegan.</span>
          </p>
        )}
      </div>
    </aside>
  );
}
