import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Cloud,
  Download,
  Edit3,
  FileText,
  FileVideo,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  Mic,
  Palette,
  Paperclip,
  Play,
  PlusCircle,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  StopCircle,
  X,
} from 'lucide-react';
import { AI_ADMINS, AI_ADMIN_MAP, DEFAULT_BRIEFS } from '../data/aiAdmins';
import { safeApiFetch } from '../utils/safeApiFetch';
import type {
  AiAdminId,
  AiAdminRecord,
  AiAdminStatus,
  PipelineAttachment,
  PipelineLogEntry,
  ProductionPipelineState,
  ProgramId,
  SceneItem,
  StudioProject,
} from '../types/studio';

interface AiPipelinePanelProps {
  program: ProgramId;
  activeProjectTitle?: string;
  isBuiltInProgram: boolean;
  onCreateProject: (input: {
    title: string;
    division: string;
    targetDurationLabel: string;
    brief: string;
    attachments: PipelineAttachment[];
  }) => Promise<{ project: StudioProject; usedFallback: boolean; notice: string }>;
  onRegenerateScenes: (attachments: PipelineAttachment[]) => Promise<void>;
  scenes: SceneItem[];
  readyAudioCount: number;
  totalDurationSec: number;
  voiceName: string;
  showSubtitles: boolean;
  pipeline: ProductionPipelineState;
  onUpdatePipeline: (
    programId: ProgramId,
    updater: (prev: ProductionPipelineState) => ProductionPipelineState
  ) => void;
  onResetPipeline: (programId: ProgramId) => void;
  onOpenExport: () => void;
  onOpenPreview: () => void;
  isDriveConnected?: boolean;
  onSaveBlobToDrive?: (filename: string, blob: Blob, mimeType: string) => Promise<string>;
  onOpenDrive?: () => void;
}

const ADMIN_ICONS: Record<AiAdminId, typeof FileText> = {
  'brief-planner': ClipboardCheck,
  'script-writer': FileText,
  'visual-director': Palette,
  'audio-director': Mic,
  'qa-auditor': ShieldAlert,
  'release-coordinator': Rocket,
};

const STATUS_META: Record<
  AiAdminStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  idle: {
    label: 'Menunggu',
    badgeClass: 'border-slate-700 bg-slate-800/80 text-slate-400',
    dotClass: 'bg-slate-500',
  },
  running: {
    label: 'Sedang Bekerja',
    badgeClass: 'border-teal-500/40 bg-teal-500/15 text-teal-300',
    dotClass: 'bg-teal-400',
  },
  review: {
    label: 'Siap Evaluasi',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    dotClass: 'bg-sky-400',
  },
  revision_needed: {
    label: 'Perlu Revisi',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    dotClass: 'bg-amber-400',
  },
  approved: {
    label: 'Disetujui',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    dotClass: 'bg-emerald-400',
  },
  error: {
    label: 'Gagal',
    badgeClass: 'border-red-500/40 bg-red-500/15 text-red-300',
    dotClass: 'bg-red-400',
  },
};

const ACCENT_ACTIVE: Record<string, string> = {
  teal: 'border-teal-400/80 bg-teal-500/10',
  sky: 'border-sky-400/80 bg-sky-500/10',
  indigo: 'border-indigo-400/80 bg-indigo-500/10',
  amber: 'border-amber-400/80 bg-amber-500/10',
  rose: 'border-rose-400/80 bg-rose-500/10',
  emerald: 'border-emerald-400/80 bg-emerald-500/10',
};

const ACCENT_ICON_TEXT: Record<string, string> = {
  teal: 'text-teal-400',
  sky: 'text-sky-400',
  indigo: 'text-indigo-400',
  amber: 'text-amber-400',
  rose: 'text-rose-400',
  emerald: 'text-emerald-400',
};

function makeLog(
  actor: string,
  action: string,
  detail: string,
  tone: PipelineLogEntry['tone'] = 'info'
): PipelineLogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    actor,
    action,
    detail,
    tone,
  };
}

function formatClock(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

function formatDuration(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file lampiran.'));
    reader.readAsDataURL(blob);
  });
}

async function compressImageForAi(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gambar tidak dapat dibaca.'));
      el.src = imgUrl;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas gagal memproses foto.');
    ctx.drawImage(img, 0, 0, width, height);
    const outMime = 'image/jpeg';
    const dataUrl = canvas.toDataURL(outMime, 0.84);
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    return { base64, mimeType: outMime, previewUrl: dataUrl };
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

async function captureVideoFrame(file: File): Promise<{ base64?: string; previewUrl?: string; metaNote: string }> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Timeout membaca video')), 6000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Format video tidak dapat dipratinjau'));
      };
    });
    const duration = Number.isFinite(video.duration) ? Math.round(video.duration) : 0;
    const metaNote = `${video.videoWidth}×${video.videoHeight}, durasi ±${duration} dtk, ${formatFileSize(file.size)}`;
    video.currentTime = Math.min(1, Math.max(0, duration * 0.15));
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 2500);
      video.onseeked = () => {
        window.clearTimeout(timer);
        resolve();
      };
    });
    const maxDim = 960;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 360;
    const scale = Math.min(1, maxDim / Math.max(vw, vh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      return {
        base64: dataUrl.slice(dataUrl.indexOf(',') + 1),
        previewUrl: dataUrl,
        metaNote,
      };
    }
    return { metaNote };
  } catch {
    return { metaNote: `video ${formatFileSize(file.size)}` };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function processPipelineAttachment(file: File): Promise<PipelineAttachment> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const lower = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();

  if (mime.startsWith('image/')) {
    if (file.size <= 1_200_000 && ['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
      const base64Data = await blobToBase64(file);
      return {
        id,
        name: file.name,
        mimeType: mime,
        kind: 'image',
        sizeBytes: file.size,
        base64Data,
        previewUrl: `data:${mime};base64,${base64Data}`,
        metaNote: formatFileSize(file.size),
      };
    }
    const compressed = await compressImageForAi(file);
    return {
      id,
      name: file.name,
      mimeType: compressed.mimeType,
      kind: 'image',
      sizeBytes: file.size,
      base64Data: compressed.base64,
      previewUrl: compressed.previewUrl,
      metaNote: `foto diperkecil otomatis dari ${formatFileSize(file.size)}`,
    };
  }

  if (mime.startsWith('video/')) {
    const allowedInline = ['video/mp4', 'video/webm', 'video/quicktime'].includes(mime);
    const frame = await captureVideoFrame(file);
    if (allowedInline && file.size <= 6 * 1024 * 1024) {
      const base64Data = await blobToBase64(file);
      return {
        id,
        name: file.name,
        mimeType: mime,
        kind: 'video',
        sizeBytes: file.size,
        base64Data,
        previewUrl: frame.previewUrl,
        metaNote: frame.metaNote,
        isFramePreview: false,
      };
    }
    return {
      id,
      name: file.name,
      mimeType: 'image/jpeg',
      kind: 'video',
      sizeBytes: file.size,
      base64Data: frame.base64,
      previewUrl: frame.previewUrl,
      metaNote: `${frame.metaNote} (cuplikan frame dikirim ke AI)`,
      isFramePreview: true,
    };
  }

  if (mime === 'application/pdf' || lower.endsWith('.pdf')) {
    if (file.size <= 8 * 1024 * 1024) {
      const base64Data = await blobToBase64(file);
      return {
        id,
        name: file.name,
        mimeType: 'application/pdf',
        kind: 'document',
        sizeBytes: file.size,
        base64Data,
        metaNote: formatFileSize(file.size),
      };
    }
    return {
      id,
      name: file.name,
      mimeType: 'application/pdf',
      kind: 'document',
      sizeBytes: file.size,
      metaNote: `${formatFileSize(file.size)} (PDF > 8 MB, metadata saja yang dikirim)`,
    };
  }

  const isTextLike =
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    /\.(txt|md|csv|json|xml|log)$/i.test(lower);

  if (isTextLike && file.size <= 2 * 1024 * 1024) {
    const textContent = (await file.text()).slice(0, 12000);
    return {
      id,
      name: file.name,
      mimeType: mime || 'text/plain',
      kind: 'document',
      sizeBytes: file.size,
      textContent,
      metaNote: formatFileSize(file.size),
    };
  }

  return {
    id,
    name: file.name,
    mimeType: mime || 'application/octet-stream',
    kind: 'document',
    sizeBytes: file.size,
    metaNote: `${formatFileSize(file.size)} (metadata terlampir; gunakan PDF/TXT agar isi dibaca penuh)`,
  };
}

export function AiPipelinePanel({
  program,
  activeProjectTitle,
  isBuiltInProgram,
  onCreateProject,
  onRegenerateScenes,
  scenes,
  readyAudioCount,
  totalDurationSec,
  voiceName,
  showSubtitles,
  pipeline,
  onUpdatePipeline,
  onResetPipeline,
  onOpenExport,
  onOpenPreview,
  isDriveConnected,
  onSaveBlobToDrive,
  onOpenDrive,
}: AiPipelinePanelProps) {
  const [selectedAdminId, setSelectedAdminId] = useState<AiAdminId>('brief-planner');
  const [isRunningAll, setIsRunningAll] = useState(false);
  const [activeRunningId, setActiveRunningId] = useState<AiAdminId | null>(null);
  const [pipelineError, setPipelineError] = useState<string | null>(null);
  const [isEditingOutput, setIsEditingOutput] = useState(false);
  const [editSummary, setEditSummary] = useState('');
  const [editDeliverables, setEditDeliverables] = useState('');
  const [editWarnings, setEditWarnings] = useState('');
  const [attachments, setAttachments] = useState<PipelineAttachment[]>([]);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [isSavingReportDrive, setIsSavingReportDrive] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [newProjectDivision, setNewProjectDivision] = useState('');
  const [newProjectDuration, setNewProjectDuration] = useState('120 detik · 16:9');
  const [newProjectBrief, setNewProjectBrief] = useState('');
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [isRegeneratingScenes, setIsRegeneratingScenes] = useState(false);
  const [newProjectError, setNewProjectError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleAttachmentUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setPipelineError(null);
    setIsProcessingFiles(true);
    try {
      const remaining = Math.max(0, 6 - attachments.length);
      if (remaining === 0) {
        setPipelineError('Maksimal 6 file lampiran per sesi agar proses 6 Admin AI tetap cepat.');
        return;
      }
      const chosen = Array.from(fileList).slice(0, remaining);
      const processed: PipelineAttachment[] = [];
      for (const file of chosen) {
        processed.push(await processPipelineAttachment(file));
      }
      setAttachments((prev) => [...prev, ...processed]);
    } catch (err) {
      setPipelineError(
        err instanceof Error ? err.message : 'Gagal memproses file lampiran.'
      );
    } finally {
      setIsProcessingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const programTitle =
    activeProjectTitle?.trim() ||
    pipeline.customTitle?.trim() ||
    (program === 'shisa-kanko'
      ? 'Shisa Kanko Stockpile & Area Gudang — PT TTRI'
      : '10 Larangan Divisi Inspeksi QM-GP — PT TTRI');

  const handleCreateNewProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingProject || isRunningAll) return;
    const title = newProjectTitle.trim();
    const division = newProjectDivision.trim() || 'Divisi QM-GP PT TTRI';
    if (title.length < 3) {
      setNewProjectError('Masukkan judul proyek video minimal 3 karakter.');
      return;
    }
    setNewProjectError(null);
    setPipelineError(null);
    setReportNotice(null);
    setIsCreatingProject(true);
    try {
      const result = await onCreateProject({
        title,
        division,
        targetDurationLabel: newProjectDuration,
        brief: newProjectBrief.trim(),
        attachments,
      });
      setSelectedAdminId('brief-planner');
      setIsEditingOutput(false);
      setNewProjectTitle('');
      setNewProjectDivision('');
      setNewProjectBrief('');
      setAttachments([]);
      if (result.usedFallback) {
        setPipelineError(result.notice);
      } else {
        setReportNotice(result.notice);
      }
    } catch (err) {
      setNewProjectError(
        err instanceof Error ? err.message : 'Gagal membuat proyek video baru.'
      );
    } finally {
      setIsCreatingProject(false);
    }
  };

  const handleRegenerateCurrentScenes = async () => {
    if (isBuiltInProgram || isRegeneratingScenes || isRunningAll) return;
    setPipelineError(null);
    setReportNotice(null);
    setIsRegeneratingScenes(true);
    try {
      await onRegenerateScenes(attachments);
      setReportNotice(`Adegan proyek "${programTitle}" berhasil disusun ulang oleh AI.`);
    } catch (err) {
      setPipelineError(
        err instanceof Error ? err.message : 'Gagal menyusun ulang adegan dengan AI.'
      );
    } finally {
      setIsRegeneratingScenes(false);
    }
  };

  const approvedCount = useMemo(
    () =>
      AI_ADMINS.filter(
        (a) =>
          Boolean(pipeline.records[a.id].output) &&
          pipeline.records[a.id].status === 'approved'
      ).length,
    [pipeline.records]
  );

  const completedCount = useMemo(
    () => AI_ADMINS.filter((a) => Boolean(pipeline.records[a.id].output)).length,
    [pipeline.records]
  );

  const selectedDef = AI_ADMIN_MAP[selectedAdminId];
  const selectedRecord: AiAdminRecord = pipeline.records[selectedAdminId];
  const SelectedIcon = ADMIN_ICONS[selectedAdminId];
  const selectedStatus = STATUS_META[selectedRecord.status];

  const isPrevApproved = (adminId: AiAdminId): boolean => {
    const idx = AI_ADMINS.findIndex((a) => a.id === adminId);
    if (idx <= 0) return true;
    const prevRec = pipeline.records[AI_ADMINS[idx - 1].id];
    return Boolean(prevRec.output) && prevRec.status === 'approved';
  };

  const selectedAdminIdx = AI_ADMINS.findIndex((a) => a.id === selectedAdminId);
  const prevAdminDef = selectedAdminIdx > 0 ? AI_ADMINS[selectedAdminIdx - 1] : null;
  const nextAdminDef =
    selectedAdminIdx >= 0 && selectedAdminIdx < AI_ADMINS.length - 1
      ? AI_ADMINS[selectedAdminIdx + 1]
      : null;
  const isSelectedUnlocked = isPrevApproved(selectedAdminId);
  const nextAdminNeedsRun = Boolean(
    nextAdminDef &&
      (!pipeline.records[nextAdminDef.id].output ||
        pipeline.records[nextAdminDef.id].status === 'idle' ||
        pipeline.records[nextAdminDef.id].status === 'error')
  );

  const firstPendingAdmin = useMemo(
    () =>
      AI_ADMINS.find((a) => {
        const rec = pipeline.records[a.id];
        return !rec.output || rec.status !== 'approved';
      }) ?? null,
    [pipeline.records]
  );

  const handleSelectAdmin = (adminId: AiAdminId) => {
    setSelectedAdminId(adminId);
    setIsEditingOutput(false);
    setPipelineError(null);
  };

  const buildScenePayload = () =>
    scenes.map((s) => ({
      indexLabel: s.indexLabel,
      title: s.title,
      narration: s.narration,
      hasZh: Boolean(s.zhText || s.zhSubtitle || s.narrationCues?.some((c) => Boolean(c.zh))),
      hasCustomVisual: Boolean(s.bgImageUrl),
    }));

  const runSingleAdmin = async (
    adminId: AiAdminId,
    options?: {
      revisionNote?: string;
      recordsSnapshot?: Record<AiAdminId, AiAdminRecord>;
      signal?: AbortSignal;
      skipGateCheck?: boolean;
    }
  ): Promise<AiAdminRecord | null> => {
    const def = AI_ADMIN_MAP[adminId];
    const adminIdx = AI_ADMINS.findIndex((a) => a.id === adminId);
    const sourceRecords = options?.recordsSnapshot ?? pipeline.records;

    if (!options?.skipGateCheck && adminIdx > 0) {
      const prevDef = AI_ADMINS[adminIdx - 1];
      const prevRec = sourceRecords[prevDef.id];
      if (!prevRec.output || prevRec.status !== 'approved') {
        setPipelineError(
          `Setujui ${prevDef.name} (${prevDef.code}) terlebih dahulu sebelum menjalankan ${def.name}.`
        );
        return null;
      }
    }

    const revisionText =
      options?.revisionNote !== undefined
        ? options.revisionNote.trim()
        : sourceRecords[adminId].revisionNote.trim();

    let localController: AbortController | null = null;
    const effectiveSignal =
      options?.signal ??
      (() => {
        localController = new AbortController();
        abortRef.current = localController;
        return localController.signal;
      })();

    setActiveRunningId(adminId);
    setPipelineError(null);
    setIsEditingOutput(false);

    onUpdatePipeline(program, (prev) => ({
      ...prev,
      approvedForRender: false,
      approvedAt: null,
      videoReviewed: false,
      videoReviewedAt: null,
      records: {
        ...prev.records,
        [adminId]: {
          ...prev.records[adminId],
          status: 'running',
          errorMessage: null,
          revisionNote: revisionText,
        },
      },
    }));

    const previousOutputs = AI_ADMINS.slice(0, adminIdx)
      .map((a) => {
        const rec = sourceRecords[a.id];
        if (!rec.output) return null;
        return {
          adminId: a.id,
          name: a.name,
          status: rec.status,
          summary: rec.output.summary,
        };
      })
      .filter(Boolean);

    try {
      const data = await safeApiFetch<{
        output: AiAdminRecord['output'];
        updatedAt?: string;
      }>(
        '/api/ai-admins/step',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            adminId,
            programTitle,
            brief: pipeline.brief.trim() || DEFAULT_BRIEFS[program],
            customPrompt: (pipeline.customPrompt || '').trim(),
            attachments: attachments.map((att) => ({
              name: att.name,
              mimeType: att.mimeType,
              base64Data: att.base64Data,
              textContent: att.textContent,
              metaNote: att.metaNote,
              isFramePreview: att.isFramePreview,
            })),
            revisionNote: revisionText,
            voiceName,
            readyAudioCount,
            totalDurationSec: Math.round(totalDurationSec),
            showSubtitles,
            scenes: buildScenePayload(),
            previousOutputs,
          }),
          signal: effectiveSignal,
        },
        {
          maxRetries: 2,
          baseDelayMs: 900,
          fallbackError: `${def.name} gagal memproses prosedur.`,
        }
      );

      if (!data?.output || typeof data.output !== 'object') {
        throw new Error(`${def.name} tidak mengembalikan hasil terstruktur yang valid.`);
      }

      const nextRecord: AiAdminRecord = {
        ...sourceRecords[adminId],
        status: 'review',
        output: data.output,
        revisionNote: revisionText,
        errorMessage: null,
        updatedAt: data.updatedAt || new Date().toISOString(),
        runCount: (sourceRecords[adminId].runCount || 0) + 1,
        manuallyEdited: false,
      };

      onUpdatePipeline(program, (prev) => ({
        ...prev,
        approvedForRender: false,
        approvedAt: null,
        videoReviewed: false,
        videoReviewedAt: null,
        records: {
          ...prev.records,
          [adminId]: nextRecord,
        },
        logs: [
          makeLog(
            def.name,
            revisionText ? 'Revisi selesai' : 'Prosedur selesai',
            revisionText
              ? `Menindaklanjuti catatan Administrator: "${revisionText.slice(0, 90)}"`
              : `${def.roleTitle} selesai menyusun keluaran untuk evaluasi Administrator.`,
            'info'
          ),
          ...prev.logs,
        ].slice(0, 30),
      }));

      return nextRecord;
    } catch (err) {
      if (effectiveSignal.aborted) {
        onUpdatePipeline(program, (prev) => ({
          ...prev,
          records: {
            ...prev.records,
            [adminId]: {
              ...prev.records[adminId],
              status: prev.records[adminId].output ? 'review' : 'idle',
            },
          },
        }));
        return null;
      }

      const message = err instanceof Error ? err.message : 'Terjadi gangguan pada layanan AI.';
      setPipelineError(`${def.name}: ${message}`);
      onUpdatePipeline(program, (prev) => ({
        ...prev,
        records: {
          ...prev.records,
          [adminId]: {
            ...prev.records[adminId],
            status: 'error',
            errorMessage: message,
            updatedAt: new Date().toISOString(),
          },
        },
        logs: [makeLog(def.name, 'Gagal berjalan', message, 'error'), ...prev.logs].slice(0, 30),
      }));
      return null;
    } finally {
      setActiveRunningId((prev) => (prev === adminId ? null : prev));
      if (localController && abortRef.current === localController) {
        abortRef.current = null;
      }
    }
  };

  const handleRunAllAdmins = async () => {
    if (isRunningAll || activeRunningId) return;
    if (!firstPendingAdmin) {
      onOpenExport();
      return;
    }

    const pendingRec = pipeline.records[firstPendingAdmin.id];
    setSelectedAdminId(firstPendingAdmin.id);
    setPipelineError(null);

    // If this stage already has output awaiting Administrator evaluation/revision, stop here for review
    if (pendingRec.output && pendingRec.status !== 'error') {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunningAll(true);

    onUpdatePipeline(program, (prev) => ({
      ...prev,
      approvedForRender: false,
      approvedAt: null,
      videoReviewed: false,
      videoReviewedAt: null,
      logs: [
        makeLog(
          prev.reviewerName || 'Administrator QM-GP',
          `Menjalankan Tahap ${firstPendingAdmin.code}`,
          `${firstPendingAdmin.name} dijalankan. Setelah selesai, wajib dievaluasi & disetujui Administrator sebelum lanjut ke tahap berikutnya.`,
          'info'
        ),
        ...prev.logs,
      ].slice(0, 30),
    }));

    try {
      await runSingleAdmin(firstPendingAdmin.id, {
        revisionNote: pendingRec.revisionNote,
        recordsSnapshot: pipeline.records,
        signal: controller.signal,
      });
    } finally {
      setIsRunningAll(false);
      setActiveRunningId(null);
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleCancelRun = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsRunningAll(false);
    setActiveRunningId(null);
  };

  const handleSetStatus = (adminId: AiAdminId, status: AiAdminStatus) => {
    const def = AI_ADMIN_MAP[adminId];
    const currentIdx = AI_ADMINS.findIndex((a) => a.id === adminId);
    const currentRec = pipeline.records[adminId];
    const nextAdmin =
      currentIdx >= 0 && currentIdx < AI_ADMINS.length - 1 ? AI_ADMINS[currentIdx + 1] : null;

    if (status === 'approved') {
      if (currentIdx > 0) {
        const prevDef = AI_ADMINS[currentIdx - 1];
        const prevRec = pipeline.records[prevDef.id];
        if (!prevRec.output || prevRec.status !== 'approved') {
          setPipelineError(
            `Setujui ${prevDef.name} (${prevDef.code}) terlebih dahulu sebelum menyetujui ${def.name}.`
          );
          return;
        }
      }
      if (!currentRec.output) {
        setPipelineError(
          `${def.name} belum selesai diproses. Jalankan Admin ini terlebih dahulu sebelum menyetujui.`
        );
        return;
      }
    }

    setPipelineError(null);

    const nextRecords: Record<AiAdminId, AiAdminRecord> = {
      ...pipeline.records,
      [adminId]: {
        ...currentRec,
        status,
        updatedAt: new Date().toISOString(),
      },
    };
    const shouldAutoRunNext = Boolean(
      status === 'approved' &&
        nextAdmin &&
        !activeRunningId &&
        (!nextRecords[nextAdmin.id].output ||
          nextRecords[nextAdmin.id].status === 'idle' ||
          nextRecords[nextAdmin.id].status === 'error')
    );

    onUpdatePipeline(program, (prev) => {
      const targetRec = prev.records[adminId];
      if (status === 'approved' && !targetRec.output) return prev;
      const updatedRecords: Record<AiAdminId, AiAdminRecord> = {
        ...prev.records,
        [adminId]: {
          ...targetRec,
          status,
          updatedAt: new Date().toISOString(),
        },
      };
      const allIndividuallyApproved = AI_ADMINS.every(
        (a) => Boolean(updatedRecords[a.id].output) && updatedRecords[a.id].status === 'approved'
      );
      const actor = prev.reviewerName.trim() || 'Administrator QM-GP';
      const approvedDetail =
        nextAdmin && shouldAutoRunNext
          ? `${def.name} disetujui. Otomatis menjalankan ${nextAdmin.name} untuk evaluasi & revisi Administrator.`
          : nextAdmin
            ? `${def.name} disetujui. Berlanjut ke ${nextAdmin.name} untuk evaluasi Administrator.`
            : `${def.name} telah ditinjau dan disetujui Administrator.`;
      return {
        ...prev,
        records: updatedRecords,
        approvedForRender: allIndividuallyApproved ? prev.approvedForRender : false,
        approvedAt: allIndividuallyApproved ? prev.approvedAt : null,
        logs: [
          makeLog(
            actor,
            status === 'approved' ? 'Menyetujui tahap' : 'Meminta revisi',
            status === 'approved'
              ? approvedDetail
              : `${def.name} ditandai perlu revisi${
                  targetRec.revisionNote
                    ? `: "${targetRec.revisionNote.slice(0, 90)}"`
                    : '.'
                }`,
            status === 'approved' ? 'success' : 'warning'
          ),
          ...prev.logs,
        ].slice(0, 30),
      };
    });

    // Advance immediately to next stage when approved; auto-run if not yet processed
    if (status === 'approved' && nextAdmin) {
      setSelectedAdminId(nextAdmin.id);
      setIsEditingOutput(false);
      if (shouldAutoRunNext) {
        void runSingleAdmin(nextAdmin.id, {
          revisionNote: nextRecords[nextAdmin.id].revisionNote,
          recordsSnapshot: nextRecords,
          skipGateCheck: true,
        });
      }
    }
  };

  const handleApproveAllAndUnlock = () => {
    const allProcessed = AI_ADMINS.every((a) => Boolean(pipeline.records[a.id].output));
    const allApproved = AI_ADMINS.every((a) => pipeline.records[a.id].status === 'approved');
    if (!allProcessed || !allApproved) {
      setPipelineError(
        'Setiap Admin AI (01–06) wajib selesai diproses dan disetujui satu per satu oleh Administrator sebelum izin render dibuka.'
      );
      return;
    }
    setPipelineError(null);
    onUpdatePipeline(program, (prev) => {
      const stillValid = AI_ADMINS.every(
        (a) => Boolean(prev.records[a.id].output) && prev.records[a.id].status === 'approved'
      );
      if (!stillValid) return prev;
      const now = new Date().toISOString();
      const actor = prev.reviewerName.trim() || 'Administrator QM-GP';
      return {
        ...prev,
        approvedForRender: true,
        approvedAt: now,
        logs: [
          makeLog(
            actor,
            'Persetujuan final pipeline',
            `Seluruh 6 tahap telah diproses dan disetujui satu per satu. Lanjutkan ke Review Preview Video sebelum render "${programTitle}".`,
            'success'
          ),
          ...prev.logs,
        ].slice(0, 30),
      };
    });
  };

  const handleRevokeApproval = () => {
    onUpdatePipeline(program, (prev) => ({
      ...prev,
      approvedForRender: false,
      approvedAt: null,
      videoReviewed: false,
      videoReviewedAt: null,
      logs: [
        makeLog(
          prev.reviewerName.trim() || 'Administrator QM-GP',
          'Persetujuan ditarik',
          'Status render kembali dikunci untuk evaluasi dan revisi lanjutan.',
          'warning'
        ),
        ...prev.logs,
      ].slice(0, 30),
    }));
  };

  const handleStartEditOutput = () => {
    if (!selectedRecord.output) return;
    setEditSummary(selectedRecord.output.summary);
    setEditDeliverables(selectedRecord.output.deliverables.join('\n'));
    setEditWarnings(selectedRecord.output.warnings.join('\n'));
    setIsEditingOutput(true);
  };

  const handleSaveManualEdit = () => {
    if (!selectedRecord.output) return;
    const def = AI_ADMIN_MAP[selectedAdminId];
    onUpdatePipeline(program, (prev) => {
      const current = prev.records[selectedAdminId].output;
      if (!current) return prev;
      return {
        ...prev,
        approvedForRender: false,
        approvedAt: null,
        records: {
          ...prev.records,
          [selectedAdminId]: {
            ...prev.records[selectedAdminId],
            status: 'review',
            manuallyEdited: true,
            updatedAt: new Date().toISOString(),
            output: {
              ...current,
              summary: editSummary.trim() || current.summary,
              deliverables: editDeliverables
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean),
              warnings: editWarnings
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean),
            },
          },
        },
        logs: [
          makeLog(
            prev.reviewerName.trim() || 'Administrator QM-GP',
            'Suntingan manual',
            `Memperbarui hasil ${def.name} secara langsung.`,
            'info'
          ),
          ...prev.logs,
        ].slice(0, 30),
      };
    });
    setIsEditingOutput(false);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-5 lg:p-7">
      {/* Top Workspace Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wide text-teal-400">
            QM-GP Studio · PT Tsingjian Technology Research Indonesia
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white lg:text-3xl">
            Pusat Prosedur 6 Admin AI &amp; Persetujuan
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Enam Admin AI menjalankan prosedur produksi video perusahaan secara real-time. Administrator cukup mengevaluasi, mengajukan revisi bila perlu, lalu menyetujui render dan unduh video.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isRunningAll || activeRunningId ? (
            <button
              type="button"
              onClick={handleCancelRun}
              className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 whitespace-nowrap"
            >
              <StopCircle className="h-4 w-4" />
              <span>Hentikan Prosedur</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRunAllAdmins}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>
                {!firstPendingAdmin
                  ? 'Lanjut ke Review Video'
                  : pipeline.records[firstPendingAdmin.id].output &&
                      pipeline.records[firstPendingAdmin.id].status !== 'error'
                    ? `Evaluasi Tahap ${firstPendingAdmin.code}`
                    : `${completedCount === 0 ? 'Mulai' : 'Jalankan'} Tahap ${firstPendingAdmin.code}`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPreview}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap"
          >
            <Film className="h-3.5 w-3.5 text-slate-300" />
            <span>Lihat Preview</span>
          </button>
        </div>
      </div>

      {/* Create New Video Project & Division Brief */}
      <section className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <div className="rounded-xl border border-slate-800 bg-[#0E151D] p-4">
          <form onSubmit={handleCreateNewProject} className="space-y-3">
            <div className="flex items-center gap-2">
              <PlusCircle className="h-4 w-4 text-teal-400" />
              <h2 className="text-xs font-bold text-white">Buat Proyek Video Baru</h2>
            </div>

            <div>
              <label htmlFor="new-project-title" className="text-[11px] font-medium text-slate-400">
                Judul Proyek Video
              </label>
              <input
                id="new-project-title"
                type="text"
                value={newProjectTitle}
                onChange={(e) => {
                  setNewProjectTitle(e.target.value);
                  if (newProjectError) setNewProjectError(null);
                }}
                disabled={isRunningAll}
                placeholder="Contoh: Sosialisasi K3 Crane"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-teal-400 focus:outline-none disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="new-project-division" className="text-[11px] font-medium text-slate-400">
                Divisi / Area
              </label>
              <input
                id="new-project-division"
                type="text"
                value={newProjectDivision}
                onChange={(e) => setNewProjectDivision(e.target.value)}
                disabled={isRunningAll}
                placeholder="Contoh: Divisi Produksi"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-teal-400 focus:outline-none disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="new-project-duration" className="text-[11px] font-medium text-slate-400">
                Target Durasi &amp; Format
              </label>
              <select
                id="new-project-duration"
                value={newProjectDuration}
                onChange={(e) => setNewProjectDuration(e.target.value)}
                disabled={isRunningAll || isCreatingProject}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3 py-2 text-xs text-slate-100 focus:border-teal-400 focus:outline-none disabled:opacity-50"
              >
                <option value="60 detik · 16:9">60 detik · HD 16:9 (6 adegan)</option>
                <option value="120 detik · 16:9">120 detik · HD 16:9 (8 adegan)</option>
                <option value="180 detik · 16:9">180 detik · HD 16:9 (10 adegan)</option>
              </select>
            </div>

            <div>
              <label htmlFor="new-project-brief" className="text-[11px] font-medium text-slate-400">
                Topik / Arahan Singkat <span className="text-slate-500">(Opsional)</span>
              </label>
              <textarea
                id="new-project-brief"
                rows={2}
                value={newProjectBrief}
                onChange={(e) => setNewProjectBrief(e.target.value)}
                disabled={isRunningAll || isCreatingProject}
                placeholder="Misal: fokus ke keselamatan pengangkatan beban, APD, dan aba-aba operator..."
                className="mt-1 w-full resize-none rounded-lg border border-slate-700 bg-[#0B1117] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-teal-400 focus:outline-none disabled:opacity-50"
              />
            </div>

            {newProjectError && (
              <p className="text-[11px] text-red-300">{newProjectError}</p>
            )}

            <button
              type="submit"
              disabled={isRunningAll || isCreatingProject}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-50"
            >
              {isCreatingProject ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PlusCircle className="h-3.5 w-3.5" />
              )}
              <span>{isCreatingProject ? 'Menyusun Adegan AI...' : 'Buat Proyek Video Baru'}</span>
            </button>
          </form>
        </div>

        <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0E151D] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="qmgp-brief-input" className="text-xs font-semibold text-slate-200">
              Brief &amp; Arahan Produksi Divisi
            </label>
            <div className="flex items-center gap-3">
              {!isBuiltInProgram && (
                <button
                  type="button"
                  disabled={isRunningAll || isRegeneratingScenes}
                  onClick={handleRegenerateCurrentScenes}
                  className="inline-flex items-center gap-1.5 rounded-md border border-teal-500/40 bg-teal-500/10 px-2.5 py-1 text-[11px] font-semibold text-teal-300 transition-colors hover:bg-teal-500/20 disabled:opacity-50"
                >
                  {isRegeneratingScenes ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  <span>{isRegeneratingScenes ? 'Menyusun...' : 'Buat Ulang Adegan AI'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={isRunningAll}
                onClick={() => setShowResetModal(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400 transition-colors hover:text-slate-200"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Alur Proyek</span>
              </button>
            </div>
          </div>
          <textarea
            id="qmgp-brief-input"
            value={pipeline.brief}
            onChange={(e) =>
              onUpdatePipeline(program, (prev) => ({
                ...prev,
                brief: e.target.value,
              }))
            }
            rows={3}
            placeholder="Tuliskan tujuan video, audiens divisi, aturan K3 wajib, atau arahan khusus..."
            className="w-full resize-none rounded-lg border border-slate-700/80 bg-[#0B1117] px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
          />

          {/* Optional custom prompt & optional photo/video/document attachments */}
          <div className="grid gap-3 border-t border-slate-800/80 pt-3.5 md:grid-cols-2">
            <div>
              <label
                htmlFor="qmgp-custom-prompt"
                className="block text-xs font-semibold text-slate-300"
              >
                Prompt Tambahan <span className="font-normal text-slate-500">(Opsional)</span>
              </label>
              <textarea
                id="qmgp-custom-prompt"
                value={pipeline.customPrompt ?? ''}
                onChange={(e) =>
                  onUpdatePipeline(program, (prev) => ({
                    ...prev,
                    customPrompt: e.target.value,
                  }))
                }
                rows={3}
                placeholder="Contoh: Gunakan gaya bahasa santai tapi tegas, tonjolkan detail penyangga baja biru, dan beri penekanan khusus pada penggunaan sarung tangan…"
                className="mt-1.5 w-full resize-none rounded-lg border border-slate-700/80 bg-[#0B1117] px-3 py-2 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
              />
            </div>

            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-300">
                  Lampiran Foto, Video, atau Dokumen{' '}
                  <span className="font-normal text-slate-500">(Opsional)</span>
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {attachments.length}/6 file
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,video/*,.pdf,.txt,.md,.csv,.json,.doc,.docx"
                className="hidden"
                onChange={(e) => handleAttachmentUpload(e.target.files)}
              />

              <button
                type="button"
                disabled={isProcessingFiles || isRunningAll || attachments.length >= 6}
                onClick={() => fileInputRef.current?.click()}
                className="mt-1.5 inline-flex h-[74px] w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-700 bg-[#0B1117] px-3 text-center transition-colors hover:border-teal-400/70 hover:bg-slate-900/70 disabled:opacity-50"
              >
                {isProcessingFiles ? (
                  <Loader2 className="h-4 w-4 animate-spin text-teal-400" />
                ) : (
                  <Paperclip className="h-4 w-4 text-teal-400" />
                )}
                <span className="text-xs font-semibold text-slate-200">
                  {isProcessingFiles
                    ? 'Memproses lampiran…'
                    : 'Unggah Foto, Video, atau Dokumen'}
                </span>
                <span className="text-[10px] text-slate-500">
                  JPG/PNG/WebP · MP4/WebM · PDF/TXT/DOCX
                </span>
              </button>
            </div>
          </div>

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex max-w-[260px] items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0B1117] p-1.5 pr-2"
                >
                  {att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="h-8 w-10 shrink-0 rounded object-cover"
                    />
                  ) : att.kind === 'video' ? (
                    <div className="flex h-8 w-10 shrink-0 items-center justify-center rounded bg-slate-800">
                      <FileVideo className="h-4 w-4 text-teal-400" />
                    </div>
                  ) : att.kind === 'image' ? (
                    <div className="flex h-8 w-10 shrink-0 items-center justify-center rounded bg-slate-800">
                      <ImageIcon className="h-4 w-4 text-sky-400" />
                    </div>
                  ) : (
                    <div className="flex h-8 w-10 shrink-0 items-center justify-center rounded bg-slate-800">
                      <FileText className="h-4 w-4 text-emerald-400" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-medium text-slate-200">{att.name}</p>
                    <p className="truncate text-[10px] text-slate-500 tabular-nums">
                      {att.isFramePreview ? 'Frame video · ' : ''}
                      {formatFileSize(att.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(att.id)}
                    className="shrink-0 rounded p-0.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-red-300"
                    aria-label={`Hapus lampiran ${att.name}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-slate-400">
            Seluruh 6 Admin AI akan membaca brief divisi{pipeline.customPrompt?.trim() ? ', prompt tambahan' : ''}{attachments.length > 0 ? `, serta ${attachments.length} lampiran referensi` : ''} bersama {scenes.length} adegan aktual ({voiceName}, subtitle ganda {showSubtitles ? 'aktif' : 'nonaktif'}).
          </p>
        </div>
      </section>

      {pipelineError && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{pipelineError}</span>
          </div>
          <button
            type="button"
            onClick={() => setPipelineError(null)}
            className="shrink-0 text-red-300 hover:text-white"
            aria-label="Tutup pesan error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 6 AI Admin Real-Time Procedure Strip */}
      <section aria-label="Tahapan 6 Admin AI">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-100">
              Alur Kerja 6 Admin AI Real-Time
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Berjalan bertahap: setujui 1 tahap untuk otomatis menjalankan tahap berikutnya, lalu evaluasi &amp; revisi sebelum lanjut.
            </p>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">
            {completedCount}/6 selesai diproses · {approvedCount}/6 disetujui Administrator
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:flex xl:items-stretch xl:gap-1.5">
          {AI_ADMINS.map((admin, idx) => {
            const rec = pipeline.records[admin.id];
            const status = STATUS_META[rec.status];
            const Icon = ADMIN_ICONS[admin.id];
            const isSelected = admin.id === selectedAdminId;
            const isBusy = rec.status === 'running';
            const unlocked = isPrevApproved(admin.id);
            const arrowColor =
              rec.status === 'approved' && rec.output
                ? 'text-emerald-400'
                : rec.status === 'review' || rec.status === 'running'
                  ? 'text-teal-400'
                  : 'text-slate-600';

            return (
              <div key={admin.id} className="contents xl:flex xl:flex-1 xl:items-center xl:gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectAdmin(admin.id)}
                  className={`flex h-full w-full flex-col justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    isSelected
                      ? ACCENT_ACTIVE[admin.accent]
                      : 'border-slate-800 bg-[#0E151D] hover:border-slate-600'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-400 tabular-nums">
                        {admin.code}
                      </span>
                      {isBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin text-teal-400" />
                      ) : !unlocked && !rec.output ? (
                        <Lock className="h-3.5 w-3.5 text-slate-500" />
                      ) : (
                        <Icon className={`h-4 w-4 ${ACCENT_ICON_TEXT[admin.accent]}`} />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white leading-snug">
                        {admin.shortLabel}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-400">
                        {admin.roleTitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${status.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`} />
                      {status.label}
                    </span>
                  </div>
                </button>
                {idx < AI_ADMINS.length - 1 && (
                  <ChevronRight
                    className={`hidden h-4 w-4 shrink-0 xl:block transition-colors ${arrowColor}`}
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Selected Admin AI Review & Administrator Controls */}
      <section className="grid gap-5 lg:grid-cols-[1fr_340px]">
        {/* Deliverable Output & Revision Editor */}
        <div className="rounded-xl border border-slate-800 bg-[#0E151D] p-5 lg:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#0B1117]">
                <SelectedIcon className={`h-5 w-5 ${ACCENT_ICON_TEXT[selectedDef.accent]}`} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-white">
                    {selectedDef.name} — {selectedDef.roleTitle}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${selectedStatus.badgeClass}`}
                  >
                    {selectedStatus.label}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{selectedDef.description}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isRunningAll || Boolean(activeRunningId) || !isSelectedUnlocked}
                title={
                  !isSelectedUnlocked && prevAdminDef
                    ? `Setujui ${prevAdminDef.name} (${prevAdminDef.code}) terlebih dahulu`
                    : undefined
                }
                onClick={() => runSingleAdmin(selectedAdminId)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                {selectedRecord.status === 'running' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-400" />
                ) : !isSelectedUnlocked ? (
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5 text-teal-400" />
                )}
                <span>{selectedRecord.output ? 'Jalankan Ulang' : 'Jalankan Admin Ini'}</span>
              </button>

              {selectedRecord.output && !isEditingOutput && (
                <button
                  type="button"
                  onClick={handleStartEditOutput}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit Langsung</span>
                </button>
              )}
            </div>
          </div>

          {selectedRecord.status === 'running' ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-teal-400" />
              <p className="text-sm font-semibold text-white">
                {selectedDef.name} sedang bekerja secara real-time…
              </p>
              <p className="max-w-md text-xs text-slate-400">
                Menelaah brief, daftar {scenes.length} adegan aktual, serta arahan tahap sebelumnya. Setelah selesai, tahap ini berhenti agar dapat dievaluasi &amp; direvisi Administrator.
              </p>
            </div>
          ) : selectedRecord.errorMessage ? (
            <div className="mt-5 rounded-lg border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-200">
              <p className="font-semibold text-red-300">Proses tahap ini gagal dijalankan</p>
              <p className="mt-1">{selectedRecord.errorMessage}</p>
            </div>
          ) : !selectedRecord.output ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              {!isSelectedUnlocked && prevAdminDef ? (
                <>
                  <Lock className="h-7 w-7 text-slate-500" />
                  <p className="text-sm font-semibold text-slate-200">
                    Menunggu persetujuan {prevAdminDef.name} ({prevAdminDef.code})
                  </p>
                  <p className="max-w-md text-xs text-slate-400">
                    Evaluasi dan setujui tahap sebelumnya terlebih dahulu. Begitu disetujui, <strong className="text-slate-200">{selectedDef.name}</strong> akan berjalan otomatis.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSelectAdmin(prevAdminDef.id)}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700"
                  >
                    <span>Buka Tahap {prevAdminDef.code} · {prevAdminDef.shortLabel}</span>
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-slate-200">
                    Belum ada keluaran untuk {selectedDef.name}
                  </p>
                  <p className="max-w-md text-xs text-slate-400">
                    {selectedDef.deliverableHint} Klik <strong className="text-slate-200">Jalankan Admin Ini</strong> untuk mulai memproses. Setelah selesai, Anda dapat mengevaluasi atau merevisi hasilnya sebelum menyetujui.
                  </p>
                </>
              )}
            </div>
          ) : isEditingOutput ? (
            <div className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300">
                  Ringkasan Eksekutif
                </label>
                <textarea
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  rows={3}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300">
                  Keluaran Prosedur (1 poin per baris)
                </label>
                <textarea
                  value={editDeliverables}
                  onChange={(e) => setEditDeliverables(e.target.value)}
                  rows={5}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3.5 py-2.5 text-xs leading-relaxed text-slate-100 focus:border-teal-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300">
                  Catatan Risiko / Evaluasi (1 poin per baris)
                </label>
                <textarea
                  value={editWarnings}
                  onChange={(e) => setEditWarnings(e.target.value)}
                  rows={3}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3.5 py-2.5 text-xs leading-relaxed text-slate-100 focus:border-teal-400 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveManualEdit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-teal-400"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Simpan Perubahan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingOutput(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Batal
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              {/* Summary */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Ringkasan Hasil Kerja
                  </h4>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    Diperbarui {formatClock(selectedRecord.updatedAt)} · Putaran #{selectedRecord.runCount}
                    {selectedRecord.manuallyEdited ? ' · Diedit Administrator' : ''}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-100">
                  {selectedRecord.output.summary}
                </p>
              </div>

              {/* Deliverables */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Keluaran Prosedur
                </h4>
                <ul className="mt-2 space-y-2">
                  {selectedRecord.output.deliverables.map((item, idx) => (
                    <li
                      key={`del-${idx}`}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-200"
                    >
                      <span className="mt-1 font-mono text-[11px] font-bold text-teal-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Highlights & Warnings side by side */}
              <div className="grid gap-4 border-t border-slate-800/80 pt-4 sm:grid-cols-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Poin Kuat
                  </h4>
                  <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
                    {selectedRecord.output.highlights.map((item, idx) => (
                      <li key={`hi-${idx}`} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    Catatan Evaluasi / Risiko
                  </h4>
                  {selectedRecord.output.warnings.length > 0 ? (
                    <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-amber-100/90">
                      {selectedRecord.output.warnings.map((item, idx) => (
                        <li key={`warn-${idx}`} className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-slate-400">
                      Tidak ada temuan kritis pada tahap ini.
                    </p>
                  )}
                </div>
              </div>

              {/* Checklist & Next Action */}
              <div className="border-t border-slate-800/80 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Checklist Verifikasi Administrator
                </h4>
                <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {selectedRecord.output.checklist.map((item, idx) => (
                    <li
                      key={`chk-${idx}`}
                      className="flex items-start gap-2 text-xs text-slate-300"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-teal-300">
                  <strong className="font-semibold text-teal-200">Tindak lanjut: </strong>
                  {selectedRecord.output.nextAction}
                </p>
              </div>
            </div>
          )}

          {/* Administrator Revision & Stage Approval Controls */}
          <div className="mt-6 space-y-3 border-t border-slate-800 pt-5">
            <label
              htmlFor="admin-revision-note"
              className="block text-xs font-semibold text-slate-200"
            >
              Catatan Revisi Administrator untuk {selectedDef.name}
            </label>
            <textarea
              id="admin-revision-note"
              value={selectedRecord.revisionNote}
              onChange={(e) =>
                onUpdatePipeline(program, (prev) => ({
                  ...prev,
                  records: {
                    ...prev.records,
                    [selectedAdminId]: {
                      ...prev.records[selectedAdminId],
                      revisionNote: e.target.value,
                    },
                  },
                }))
              }
              rows={2}
              placeholder="Contoh: Tegaskan kewajiban penggunaan helm & sarung tangan pada adegan penyangga baja biru, serta persingkat kalimat penutup..."
              className="w-full resize-none rounded-lg border border-slate-700 bg-[#0B1117] px-3.5 py-2 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            {selectedRecord.output && selectedRecord.status !== 'approved' && (
              <p className="text-[11px] text-slate-400">
                Evaluasi hasil di atas. Isi catatan revisi jika diperlukan, lalu klik{' '}
                <strong className="text-slate-200">Minta Revisi AI</strong> atau{' '}
                <strong className="text-slate-200">Edit Langsung</strong> sebelum menyetujui.
                {nextAdminDef ? ` Begitu disetujui, ${nextAdminDef.name} akan berjalan otomatis.` : ''}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={
                    isRunningAll ||
                    Boolean(activeRunningId) ||
                    !isSelectedUnlocked ||
                    !selectedRecord.revisionNote.trim()
                  }
                  onClick={() =>
                    runSingleAdmin(selectedAdminId, {
                      revisionNote: selectedRecord.revisionNote,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 disabled:opacity-45 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Minta Revisi AI</span>
                </button>
                <button
                  type="button"
                  disabled={!selectedRecord.output}
                  onClick={() => handleSetStatus(selectedAdminId, 'revision_needed')}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap"
                >
                  Tandai Perlu Revisi
                </button>
              </div>

              <button
                type="button"
                disabled={
                  selectedRecord.status === 'running' ||
                  Boolean(activeRunningId) ||
                  !isSelectedUnlocked ||
                  !selectedRecord.output
                }
                title={
                  !isSelectedUnlocked && prevAdminDef
                    ? `Setujui ${prevAdminDef.name} (${prevAdminDef.code}) terlebih dahulu`
                    : !selectedRecord.output
                      ? 'Jalankan Admin AI ini terlebih dahulu sebelum menyetujui'
                      : undefined
                }
                onClick={() => {
                  if (
                    selectedRecord.status === 'approved' &&
                    selectedRecord.output &&
                    nextAdminDef &&
                    nextAdminNeedsRun
                  ) {
                    setSelectedAdminId(nextAdminDef.id);
                    void runSingleAdmin(nextAdminDef.id, { skipGateCheck: true });
                    return;
                  }
                  handleSetStatus(selectedAdminId, 'approved');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                  selectedRecord.status === 'approved' && selectedRecord.output && !nextAdminNeedsRun
                    ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {!isSelectedUnlocked && prevAdminDef
                    ? `Setujui ${prevAdminDef.code} Dahulu`
                    : !selectedRecord.output
                      ? 'Jalankan Admin Dahulu'
                      : selectedRecord.status === 'approved'
                        ? nextAdminDef && nextAdminNeedsRun
                          ? `Jalankan ${nextAdminDef.code} (${nextAdminDef.shortLabel})`
                          : 'Tahap Disetujui'
                        : nextAdminDef
                          ? `Setujui & Lanjut ke ${nextAdminDef.code}`
                          : 'Setujui Tahap Akhir (06)'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Final Sign-Off Gate + Real Procedure Log */}
        <aside className="space-y-4">
          <div
            className={`rounded-xl border p-5 ${
              pipeline.approvedForRender
                ? 'border-emerald-500/45 bg-[#0E151D]'
                : 'border-slate-800 bg-[#0E151D]'
            }`}
          >
            <div className="flex items-start gap-3">
              <ShieldCheck
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  pipeline.approvedForRender ? 'text-emerald-400' : 'text-slate-400'
                }`}
              />
              <div>
                <h3 className="text-sm font-bold text-white">
                  Persetujuan Akhir Render &amp; Unduh
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {pipeline.approvedForRender
                    ? `Disetujui oleh ${pipeline.reviewerName || 'Administrator QM-GP'} pukul ${formatClock(pipeline.approvedAt)}. Render kustom & unduh terbuka.`
                    : 'Setelah evaluasi selesai, setujui seluruh tahap untuk membuka izin render kustom di menu Narasi & Ekspor.'}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="reviewer-name-input" className="text-[11px] font-semibold text-slate-400">
                Nama Administrator Penyetuju
              </label>
              <input
                id="reviewer-name-input"
                type="text"
                value={pipeline.reviewerName}
                onChange={(e) =>
                  onUpdatePipeline(program, (prev) => ({
                    ...prev,
                    reviewerName: e.target.value,
                  }))
                }
                placeholder="Nama Supervisor / Administrator"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3 py-2 text-xs text-slate-100 focus:border-teal-400 focus:outline-none"
              />
            </div>

            <div className="mt-4 space-y-2.5">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Selesai Diproses</span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {completedCount}/6
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-sky-400 transition-[width] duration-200"
                    style={{ width: `${(completedCount / 6) * 100}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Disetujui Administrator</span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {approvedCount}/6
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-[width] duration-200 ${
                      pipeline.approvedForRender ? 'bg-emerald-400' : 'bg-teal-400'
                    }`}
                    style={{ width: `${(approvedCount / 6) * 100}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B1117] px-3 py-2 text-[11px]">
                <span className="text-slate-400">Review Preview Video</span>
                <span
                  className={
                    pipeline.videoReviewed
                      ? 'font-semibold text-emerald-400'
                      : 'font-semibold text-amber-300'
                  }
                >
                  {pipeline.videoReviewed ? 'Sudah Direview' : 'Wajib Sebelum Render'}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {pipeline.approvedForRender && completedCount === 6 && approvedCount === 6 ? (
                <>
                  <button
                    type="button"
                    onClick={onOpenExport}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400"
                  >
                    <span>Lanjut ke Review Video &amp; Ekspor</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRevokeApproval}
                    className="w-full rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800"
                  >
                    Kunci Kembali untuk Revisi
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={
                    isRunningAll ||
                    Boolean(activeRunningId) ||
                    completedCount < 6 ||
                    approvedCount < 6
                  }
                  onClick={handleApproveAllAndUnlock}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {completedCount < 6
                      ? `Proses 6 Admin Dulu (${completedCount}/6)`
                      : approvedCount < 6
                        ? `Setujui Tiap Tahap (${approvedCount}/6)`
                        : 'Sahkan Pipeline & Lanjut Review Video'}
                  </span>
                </button>
              )}

              {completedCount > 0 && (
                <div className="grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      const stamp = new Date().toISOString().slice(0, 10);
                      const filename = `QM_GP_Studio_Laporan_${program}_${stamp}.txt`;
                      const lines: string[] = [
                        '==========================================================',
                        'LAPORAN PROSEDUR & PERSETUJUAN PRODUKSI — QM-GP STUDIO',
                        'PT Tsingjian Technology Research Indonesia (PT TTRI)',
                        '==========================================================',
                        `Program Video       : ${programTitle}`,
                        `Status Persetujuan  : ${pipeline.approvedForRender ? 'DISETUJUI UNTUK RENDER & UNDUH' : 'MENUNGGU PERSETUJUAN'}`,
                        `Penyetuju           : ${pipeline.reviewerName || 'Administrator QM-GP'}`,
                        `Waktu Persetujuan   : ${pipeline.approvedAt ? new Date(pipeline.approvedAt).toLocaleString('id-ID') : '-'}`,
                        `Tahap Disetujui     : ${approvedCount}/6`,
                        `Info Teknis         : ${scenes.length} adegan | ${readyAudioCount}/${scenes.length} audio | ${formatDuration(totalDurationSec)} | Suara: ${voiceName}`,
                        '',
                        'BRIEF & ARAHAN PRODUKSI DIVISI:',
                        pipeline.brief.trim() || DEFAULT_BRIEFS[program],
                        ...(pipeline.customPrompt?.trim()
                          ? ['', 'PROMPT TAMBAHAN ADMINISTRATOR:', pipeline.customPrompt.trim()]
                          : []),
                        ...(attachments.length > 0
                          ? ['', 'LAMPIRAN REFERENSI:', ...attachments.map((a) => `- ${a.name} (${formatFileSize(a.sizeBytes)})`)]
                          : []),
                        '',
                        '----------------------------------------------------------',
                        'HASIL KERJA 6 ADMIN AI',
                        '----------------------------------------------------------',
                      ];
                      for (const admin of AI_ADMINS) {
                        const rec = pipeline.records[admin.id];
                        lines.push('');
                        lines.push(`[${admin.code}] ${admin.name} — ${admin.roleTitle}`);
                        lines.push(`Status: ${STATUS_META[rec.status].label} | Putaran: #${rec.runCount}`);
                        if (rec.revisionNote.trim()) {
                          lines.push(`Catatan Revisi Admin: ${rec.revisionNote.trim()}`);
                        }
                        if (rec.output) {
                          lines.push(`Ringkasan: ${rec.output.summary}`);
                          if (rec.output.deliverables.length > 0) {
                            lines.push('Keluaran:');
                            rec.output.deliverables.forEach((d, i) => lines.push(`  ${i + 1}. ${d}`));
                          }
                          if (rec.output.warnings.length > 0) {
                            lines.push('Catatan Risiko / Evaluasi:');
                            rec.output.warnings.forEach((w) => lines.push(`  - ${w}`));
                          }
                          if (rec.output.checklist.length > 0) {
                            lines.push('Checklist Verifikasi:');
                            rec.output.checklist.forEach((c) => lines.push(`  [ ] ${c}`));
                          }
                          lines.push(`Tindak Lanjut: ${rec.output.nextAction}`);
                        } else {
                          lines.push('(Belum dijalankan)');
                        }
                      }
                      const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = filename;
                      a.style.display = 'none';
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
                      setReportNotice(`Laporan "${filename}" berhasil diunduh.`);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-[11px] font-semibold text-slate-100 hover:bg-slate-700 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5 text-teal-400" />
                    <span>Unduh Laporan</span>
                  </button>
                  {onSaveBlobToDrive && (
                    <button
                      type="button"
                      disabled={isSavingReportDrive}
                      onClick={async () => {
                        if (!isDriveConnected) {
                          onOpenDrive?.();
                          return;
                        }
                        setIsSavingReportDrive(true);
                        setReportNotice(null);
                        setPipelineError(null);
                        try {
                          const stamp = new Date().toISOString().slice(0, 10);
                          const filename = `QM_GP_Studio_Laporan_${program}_${stamp}.txt`;
                          const lines: string[] = [
                            'LAPORAN PROSEDUR & PERSETUJUAN PRODUKSI — QM-GP STUDIO',
                            'PT Tsingjian Technology Research Indonesia (PT TTRI)',
                            `Program: ${programTitle}`,
                            `Status: ${pipeline.approvedForRender ? 'DISETUJUI' : 'MENUNGGU PERSETUJUAN'} (${approvedCount}/6)`,
                            `Penyetuju: ${pipeline.reviewerName || 'Administrator QM-GP'}`,
                            `Brief Divisi: ${pipeline.brief.trim() || DEFAULT_BRIEFS[program]}`,
                            ...(pipeline.customPrompt?.trim()
                              ? [`Prompt Tambahan: ${pipeline.customPrompt.trim()}`]
                              : []),
                            '',
                          ];
                          for (const admin of AI_ADMINS) {
                            const rec = pipeline.records[admin.id];
                            lines.push(`[${admin.code}] ${admin.name} (${STATUS_META[rec.status].label})`);
                            if (rec.output) {
                              lines.push(`Ringkasan: ${rec.output.summary}`);
                              rec.output.deliverables.forEach((d, i) => lines.push(`  ${i + 1}. ${d}`));
                              rec.output.warnings.forEach((w) => lines.push(`  ! ${w}`));
                            }
                            lines.push('');
                          }
                          const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
                          const msg = await onSaveBlobToDrive(filename, blob, 'text/plain');
                          setReportNotice(msg);
                        } catch (err) {
                          setPipelineError(
                            err instanceof Error
                              ? err.message
                              : 'Gagal menyimpan laporan ke Google Drive.'
                          );
                        } finally {
                          setIsSavingReportDrive(false);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-2 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20 disabled:opacity-50 whitespace-nowrap"
                    >
                      {isSavingReportDrive ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Cloud className="h-3.5 w-3.5" />
                      )}
                      <span>{isDriveConnected ? 'Simpan Drive' : 'Koneksi Drive'}</span>
                    </button>
                  )}
                </div>
              )}

              {reportNotice && (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
                  {reportNotice}
                </p>
              )}
            </div>
          </div>

          {/* Real Session Activity Log */}
          <div className="rounded-xl border border-slate-800 bg-[#0E151D] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Riwayat Prosedur &amp; Keputusan
            </h3>
            {pipeline.logs.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                Belum ada aktivitas pada proyek ini. Jalankan 6 Admin AI untuk memulai catatan prosedur.
              </p>
            ) : (
              <ul className="studio-scroll mt-3 max-h-72 space-y-3 overflow-y-auto pr-1">
                {pipeline.logs.slice(0, 12).map((entry) => {
                  const dotColor =
                    entry.tone === 'success'
                      ? 'bg-emerald-400'
                      : entry.tone === 'warning'
                        ? 'bg-amber-400'
                        : entry.tone === 'error'
                          ? 'bg-red-400'
                          : 'bg-teal-400';
                  return (
                    <li
                      key={entry.id}
                      className="flex items-start gap-2.5 border-b border-slate-800/70 pb-2.5 last:border-b-0 last:pb-0"
                    >
                      <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate font-semibold text-slate-200">
                            {entry.actor}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-500 tabular-nums">
                            {formatClock(entry.timestamp)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] font-medium text-teal-300">
                          {entry.action}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                          {entry.detail}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </section>

      {/* Safe Reset Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-amber-500/40 bg-[#0E151D] p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <h3 className="text-base font-bold text-white">Reset Alur Proyek?</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  Seluruh hasil evaluasi 6 Admin AI, lampiran referensi, catatan revisi, dan status persetujuan pada proyek <strong className="text-white">{programTitle}</strong> akan dikembalikan ke awal.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setAttachments([]);
                  setReportNotice(null);
                  setShowResetModal(false);
                  onResetPipeline(program);
                }}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Ya, Reset Proyek
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
