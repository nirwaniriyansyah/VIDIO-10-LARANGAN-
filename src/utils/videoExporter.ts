import type { ProgramId, SceneAudioClip, SceneItem } from '../types/studio';
import { CANVAS_HEIGHT, CANVAS_WIDTH, type LoadedMedia, renderVideoFrame } from './canvasRenderer';
import type { GP3DSceneEngine } from './scene3dEngine';

export type ExportFormat = 'mp4' | 'webm';

export interface ExportProgress {
  percent: number;
  currentSceneIndex: number;
  totalScenes: number;
  label: string;
}

export interface ExportResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  filename: string;
  sizeBytes: number;
  warning?: string;
}

const UPLOAD_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB safe chunks

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function loadMissingImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Always prefer battle-tested WebM MediaRecorder codecs first so FFmpeg on the
 * server produces universally playable H.264/AAC MP4 files without Chromium's
 * experimental native MP4 MediaRecorder glitches or missing audio tracks.
 */
function pickSupportedMimeType(hasAudio: boolean): string {
  const candidates = hasAudio
    ? [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
      ]
    : [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4;codecs=avc1.42E01E',
        'video/mp4',
      ];

  for (const type of candidates) {
    try {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    } catch {
      // ignore invalid mime probe errors
    }
  }
  return '';
}

function computeTargetBitrates(totalDurationSec: number, hasAudio: boolean): {
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
} {
  const audioBitsPerSecond = hasAudio ? 96_000 : 0;
  // Aim for ~24 MB max WebM payload (well-balanced quality vs upload speed)
  const targetTotalBits = 24 * 1024 * 1024 * 8;
  const maxBySize = Math.floor(targetTotalBits / Math.max(10, totalDurationSec)) - audioBitsPerSecond;
  const videoBitsPerSecond = Math.max(650_000, Math.min(2_500_000, maxBySize));
  return { videoBitsPerSecond, audioBitsPerSecond };
}

function createSafeMediaRecorder(
  stream: MediaStream,
  preferredMime: string,
  hasAudioTracks: boolean,
  totalDurationSec: number
): MediaRecorder {
  const { videoBitsPerSecond, audioBitsPerSecond } = computeTargetBitrates(
    totalDurationSec,
    hasAudioTracks
  );

  const optionSets: MediaRecorderOptions[] = [];
  if (preferredMime) {
    optionSets.push({
      mimeType: preferredMime,
      videoBitsPerSecond,
      ...(hasAudioTracks ? { audioBitsPerSecond } : {}),
    });
    optionSets.push({ mimeType: preferredMime });
  }
  optionSets.push({ videoBitsPerSecond });
  optionSets.push({});

  let lastErr: unknown;
  for (const opts of optionSets) {
    try {
      return new MediaRecorder(stream, opts);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error('Browser tidak mendukung perekaman video pada pengaturan ini.');
}

async function convertWebmBlobToMp4Chunked({
  blob,
  filename,
  signal,
  onStatus,
}: {
  blob: Blob;
  filename: string;
  signal: AbortSignal;
  onStatus: (percent: number, label: string) => void;
}): Promise<Blob> {
  // Small clips (≤ 6 MB) can use single-request upload directly
  if (blob.size <= 6 * 1024 * 1024) {
    onStatus(93, 'Mengonversi ke format MP4 (kompatibel WhatsApp & TV)...');
    const resp = await fetch(`/api/export/mp4?filename=${encodeURIComponent(filename)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: blob,
      signal,
    });
    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      throw new Error(errData?.error || `Konversi MP4 gagal (HTTP ${resp.status}).`);
    }
    return await resp.blob();
  }

  // Larger full-length exports upload in 4 MB chunks to avoid proxy size caps
  const initResp = await fetch('/api/export/mp4/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename }),
    signal,
  });
  if (!initResp.ok) {
    const errData = await initResp.json().catch(() => ({}));
    throw new Error(errData?.error || `Gagal memulai konversi MP4 (HTTP ${initResp.status}).`);
  }
  const { jobId } = (await initResp.json()) as { jobId?: string };
  if (!jobId) {
    throw new Error('Server tidak mengembalikan ID konversi MP4.');
  }

  const totalChunks = Math.ceil(blob.size / UPLOAD_CHUNK_BYTES);
  try {
    for (let i = 0; i < totalChunks; i++) {
      if (signal.aborted) throw new Error('Ekspor video dibatalkan.');
      const start = i * UPLOAD_CHUNK_BYTES;
      const end = Math.min(blob.size, start + UPLOAD_CHUNK_BYTES);
      const chunk = blob.slice(start, end);
      const pct = 89 + Math.round(((i + 1) / totalChunks) * 5);
      onStatus(pct, `Mengunggah untuk konversi MP4 (${i + 1}/${totalChunks})...`);

      const chunkResp = await fetch(`/api/export/mp4/chunk/${encodeURIComponent(jobId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: chunk,
        signal,
      });
      if (!chunkResp.ok) {
        const errData = await chunkResp.json().catch(() => ({}));
        throw new Error(errData?.error || `Gagal mengunggah potongan video (HTTP ${chunkResp.status}).`);
      }
    }

    onStatus(96, 'Mengonversi ke format MP4 (kompatibel WhatsApp & TV)...');
    const finishResp = await fetch(`/api/export/mp4/finish/${encodeURIComponent(jobId)}`, {
      method: 'POST',
      signal,
    });
    if (!finishResp.ok) {
      const errData = await finishResp.json().catch(() => ({}));
      throw new Error(errData?.error || `Konversi MP4 gagal (HTTP ${finishResp.status}).`);
    }
    return await finishResp.blob();
  } catch (err) {
    // Best-effort cleanup of incomplete upload session
    fetch(`/api/export/mp4/${encodeURIComponent(jobId)}`, { method: 'DELETE' }).catch(() => {});
    throw err;
  }
}

export async function exportVideo({
  scenes,
  audioClips,
  media,
  showSubtitles,
  outputFormat = 'mp4',
  baseFilename = 'PT_TTRI_10_Larangan_QM_GP',
  engine3d = null,
  use3DVisuals = true,
  program = 'larangan',
  onProgress,
  signal,
}: {
  scenes: SceneItem[];
  audioClips: Record<string, SceneAudioClip>;
  media: LoadedMedia;
  showSubtitles: boolean;
  outputFormat?: ExportFormat;
  baseFilename?: string;
  engine3d?: GP3DSceneEngine | null;
  use3DVisuals?: boolean;
  program?: ProgramId;
  onProgress: (progress: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<ExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'Browser Anda belum mendukung perekaman video (MediaRecorder). Gunakan Chrome atau Edge terbaru.'
    );
  }
  if (scenes.length === 0) {
    throw new Error('Tidak ada adegan yang dipilih untuk diekspor.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tidak dapat membuat konteks render video.');
  }

  // Ensure all required scene background images are loaded before recording starts
  const exportMedia: LoadedMedia = {
    poses: { ...media.poses },
    logo: media.logo,
    sceneBgs: { ...media.sceneBgs },
  };
  const missingBgUrls = Array.from(
    new Set(
      scenes
        .map((s) => s.bgImageUrl)
        .filter((u): u is string => Boolean(u) && !exportMedia.sceneBgs[u as string])
    )
  );
  if (missingBgUrls.length > 0) {
    onProgress({
      percent: 1,
      currentSceneIndex: 0,
      totalScenes: scenes.length,
      label: 'Memuat gambar adegan...',
    });
    const loadedMissing = await Promise.all(
      missingBgUrls.map(async (url) => [url, await loadMissingImage(url)] as const)
    );
    for (const [url, img] of loadedMissing) {
      if (img) exportMedia.sceneBgs[url] = img;
    }
  }

  // Decode available narration WAV audio clips into Web Audio buffers
  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxCtor) {
    throw new Error('Browser Anda tidak mendukung pemrosesan audio (AudioContext).');
  }

  const audioCtx = new AudioCtxCtor();
  try {
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
  } catch {
    // Continue gracefully even if audio context waits for gesture
  }

  const dest = audioCtx.createMediaStreamDestination();
  const decodedBuffers: Record<string, AudioBuffer> = {};
  const sceneDurations: number[] = [];

  onProgress({
    percent: 1,
    currentSceneIndex: 0,
    totalScenes: scenes.length,
    label: 'Menyiapkan audio narasi & frame video...',
  });

  for (let i = 0; i < scenes.length; i++) {
    if (signal.aborted) {
      await audioCtx.close().catch(() => {});
      throw new Error('Ekspor video dibatalkan.');
    }
    const scene = scenes[i];
    const clip = audioClips[scene.id];
    if (clip?.audioBase64 || clip?.objectUrl) {
      try {
        const arrayBuffer = clip.audioBase64
          ? base64ToArrayBuffer(clip.audioBase64)
          : await fetch(clip.objectUrl).then((r) => {
              if (!r.ok) throw new Error('Audio clip fetch failed');
              return r.arrayBuffer();
            });
        const buffer = await audioCtx.decodeAudioData(arrayBuffer);
        decodedBuffers[scene.id] = buffer;
        sceneDurations.push(Math.max(1.5, buffer.duration));
      } catch {
        sceneDurations.push(Math.max(1.5, scene.defaultDurationSec));
      }
    } else {
      sceneDurations.push(Math.max(1.5, scene.defaultDurationSec));
    }
  }

  const totalDurationSec = sceneDurations.reduce((acc, d) => acc + d, 0);

  let canvasStream: MediaStream;
  try {
    canvasStream = canvas.captureStream(30);
  } catch {
    await audioCtx.close().catch(() => {});
    throw new Error('Browser memblokir perekaman canvas. Coba gunakan Chrome atau Edge terbaru.');
  }

  const stopCanvasTracks = () => {
    for (const track of canvasStream.getTracks()) {
      try {
        track.stop();
      } catch {
        // ignore
      }
    }
  };

  const videoTracks = canvasStream.getVideoTracks();
  if (videoTracks.length === 0) {
    stopCanvasTracks();
    await audioCtx.close().catch(() => {});
    throw new Error('Track video tidak tersedia dari canvas.');
  }

  const hasDecodedAudio = Object.keys(decodedBuffers).length > 0;
  const audioTracks = hasDecodedAudio ? dest.stream.getAudioTracks() : [];
  const combinedStream = new MediaStream([...videoTracks, ...audioTracks]);

  const preferredMime = pickSupportedMimeType(audioTracks.length > 0);
  let recorder: MediaRecorder;
  try {
    recorder = createSafeMediaRecorder(
      combinedStream,
      preferredMime,
      audioTracks.length > 0,
      totalDurationSec
    );
  } catch (err) {
    stopCanvasTracks();
    await audioCtx.close().catch(() => {});
    throw err;
  }

  const actualMime = recorder.mimeType || preferredMime || 'video/webm';
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let recorderErrorRef: ((err: Error) => void) | null = null;
  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: actualMime });
      if (blob.size < 1024) {
        reject(new Error('Hasil rekaman video kosong. Pastikan tab tetap terbuka selama perekaman.'));
        return;
      }
      resolve(blob);
    };
    recorder.onerror = (ev) => {
      const detail =
        ev && 'error' in ev && ev.error && typeof ev.error.message === 'string'
          ? ev.error.message
          : '';
      const err = new Error(
        detail
          ? `Terjadi gangguan saat merekam video: ${detail}`
          : 'Terjadi gangguan saat merekam video.'
      );
      recorderErrorRef?.(err);
      reject(err);
    };
  });
  // Prevent unhandled rejection if abort or early failure tears down the recorder
  stopPromise.catch(() => {});

  const safeRender3D = (sceneId: string, t: number, audioLvl: number, durSec: number) => {
    if (!use3DVisuals || !engine3d?.hasScene(sceneId)) return null;
    try {
      return engine3d.render(sceneId, t, audioLvl, durSec);
    } catch {
      return null;
    }
  };

  // Paint initial frame before starting recorder
  renderVideoFrame({
    ctx,
    scene: scenes[0],
    sceneIndex: 0,
    totalScenes: scenes.length,
    sceneTimeSec: 0,
    sceneDurationSec: sceneDurations[0],
    media: exportMedia,
    isPlaying: true,
    hasAudio: Boolean(decodedBuffers[scenes[0].id]),
    showSubtitles,
    audioLevel: 0.5,
    backgroundCanvas: safeRender3D(
      scenes[0].id,
      0,
      decodedBuffers[scenes[0].id] ? 0.6 : 0,
      sceneDurations[0]
    ),
    program,
  });

  // Schedule scene narration audio clips + continuous silent keep-alive bed
  const startAudioTime = audioCtx.currentTime + 0.15;
  const activeSources: AudioBufferSourceNode[] = [];
  if (hasDecodedAudio) {
    // Silent keep-alive prevents Chromium from dropping audio timestamps between clips
    const keepAlive = audioCtx.createBufferSource();
    keepAlive.buffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
    keepAlive.loop = true;
    const silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;
    keepAlive.connect(silentGain);
    silentGain.connect(dest);
    keepAlive.start(startAudioTime);
    keepAlive.stop(startAudioTime + totalDurationSec + 0.35);
    activeSources.push(keepAlive);
  }

  let cursorOffset = 0;
  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const buf = decodedBuffers[scene.id];
    if (buf) {
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(dest);
      src.start(startAudioTime + cursorOffset);
      activeSources.push(src);
    }
    cursorOffset += sceneDurations[i];
  }

  const stopAudioSources = () => {
    for (const s of activeSources) {
      try {
        s.stop();
      } catch {
        // ignore already stopped sources
      }
    }
  };

  recorder.start(500);
  const startWallMs = performance.now() + 150;
  const recordMaxPct = outputFormat === 'mp4' && !actualMime.toLowerCase().includes('mp4') ? 88 : 98;

  try {
    await new Promise<void>((resolve, reject) => {
      let rafId = 0;
      let intervalId = 0;
      let finished = false;
      let lastDrawMs = 0;

      const stopTimers = () => {
        finished = true;
        cancelAnimationFrame(rafId);
        window.clearInterval(intervalId);
      };

      const failEarly = (err: Error) => {
        if (finished) return;
        stopTimers();
        signal.removeEventListener('abort', onAbort);
        stopAudioSources();
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
        reject(err);
      };

      recorderErrorRef = failEarly;
      const onAbort = () => failEarly(new Error('Ekspor video dibatalkan.'));
      signal.addEventListener('abort', onAbort, { once: true });

      const drawTick = (fromInterval = false) => {
        if (finished) return;
        const nowMs = performance.now();
        // When rAF is actively firing, skip duplicate interval ticks
        if (fromInterval && nowMs - lastDrawMs < 55) return;
        lastDrawMs = nowMs;

        // Lock visual timeline to AudioContext clock when running for zero A/V drift
        const audioClockElapsed =
          audioCtx.state === 'running' ? audioCtx.currentTime - startAudioTime : NaN;
        const elapsedSec = Math.max(
          0,
          Number.isFinite(audioClockElapsed) && audioClockElapsed >= -0.05
            ? audioClockElapsed
            : (nowMs - startWallMs) / 1000
        );

        if (elapsedSec >= totalDurationSec) {
          stopTimers();
          signal.removeEventListener('abort', onAbort);
          onProgress({
            percent: outputFormat === 'mp4' && !actualMime.toLowerCase().includes('mp4') ? 88 : 99,
            currentSceneIndex: scenes.length - 1,
            totalScenes: scenes.length,
            label: 'Menyelesaikan perekaman video...',
          });
          resolve();
          return;
        }

        let acc = 0;
        let idx = 0;
        let localTime = 0;
        for (let i = 0; i < scenes.length; i++) {
          if (elapsedSec < acc + sceneDurations[i] || i === scenes.length - 1) {
            idx = i;
            localTime = Math.max(0, elapsedSec - acc);
            break;
          }
          acc += sceneDurations[i];
        }

        const simAudioLevel = decodedBuffers[scenes[idx].id]
          ? 0.55 + Math.sin(elapsedSec * 7.5) * 0.28
          : 0;
        const bg3d = safeRender3D(scenes[idx].id, localTime, simAudioLevel, sceneDurations[idx]);

        renderVideoFrame({
          ctx,
          scene: scenes[idx],
          sceneIndex: idx,
          totalScenes: scenes.length,
          sceneTimeSec: localTime,
          sceneDurationSec: sceneDurations[idx],
          media: exportMedia,
          isPlaying: true,
          hasAudio: Boolean(decodedBuffers[scenes[idx].id]),
          showSubtitles,
          audioLevel: 0.55 + Math.sin(elapsedSec * 7) * 0.25,
          backgroundCanvas: bg3d,
          program,
        });

        onProgress({
          percent: Math.min(
            recordMaxPct,
            Math.max(1, Math.round((elapsedSec / totalDurationSec) * recordMaxPct))
          ),
          currentSceneIndex: idx,
          totalScenes: scenes.length,
          label: `Merekam ${
            scenes[idx].kind === 'rule'
              ? `${
                  program === 'shisa-kanko'
                    ? 'Shisa Kanko'
                    : program === 'larangan'
                      ? 'Larangan'
                      : 'Adegan'
                } ${scenes[idx].indexLabel}`
              : scenes[idx].title
          }`,
        });

        if (!fromInterval) {
          rafId = requestAnimationFrame(() => drawTick(false));
        }
      };

      // Dual timer keeps export moving cleanly even when tab loses focus
      rafId = requestAnimationFrame(() => drawTick(false));
      intervalId = window.setInterval(() => drawTick(true), 66);
    });
  } catch (err) {
    stopAudioSources();
    stopCanvasTracks();
    await audioCtx.close().catch(() => {});
    throw err;
  }

  recorderErrorRef = null;
  stopAudioSources();
  if (recorder.state !== 'inactive') {
    try {
      recorder.requestData();
    } catch {
      // ignore
    }
    recorder.stop();
  }

  let finalBlob: Blob;
  try {
    finalBlob = await stopPromise;
  } finally {
    stopCanvasTracks();
    await audioCtx.close().catch(() => {});
  }

  const isAlreadyMp4 = actualMime.toLowerCase().includes('mp4');
  if (outputFormat === 'mp4' && !isAlreadyMp4) {
    try {
      const mp4Filename = `${baseFilename}.mp4`;
      const mp4Blob = await convertWebmBlobToMp4Chunked({
        blob: finalBlob,
        filename: mp4Filename,
        signal,
        onStatus: (percent, label) => {
          onProgress({
            percent,
            currentSceneIndex: scenes.length - 1,
            totalScenes: scenes.length,
            label,
          });
        },
      });
      if (mp4Blob.size > 1024) {
        onProgress({
          percent: 100,
          currentSceneIndex: scenes.length - 1,
          totalScenes: scenes.length,
          label: 'Video MP4 siap diunduh!',
        });
        return {
          blob: mp4Blob,
          mimeType: 'video/mp4',
          extension: 'mp4',
          filename: mp4Filename,
          sizeBytes: mp4Blob.size,
        };
      }
      throw new Error('Hasil konversi MP4 kosong.');
    } catch (convErr) {
      if (signal.aborted) throw new Error('Ekspor video dibatalkan.');
      const fallbackMsg =
        convErr instanceof Error ? convErr.message : 'Konversi MP4 tidak tersedia.';
      onProgress({
        percent: 100,
        currentSceneIndex: scenes.length - 1,
        totalScenes: scenes.length,
        label: 'Video WebM siap diunduh!',
      });
      return {
        blob: finalBlob,
        mimeType: actualMime,
        extension: 'webm',
        filename: `${baseFilename}.webm`,
        sizeBytes: finalBlob.size,
        warning: `${fallbackMsg} File disimpan dalam format WebM.`,
      };
    }
  }

  const ext = isAlreadyMp4 ? 'mp4' : 'webm';
  onProgress({
    percent: 100,
    currentSceneIndex: scenes.length - 1,
    totalScenes: scenes.length,
    label: `Video ${ext.toUpperCase()} siap diunduh!`,
  });

  return {
    blob: finalBlob,
    mimeType: isAlreadyMp4 ? 'video/mp4' : actualMime,
    extension: ext,
    filename: `${baseFilename}.${ext}`,
    sizeBytes: finalBlob.size,
  };
}
