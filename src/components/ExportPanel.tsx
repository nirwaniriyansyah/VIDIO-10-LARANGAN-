import { CheckCircle2, Download, Film, Loader2, Mic, StopCircle } from 'lucide-react';
import { VOICE_OPTIONS } from '../data/defaultScenes';
import type { SceneAudioClip, SceneItem, VoiceId } from '../types/studio';
import type { ExportProgress } from '../utils/videoExporter';

interface ExportPanelProps {
  scenes: SceneItem[];
  audioClips: Record<string, SceneAudioClip>;
  selectedVoice: VoiceId;
  onVoiceChange: (voice: VoiceId) => void;
  showSubtitles: boolean;
  onToggleSubtitles: (val: boolean) => void;
  isBatchGenerating: boolean;
  batchProgress: { done: number; total: number; currentLabel: string };
  batchError: string | null;
  onGenerateAllAudio: () => void;
  onCancelBatchAudio: () => void;
  isExporting: boolean;
  exportProgress: ExportProgress | null;
  exportError: string | null;
  exportedVideoUrl: string | null;
  onStartExport: () => void;
  onCancelExport: () => void;
}

function formatTotalDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function ExportPanel({
  scenes,
  audioClips,
  selectedVoice,
  onVoiceChange,
  showSubtitles,
  onToggleSubtitles,
  isBatchGenerating,
  batchProgress,
  batchError,
  onGenerateAllAudio,
  onCancelBatchAudio,
  isExporting,
  exportProgress,
  exportError,
  exportedVideoUrl,
  onStartExport,
  onCancelExport,
}: ExportPanelProps) {
  const readyCount = scenes.filter((s) => Boolean(audioClips[s.id])).length;
  const totalSec = scenes.reduce((acc, s) => {
    const clip = audioClips[s.id];
    return acc + (clip ? clip.durationSec + 0.6 : s.defaultDurationSec);
  }, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6">
      <div className="border-b border-slate-800 pb-5">
        <h2 className="text-2xl font-bold text-slate-100">Narasi Suara AI &amp; Ekspor Video</h2>
        <p className="mt-1.5 text-sm text-slate-400">
          Hasilkan suara narator profesional Bahasa Indonesia untuk seluruh 12 adegan, lalu unduh video sosialisasi HD 720p (.webm) yang siap diputar di layar area kerja atau presentasi K3.
        </p>
      </div>

      {/* Step 1: Voice selection & Batch TTS */}
      <section className="rounded-xl border border-slate-800 bg-[#0E151D] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-100">01. Buat Narasi Suara Profesional</h3>
            <p className="mt-1 text-xs text-slate-400 tabular-nums">
              {readyCount} dari {scenes.length} adegan telah memiliki audio narasi AI.
            </p>
          </div>
          {isBatchGenerating ? (
            <button
              type="button"
              onClick={onCancelBatchAudio}
              className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 whitespace-nowrap"
            >
              <StopCircle className="h-3.5 w-3.5" />
              <span>Hentikan</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onGenerateAllAudio}
              disabled={isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Mic className="h-3.5 w-3.5" />
              <span>
                {readyCount === scenes.length
                  ? 'Buat Ulang Semua Narasi'
                  : `Buat Semua Narasi (${scenes.length})`}
              </span>
            </button>
          )}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {VOICE_OPTIONS.map((v) => {
            const active = selectedVoice === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onVoiceChange(v.id)}
                disabled={isBatchGenerating}
                className={`rounded-lg border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-teal-400 bg-teal-500/10'
                    : 'border-slate-800 bg-[#0B1117] hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold ${active ? 'text-teal-300' : 'text-slate-100'}`}>
                    {v.name.split(' — ')[0]}
                  </span>
                  <span className="text-[11px] text-slate-500">{v.gender}</span>
                </div>
                <p className="mt-1 text-xs font-medium text-slate-300">
                  {v.name.split(' — ')[1]}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">{v.description}</p>
              </button>
            );
          })}
        </div>

        {isBatchGenerating && (
          <div className="mt-5 space-y-2 rounded-lg border border-teal-500/30 bg-teal-500/5 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-medium text-teal-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {batchProgress.currentLabel}
              </span>
              <span className="font-mono text-teal-300 tabular-nums">
                {batchProgress.done}/{batchProgress.total}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-teal-400 transition-[width] duration-300"
                style={{ width: `${(batchProgress.done / Math.max(1, batchProgress.total)) * 100}%` }}
              />
            </div>
          </div>
        )}

        {batchError && (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {batchError}
          </div>
        )}
      </section>

      {/* Step 2: Export settings & Render */}
      <section className="rounded-xl border border-slate-800 bg-[#0E151D] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-100">02. Render &amp; Unduh File Video</h3>
            <p className="mt-1 text-xs text-slate-400 tabular-nums">
              1280 × 720 (HD 16:9) · 30 fps · Estimasi durasi {formatTotalDuration(totalSec)} · Format WebM
            </p>
          </div>

          {isExporting ? (
            <button
              type="button"
              onClick={onCancelExport}
              className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 whitespace-nowrap"
            >
              <StopCircle className="h-3.5 w-3.5" />
              <span>Batalkan Ekspor</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartExport}
              disabled={isBatchGenerating}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-white disabled:opacity-50 whitespace-nowrap"
            >
              <Film className="h-3.5 w-3.5" />
              <span>Ekspor Video HD</span>
            </button>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-4">
          <label className="inline-flex cursor-pointer items-center gap-3 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={showSubtitles}
              onChange={(e) => onToggleSubtitles(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-teal-500 focus:ring-teal-500"
            />
            <span>Sertakan teks subtitle otomatis di bagian bawah video</span>
          </label>

          <div className="text-xs text-slate-400">
            {readyCount === scenes.length ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Audio lengkap untuk semua adegan
              </span>
            ) : (
              <span>
                Video tetap dapat diekspor ({scenes.length - readyCount} adegan tanpa suara narasi).
              </span>
            )}
          </div>
        </div>

        {isExporting && exportProgress && (
          <div className="mt-5 space-y-2 rounded-lg border border-slate-700 bg-[#0B1117] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 text-slate-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-400" />
                {exportProgress.label}
              </span>
              <span className="font-mono text-teal-300 tabular-nums">{exportProgress.percent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-teal-400 transition-[width] duration-200"
                style={{ width: `${exportProgress.percent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Perekaman berjalan secara waktu nyata sesuai durasi video agar suara dan animasi tersinkronisasi sempurna. Harap biarkan tab ini tetap terbuka.
            </p>
          </div>
        )}

        {exportError && (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {exportError}
          </div>
        )}

        {exportedVideoUrl && !isExporting && (
          <div className="mt-6 space-y-4 border-t border-slate-800/80 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-emerald-400">Video berhasil dirender</h4>
                <p className="text-xs text-slate-400">PT_TTRI_10_Larangan_QM_GP.webm</p>
              </div>
              <a
                href={exportedVideoUrl}
                download="PT_TTRI_10_Larangan_QM_GP.webm"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Unduh Video (.webm)</span>
              </a>
            </div>
            <video
              src={exportedVideoUrl}
              controls
              className="aspect-video w-full overflow-hidden rounded-lg border border-slate-700 bg-black"
            />
          </div>
        )}
      </section>
    </div>
  );
}
