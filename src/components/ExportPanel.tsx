import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  Eye,
  Film,
  Loader2,
  Lock,
  Maximize2,
  Mic,
  Pause,
  Play,
  ShieldCheck,
  StopCircle,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { VOICE_OPTIONS } from '../data/defaultScenes';
import type { ProgramId, SceneAudioClip, SceneItem, VoiceId } from '../types/studio';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type LoadedMedia,
  renderVideoFrame,
} from '../utils/canvasRenderer';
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
  program?: ProgramId;
  media?: LoadedMedia;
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
    completedCount: number;
    reviewerName: string;
    approvedAt: string | null;
    videoReviewed: boolean;
    videoReviewedAt: string | null;
  };
  onToggleVideoReviewed?: (reviewed: boolean) => void;
  onOpenPreview?: () => void;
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
  program = 'larangan',
  media,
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
  onToggleVideoReviewed,
  onOpenPreview,
  onOpenPipeline,
  isDriveConnected,
  isSavingToDrive,
  driveSaveMessage,
  driveSaveError,
  onSaveExportedToDrive,
  onSaveBlobToDrive,
  onOpenDrive,
}: ExportPanelProps) {
  const completedCount = approvalState ? approvalState.completedCount : 6;
  const approvedCount = approvalState ? approvalState.approvedCount : 6;
  const pipelineCompleted = completedCount === 6;
  const pipelineApproved = approvalState
    ? approvalState.approvedForRender && approvedCount === 6 && pipelineCompleted
    : true;
  const isVideoReviewed = approvalState ? Boolean(approvalState.videoReviewed) : true;
  const canExport = pipelineApproved && isVideoReviewed;

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingReadyId, setSavingReadyId] = useState<string | null>(null);
  const [readyDriveMsg, setReadyDriveMsg] = useState<string | null>(null);
  const [readyDriveErr, setReadyDriveErr] = useState<string | null>(null);

  // Embedded pre-export video preview state
  const [previewSceneIdx, setPreviewSceneIdx] = useState(() => {
    const found = scenes.findIndex((s) => s.id === activeScene.id);
    return found >= 0 ? found : 0;
  });
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewTimeSec, setPreviewTimeSec] = useState(0);
  const [isPreviewMuted, setIsPreviewMuted] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewTimeRef = useRef(0);
  const previewRafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const safePreviewIdx = Math.min(Math.max(0, previewSceneIdx), Math.max(0, scenes.length - 1));
  const previewScene = scenes[safePreviewIdx] ?? activeScene;
  const previewClip = audioClips[previewScene.id];
  const previewDurationSec = previewClip ? previewClip.durationSec : previewScene.defaultDurationSec;

  // Keep preview index valid when scenes list changes
  useEffect(() => {
    if (previewSceneIdx >= scenes.length) {
      setPreviewSceneIdx(0);
      setPreviewTimeSec(0);
      previewTimeRef.current = 0;
    }
  }, [scenes.length, previewSceneIdx]);

  // Stop local preview automatically when export starts
  useEffect(() => {
    if (isExporting && isPreviewPlaying) {
      setIsPreviewPlaying(false);
    }
  }, [isExporting, isPreviewPlaying]);

  // Sync embedded preview audio element
  useEffect(() => {
    const audioEl = previewAudioRef.current;
    if (!audioEl) return;
    audioEl.muted = isPreviewMuted;

    if (!isPreviewPlaying || !previewClip?.objectUrl) {
      audioEl.pause();
      if (!previewClip?.objectUrl && audioEl.dataset.clipUrl) {
        audioEl.removeAttribute('src');
        audioEl.dataset.clipUrl = '';
      }
      return;
    }

    if (audioEl.dataset.clipUrl !== previewClip.objectUrl) {
      audioEl.src = previewClip.objectUrl;
      audioEl.dataset.clipUrl = previewClip.objectUrl;
      audioEl.currentTime = Math.min(previewTimeRef.current, Math.max(0, previewDurationSec - 0.05));
    }

    audioEl.play().catch(() => {
      // Autoplay guard fallback
    });
  }, [isPreviewPlaying, previewClip?.objectUrl, previewDurationSec, isPreviewMuted]);

  // Drive live canvas preview animation loop
  useEffect(() => {
    if (!media) return;
    const canvas = previewCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const draw = (timeSec: number, playing: boolean) => {
      renderVideoFrame({
        ctx,
        scene: previewScene,
        sceneIndex: safePreviewIdx,
        totalScenes: scenes.length,
        sceneTimeSec: timeSec,
        sceneDurationSec: previewDurationSec,
        media,
        isPlaying: playing,
        hasAudio: Boolean(previewClip),
        showSubtitles,
        audioLevel: playing && previewClip && !isPreviewMuted ? 0.45 : 0,
        program,
      });
    };

    if (!isPreviewPlaying) {
      draw(previewTimeRef.current, false);
      return;
    }

    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      const audioEl = previewAudioRef.current;
      let nextTime = previewTimeRef.current + dt;
      if (audioEl && previewClip?.objectUrl && !audioEl.paused && !audioEl.ended) {
        nextTime = audioEl.currentTime;
      }

      if (nextTime >= previewDurationSec || (audioEl && previewClip?.objectUrl && audioEl.ended)) {
        if (safePreviewIdx < scenes.length - 1) {
          previewTimeRef.current = 0;
          setPreviewTimeSec(0);
          setPreviewSceneIdx((idx) => Math.min(scenes.length - 1, idx + 1));
          return;
        }
        previewTimeRef.current = previewDurationSec;
        setPreviewTimeSec(previewDurationSec);
        setIsPreviewPlaying(false);
        draw(previewDurationSec, false);
        return;
      }

      previewTimeRef.current = nextTime;
      setPreviewTimeSec(nextTime);
      draw(nextTime, true);
      previewRafRef.current = window.requestAnimationFrame(tick);
    };

    previewRafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (previewRafRef.current !== null) {
        window.cancelAnimationFrame(previewRafRef.current);
        previewRafRef.current = null;
      }
    };
  }, [
    media,
    previewScene,
    safePreviewIdx,
    scenes.length,
    previewDurationSec,
    previewClip,
    showSubtitles,
    isPreviewPlaying,
    isPreviewMuted,
    program,
  ]);

  const handleSelectPreviewScene = (idx: number) => {
    const clamped = Math.min(Math.max(0, idx), Math.max(0, scenes.length - 1));
    previewTimeRef.current = 0;
    setPreviewTimeSec(0);
    setPreviewSceneIdx(clamped);
    const audioEl = previewAudioRef.current;
    if (audioEl) {
      audioEl.currentTime = 0;
    }
  };

  const handleTogglePreviewPlay = () => {
    if (isExporting) return;
    if (!isPreviewPlaying && previewTimeRef.current >= previewDurationSec - 0.1) {
      previewTimeRef.current = 0;
      setPreviewTimeSec(0);
      if (previewAudioRef.current) {
        previewAudioRef.current.currentTime = 0;
      }
      if (safePreviewIdx === scenes.length - 1) {
        setPreviewSceneIdx(0);
      }
    }
    setIsPreviewPlaying((prev) => !prev);
  };

  const handleScrubPreview = (ratio: number) => {
    const targetSec = Math.max(0, Math.min(previewDurationSec, ratio * previewDurationSec));
    previewTimeRef.current = targetSec;
    setPreviewTimeSec(targetSec);
    const audioEl = previewAudioRef.current;
    if (audioEl && previewClip?.objectUrl) {
      audioEl.currentTime = Math.min(targetSec, Math.max(0, previewDurationSec - 0.05));
    }
  };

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
      ? `${
          activeScene.id.startsWith('sk-')
            ? 'Shisa Kanko'
            : activeScene.id.startsWith('proj-')
              ? 'Adegan'
              : 'Larangan'
        } ${activeScene.indexLabel}`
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
            className={`mb-5 rounded-lg border px-4 py-3.5 text-xs ${
              canExport
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-100'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {canExport ? (
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                )}
                <div>
                  <p className="font-semibold text-white">
                    {canExport
                      ? `Siap Render & Ekspor — Disetujui ${approvalState.reviewerName || 'Administrator QM-GP'}`
                      : !pipelineCompleted
                        ? `Terkunci — Baru ${completedCount}/6 Admin AI selesai diproses`
                        : !pipelineApproved
                          ? `Terkunci — Persetujuan tiap tahap belum lengkap (${approvedCount}/6 disetujui)`
                          : 'Terkunci — Wajib Review Video sebelum Render & Ekspor'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    {canExport
                      ? 'Seluruh 6 tahap AI telah diproses, disetujui satu per satu, dan preview video telah direview oleh Administrator.'
                      : 'Semua 6 Admin AI wajib dijalankan, disetujui satu per satu oleh Administrator, dan preview video wajib ditinjau terlebih dahulu.'}
                  </p>
                </div>
              </div>
              {onOpenPipeline && (
                <button
                  type="button"
                  onClick={onOpenPipeline}
                  className="rounded-lg border border-slate-600 bg-slate-900/80 px-3 py-1.5 text-[11px] font-semibold text-slate-100 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  {pipelineApproved ? 'Tinjau Pipeline AI' : 'Buka Pipeline AI'}
                </button>
              )}
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <div
                className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-[11px] ${
                  pipelineCompleted
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-slate-700/80 bg-[#0B1117] text-slate-300'
                }`}
              >
                {pipelineCompleted ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
                <span className="tabular-nums">Proses AI: {completedCount}/6</span>
              </div>
              <div
                className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-[11px] ${
                  pipelineApproved
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-slate-700/80 bg-[#0B1117] text-slate-300'
                }`}
              >
                {pipelineApproved ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
                <span className="tabular-nums">Persetujuan: {approvedCount}/6</span>
              </div>
              <div
                className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-[11px] ${
                  isVideoReviewed
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-slate-700/80 bg-[#0B1117] text-slate-300'
                }`}
              >
                {isVideoReviewed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Eye className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
                <span>{isVideoReviewed ? 'Video Direview' : 'Review Video Wajib'}</span>
              </div>
            </div>
          </div>
        )}

        {/* Embedded Video Preview & Mandatory Review Gate */}
        <div className="mb-5 rounded-xl border border-slate-700/80 bg-[#0B1117] p-4">
          <audio ref={previewAudioRef} preload="auto" />
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Eye className="h-4 w-4 text-teal-400" />
                <span>Preview &amp; Review Video Sebelum Render &amp; Ekspor</span>
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                Adegan {safePreviewIdx + 1}/{scenes.length} · {previewScene.title}
                {previewClip ? ' · Audio siap' : ' · Tanpa narasi audio'}
              </p>
            </div>
            {onOpenPreview && (
              <button
                type="button"
                onClick={() => {
                  setIsPreviewPlaying(false);
                  onOpenPreview();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5 text-teal-400" />
                <span>Buka Preview Penuh</span>
              </button>
            )}
          </div>

          {media ? (
            <div className="overflow-hidden rounded-lg border border-slate-800 bg-black">
              <div className="relative aspect-video w-full">
                <canvas
                  ref={previewCanvasRef}
                  width={CANVAS_WIDTH}
                  height={CANVAS_HEIGHT}
                  className="h-full w-full object-contain"
                />
                {!isPreviewPlaying && (
                  <button
                    type="button"
                    onClick={handleTogglePreviewPlay}
                    disabled={isExporting}
                    aria-label="Putar preview video"
                    className="absolute inset-0 flex items-center justify-center bg-slate-950/35 transition-colors hover:bg-slate-950/20 disabled:pointer-events-none"
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-500/90 text-slate-950 shadow-lg">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 bg-[#0E151D] px-3 py-2">
                <button
                  type="button"
                  onClick={() => handleSelectPreviewScene(safePreviewIdx - 1)}
                  disabled={safePreviewIdx === 0 || isExporting}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-35"
                  aria-label="Adegan sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleTogglePreviewPlay}
                  disabled={isExporting}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-teal-500/20 text-teal-300 transition-colors hover:bg-teal-500/30 disabled:opacity-35"
                  aria-label={isPreviewPlaying ? 'Jeda preview' : 'Putar preview'}
                >
                  {isPreviewPlaying ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="ml-0.5 h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectPreviewScene(safePreviewIdx + 1)}
                  disabled={safePreviewIdx >= scenes.length - 1 || isExporting}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-35"
                  aria-label="Adegan berikutnya"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsPreviewMuted((m) => !m)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-slate-800"
                  aria-label={isPreviewMuted ? 'Aktifkan suara preview' : 'Bisukan preview'}
                >
                  {isPreviewMuted ? (
                    <VolumeX className="h-4 w-4 text-slate-500" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-teal-400" />
                  )}
                </button>

                <div
                  className="relative h-2 flex-1 min-w-[100px] cursor-pointer overflow-hidden rounded-full bg-slate-800"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (rect.width > 0) {
                      handleScrubPreview((e.clientX - rect.left) / rect.width);
                    }
                  }}
                  role="slider"
                  aria-label="Progres preview adegan"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(previewDurationSec)}
                  aria-valuenow={Math.round(previewTimeSec)}
                  tabIndex={0}
                >
                  <div
                    className="h-full rounded-full bg-teal-400"
                    style={{
                      width: `${Math.min(100, (previewTimeSec / Math.max(0.1, previewDurationSec)) * 100)}%`,
                    }}
                  />
                </div>

                <span className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                  {formatTotalDuration(previewTimeSec)} / {formatTotalDuration(previewDurationSec)}
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-700 bg-slate-900/50 px-4 py-6 text-center text-xs text-slate-400">
              Preview video sedang disiapkan. Gunakan tombol <strong className="text-slate-200">Buka Preview Penuh</strong> untuk meninjau hasil.
            </div>
          )}

          {/* Scene quick-jump strip */}
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
            {scenes.map((scene, idx) => {
              const active = idx === safePreviewIdx;
              const hasClip = Boolean(audioClips[scene.id]);
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => handleSelectPreviewScene(idx)}
                  disabled={isExporting}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-teal-400 bg-teal-500/15 text-teal-200'
                      : 'border-slate-800 bg-[#0E151D] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                  }`}
                >
                  <span className="font-mono text-[10px] tabular-nums">{scene.indexLabel}</span>
                  <span className="max-w-[110px] truncate">{scene.title}</span>
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${hasClip ? 'bg-emerald-400' : 'bg-slate-600'}`}
                  />
                </button>
              );
            })}
          </div>

          {/* Mandatory Video Review Gate Checkbox */}
          {approvalState && onToggleVideoReviewed && (
            <label
              className={`mt-3.5 flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 text-xs transition-colors ${
                isVideoReviewed
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-100 hover:bg-amber-500/15'
              }`}
            >
              <input
                type="checkbox"
                checked={isVideoReviewed}
                onChange={(e) => onToggleVideoReviewed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-500 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
              />
              <div>
                <p className="font-semibold text-white">
                  Saya telah meninjau preview video, naskah, visual, dan subtitle sebelum render &amp; ekspor.
                </p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  {isVideoReviewed
                    ? `Konfirmasi review tersimpan${approvalState.videoReviewedAt ? ` · ${approvalState.videoReviewedAt}` : ''}. Perubahan naskah, suara, atau subtitle akan meminta review ulang.`
                    : 'Wajib dicentang oleh Administrator setelah meninjau preview video untuk membuka tombol Render & Ekspor.'}
                </p>
              </div>
            </label>
          )}
        </div>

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
                  disabled={isBatchGenerating || !canExport}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <Video className="h-3.5 w-3.5 text-teal-400" />
                  <span>Ekspor {activeSceneLabel} ({formatTotalDuration(activeSceneSec)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartExport('full')}
                  disabled={isBatchGenerating || !canExport}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-teal-400 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <Film className="h-3.5 w-3.5" />
                  <span>Ekspor Full {exportFormat.toUpperCase()} ({scenes.length} Adegan)</span>
                </button>
              </>
            )}
          </div>
        </div>

        {!canExport && (
          <p className="mt-2.5 text-[11px] font-medium text-amber-300">
            {!pipelineApproved
              ? `Tombol ekspor masih terkunci karena tahap Pipeline AI baru ${completedCount}/6 diproses dan ${approvedCount}/6 disetujui Administrator.`
              : 'Centang konfirmasi review preview video di atas untuk membuka tombol Render & Ekspor.'}
          </p>
        )}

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
