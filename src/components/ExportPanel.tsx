import { useState } from 'react';
import { Check, CheckCircle2, Cloud, Copy, Download, Film, Loader2, Lock, Mic, ShieldCheck, StopCircle, Video } from 'lucide-react';
import { VOICE_OPTIONS } from '../data/defaultScenes';
import type { SceneAudioClip, SceneItem, VoiceId } from '../types/studio';
import type { ExportFormat, ExportProgress } from '../utils/videoExporter';

const READY_VIDEOS = [
  {
    id: 'larangan',
    title: '10 Larangan Divisi Inspeksi QM-GP',
    meta: '12 Adegan · HD 1280×720 · 03:37 · 5.6 MB · MP4',
    filename: 'PT_TTRI_10_Larangan_QM_GP.mp4',
    path: '/videos/PT_TTRI_10_Larangan_QM_GP.mp4',
  },
  {
    id: 'shisa-kanko',
    title: 'Shisa Kanko Stockpile & Area Gudang',
    meta: '11 Adegan · HD 1280×720 · 03:12 · 5.5 MB · MP4',
    filename: 'PT_TTRI_Shisa_Kanko_QM_GP.mp4',
    path: '/videos/PT_TTRI_Shisa_Kanko_QM_GP.mp4',
  },
] as const;

export interface ExportedVideoMeta {
  url: string;
  filename: string;
  extension: 'mp4' | 'webm';
  sizeBytes: number;
  warning?: string;
  blob?: Blob;
}

interface ExportPanelProps {
  scenes: SceneItem[];
  activeScene: SceneItem;
  audioClips: Record<string, SceneAudioClip>;
  selectedVoice: VoiceId;
  onVoiceChange: (voice: VoiceId) => void;
  showSubtitles: boolean;
  onToggleSubtitles: (val: boolean) => void;
  exportFormat: ExportFormat;
  onExportFormatChange: (format: ExportFormat) => void;
  isBatchGenerating: boolean;
  batchProgress: { done: number; total: number; currentLabel: string };
  batchError: string | null;
  onGenerateAllAudio: () => void;
  onCancelBatchAudio: () => void;
  isExporting: boolean;
  exportProgress: ExportProgress | null;
  exportError: string | null;
  exportedVideo: ExportedVideoMeta | null;
  onStartExport: (scope: 'full' | 'single') => void;
  onCancelExport: () => void;
  approvalState?: {
    approvedForRender: boolean;
    approvedCount: number;
    reviewerName: string;
    approvedAt: string | null;
  };
  onOpenPipeline?: () => void;
  isDriveConnected?: boolean;
  isSavingToDrive?: boolean;
  driveSaveMessage?: string | null;
  driveSaveError?: string | null;
  onSaveExportedToDrive?: () => void;
  onSaveBlobToDrive?: (filename: string, blob: Blob, mimeType: string) => Promise<string>;
  onOpenDrive?: () => void;
}

function formatTotalDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ExportPanel({
  scenes,
  activeScene,
  audioClips,
  selectedVoice,
  onVoiceChange,
  showSubtitles,
  onToggleSubtitles,
  exportFormat,
  onExportFormatChange,
  isBatchGenerating,
  batchProgress,
  batchError,
  onGenerateAllAudio,
  onCancelBatchAudio,
  isExporting,
  exportProgress,
  exportError,
  exportedVideo,
  onStartExport,
  onCancelExport,
  approvalState,
  onOpenPipeline,
  isDriveConnected,
  isSavingToDrive,
  driveSaveMessage,
  driveSaveError,
  onSaveExportedToDrive,
  onSaveBlobToDrive,
  onOpenDrive,
}: ExportPanelProps) {
  const isApproved = approvalState ? approvalState.approvedForRender : true;
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingReadyId, setSavingReadyId] = useState<string | null>(null);
  const [readyDriveMsg, setReadyDriveMsg] = useState<string | null>(null);
  const [readyDriveErr, setReadyDriveErr] = useState<string | null>(null);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const handleSaveReadyVideo = async (vid: (typeof READY_VIDEOS)[number]) => {
    if (!onSaveBlobToDrive) return;
    if (!isDriveConnected) {
      onOpenDrive?.();
      return;
    }
    setSavingReadyId(vid.id);
    setReadyDriveMsg(null);
    setReadyDriveErr(null);
    try {
      const resp = await fetch(vid.path);
      if (!resp.ok) throw new Error(`File ${vid.filename} tidak ditemukan.`);
      const blob = await resp.blob();
      const msg = await onSaveBlobToDrive(vid.filename, blob, 'video/mp4');
      setReadyDriveMsg(msg);
    } catch (err) {
      setReadyDriveErr(
        err instanceof Error ? err.message : 'Gagal menyimpan video ke Google Drive.'
      );
    } finally {
      setSavingReadyId(null);
    }
  };

  const handleCopyLink = async (id: string, path: string) => {
    const fullUrl = `${origin}${path}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      // Fallback selection handled via visible read-only link
    }
  };

  const readyCount = scenes.filter((s) => Boolean(audioClips[s.id])).length;
  const totalSec = scenes.reduce((acc, s) => {
    const clip = audioClips[s.id];
    return acc + (clip ? clip.durationSec : s.defaultDurationSec);
  }, 0);
  const activeSceneClip = audioClips[activeScene.id];
  const activeSceneSec = activeSceneClip
    ? activeSceneClip.durationSec
    : activeScene.defaultDurationSec;
  const activeSceneLabel =
    activeScene.kind === 'rule'
      ? `${activeScene.id.startsWith('sk-') ? 'Shisa Kanko' : 'Larangan'} ${activeScene.indexLabel}`
      : activeScene.kind === 'intro'
        ? 'Intro'
        : 'Penutup';

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-2xl font-bold text-slate-100">Ekspor Video &amp; Narasi Suara AI</h2>
        <p className="mt-1.5 text-sm text-slate-400">
          Unduh video sosialisasi HD 720p lengkap dengan animasi 3D bergerak, subtitle ganda (Indonesia + Mandarin), dan narasi suara pemuda energik.
        </p>
      </div>

      {/* Instant Direct Download Links for Both Completed Videos */}
      <section className="rounded-xl border border-emerald-500/35 bg-[#0E151D] p-6">
        <div>
          <h3 className="text-base font-bold text-slate-100">Link Download Langsung (Video Siap Pakai)</h3>
          <p className="mt-1 text-xs text-slate-400">
            Kedua video sudah selesai dirender dalam format MP4 (H.264/AAC) lengkap dengan narasi AI dan subtitle dua bahasa — siap langsung diunduh atau dibagikan tanpa menunggu proses render.
          </p>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {READY_VIDEOS.map((vid) => {
            const fullUrl = `${origin}${vid.path}`;
            const isCopied = copiedId === vid.id;
            return (
              <div
                key={vid.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-slate-700/80 bg-[#0B1117] p-4"
              >
                <div>
                  <h4 className="text-sm font-bold text-white">{vid.title}</h4>
                  <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">{vid.meta}</p>
                  <p className="mt-2 truncate rounded bg-slate-900 px-2.5 py-1.5 font-mono text-[10px] text-teal-300 select-all">
                    {fullUrl}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={vid.path}
                    download={vid.filename}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh MP4</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopyLink(vid.id, vid.path)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap"
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-slate-300" />
                        <span>Salin Link</span>
                      </>
                    )}
                  </button>
                  {onSaveBlobToDrive && (
                    <button
                      type="button"
                      disabled={savingReadyId === vid.id}
                      onClick={() => handleSaveReadyVideo(vid)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-[11px] font-semibold text-sky-200 transition-colors hover:bg-sky-500/20 disabled:opacity-50 whitespace-nowrap"
                    >
                      {savingReadyId === vid.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Cloud className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {savingReadyId === vid.id
                          ? 'Menyimpan ke Google Drive…'
                          : isDriveConnected
                            ? 'Simpan ke Google Drive'
                            : 'Hubungkan Google Drive'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {readyDriveMsg && (
          <div className="mt-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
            {readyDriveMsg}
          </div>
        )}
        {readyDriveErr && (
          <div className="mt-3 rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
            {readyDriveErr}
          </div>
        )}
      </section>

      {/* Step 1: Custom Render & Download Video */}
      <section className="rounded-xl border border-slate-700/90 bg-[#0E151D] p-6">
        {approvalState && (
          <div
            className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
              approvalState.approvedForRender
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-100'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {approvalState.approvedForRender ? (
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              )}
              <div>
                <p className="font-semibold text-white">
                  {approvalState.approvedForRender
                    ? `Disetujui Administrator (${approvalState.reviewerName || 'Administrator QM-GP'})`
                    : `Menunggu Persetujuan Administrator (${approvalState.approvedCount}/6 tahap disetujui)`}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  {approvalState.approvedForRender
                    ? 'Seluruh prosedur 6 Admin AI telah disetujui. Render kustom & unduh video aktif.'
                    : 'Selesaikan evaluasi & persetujuan di tab Pipeline AI terlebih dahulu untuk membuka render kustom.'}
                </p>
              </div>
            </div>
            {onOpenPipeline && (
              <button
                type="button"
                onClick={onOpenPipeline}
                className="rounded-lg border border-slate-600 bg-slate-900/80 px-3 py-1.5 text-[11px] font-semibold text-slate-100 transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                {approvalState.approvedForRender ? 'Tinjau Pipeline AI' : 'Buka Pipeline AI'}
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-100">01. Render Ulang / Ekspor Kustom</h3>
            <p className="mt-1 text-xs text-slate-400 tabular-nums">
              1280 × 720 (HD 16:9) · 30 fps · Durasi penuh {formatTotalDuration(totalSec)} · {readyCount}/{scenes.length} audio siap
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isExporting ? (
              <button
                type="button"
                onClick={onCancelExport}
                className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 whitespace-nowrap"
              >
                <StopCircle className="h-3.5 w-3.5" />
                <span>Batalkan Ekspor</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onStartExport('single')}
                  disabled={isBatchGenerating || !isApproved}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-45 whitespace-nowrap"
                >
                  <Video className="h-3.5 w-3.5 text-teal-400" />
                  <span>Ekspor {activeSceneLabel} ({formatTotalDuration(activeSceneSec)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartExport('full')}
                  disabled={isBatchGenerating || !isApproved}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-45 whitespace-nowrap"
                >
                  <Film className="h-3.5 w-3.5" />
                  <span>Ekspor Full {exportFormat.toUpperCase()} ({scenes.length} Adegan)</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Format & Subtitle options */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-400">Format:</span>
            <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B1117] p-0.5">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onExportFormatChange('mp4')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  exportFormat === 'mp4'
                    ? 'bg-teal-500/20 text-teal-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                MP4 (WhatsApp &amp; TV)
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onExportFormatChange('webm')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  exportFormat === 'webm'
                    ? 'bg-teal-500/20 text-teal-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                WebM (Cepat)
              </button>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={showSubtitles}
              onChange={(e) => onToggleSubtitles(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-teal-500 focus:ring-teal-500"
            />
            <span>Sertakan subtitle ganda (Indonesia + 中文)</span>
          </label>
        </div>

        <div className="mt-3 text-xs text-slate-400">
          {readyCount === scenes.length ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Audio lengkap untuk semua {scenes.length} adegan — file akan terunduh otomatis setelah render selesai.
            </span>
          ) : (
            <span>
              Video tetap dapat diekspor ({scenes.length - readyCount} adegan tanpa suara narasi).
            </span>
          )}
        </div>

        {isExporting && exportProgress && (
          <div className="mt-5 space-y-2 rounded-lg border border-teal-500/30 bg-[#0B1117] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-medium text-slate-100">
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
              Perekaman berjalan sesuai durasi video agar suara, animasi 3D, dan subtitle sinkron sempurna. Biarkan halaman ini tetap terbuka hingga selesai.
            </p>
          </div>
        )}

        {exportError && (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {exportError}
          </div>
        )}

        {exportedVideo && !isExporting && (
          <div className="mt-6 space-y-4 border-t border-slate-800/80 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-emerald-400">
                  Video {exportedVideo.extension.toUpperCase()} siap diunduh
                </h4>
                <p className="text-xs text-slate-400 tabular-nums">
                  {exportedVideo.filename} · {formatBytes(exportedVideo.sizeBytes)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onSaveExportedToDrive && exportedVideo.blob && (
                  <button
                    type="button"
                    disabled={isSavingToDrive}
                    onClick={isDriveConnected ? onSaveExportedToDrive : onOpenDrive}
                    className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 disabled:opacity-50 whitespace-nowrap"
                  >
                    {isSavingToDrive ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Cloud className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isSavingToDrive
                        ? 'Menyimpan ke Drive…'
                        : isDriveConnected
                          ? 'Simpan ke Google Drive'
                          : 'Hubungkan Google Drive'}
                    </span>
                  </button>
                )}
                <a
                  href={exportedVideo.url}
                  download={exportedVideo.filename}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh Video (.{exportedVideo.extension})</span>
                </a>
              </div>
            </div>
            {driveSaveMessage && (
              <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
                {driveSaveMessage}
              </div>
            )}
            {driveSaveError && (
              <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                {driveSaveError}
              </div>
            )}
            {exportedVideo.warning && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
                {exportedVideo.warning}
              </div>
            )}
            <video
              src={exportedVideo.url}
              controls
              className="aspect-video w-full overflow-hidden rounded-lg border border-slate-700 bg-black"
            />
          </div>
        )}
      </section>

      {/* Step 2: Voice selection & Batch TTS */}
      <section className="rounded-xl border border-slate-800 bg-[#0E151D] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-100">02. Ganti atau Buat Ulang Narasi Suara AI</h3>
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
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Mic className="h-3.5 w-3.5 text-teal-400" />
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
    </div>
  );
}
