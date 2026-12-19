import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Captions,
  ChevronLeft,
  ChevronRight,
  Film,
  Loader2,
  Maximize2,
  Mic,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AdaptScriptModal } from './components/AdaptScriptModal';
import { ExportPanel } from './components/ExportPanel';
import { SceneEditorPanel } from './components/SceneEditorPanel';
import { SceneSidebar } from './components/SceneSidebar';
import {
  COMPANY_LOGO_URL,
  DEFAULT_SCENES,
  VOICE_OPTIONS,
  hashNarration,
} from './data/defaultScenes';
import type {
  ActiveTab,
  AudioStatus,
  IconKey,
  PoseKey,
  SceneAudioClip,
  SceneItem,
  Severity,
  VoiceId,
} from './types/studio';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type LoadedMedia,
  preloadStudioMedia,
  renderVideoFrame,
} from './utils/canvasRenderer';
import { GP3DSceneEngine } from './utils/scene3dEngine';
import { type ExportProgress, exportVideoWebm } from './utils/videoExporter';

const STORAGE_KEY = 'pt_ttri_qmgp_studio_v4';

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
        return {
          scenes: parsed.scenes,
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
  const [scenes, setScenes] = useState<SceneItem[]>(initial.scenes);
  const [activeSceneId, setActiveSceneId] = useState<string>(initial.scenes[0]?.id ?? 'intro');
  const [activeTab, setActiveTab] = useState<ActiveTab>('preview');
  const [selectedVoice, setSelectedVoice] = useState<VoiceId>(initial.selectedVoice);
  const [showSubtitles, setShowSubtitles] = useState<boolean>(initial.showSubtitles);

  const [audioClips, setAudioClips] = useState<Record<string, SceneAudioClip>>({});
  const [audioStatus, setAudioStatus] = useState<Record<string, AudioStatus>>({});
  const [audioErrors, setAudioErrors] = useState<Record<string, string>>({});

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [use3DVisuals, setUse3DVisuals] = useState(true);
  const [has3DEngine, setHas3DEngine] = useState(false);
  const [sceneTimeSec, setSceneTimeSec] = useState(0);
  const [isAdaptModalOpen, setIsAdaptModalOpen] = useState(false);

  const [isBatchGenerating, setIsBatchGenerating] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0, currentLabel: '' });
  const [batchError, setBatchError] = useState<string | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const [media, setMedia] = useState<LoadedMedia>({ poses: {}, logo: null });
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
    ? Math.max(2.5, activeClip.durationSec + 0.55)
    : activeScene.defaultDurationSec;

  const sceneTimeRef = useRef(sceneTimeSec);
  sceneTimeRef.current = sceneTimeSec;
  const lastFrameWallRef = useRef<number>(0);

  // Total timeline calculations
  const sceneDurations = useMemo(
    () =>
      scenes.map((s) => {
        const clip = audioClips[s.id];
        return clip ? Math.max(2.5, clip.durationSec + 0.55) : s.defaultDurationSec;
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

  // Persist edited scripts & preferences
  useEffect(() => {
    try {
      const payload: StoredState = { scenes, selectedVoice, showSubtitles };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [scenes, selectedVoice, showSubtitles]);

  // Preload mascot imagery & logo
  useEffect(() => {
    let mounted = true;
    preloadStudioMedia().then((loaded) => {
      if (mounted) {
        setMedia(loaded);
        setMediaLoaded(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Preload bundled AI narration WAV clips matching current scripts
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
          for (const scene of initial.scenes) {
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
  }, [initial.scenes]);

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
      if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);
    };
  }, [exportedVideoUrl]);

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

      const engine = engine3dRef.current;
      const bg3d =
        use3DVisuals && engine && engine.hasScene(activeScene.id)
          ? engine.render(activeScene.id, ambient3dTimeSec)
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
        audioLevel: playing && activeClip && !isMuted ? 0.55 + Math.sin(timeSec * 8) * 0.25 : 0,
        backgroundCanvas: bg3d,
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
      let nextTime = sceneTimeRef.current + dt;
      if (audioEl && activeClip && !audioEl.paused && !audioEl.ended && audioEl.currentTime > 0) {
        nextTime = Math.max(nextTime, audioEl.currentTime);
      }

      if (nextTime >= activeDurationSec) {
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

  const handleUpdateScene = (sceneId: string, patch: Partial<SceneItem>) => {
    setScenes((prev) =>
      prev.map((s) => (s.id === sceneId ? { ...s, ...patch } : s))
    );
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
        const response = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: scene.narration,
            voice: voiceId,
            style: voicePreset.stylePrompt,
          }),
          signal,
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || 'Gagal membuat audio narasi.');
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
          currentLabel: `Membuat suara: ${scene.kind === 'rule' ? `Larangan ${scene.indexLabel}` : scene.title}`,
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

  const handleStartExport = async () => {
    setExportError(null);
    setIsPlaying(false);
    if (exportedVideoUrl) {
      URL.revokeObjectURL(exportedVideoUrl);
      setExportedVideoUrl(null);
    }

    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsExporting(true);
    setExportProgress({
      percent: 0,
      currentSceneIndex: 0,
      totalScenes: scenes.length,
      label: 'Menyiapkan audio & frame video...',
    });

    try {
      const blob = await exportVideoWebm({
        scenes,
        audioClips,
        media,
        showSubtitles,
        engine3d: engine3dRef.current,
        use3DVisuals,
        onProgress: setExportProgress,
        signal: controller.signal,
      });
      const url = URL.createObjectURL(blob);
      setExportedVideoUrl(url);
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
  };

  const handleResetScenes = () => {
    setScenes(DEFAULT_SCENES);
    setActiveSceneId(DEFAULT_SCENES[0].id);
    setSelectedVoice('Puck');
    setSceneTimeSec(0);
    setIsPlaying(false);
    const manifest = preloadedAudioRef.current;
    if (manifest) {
      const nextClips: Record<string, SceneAudioClip> = {};
      const nextStatus: Record<string, AudioStatus> = {};
      for (const scene of DEFAULT_SCENES) {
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
      setAudioClips(nextClips);
      setAudioStatus(nextStatus);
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
            PT TTRI Studio
          </span>
        </div>

        <nav className="flex items-center gap-6 text-sm font-medium" aria-label="Navigasi utama">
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
        <div className="hidden lg:block lg:h-full">
          <SceneSidebar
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

        <main className="studio-scroll min-h-0 flex-1 overflow-y-auto bg-[#0B1117]">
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
                    Sepuluh Larangan Divisi Inspeksi QM-GP — PT TTRI
                  </h1>
                </div>

                <div className="flex items-center gap-2">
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
                            : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                        }`}
                        aria-label="Aktifkan atau matikan visualisasi 3D bergerak"
                      >
                        <Box className="h-4 w-4" />
                        <span className="hidden sm:inline">
                          {use3DVisuals ? '3D Bergerak' : 'Karakter'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowSubtitles((v) => !v)}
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

              {/* Active scene narration card directly below video */}
              <div className="rounded-xl border border-slate-800 bg-[#0E151D] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-teal-400">
                      Naskah Narasi · {activeScene.kind === 'rule' ? `Larangan ${activeScene.indexLabel}` : activeScene.kicker}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-slate-200">
                      {activeScene.narration}
                    </p>
                    {(activeScene.zhSubtitle || activeScene.zhText) && (
                      <p className="mt-2 text-xs text-teal-300/90">
                        {activeScene.zhSubtitle || activeScene.zhText}
                      </p>
                    )}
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
              <div className="lg:hidden">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Pilih Adegan</span>
                  <button
                    type="button"
                    onClick={() => setIsAdaptModalOpen(true)}
                    className="text-xs font-semibold text-teal-400"
                  >
                    Tempel SOP Asli
                  </button>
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
                        {scene.kind === 'intro' ? 'Intro' : scene.kind === 'closing' ? 'Penutup' : `Larangan ${scene.indexLabel}`}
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
              onVoiceChange={setSelectedVoice}
              audioClip={activeClip}
              audioStatus={activeAudioStatus}
              audioError={activeAudioError}
              onUpdateScene={handleUpdateScene}
              onGenerateAudio={handleGenerateSingleAudio}
              isAuditioning={isAuditioning}
              onToggleAudition={handleToggleAudition}
            />
          )}

          {activeTab === 'export' && (
            <ExportPanel
              scenes={scenes}
              audioClips={audioClips}
              selectedVoice={selectedVoice}
              onVoiceChange={setSelectedVoice}
              showSubtitles={showSubtitles}
              onToggleSubtitles={setShowSubtitles}
              isBatchGenerating={isBatchGenerating}
              batchProgress={batchProgress}
              batchError={batchError}
              onGenerateAllAudio={handleGenerateAllAudio}
              onCancelBatchAudio={handleCancelBatchAudio}
              isExporting={isExporting}
              exportProgress={exportProgress}
              exportError={exportError}
              exportedVideoUrl={exportedVideoUrl}
              onStartExport={handleStartExport}
              onCancelExport={handleCancelExport}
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
