import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Captions,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Loader2,
  Maximize2,
  Mic,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { type User, onAuthStateChanged } from 'firebase/auth';
import { AdaptScriptModal } from './components/AdaptScriptModal';
import { AiPipelinePanel } from './components/AiPipelinePanel';
import { ExportPanel, type ExportedVideoMeta } from './components/ExportPanel';
import { GoogleDrivePanel } from './components/GoogleDrivePanel';
import { PresentationPanel } from './components/PresentationPanel';
import { SceneEditorPanel } from './components/SceneEditorPanel';
import { SceneSidebar } from './components/SceneSidebar';
import { AI_ADMINS, createInitialPipelineState } from './data/aiAdmins';
import { safeApiFetch } from './utils/safeApiFetch';
import {
  COMPANY_LOGO_URL,
  DEFAULT_SCENES,
  VOICE_OPTIONS,
  hashNarration,
} from './data/defaultScenes';
import { SHISA_KANKO_SCENES } from './data/shisaKankoScenes';
import type {
  ActiveTab,
  AudioStatus,
  IconKey,
  PoseKey,
  ProductionPipelineState,
  ProgramId,
  SceneAudioClip,
  SceneItem,
  Severity,
  StudioProject,
  VoiceId,
} from './types/studio';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type LoadedMedia,
  getActiveSubtitleCueIndex,
  preloadStudioMedia,
  renderVideoFrame,
  resolveTimedCues,
} from './utils/canvasRenderer';
import { auth, testFirestoreConnection } from './utils/firebase';
import {
  deleteStudioProjectFromFirestore,
  fetchUserStudioData,
  savePipelineToFirestore,
  saveStudioProjectToFirestore,
  saveUserPreferencesToFirestore,
} from './utils/firestoreSync';
import {
  clearDriveAccessToken,
  initGoogleAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from './utils/googleAuth';
import {
  DriveApiError,
  STUDIO_FOLDER_NAME,
  ensureStudioFolder,
  uploadBlobToDrive,
} from './utils/googleDriveClient';
import { GP3DSceneEngine } from './utils/scene3dEngine';
import { type ExportFormat, type ExportProgress, exportVideo } from './utils/videoExporter';

const STORAGE_KEY = 'pt_ttri_qmgp_studio_v4';
const SHISA_STORAGE_KEY = 'pt_ttri_qmgp_shisa_v1';
const PIPELINE_STORAGE_KEY = 'qmgp_studio_pipeline_v1';
const CUSTOM_PROJECTS_STORAGE_KEY = 'qmgp_studio_custom_projects_v1';

function loadInitialCustomProjects(): StudioProject[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is StudioProject =>
        Boolean(p && typeof p === 'object' && typeof p.id === 'string' && Array.isArray(p.scenes) && p.scenes.length > 0)
    );
  } catch {
    return [];
  }
}

function buildStarterScenes(projectId: string, title: string, division: string): SceneItem[] {
  return [
    {
      id: `${projectId}-s01`,
      indexLabel: '00',
      kind: 'intro',
      kicker: division,
      title,
      shortRule: `Pengenalan materi ${title} untuk ${division} PT TTRI.`,
      zhText: '安全与质量宣导',
      subtitle: `Selamat datang di video edukasi ${title} untuk ${division} PT TTRI.`,
      zhSubtitle: '欢迎观看 PT TTRI 安全与质量培训视频。',
      narration: `Selamat datang di video sosialisasi ${title} untuk ${division} PT TTRI. Mari kita simak setiap poin penting dengan saksama.`,
      severity: 'info',
      pose: 'intro',
      iconKey: 'sparkles',
      defaultDurationSec: 8,
    },
    {
      id: `${projectId}-s02`,
      indexLabel: '01',
      kind: 'rule',
      kicker: 'Poin 01 dari 01',
      title: `Poin Utama: ${title}`,
      shortRule: 'Lengkapi arahan atau gunakan tombol Buat Ulang Adegan AI.',
      zhText: '核心要点',
      subtitle: 'Pastikan seluruh prosedur kerja dijalankan sesuai standar K3 dan mutu perusahaan.',
      zhSubtitle: '请确保所有作业流程均符合公司安全与质量标准。',
      narration: `Pada poin pertama ${title}, pastikan seluruh prosedur kerja dijalankan secara disiplin sesuai standar keselamatan dan mutu PT TTRI.`,
      severity: 'tinggi',
      pose: 'present',
      iconKey: 'shield',
      defaultDurationSec: 10,
    },
    {
      id: `${projectId}-s03`,
      indexLabel: '02',
      kind: 'closing',
      kicker: 'Penutup',
      title: 'Komitmen Bersama PT TTRI',
      shortRule: 'Utamakan keselamatan, disiplin prosedur, dan mutu terbaik.',
      zhText: '共同承诺 · 安全第一',
      subtitle: 'Mari jaga keselamatan kerja dan kualitas terbaik di setiap aktivitas operasional.',
      zhSubtitle: '让我们在每项工作中共同守护安全与品质。',
      narration: `Terima kasih telah mengikuti materi ${title}. Utamakan keselamatan kerja, patuhi prosedur, dan wujudkan standar mutu terbaik bersama PT TTRI.`,
      severity: 'info',
      pose: 'closing',
      iconKey: 'check',
      defaultDurationSec: 8,
    },
  ];
}

function loadInitialPipelines(): Record<ProgramId, ProductionPipelineState> {
  const defaults: Record<ProgramId, ProductionPipelineState> = {
    'shisa-kanko': createInitialPipelineState('shisa-kanko'),
    larangan: createInitialPipelineState('larangan'),
  };
  try {
    const raw = localStorage.getItem(PIPELINE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<ProgramId, ProductionPipelineState>>;
    Object.keys(parsed).forEach((pid) => {
      const saved = parsed[pid];
      if (!saved || !saved.records) return;
      const base = defaults[pid] ?? createInitialPipelineState(pid, {
        customTitle: saved.customTitle,
        customDivision: saved.customDivision,
        targetDurationLabel: saved.targetDurationLabel,
      });
      const mergedRecords = { ...base.records };
      for (const admin of AI_ADMINS) {
        const rec = saved.records[admin.id];
        if (rec) {
          const hasOutput = Boolean(rec.output);
          const sanitizedStatus =
            rec.status === 'running'
              ? hasOutput
                ? 'review'
                : 'idle'
              : rec.status === 'approved' && !hasOutput
                ? 'idle'
                : rec.status;
          mergedRecords[admin.id] = {
            ...base.records[admin.id],
            ...rec,
            status: sanitizedStatus,
          };
        }
      }
      const allStagesValid = AI_ADMINS.every((admin) => {
        const r = mergedRecords[admin.id];
        return Boolean(r.output) && r.status === 'approved';
      });
      const isApprovedForRender = Boolean(saved.approvedForRender) && allStagesValid;
      const isVideoReviewed = isApprovedForRender ? Boolean(saved.videoReviewed) : false;
      defaults[pid] = {
        ...base,
        customTitle: typeof saved.customTitle === 'string' ? saved.customTitle : undefined,
        customDivision: typeof saved.customDivision === 'string' ? saved.customDivision : undefined,
        targetDurationLabel:
          typeof saved.targetDurationLabel === 'string' ? saved.targetDurationLabel : undefined,
        brief: typeof saved.brief === 'string' && saved.brief.trim() ? saved.brief : base.brief,
        customPrompt: typeof saved.customPrompt === 'string' ? saved.customPrompt : '',
        reviewerName:
          typeof saved.reviewerName === 'string' && saved.reviewerName.trim()
            ? saved.reviewerName
            : base.reviewerName,
        approvedForRender: isApprovedForRender,
        approvedAt: isApprovedForRender ? saved.approvedAt || null : null,
        videoReviewed: isVideoReviewed,
        videoReviewedAt: isVideoReviewed ? saved.videoReviewedAt || null : null,
        records: mergedRecords,
        logs: Array.isArray(saved.logs) ? saved.logs.slice(0, 30) : [],
      };
    });
  } catch {
    // Ignore storage errors
  }
  return defaults;
}

interface StoredState {
  scenes: SceneItem[];
  selectedVoice: VoiceId;
  showSubtitles: boolean;
}

function loadInitialState(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredState>;
      if (Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
        const merged = parsed.scenes.map((s) => {
          const def = DEFAULT_SCENES.find((d) => d.id === s.id);
          return def ? { ...s, defaultDurationSec: def.defaultDurationSec } : s;
        });
        return {
          scenes: merged,
          selectedVoice: (parsed.selectedVoice as VoiceId) || 'Puck',
          showSubtitles: typeof parsed.showSubtitles === 'boolean' ? parsed.showSubtitles : true,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return {
    scenes: DEFAULT_SCENES,
    selectedVoice: 'Puck',
    showSubtitles: true,
  };
}

function loadInitialShisaScenes(): SceneItem[] {
  try {
    const raw = localStorage.getItem(SHISA_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SceneItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((s) => {
          const def = SHISA_KANKO_SCENES.find((d) => d.id === s.id);
          return def
            ? {
                ...s,
                defaultDurationSec: def.defaultDurationSec,
                bgImageUrl: def.bgImageUrl,
                textSide: def.textSide,
                narrationCues: s.narration === def.narration ? def.narrationCues : undefined,
              }
            : s;
        });
      }
    }
  } catch {
    // Ignore storage errors
  }
  return SHISA_KANKO_SCENES;
}

function base64WavToObjectUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const initialShisa = useMemo(() => loadInitialShisaScenes(), []);
  const [pipelineStates, setPipelineStates] = useState<Record<ProgramId, ProductionPipelineState>>(
    () => loadInitialPipelines()
  );
  const [customProjects, setCustomProjects] = useState<StudioProject[]>(() => loadInitialCustomProjects());
  const [program, setProgram] = useState<ProgramId>('shisa-kanko');
  const [laranganScenes, setLaranganScenes] = useState<SceneItem[]>(initial.scenes);
  const [shisaScenes, setShisaScenes] = useState<SceneItem[]>(initialShisa);
  const isBuiltInProgram = program === 'shisa-kanko' || program === 'larangan';
  const activeCustomProject = useMemo(
    () => customProjects.find((p) => p.id === program) ?? null,
    [customProjects, program]
  );
  const scenes =
    program === 'shisa-kanko'
      ? shisaScenes
      : program === 'larangan'
        ? laranganScenes
        : (activeCustomProject?.scenes ?? laranganScenes);
  const setScenes = useCallback(
    (updater: SceneItem[] | ((prev: SceneItem[]) => SceneItem[])) => {
      if (program === 'shisa-kanko') {
        setShisaScenes(updater);
      } else if (program === 'larangan') {
        setLaranganScenes(updater);
      } else {
        setCustomProjects((prev) =>
          prev.map((proj) => {
            if (proj.id !== program) return proj;
            const nextScenes = typeof updater === 'function' ? updater(proj.scenes) : updater;
            return { ...proj, scenes: nextScenes, updatedAt: new Date().toISOString() };
          })
        );
      }
    },
    [program]
  );
  const [activeSceneId, setActiveSceneId] = useState<string>(initialShisa[0]?.id ?? 'sk-intro');
  const [activeTab, setActiveTab] = useState<ActiveTab>('pipeline');
  const [selectedVoice, setSelectedVoice] = useState<VoiceId>(initial.selectedVoice);
  const [showSubtitles, setShowSubtitles] = useState<boolean>(initial.showSubtitles);

  // Firebase Auth & Firestore cloud sync state (independent of in-memory Drive OAuth token)
  const [firestoreUser, setFirestoreUser] = useState<User | null>(null);
  const [firestoreAuthReady, setFirestoreAuthReady] = useState(false);
  const firestoreHydratedUidRef = useRef<string | null>(null);
  const lastSyncedProjectSnapRef = useRef<Record<string, string>>({});
  const lastSyncedPipelineSnapRef = useRef<Record<string, string>>({});
  const lastSyncedPrefsSnapRef = useRef<string>('');

  const [audioClips, setAudioClips] = useState<Record<string, SceneAudioClip>>({});
  const [audioStatus, setAudioStatus] = useState<Record<string, AudioStatus>>({});
  const [audioErrors, setAudioErrors] = useState<Record<string, string>>({});

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [use3DVisuals, setUse3DVisuals] = useState(false);
  const [has3DEngine, setHas3DEngine] = useState(false);
  const [sceneTimeSec, setSceneTimeSec] = useState(0);
  const [isAdaptModalOpen, setIsAdaptModalOpen] = useState(false);

  const [isBatchGenerating, setIsBatchGenerating] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0, currentLabel: '' });
  const [batchError, setBatchError] = useState<string | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('mp4');
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedVideo, setExportedVideo] = useState<ExportedVideoMeta | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  // Google Drive Auth & Upload State (in-memory token only)
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [isCheckingDriveAuth, setIsCheckingDriveAuth] = useState(true);
  const [driveNeedsAuth, setDriveNeedsAuth] = useState(true);
  const [isSigningInDrive, setIsSigningInDrive] = useState(false);
  const [driveAuthNotice, setDriveAuthNotice] = useState<string | null>(null);
  const [isSavingToDrive, setIsSavingToDrive] = useState(false);
  const [driveSaveMessage, setDriveSaveMessage] = useState<string | null>(null);
  const [driveSaveError, setDriveSaveError] = useState<string | null>(null);

  const [media, setMedia] = useState<LoadedMedia>({ poses: {}, logo: null, sceneBgs: {} });
  const [mediaLoaded, setMediaLoaded] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const auditionAudioRef = useRef<HTMLAudioElement | null>(null);
  const engine3dRef = useRef<GP3DSceneEngine | null>(null);
  const [isAuditioning, setIsAuditioning] = useState(false);

  // Refs for smooth animation loop
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const activeSceneIdx = Math.max(
    0,
    scenes.findIndex((s) => s.id === activeSceneId)
  );
  const activeScene = scenes[activeSceneIdx] ?? scenes[0];
  const activeClip = audioClips[activeScene.id];
  const activeDurationSec = activeClip
    ? Math.max(1.5, activeClip.durationSec)
    : activeScene.defaultDurationSec;

  const sceneTimeRef = useRef(sceneTimeSec);
  sceneTimeRef.current = sceneTimeSec;
  const lastFrameWallRef = useRef<number>(0);

  // Total timeline calculations (exact audio duration per scene)
  const sceneDurations = useMemo(
    () =>
      scenes.map((s) => {
        const clip = audioClips[s.id];
        return clip ? Math.max(1.5, clip.durationSec) : s.defaultDurationSec;
      }),
    [scenes, audioClips]
  );

  const totalDurationSec = useMemo(
    () => sceneDurations.reduce((acc, d) => acc + d, 0),
    [sceneDurations]
  );

  const elapsedBeforeActiveSec = useMemo(
    () => sceneDurations.slice(0, activeSceneIdx).reduce((acc, d) => acc + d, 0),
    [sceneDurations, activeSceneIdx]
  );

  const currentGlobalSec = elapsedBeforeActiveSec + sceneTimeSec;

  // Persist edited scripts, custom projects, pipeline approvals & preferences
  useEffect(() => {
    try {
      const payload: StoredState = { scenes: laranganScenes, selectedVoice, showSubtitles };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      localStorage.setItem(SHISA_STORAGE_KEY, JSON.stringify(shisaScenes));
      localStorage.setItem(CUSTOM_PROJECTS_STORAGE_KEY, JSON.stringify(customProjects));
      localStorage.setItem(PIPELINE_STORAGE_KEY, JSON.stringify(pipelineStates));
    } catch {
      // Ignore quota errors
    }
  }, [laranganScenes, shisaScenes, customProjects, selectedVoice, showSubtitles, pipelineStates]);

  // Verify Firestore connectivity on boot and track Firebase Auth readiness
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirestoreUser(fbUser);
      setFirestoreAuthReady(true);
      if (!fbUser) {
        firestoreHydratedUidRef.current = null;
        lastSyncedProjectSnapRef.current = {};
        lastSyncedPipelineSnapRef.current = {};
        lastSyncedPrefsSnapRef.current = '';
      }
    });
    return unsub;
  }, []);

  // Hydrate studio projects, 6-Admin AI pipelines, and preferences once per verified user
  useEffect(() => {
    const uid = firestoreUser?.uid;
    if (!firestoreAuthReady || !uid || !firestoreUser?.emailVerified) return;
    if (firestoreHydratedUidRef.current === uid) return;

    let cancelled = false;
    (async () => {
      try {
        const remote = await fetchUserStudioData(uid);
        if (cancelled) return;

        if (remote.projects.length > 0) {
          setCustomProjects((prev) => {
            const byId = new Map<string, StudioProject>();
            for (const p of prev) byId.set(p.id, p);
            for (const rp of remote.projects) {
              const lp = byId.get(rp.id);
              if (!lp || rp.updatedAt >= lp.updatedAt) {
                byId.set(rp.id, rp);
              }
            }
            return Array.from(byId.values());
          });
          for (const rp of remote.projects) {
            lastSyncedProjectSnapRef.current[rp.id] = JSON.stringify(rp);
          }
        }

        if (Object.keys(remote.pipelines).length > 0) {
          setPipelineStates((prev) => ({
            ...prev,
            ...remote.pipelines,
          }));
          for (const [pid, pipe] of Object.entries(remote.pipelines)) {
            lastSyncedPipelineSnapRef.current[pid] = JSON.stringify(pipe);
          }
        }

        if (remote.selectedVoice) {
          setSelectedVoice(remote.selectedVoice);
        }
        if (typeof remote.showSubtitles === 'boolean') {
          setShowSubtitles(remote.showSubtitles);
        }
        lastSyncedPrefsSnapRef.current = JSON.stringify({
          selectedVoice: remote.selectedVoice ?? selectedVoice,
          showSubtitles:
            typeof remote.showSubtitles === 'boolean' ? remote.showSubtitles : showSubtitles,
        });

        firestoreHydratedUidRef.current = uid;
      } catch {
        // Structured error already logged via handleFirestoreError
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [firestoreAuthReady, firestoreUser?.uid, firestoreUser?.emailVerified]);

  // Debounced delta sync of changed projects, pipelines, and preferences to Firestore
  useEffect(() => {
    const uid = firestoreUser?.uid;
    if (!firestoreAuthReady || !uid || !firestoreUser?.emailVerified) return;
    if (firestoreHydratedUidRef.current !== uid) return;

    const timer = window.setTimeout(() => {
      for (const proj of customProjects) {
        const snap = JSON.stringify(proj);
        if (lastSyncedProjectSnapRef.current[proj.id] !== snap) {
          lastSyncedProjectSnapRef.current[proj.id] = snap;
          void saveStudioProjectToFirestore(uid, proj).catch(() => {
            delete lastSyncedProjectSnapRef.current[proj.id];
          });
        }
      }

      for (const [programId, pipe] of Object.entries(pipelineStates)) {
        const snap = JSON.stringify(pipe);
        if (lastSyncedPipelineSnapRef.current[programId] !== snap) {
          lastSyncedPipelineSnapRef.current[programId] = snap;
          void savePipelineToFirestore(uid, pipe).catch(() => {
            delete lastSyncedPipelineSnapRef.current[programId];
          });
        }
      }

      const prefsSnap = JSON.stringify({ selectedVoice, showSubtitles });
      if (lastSyncedPrefsSnapRef.current !== prefsSnap) {
        lastSyncedPrefsSnapRef.current = prefsSnap;
        void saveUserPreferencesToFirestore(uid, { selectedVoice, showSubtitles }).catch(() => {
          lastSyncedPrefsSnapRef.current = '';
        });
      }
    }, 1500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    firestoreAuthReady,
    firestoreUser?.uid,
    firestoreUser?.emailVerified,
    customProjects,
    pipelineStates,
    selectedVoice,
    showSubtitles,
  ]);

  const handleUpdatePipeline = useCallback(
    (
      programId: ProgramId,
      updater: (prev: ProductionPipelineState) => ProductionPipelineState
    ) => {
      setPipelineStates((prev) => {
        const current = prev[programId] ?? createInitialPipelineState(programId);
        return {
          ...prev,
          [programId]: updater(current),
        };
      });
    },
    []
  );

  const handleResetPipeline = useCallback(
    (programId: ProgramId) => {
      const custom = customProjects.find((p) => p.id === programId);
      setPipelineStates((prev) => ({
        ...prev,
        [programId]: createInitialPipelineState(
          programId,
          custom
            ? {
                customTitle: custom.title,
                customDivision: custom.division,
                targetDurationLabel: custom.targetDurationLabel,
                brief: custom.brief,
              }
            : undefined
        ),
      }));
    },
    [customProjects]
  );

  const parseDurationSecFromLabel = (label: string): number => {
    const match = label.match(/\d+/);
    return match ? Math.max(30, Math.min(300, Number(match[0]))) : 120;
  };

  const handleCreateProject = useCallback(
    async (input: {
      title: string;
      division: string;
      targetDurationLabel: string;
      brief: string;
      attachments: Array<{
        name: string;
        mimeType: string;
        base64Data?: string;
        textContent?: string;
      }>;
    }) => {
      const projectId = `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const targetDurationSec = parseDurationSecFromLabel(input.targetDurationLabel);
      const effectiveBrief =
        input.brief.trim() ||
        `Video sosialisasi "${input.title}" untuk ${input.division} PT TTRI dengan target durasi ${input.targetDurationLabel}, menggunakan gaya visual modern ber-APD lengkap, narasi tegas dan jelas, serta subtitle ganda Indonesia & Mandarin.`;

      let generatedScenes: SceneItem[] | null = null;
      let usedFallback = false;
      let notice = '';

      try {
        const data = await safeApiFetch<{ scenes?: SceneItem[] }>(
          '/api/projects/generate-scenes',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              projectId,
              title: input.title,
              division: input.division,
              targetDurationSec,
              brief: effectiveBrief,
              attachments: input.attachments.map((att) => ({
                name: att.name,
                mimeType: att.mimeType,
                base64Data: att.base64Data,
                textContent: att.textContent,
              })),
            }),
          },
          {
            maxRetries: 1,
            baseDelayMs: 900,
            fallbackError: 'Gagal menyusun adegan proyek baru dengan AI.',
          }
        );
        if (Array.isArray(data?.scenes) && data.scenes.length >= 2) {
          generatedScenes = data.scenes;
          notice = `Proyek baru "${input.title}" berhasil dibuat dengan ${data.scenes.length} adegan AI. Template lama tetap aman.`;
        }
      } catch (err) {
        usedFallback = true;
        const msg = err instanceof Error ? err.message : 'Layanan AI sedang terbatas.';
        notice = `Proyek baru "${input.title}" sudah dibuat dengan 3 adegan awal. Penyusunan otomatis AI tertunda: ${msg}`;
      }

      const finalScenes =
        generatedScenes ?? buildStarterScenes(projectId, input.title, input.division);
      const nowIso = new Date().toISOString();
      const newProject: StudioProject = {
        id: projectId,
        title: input.title,
        division: input.division,
        targetDurationLabel: input.targetDurationLabel,
        brief: effectiveBrief,
        createdAt: nowIso,
        updatedAt: nowIso,
        scenes: finalScenes,
      };

      const initialPipeline = createInitialPipelineState(projectId, {
        customTitle: input.title,
        customDivision: input.division,
        targetDurationLabel: input.targetDurationLabel,
        brief: effectiveBrief,
      });
      initialPipeline.logs = [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowIso,
          actor: initialPipeline.reviewerName,
          action: usedFallback ? 'Proyek baru dibuat (starter)' : 'Proyek video baru dibuat',
          detail: `"${input.title}" (${input.division} · ${finalScenes.length} adegan) siap diproses oleh 6 Admin AI.`,
          tone: usedFallback ? 'warning' : 'success',
        },
      ];

      setCustomProjects((prev) => [newProject, ...prev]);
      setPipelineStates((prev) => ({ ...prev, [projectId]: initialPipeline }));
      setIsPlaying(false);
      setProgram(projectId);
      setUse3DVisuals(true);
      setActiveSceneId(finalScenes[0].id);
      setSceneTimeSec(0);
      sceneTimeRef.current = 0;

      return { project: newProject, usedFallback, notice };
    },
    []
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      setCustomProjects((prev) => prev.filter((p) => p.id !== projectId));
      setPipelineStates((prev) => {
        const next = { ...prev };
        delete next[projectId];
        return next;
      });
      if (program === projectId) {
        setIsPlaying(false);
        setProgram('shisa-kanko');
        setUse3DVisuals(false);
        setActiveSceneId(shisaScenes[0]?.id ?? 'sk-intro');
        setSceneTimeSec(0);
        sceneTimeRef.current = 0;
      }
      if (firestoreUser?.uid && firestoreUser.emailVerified) {
        delete lastSyncedProjectSnapRef.current[projectId];
        delete lastSyncedPipelineSnapRef.current[projectId];
        void deleteStudioProjectFromFirestore(firestoreUser.uid, projectId).catch(() => {});
      }
    },
    [program, shisaScenes, firestoreUser?.uid, firestoreUser?.emailVerified]
  );

  const handleRegenerateProjectScenes = useCallback(
    async (
      attachments: Array<{
        name: string;
        mimeType: string;
        base64Data?: string;
        textContent?: string;
      }>
    ) => {
      const target = customProjects.find((p) => p.id === program);
      if (!target) return;
      const pipe = pipelineStates[program];
      const data = await safeApiFetch<{ scenes?: SceneItem[] }>(
        '/api/projects/generate-scenes',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectId: target.id,
            title: target.title,
            division: target.division,
            targetDurationSec: parseDurationSecFromLabel(target.targetDurationLabel),
            brief: pipe?.brief?.trim() || target.brief,
            customPrompt: pipe?.customPrompt?.trim() || '',
            attachments: attachments.map((att) => ({
              name: att.name,
              mimeType: att.mimeType,
              base64Data: att.base64Data,
              textContent: att.textContent,
            })),
          }),
        },
        {
          maxRetries: 1,
          baseDelayMs: 900,
          fallbackError: 'Gagal menyusun ulang adegan dengan AI.',
        }
      );

      if (!Array.isArray(data?.scenes) || data.scenes.length < 2) {
        throw new Error('Model AI tidak mengembalikan daftar adegan yang valid.');
      }

      setCustomProjects((prev) =>
        prev.map((proj) =>
          proj.id === target.id
            ? { ...proj, scenes: data.scenes!, updatedAt: new Date().toISOString() }
            : proj
        )
      );
      setAudioClips((prev) => {
        const next = { ...prev };
        for (const s of target.scenes) {
          delete next[s.id];
        }
        return next;
      });
      setActiveSceneId(data.scenes[0].id);
      setSceneTimeSec(0);
      sceneTimeRef.current = 0;
      setPipelineStates((prev) => {
        const cur = prev[target.id];
        if (!cur) return prev;
        return {
          ...prev,
          [target.id]: {
            ...cur,
            approvedForRender: false,
            approvedAt: null,
            videoReviewed: false,
            videoReviewedAt: null,
          },
        };
      });
    },
    [customProjects, program, pipelineStates]
  );

  const handleAddScene = useCallback(() => {
    if (isBuiltInProgram) return;
    const ruleItems = scenes.filter((s) => s.kind === 'rule');
    const nextNum = ruleItems.length + 1;
    const indexLabel = String(nextNum).padStart(2, '0');
    const newId = `${program}-s${Date.now().toString(36)}`;
    const newScene: SceneItem = {
      id: newId,
      indexLabel,
      kind: 'rule',
      kicker: `Poin ${indexLabel}`,
      title: `Poin Baru ${indexLabel}`,
      shortRule: 'Tuliskan ringkasan pesan utama adegan ini.',
      zhText: '新增要点',
      subtitle: 'Tuliskan subtitle layar yang singkat dan jelas.',
      zhSubtitle: '请填写简明清晰的字幕内容。',
      narration: 'Tuliskan naskah narasi suara Bahasa Indonesia untuk adegan baru ini.',
      severity: 'tinggi',
      pose: 'present',
      iconKey: 'shield',
      defaultDurationSec: 10,
    };
    setScenes((prev) => {
      const closingIdx = prev.findIndex((s) => s.kind === 'closing');
      if (closingIdx === -1) return [...prev, newScene];
      const next = [...prev];
      next.splice(closingIdx, 0, newScene);
      return next;
    });
    setActiveSceneId(newId);
    setActiveTab('editor');
    setPipelineStates((prev) => {
      const cur = prev[program];
      if (!cur || (!cur.videoReviewed && !cur.videoReviewedAt)) return prev;
      return {
        ...prev,
        [program]: {
          ...cur,
          videoReviewed: false,
          videoReviewedAt: null,
        },
      };
    });
  }, [isBuiltInProgram, program, scenes, setScenes]);

  // Listen to Firebase Google Auth state (keeps access token strictly in memory)
  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser, accessToken) => {
        setDriveUser(signedInUser);
        setDriveToken(accessToken);
        setDriveNeedsAuth(false);
        setIsCheckingDriveAuth(false);
      },
      () => {
        setDriveUser(null);
        setDriveToken(null);
        setDriveNeedsAuth(true);
        setIsCheckingDriveAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleDriveSignIn = useCallback(async () => {
    setIsSigningInDrive(true);
    setDriveAuthNotice(null);
    try {
      const result = await signInWithGoogleDrive();
      setDriveUser(result.user);
      setDriveToken(result.accessToken);
      setDriveNeedsAuth(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghubungkan akun Google Drive.';
      setDriveAuthNotice(
        msg.includes('popup') || msg.includes('cancelled')
          ? 'Jendela masuk Google ditutup atau diblokir. Izinkan pop-up lalu coba kembali.'
          : msg
      );
    } finally {
      setIsSigningInDrive(false);
    }
  }, []);

  const handleDriveSignOut = useCallback(async () => {
    try {
      await signOutGoogleDrive();
    } finally {
      setDriveUser(null);
      setDriveToken(null);
      setDriveNeedsAuth(true);
    }
  }, []);

  const handleDriveAuthExpired = useCallback((message: string) => {
    clearDriveAccessToken();
    setDriveToken(null);
    setDriveNeedsAuth(true);
    setDriveAuthNotice(message);
  }, []);

  const buildProjectBackupBlob = useCallback(() => {
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `QM_GP_Studio_Backup_${stamp}.json`;
    const payload = {
      platform: 'QM-GP Studio — PT TTRI',
      exportedAt: new Date().toISOString(),
      selectedVoice,
      showSubtitles,
      programs: {
        'shisa-kanko': shisaScenes,
        larangan: laranganScenes,
      },
      customProjects,
      pipelineStates,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    return { filename, blob };
  }, [selectedVoice, showSubtitles, shisaScenes, laranganScenes, customProjects, pipelineStates]);

  // Preload mascot imagery, logo, and all 11 detailed Shisa Kanko scene visuals
  useEffect(() => {
    let mounted = true;
    const bgUrls = SHISA_KANKO_SCENES.map((s) => s.bgImageUrl).filter(
      (u): u is string => Boolean(u)
    );
    preloadStudioMedia(bgUrls).then((loaded) => {
      if (mounted) {
        setMedia(loaded);
        setMediaLoaded(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Preload bundled AI narration WAV clips matching current scripts (both programs)
  const preloadedAudioRef = useRef<
    Record<string, { url: string; mimeType: string; durationSec: number; voiceId: VoiceId; narrationHash: string }> | null
  >(null);

  useEffect(() => {
    let mounted = true;
    fetch('/audio/manifest.json')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          manifest: Record<
            string,
            { url: string; mimeType: string; durationSec: number; voiceId: VoiceId; narrationHash: string }
          > | null
        ) => {
          if (!mounted || !manifest) return;
          preloadedAudioRef.current = manifest;
          const nextClips: Record<string, SceneAudioClip> = {};
          const nextStatus: Record<string, AudioStatus> = {};
          for (const scene of [...initial.scenes, ...initialShisa]) {
            const entry = manifest[scene.id];
            if (!entry) continue;
            if (hashNarration(scene.narration, entry.voiceId) === entry.narrationHash) {
              nextClips[scene.id] = {
                mimeType: entry.mimeType || 'audio/wav',
                durationSec: entry.durationSec,
                voiceId: entry.voiceId,
                narrationHash: entry.narrationHash,
                objectUrl: entry.url,
                isPreloaded: true,
              };
              nextStatus[scene.id] = 'ready';
            }
          }
          if (Object.keys(nextClips).length > 0) {
            setAudioClips((prev) => ({ ...nextClips, ...prev }));
            setAudioStatus((prev) => ({ ...nextStatus, ...prev }));
          }
        }
      )
      .catch(() => {
        // Ignore if manifest is absent
      });
    return () => {
      mounted = false;
    };
  }, [initial.scenes, initialShisa]);

  // Initialize shared Three.js moving 3D hazard scene engine once
  useEffect(() => {
    try {
      const engine = new GP3DSceneEngine();
      engine3dRef.current = engine;
      setHas3DEngine(true);
      return () => {
        engine.dispose();
        engine3dRef.current = null;
      };
    } catch {
      setHas3DEngine(false);
      return undefined;
    }
  }, []);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (exportedVideo?.url) URL.revokeObjectURL(exportedVideo.url);
    };
  }, [exportedVideo?.url]);

  // Stop audition audio when leaving editor or switching scene
  useEffect(() => {
    if (auditionAudioRef.current) {
      auditionAudioRef.current.pause();
      auditionAudioRef.current.currentTime = 0;
    }
    setIsAuditioning(false);
  }, [activeSceneId, activeTab]);

  // Paint single frame (with live moving 3D diorama for rules 01–10 when enabled)
  const drawCurrentFrame = useCallback(
    (timeSec: number, playing: boolean, ambient3dTimeSec = timeSec) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const audioLevel = playing && activeClip && !isMuted
        ? 0.58 + Math.sin(timeSec * 8.4) * 0.28
        : 0;
      const engine = engine3dRef.current;
      const bg3d =
        use3DVisuals && engine && engine.hasScene(activeScene.id)
          ? engine.render(activeScene.id, ambient3dTimeSec, audioLevel, activeDurationSec)
          : null;

      renderVideoFrame({
        ctx,
        scene: activeScene,
        sceneIndex: activeSceneIdx,
        totalScenes: scenes.length,
        sceneTimeSec: timeSec,
        sceneDurationSec: activeDurationSec,
        media,
        isPlaying: playing,
        hasAudio: Boolean(activeClip),
        showSubtitles,
        audioLevel,
        backgroundCanvas: bg3d,
        program,
      });
    },
    [
      activeScene,
      activeSceneIdx,
      scenes.length,
      activeDurationSec,
      media,
      activeClip,
      showSubtitles,
      isMuted,
      use3DVisuals,
      program,
    ]
  );

  useEffect(() => {
    drawCurrentFrame(sceneTimeSec, isPlaying);
  }, [drawCurrentFrame, sceneTimeSec, isPlaying, mediaLoaded, has3DEngine]);

  // Keep 3D hazard diorama continuously animated even while video playback is paused
  useEffect(() => {
    if (isPlaying || activeTab !== 'preview' || !use3DVisuals || !has3DEngine) return;
    if (!engine3dRef.current?.hasScene(activeScene.id)) return;

    let rafId = 0;
    const startMs = performance.now();
    const tickAmbient = (now: number) => {
      const elapsed = (now - startMs) / 1000;
      drawCurrentFrame(Math.max(sceneTimeRef.current, 0.8), false, elapsed);
      rafId = requestAnimationFrame(tickAmbient);
    };
    rafId = requestAnimationFrame(tickAmbient);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activeTab, use3DVisuals, has3DEngine, activeScene.id, drawCurrentFrame]);

  // Sync HTMLAudioElement for live preview narration
  useEffect(() => {
    const audioEl = previewAudioRef.current;
    if (!audioEl) return;

    audioEl.muted = isMuted;

    if (!isPlaying || activeTab !== 'preview' || !activeClip) {
      audioEl.pause();
      return;
    }

    if (audioEl.dataset.clipUrl !== activeClip.objectUrl) {
      audioEl.src = activeClip.objectUrl;
      audioEl.dataset.clipUrl = activeClip.objectUrl;
      audioEl.currentTime = Math.max(0, Math.min(sceneTimeRef.current, activeClip.durationSec));
    }

    audioEl.play().catch(() => {
      // Autoplay blocked or interrupted — animation still runs smoothly
    });
  }, [isPlaying, activeTab, activeClip, isMuted]);

  // Stop audio when changing scenes or resetting time
  const jumpToScene = useCallback(
    (sceneId: string, autoPlay = false) => {
      const audioEl = previewAudioRef.current;
      if (audioEl) {
        audioEl.pause();
        audioEl.currentTime = 0;
        audioEl.dataset.clipUrl = '';
      }
      setActiveSceneId(sceneId);
      setSceneTimeSec(0);
      sceneTimeRef.current = 0;
      if (autoPlay) setIsPlaying(true);
    },
    []
  );

  // Main 60fps preview animation loop
  useEffect(() => {
    if (!isPlaying || activeTab !== 'preview') return;

    let rafId = 0;
    lastFrameWallRef.current = performance.now();

    const step = (now: number) => {
      if (!isPlayingRef.current) return;
      const dt = Math.min(0.1, (now - lastFrameWallRef.current) / 1000);
      lastFrameWallRef.current = now;

      const audioEl = previewAudioRef.current;
      const audioActive = Boolean(
        audioEl && activeClip && !audioEl.paused && !audioEl.ended && audioEl.readyState >= 2
      );
      let nextTime = sceneTimeRef.current + dt;
      if (audioActive && audioEl) {
        // Lock visual timeline strictly to the real audio playback clock
        nextTime = audioEl.currentTime;
      }

      const audioFinished = Boolean(audioEl && activeClip && audioEl.ended);
      if (audioFinished || (!audioActive && nextTime >= activeDurationSec) || nextTime >= activeDurationSec + 0.08) {
        if (activeSceneIdx < scenes.length - 1) {
          const nextScene = scenes[activeSceneIdx + 1];
          if (audioEl) {
            audioEl.pause();
            audioEl.currentTime = 0;
            audioEl.dataset.clipUrl = '';
          }
          setActiveSceneId(nextScene.id);
          setSceneTimeSec(0);
          sceneTimeRef.current = 0;
        } else {
          setIsPlaying(false);
          setSceneTimeSec(activeDurationSec);
          sceneTimeRef.current = activeDurationSec;
        }
        return;
      }

      sceneTimeRef.current = nextTime;
      setSceneTimeSec(nextTime);
      drawCurrentFrame(nextTime, true);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activeTab, activeSceneIdx, scenes, activeDurationSec, activeClip, drawCurrentFrame]);

  // Keyboard shortcuts (Space play/pause, Left/Right scene navigation)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isAdaptModalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (activeTab !== 'preview') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((prev) => {
          if (!prev && sceneTimeRef.current >= activeDurationSec - 0.1 && activeSceneIdx === scenes.length - 1) {
            jumpToScene(scenes[0].id, true);
            return true;
          }
          return !prev;
        });
      } else if (e.code === 'ArrowRight' && activeSceneIdx < scenes.length - 1) {
        jumpToScene(scenes[activeSceneIdx + 1].id, isPlaying);
      } else if (e.code === 'ArrowLeft' && activeSceneIdx > 0) {
        jumpToScene(scenes[activeSceneIdx - 1].id, isPlaying);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isAdaptModalOpen, activeTab, activeDurationSec, activeSceneIdx, scenes, isPlaying, jumpToScene]);

  const handleTogglePlay = () => {
    if (!isPlaying && activeTab === 'preview') {
      if (activeSceneIdx === scenes.length - 1 && sceneTimeSec >= activeDurationSec - 0.15) {
        jumpToScene(scenes[0].id, true);
        return;
      }
    }
    setIsPlaying((p) => !p);
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * totalDurationSec;
    let acc = 0;
    for (let i = 0; i < scenes.length; i++) {
      const dur = sceneDurations[i];
      if (targetSec <= acc + dur || i === scenes.length - 1) {
        const local = Math.max(0, Math.min(dur, targetSec - acc));
        const audioEl = previewAudioRef.current;
        if (audioEl) {
          audioEl.pause();
          audioEl.dataset.clipUrl = '';
        }
        setActiveSceneId(scenes[i].id);
        setSceneTimeSec(local);
        sceneTimeRef.current = local;
        break;
      }
      acc += dur;
    }
  };

  const handleFullscreen = () => {
    const wrapper = stageWrapperRef.current;
    if (!wrapper) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      wrapper.requestFullscreen?.().catch(() => {});
    }
  };

  const invalidateVideoReview = useCallback((programId: ProgramId) => {
    setPipelineStates((prev) => {
      const cur = prev[programId];
      if (!cur || (!cur.videoReviewed && !cur.videoReviewedAt)) return prev;
      return {
        ...prev,
        [programId]: {
          ...cur,
          videoReviewed: false,
          videoReviewedAt: null,
        },
      };
    });
  }, []);

  const handleVoiceChange = useCallback(
    (voice: VoiceId) => {
      setSelectedVoice(voice);
      invalidateVideoReview(program);
    },
    [program, invalidateVideoReview]
  );

  const handleToggleSubtitles = useCallback(
    (val: boolean | ((prev: boolean) => boolean)) => {
      setShowSubtitles(val);
      invalidateVideoReview(program);
    },
    [program, invalidateVideoReview]
  );

  const handleToggleVideoReviewed = useCallback(
    (reviewed: boolean) => {
      setPipelineStates((prev) => {
        const cur = prev[program] ?? createInitialPipelineState(program);
        const nowLabel = new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        const actor = cur.reviewerName.trim() || 'Administrator QM-GP';
        return {
          ...prev,
          [program]: {
            ...cur,
            videoReviewed: reviewed,
            videoReviewedAt: reviewed ? nowLabel : null,
            logs: [
              {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                timestamp: nowLabel,
                actor,
                action: reviewed ? 'Review video selesai' : 'Review video dibatalkan',
                detail: reviewed
                  ? 'Administrator mengonfirmasi telah meninjau preview video sebelum render & ekspor.'
                  : 'Status review preview video direset dan wajib ditinjau ulang sebelum render.',
                tone: reviewed ? ('success' as const) : ('warning' as const),
              },
              ...cur.logs,
            ].slice(0, 30),
          },
        };
      });
    },
    [program]
  );

  const handleUpdateScene = (sceneId: string, patch: Partial<SceneItem>) => {
    setScenes((prev) =>
      prev.map((s) => (s.id === sceneId ? { ...s, ...patch } : s))
    );
    invalidateVideoReview(program);
  };

  const generateAudioForScene = useCallback(
    async (scene: SceneItem, voiceId: VoiceId, signal?: AbortSignal): Promise<SceneAudioClip> => {
      const voicePreset = VOICE_OPTIONS.find((v) => v.id === voiceId) ?? VOICE_OPTIONS[0];
      setAudioStatus((prev) => ({ ...prev, [scene.id]: 'generating' }));
      setAudioErrors((prev) => {
        const next = { ...prev };
        delete next[scene.id];
        return next;
      });

      try {
        const data = await safeApiFetch<{
          audioBase64?: string;
          mimeType?: string;
          durationSec?: number;
        }>(
          '/api/tts',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: scene.narration,
              voice: voiceId,
              style: voicePreset.stylePrompt,
            }),
            signal,
          },
          {
            maxRetries: 2,
            baseDelayMs: 800,
            fallbackError: 'Gagal membuat audio narasi.',
          }
        );

        if (!data?.audioBase64) {
          throw new Error('Server tidak mengembalikan data audio narasi.');
        }

        const objectUrl = base64WavToObjectUrl(data.audioBase64, data.mimeType || 'audio/wav');
        const clip: SceneAudioClip = {
          audioBase64: data.audioBase64,
          mimeType: data.mimeType || 'audio/wav',
          durationSec: Number(data.durationSec) || scene.defaultDurationSec,
          voiceId,
          narrationHash: hashNarration(scene.narration, voiceId),
          objectUrl,
        };

        setAudioClips((prev) => {
          const old = prev[scene.id];
          if (old?.objectUrl?.startsWith('blob:')) URL.revokeObjectURL(old.objectUrl);
          return { ...prev, [scene.id]: clip };
        });
        setAudioStatus((prev) => ({ ...prev, [scene.id]: 'ready' }));
        return clip;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal membuat narasi AI.';
        if (!signal?.aborted) {
          setAudioStatus((prev) => ({ ...prev, [scene.id]: 'error' }));
          setAudioErrors((prev) => ({ ...prev, [scene.id]: message }));
        }
        throw err;
      }
    },
    []
  );

  const handleGenerateSingleAudio = async (sceneId: string) => {
    const target = scenes.find((s) => s.id === sceneId);
    if (!target) return;
    try {
      await generateAudioForScene(target, selectedVoice);
    } catch {
      // Error already surfaced per scene
    }
  };

  const handleGenerateAllAudio = async () => {
    setBatchError(null);
    const controller = new AbortController();
    batchAbortRef.current = controller;
    setIsBatchGenerating(true);

    const targets = scenes.filter((s) => {
      const existing = audioClips[s.id];
      return !existing || existing.narrationHash !== hashNarration(s.narration, selectedVoice);
    });
    const queue = targets.length > 0 ? targets : scenes;

    setBatchProgress({ done: 0, total: queue.length, currentLabel: 'Menyiapkan narasi...' });

    try {
      for (let i = 0; i < queue.length; i++) {
        if (controller.signal.aborted) break;
        const scene = queue[i];
        setBatchProgress({
          done: i,
          total: queue.length,
          currentLabel: `Membuat suara: ${
            scene.kind === 'rule'
              ? `${
                  program === 'shisa-kanko'
                    ? 'Shisa Kanko'
                    : program === 'larangan'
                      ? 'Larangan'
                      : 'Adegan'
                } ${scene.indexLabel}`
              : scene.title
          }`,
        });
        await generateAudioForScene(scene, selectedVoice, controller.signal);
        setBatchProgress({
          done: i + 1,
          total: queue.length,
          currentLabel: i + 1 === queue.length ? 'Semua narasi siap!' : 'Melanjutkan...',
        });
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setBatchError(
          err instanceof Error
            ? err.message
            : 'Pembuatan narasi terhenti karena gangguan layanan.'
        );
      }
    } finally {
      setIsBatchGenerating(false);
      batchAbortRef.current = null;
    }
  };

  const handleCancelBatchAudio = () => {
    batchAbortRef.current?.abort();
    setIsBatchGenerating(false);
  };

  const handleStartExport = async (scope: 'full' | 'single' = 'full') => {
    const pipe = pipelineStates[program] ?? createInitialPipelineState(program);
    const completedCount = AI_ADMINS.filter((a) => Boolean(pipe.records[a.id].output)).length;
    const approvedCount = AI_ADMINS.filter(
      (a) => Boolean(pipe.records[a.id].output) && pipe.records[a.id].status === 'approved'
    ).length;
    if (completedCount < 6 || approvedCount < 6 || !pipe.approvedForRender) {
      setExportError(
        `Render & ekspor terkunci: seluruh 6 Admin AI wajib selesai diproses (${completedCount}/6) dan disetujui satu per satu oleh Administrator (${approvedCount}/6) di tab Pipeline AI.`
      );
      setActiveTab('export');
      return;
    }
    if (!pipe.videoReviewed) {
      setExportError(
        'Render & ekspor terkunci: silakan tinjau preview video di atas lalu centang konfirmasi review Administrator terlebih dahulu.'
      );
      setActiveTab('export');
      return;
    }
    setExportError(null);
    setIsPlaying(false);
    if (exportedVideo?.url) {
      URL.revokeObjectURL(exportedVideo.url);
      setExportedVideo(null);
    }

    const targetScenes = scope === 'single' ? [activeScene] : scenes;
    const customSlug = activeCustomProject
      ? activeCustomProject.title.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)
      : '';
    const basePrefix =
      program === 'shisa-kanko'
        ? 'PT_TTRI_Shisa_Kanko_QM_GP'
        : program === 'larangan'
          ? 'PT_TTRI_10_Larangan_QM_GP'
          : `PT_TTRI_${customSlug || 'Proyek_Baru'}_QM_GP`;
    const baseFilename =
      scope === 'single'
        ? `PT_TTRI_QM_GP_${activeScene.id}`
        : basePrefix;

    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsExporting(true);
    setActiveTab('export');
    setExportProgress({
      percent: 0,
      currentSceneIndex: 0,
      totalScenes: targetScenes.length,
      label: 'Menyiapkan audio & frame video...',
    });

    try {
      const result = await exportVideo({
        scenes: targetScenes,
        audioClips,
        media,
        showSubtitles,
        outputFormat: exportFormat,
        baseFilename,
        engine3d: engine3dRef.current,
        use3DVisuals,
        program,
        onProgress: setExportProgress,
        signal: controller.signal,
      });
      const url = URL.createObjectURL(result.blob);
      setExportedVideo({
        url,
        filename: result.filename,
        extension: result.extension,
        sizeBytes: result.sizeBytes,
        warning: result.warning,
        blob: result.blob,
      });
      setDriveSaveMessage(null);
      setDriveSaveError(null);

      // Automatically trigger browser file download
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      if (!controller.signal.aborted) {
        setExportError(err instanceof Error ? err.message : 'Gagal mengekspor video.');
      }
    } finally {
      setIsExporting(false);
      exportAbortRef.current = null;
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
    setIsExporting(false);
  };

  const handleSaveBlobToDrive = useCallback(
    async (filename: string, blob: Blob, mimeType: string): Promise<string> => {
      if (!driveToken || driveNeedsAuth) {
        setActiveTab('drive');
        throw new Error('Hubungkan Google Drive terlebih dahulu untuk menyimpan file.');
      }
      try {
        const folder = await ensureStudioFolder(driveToken);
        await uploadBlobToDrive(driveToken, {
          name: filename,
          blob,
          mimeType,
          parentId: folder.id,
        });
        return `File "${filename}" berhasil disimpan ke folder "${STUDIO_FOLDER_NAME}" di Google Drive.`;
      } catch (err) {
        if (err instanceof DriveApiError && err.status === 401) {
          handleDriveAuthExpired('Sesi akses Google Drive berakhir. Silakan masuk kembali.');
          throw new Error('Sesi Google Drive berakhir. Silakan masuk kembali di tab Google Drive.');
        }
        throw err;
      }
    },
    [driveToken, driveNeedsAuth, handleDriveAuthExpired]
  );

  const handleSaveExportedToDrive = async () => {
    if (!exportedVideo?.blob) return;
    if (!driveToken || driveNeedsAuth) {
      setActiveTab('drive');
      return;
    }
    setIsSavingToDrive(true);
    setDriveSaveMessage(null);
    setDriveSaveError(null);
    try {
      const msg = await handleSaveBlobToDrive(
        exportedVideo.filename,
        exportedVideo.blob,
        exportedVideo.extension === 'mp4' ? 'video/mp4' : 'video/webm'
      );
      setDriveSaveMessage(msg);
    } catch (err) {
      setDriveSaveError(
        err instanceof Error ? err.message : 'Gagal menyimpan video ke Google Drive.'
      );
    } finally {
      setIsSavingToDrive(false);
    }
  };

  const handleApplyAdaptedRules = (
    rules: Array<{
      title: string;
      shortRule: string;
      subtitle: string;
      narration: string;
      severity: Severity;
      pose: PoseKey;
      iconKey: IconKey;
    }>
  ) => {
    const intro = scenes[0] ?? DEFAULT_SCENES[0];
    const closing = scenes[scenes.length - 1] ?? DEFAULT_SCENES[DEFAULT_SCENES.length - 1];
    const newRules: SceneItem[] = rules.map((r, i) => {
      const idx = String(i + 1).padStart(2, '0');
      return {
        id: `rule-${idx}`,
        indexLabel: idx,
        kind: 'rule',
        kicker: `Larangan ${idx} dari ${String(rules.length).padStart(2, '0')}`,
        title: r.title,
        shortRule: r.shortRule,
        subtitle: r.subtitle,
        narration: r.narration,
        severity: r.severity,
        pose: r.pose,
        iconKey: r.iconKey,
        defaultDurationSec: 10,
      };
    });

    const updated = [intro, ...newRules, { ...closing, indexLabel: String(newRules.length + 1).padStart(2, '0') }];
    setScenes(updated);
    // Clear stale rule audio since scripts changed
    setAudioClips((prev) => {
      const next: Record<string, SceneAudioClip> = {};
      if (prev[intro.id]) next[intro.id] = prev[intro.id];
      if (prev[closing.id]) next[closing.id] = prev[closing.id];
      return next;
    });
    setActiveSceneId(newRules[0]?.id ?? intro.id);
    setSceneTimeSec(0);
    setActiveTab('preview');
    invalidateVideoReview(program);
  };

  const handleProgramChange = (nextProgram: ProgramId) => {
    if (nextProgram === program) return;
    setIsPlaying(false);
    const audioEl = previewAudioRef.current;
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
      audioEl.dataset.clipUrl = '';
    }
    setProgram(nextProgram);
    setUse3DVisuals(nextProgram !== 'shisa-kanko');
    const customTarget = customProjects.find((p) => p.id === nextProgram);
    const targetList =
      nextProgram === 'shisa-kanko'
        ? shisaScenes
        : nextProgram === 'larangan'
          ? laranganScenes
          : (customTarget?.scenes ?? laranganScenes);
    setActiveSceneId(targetList[0]?.id ?? (nextProgram === 'shisa-kanko' ? 'sk-intro' : 'intro'));
    setSceneTimeSec(0);
    sceneTimeRef.current = 0;
  };

  const handleResetScenes = () => {
    const customTarget = customProjects.find((p) => p.id === program);
    const defaults =
      program === 'shisa-kanko'
        ? SHISA_KANKO_SCENES
        : program === 'larangan'
          ? DEFAULT_SCENES
          : customTarget
            ? buildStarterScenes(customTarget.id, customTarget.title, customTarget.division)
            : DEFAULT_SCENES;
    setScenes(defaults);
    setActiveSceneId(defaults[0].id);
    setSelectedVoice('Puck');
    setSceneTimeSec(0);
    setIsPlaying(false);
    invalidateVideoReview(program);
    const manifest = preloadedAudioRef.current;
    if (manifest) {
      const nextClips: Record<string, SceneAudioClip> = {};
      const nextStatus: Record<string, AudioStatus> = {};
      for (const scene of defaults) {
        const entry = manifest[scene.id];
        if (entry && hashNarration(scene.narration, entry.voiceId) === entry.narrationHash) {
          nextClips[scene.id] = {
            mimeType: entry.mimeType || 'audio/wav',
            durationSec: entry.durationSec,
            voiceId: entry.voiceId,
            narrationHash: entry.narrationHash,
            objectUrl: entry.url,
            isPreloaded: true,
          };
          nextStatus[scene.id] = 'ready';
        }
      }
      setAudioClips((prev) => ({ ...prev, ...nextClips }));
      setAudioStatus((prev) => ({ ...prev, ...nextStatus }));
    }
  };

  const handleToggleAudition = () => {
    const el = auditionAudioRef.current;
    if (!el || !activeClip) return;
    if (isAuditioning) {
      el.pause();
      el.currentTime = 0;
      setIsAuditioning(false);
    } else {
      setIsPlaying(false);
      el.src = activeClip.objectUrl;
      el.currentTime = 0;
      el.play()
        .then(() => setIsAuditioning(true))
        .catch(() => setIsAuditioning(false));
    }
  };

  const activeAudioStatus = audioStatus[activeScene.id] ?? 'idle';
  const activeAudioError = audioErrors[activeScene.id];
  const readyCount = scenes.filter((s) => Boolean(audioClips[s.id])).length;
  const activePipeline = useMemo(
    () => pipelineStates[program] ?? createInitialPipelineState(program),
    [pipelineStates, program]
  );
  const activeCompletedCount = AI_ADMINS.filter((a) =>
    Boolean(activePipeline.records[a.id].output)
  ).length;
  const activeApprovedCount = AI_ADMINS.filter(
    (a) =>
      Boolean(activePipeline.records[a.id].output) &&
      activePipeline.records[a.id].status === 'approved'
  ).length;
  const activeVoiceName =
    VOICE_OPTIONS.find((v) => v.id === selectedVoice)?.name.split(' — ')[0] ?? selectedVoice;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#0B1117] text-slate-100">
      {/* Hidden audio playback elements */}
      <audio ref={previewAudioRef} preload="auto" />
      <audio
        ref={auditionAudioRef}
        preload="auto"
        onEnded={() => setIsAuditioning(false)}
      />

      {/* Strict 3-zone Top Bar Contract */}
      <header className="flex h-15 shrink-0 items-center justify-between gap-8 border-b border-slate-800/90 bg-[#0E151D] px-6">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-white p-0.5">
            <img
              src={COMPANY_LOGO_URL}
              alt="Logo PT TTRI"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            QM-GP Studio
          </span>
        </div>

        <nav className="flex items-center gap-5 text-sm font-medium overflow-x-auto" aria-label="Navigasi utama">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveTab('pipeline');
            }}
            className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'pipeline'
                ? 'border-teal-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Pipeline AI
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'preview'
                ? 'border-teal-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Preview Video
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveTab('editor');
            }}
            className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'editor'
                ? 'border-teal-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Edit Naskah
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveTab('presentation');
            }}
            className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'presentation'
                ? 'border-teal-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Slide PPTX
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveTab('export');
            }}
            className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'export'
                ? 'border-teal-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Narasi &amp; Ekspor
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveTab('drive');
            }}
            className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'drive'
                ? 'border-teal-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Google Drive
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveTab('export');
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-teal-400 whitespace-nowrap shrink-0"
          >
            <Film className="h-3.5 w-3.5" />
            <span>Ekspor Video</span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {activeTab !== 'presentation' && activeTab !== 'pipeline' && activeTab !== 'drive' && (
          <div className="hidden lg:block lg:h-full">
            <SceneSidebar
              program={program}
              customProjects={customProjects}
              onProgramChange={handleProgramChange}
              onOpenNewProject={() => {
                setIsPlaying(false);
                setActiveTab('pipeline');
              }}
              onAddScene={!isBuiltInProgram ? handleAddScene : undefined}
              scenes={scenes}
              activeSceneId={activeScene.id}
              audioClips={audioClips}
              audioStatus={audioStatus}
              onSelectScene={(id) => jumpToScene(id, isPlaying && activeTab === 'preview')}
              onOpenAdaptModal={() => setIsAdaptModalOpen(true)}
              onResetScenes={handleResetScenes}
              isBatchGenerating={isBatchGenerating}
            />
          </div>
        )}

        <main className="studio-scroll min-h-0 flex-1 overflow-y-auto bg-[#0B1117]">
          {activeTab === 'pipeline' && (
            <AiPipelinePanel
              program={program}
              activeProjectTitle={activeCustomProject?.title}
              isBuiltInProgram={isBuiltInProgram}
              onCreateProject={handleCreateProject}
              onRegenerateScenes={handleRegenerateProjectScenes}
              scenes={scenes}
              readyAudioCount={readyCount}
              totalDurationSec={totalDurationSec}
              voiceName={activeVoiceName}
              showSubtitles={showSubtitles}
              pipeline={activePipeline}
              onUpdatePipeline={handleUpdatePipeline}
              onResetPipeline={handleResetPipeline}
              onOpenExport={() => {
                setIsPlaying(false);
                setActiveTab('export');
              }}
              onOpenPreview={() => setActiveTab('preview')}
              isDriveConnected={Boolean(driveToken && !driveNeedsAuth)}
              onSaveBlobToDrive={handleSaveBlobToDrive}
              onOpenDrive={() => {
                setIsPlaying(false);
                setActiveTab('drive');
              }}
            />
          )}

          {activeTab === 'preview' && (
            <div className="mx-auto flex max-w-5xl flex-col gap-5 p-5 lg:p-7">
              {/* Compact scene heading */}
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-400 tabular-nums">
                    {activeScene.kicker}
                    <span className="mx-2 text-slate-600">·</span>
                    <span>{readyCount}/{scenes.length} narasi suara siap</span>
                  </p>
                  <h1 className="mt-1 text-xl font-bold tracking-tight text-white lg:text-2xl">
                    {activeCustomProject
                      ? `${activeCustomProject.title} — ${activeCustomProject.division}`
                      : program === 'shisa-kanko'
                        ? 'Shisa Kanko Divisi Inspeksi QM-GP — PT TTRI'
                        : 'Sepuluh Larangan Divisi Inspeksi QM-GP — PT TTRI'}
                  </h1>
                </div>

                <div className="flex items-center gap-2">
                  {isBuiltInProgram && (
                    <a
                      href={
                        program === 'shisa-kanko'
                          ? '/videos/PT_TTRI_Shisa_Kanko_QM_GP.mp4'
                          : '/videos/PT_TTRI_10_Larangan_QM_GP.mp4'
                      }
                      download={
                        program === 'shisa-kanko'
                          ? 'PT_TTRI_Shisa_Kanko_QM_GP.mp4'
                          : 'PT_TTRI_10_Larangan_QM_GP.mp4'
                      }
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Unduh MP4</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={handleGenerateAllAudio}
                    disabled={isBatchGenerating || isExporting}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    {isBatchGenerating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-400" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 text-teal-400" />
                    )}
                    <span>
                      {isBatchGenerating
                        ? `Membuat (${batchProgress.done}/${batchProgress.total})`
                        : readyCount === scenes.length
                          ? 'Suara Siap Diputar'
                          : 'Buat Semua Suara AI'}
                    </span>
                  </button>
                </div>
              </div>

              {/* 16:9 Cinema Stage */}
              <div
                ref={stageWrapperRef}
                className="overflow-hidden rounded-xl border border-slate-800 bg-black shadow-2xl"
              >
                <div className="relative aspect-video w-full bg-[#090E16]">
                  <canvas
                    ref={canvasRef}
                    width={CANVAS_WIDTH}
                    height={CANVAS_HEIGHT}
                    className="h-full w-full cursor-pointer"
                    onClick={handleTogglePlay}
                  />
                </div>

                {/* Scrubber bar */}
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Posisi waktu video"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(totalDurationSec)}
                  aria-valuenow={Math.round(currentGlobalSec)}
                  onClick={handleScrub}
                  className="group relative flex h-4 cursor-pointer items-center bg-[#0E151D] px-3"
                >
                  <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-800 transition-all group-hover:h-2">
                    <div
                      className="h-full rounded-full bg-teal-400"
                      style={{
                        width: `${Math.min(100, (currentGlobalSec / Math.max(1, totalDurationSec)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Player Controls Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-[#0E151D] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeSceneIdx > 0) jumpToScene(scenes[activeSceneIdx - 1].id, isPlaying);
                      }}
                      disabled={activeSceneIdx === 0}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white disabled:opacity-35"
                      aria-label="Adegan sebelumnya"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-slate-100 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-white whitespace-nowrap"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5 fill-current" />
                          <span>Jeda</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Putar Video</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (activeSceneIdx < scenes.length - 1) jumpToScene(scenes[activeSceneIdx + 1].id, isPlaying);
                      }}
                      disabled={activeSceneIdx >= scenes.length - 1}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white disabled:opacity-35"
                      aria-label="Adegan berikutnya"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>

                    <span className="ml-2 font-mono text-xs text-slate-400 tabular-nums">
                      {formatTimecode(currentGlobalSec)} / {formatTimecode(totalDurationSec)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                      aria-label={isMuted ? 'Aktifkan suara' : 'Bisukan suara'}
                    >
                      {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </button>

                    {has3DEngine && (
                      <button
                        type="button"
                        onClick={() => setUse3DVisuals((v) => !v)}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          use3DVisuals
                            ? 'bg-teal-500/15 text-teal-300'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                        aria-label="Ganti mode tampilan visual adegan"
                      >
                        <Box className="h-4 w-4" />
                        <span className="hidden sm:inline">
                          {activeScene.bgImageUrl
                            ? use3DVisuals
                              ? 'Simulasi 3D'
                              : 'Visual Modern'
                            : use3DVisuals
                              ? '3D Bergerak'
                              : 'Karakter'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleSubtitles((v) => !v)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        showSubtitles
                          ? 'bg-teal-500/15 text-teal-300'
                          : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                      }`}
                      aria-label="Tampilkan atau sembunyikan subtitle"
                    >
                      <Captions className="h-4 w-4" />
                      <span className="hidden sm:inline">Subtitle</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleFullscreen}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                      aria-label="Layar penuh"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Active scene narration & live bilingual dialog card directly below video */}
              <div className="rounded-xl border border-slate-800 bg-[#0E151D] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-teal-400">
                      Subtitle Narator &amp; Dialog Bahasa ·{' '}
                      {activeScene.kind === 'rule'
                        ? `${
                            program === 'shisa-kanko'
                              ? 'Shisa Kanko'
                              : program === 'larangan'
                                ? 'Larangan'
                                : 'Adegan'
                          } ${activeScene.indexLabel}`
                        : activeScene.kicker}
                    </p>

                    {(() => {
                      const cues = resolveTimedCues(activeScene);
                      const sceneProgress = Math.max(
                        0,
                        Math.min(1, sceneTimeSec / Math.max(2, activeDurationSec))
                      );
                      const currentCueIdx = getActiveSubtitleCueIndex(cues, sceneProgress);
                      return (
                        <div className="mt-3 space-y-2">
                          {cues.map((cue, idx) => {
                            const isActiveCue = idx === currentCueIdx;
                            return (
                              <button
                                key={`${activeScene.id}-cue-${idx}`}
                                type="button"
                                onClick={() => {
                                  const targetLocal = Math.max(
                                    0,
                                    Math.min(activeDurationSec, cue.startRatio * activeDurationSec)
                                  );
                                  const audioEl = previewAudioRef.current;
                                  if (audioEl && activeClip) {
                                    audioEl.currentTime = targetLocal;
                                  }
                                  setSceneTimeSec(targetLocal);
                                  sceneTimeRef.current = targetLocal;
                                }}
                                className={`block w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                                  isActiveCue
                                    ? 'border-emerald-400/50 bg-emerald-500/10'
                                    : 'border-transparent bg-slate-900/40 hover:border-slate-700/80 hover:bg-slate-800/40'
                                }`}
                              >
                                <p
                                  className={`text-sm leading-relaxed ${
                                    isActiveCue ? 'font-semibold text-white' : 'text-slate-300'
                                  }`}
                                >
                                  {cue.id}
                                </p>
                                {cue.zh && (
                                  <p
                                    className={`mt-0.5 text-xs ${
                                      isActiveCue ? 'text-emerald-300' : 'text-slate-400'
                                    }`}
                                  >
                                    {cue.zh}
                                  </p>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleGenerateSingleAudio(activeScene.id)}
                      disabled={activeAudioStatus === 'generating' || isBatchGenerating}
                      className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 ring-1 ring-slate-700 transition-colors hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
                    >
                      {activeAudioStatus === 'generating' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-400" />
                      ) : (
                        <Mic className="h-3.5 w-3.5 text-teal-400" />
                      )}
                      <span>{activeClip ? 'Buat Ulang Audio' : 'Buat Suara Adegan'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setActiveTab('editor');
                      }}
                      className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
                    >
                      Edit
                    </button>
                  </div>
                </div>

                {activeAudioError && (
                  <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                    {activeAudioError}
                  </div>
                )}

                {batchError && (
                  <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                    {batchError}
                  </div>
                )}
              </div>

              {/* Mobile scene strip */}
              <div className="lg:hidden space-y-2.5">
                {customProjects.length > 0 ? (
                  <select
                    aria-label="Pilih proyek video"
                    value={program}
                    onChange={(e) => handleProgramChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#0E151D] px-3 py-2 text-xs font-semibold text-slate-100 focus:border-teal-400 focus:outline-none"
                  >
                    <optgroup label="Proyek Video Baru">
                      {customProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Template Bawaan">
                      <option value="shisa-kanko">Shisa Kanko Stockpile</option>
                      <option value="larangan">10 Larangan QM-GP</option>
                    </optgroup>
                  </select>
                ) : (
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#0E151D] p-1">
                    <button
                      type="button"
                      onClick={() => handleProgramChange('larangan')}
                      className={`rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                        program === 'larangan' ? 'bg-red-500/20 text-red-300' : 'text-slate-400'
                      }`}
                    >
                      10 Larangan
                    </button>
                    <button
                      type="button"
                      onClick={() => handleProgramChange('shisa-kanko')}
                      className={`rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                        program === 'shisa-kanko' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400'
                      }`}
                    >
                      Shisa Kanko
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Pilih Adegan</span>
                  {program === 'larangan' && (
                    <button
                      type="button"
                      onClick={() => setIsAdaptModalOpen(true)}
                      className="text-xs font-semibold text-teal-400"
                    >
                      Tempel SOP Asli
                    </button>
                  )}
                </div>
                <div className="studio-scroll flex gap-2 overflow-x-auto pb-2">
                  {scenes.map((scene) => {
                    const active = scene.id === activeScene.id;
                    return (
                      <button
                        key={scene.id}
                        type="button"
                        onClick={() => jumpToScene(scene.id, isPlaying)}
                        className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap ${
                          active
                            ? 'border-teal-400 bg-teal-500/15 text-teal-200'
                            : 'border-slate-800 bg-[#0E151D] text-slate-300'
                        }`}
                      >
                        {scene.kind === 'intro'
                          ? 'Intro'
                          : scene.kind === 'closing'
                            ? 'Penutup'
                            : program === 'shisa-kanko'
                              ? `Poin ${scene.indexLabel}`
                              : program === 'larangan'
                                ? `Larangan ${scene.indexLabel}`
                                : `Adegan ${scene.indexLabel}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'editor' && (
            <SceneEditorPanel
              scene={activeScene}
              selectedVoice={selectedVoice}
              onVoiceChange={handleVoiceChange}
              audioClip={activeClip}
              audioStatus={activeAudioStatus}
              audioError={activeAudioError}
              onUpdateScene={handleUpdateScene}
              onGenerateAudio={handleGenerateSingleAudio}
              isAuditioning={isAuditioning}
              onToggleAudition={handleToggleAudition}
            />
          )}

          {activeTab === 'presentation' && (
            <PresentationPanel
              isDriveConnected={Boolean(driveToken && !driveNeedsAuth)}
              onSaveBlobToDrive={handleSaveBlobToDrive}
              onOpenDrive={() => {
                setIsPlaying(false);
                setActiveTab('drive');
              }}
            />
          )}

          {activeTab === 'export' && (
            <ExportPanel
              program={program}
              media={media}
              scenes={scenes}
              activeScene={activeScene}
              audioClips={audioClips}
              selectedVoice={selectedVoice}
              onVoiceChange={handleVoiceChange}
              showSubtitles={showSubtitles}
              onToggleSubtitles={handleToggleSubtitles}
              exportFormat={exportFormat}
              onExportFormatChange={setExportFormat}
              isBatchGenerating={isBatchGenerating}
              batchProgress={batchProgress}
              batchError={batchError}
              onGenerateAllAudio={handleGenerateAllAudio}
              onCancelBatchAudio={handleCancelBatchAudio}
              isExporting={isExporting}
              exportProgress={exportProgress}
              exportError={exportError}
              exportedVideo={exportedVideo}
              onStartExport={handleStartExport}
              onCancelExport={handleCancelExport}
              approvalState={{
                approvedForRender: activePipeline.approvedForRender,
                approvedCount: activeApprovedCount,
                completedCount: activeCompletedCount,
                reviewerName: activePipeline.reviewerName,
                approvedAt: activePipeline.approvedAt,
                videoReviewed: Boolean(activePipeline.videoReviewed),
                videoReviewedAt: activePipeline.videoReviewedAt ?? null,
              }}
              onToggleVideoReviewed={handleToggleVideoReviewed}
              onOpenPreview={() => {
                setIsPlaying(false);
                setActiveTab('preview');
              }}
              onOpenPipeline={() => {
                setIsPlaying(false);
                setActiveTab('pipeline');
              }}
              isDriveConnected={Boolean(driveToken && !driveNeedsAuth)}
              isSavingToDrive={isSavingToDrive}
              driveSaveMessage={driveSaveMessage}
              driveSaveError={driveSaveError}
              onSaveExportedToDrive={handleSaveExportedToDrive}
              onSaveBlobToDrive={handleSaveBlobToDrive}
              onOpenDrive={() => {
                setIsPlaying(false);
                setActiveTab('drive');
              }}
            />
          )}

          {activeTab === 'drive' && (
            <GoogleDrivePanel
              user={driveUser}
              token={driveToken}
              isCheckingAuth={isCheckingDriveAuth}
              needsAuth={driveNeedsAuth}
              isSigningIn={isSigningInDrive}
              authNotice={driveAuthNotice}
              onSignIn={handleDriveSignIn}
              onSignOut={handleDriveSignOut}
              onAuthExpired={handleDriveAuthExpired}
              buildProjectBackupBlob={buildProjectBackupBlob}
            />
          )}
        </main>
      </div>

      <AdaptScriptModal
        isOpen={isAdaptModalOpen}
        onClose={() => setIsAdaptModalOpen(false)}
        onApplyRules={handleApplyAdaptedRules}
      />
    </div>
  );
}
