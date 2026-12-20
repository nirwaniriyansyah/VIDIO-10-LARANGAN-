import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '2mb' }));

// Shared Gemini client for text & script structuring
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS narration
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ALLOWED_VOICES = new Set(['Charon', 'Kore', 'Zephyr', 'Puck', 'Fenrir']);
const ALLOWED_POSES = new Set(['intro', 'stop', 'present', 'inspect', 'caution', 'closing']);
const ALLOWED_ICONS = new Set([
  'shield',
  'wrench',
  'file-x',
  'smartphone',
  'lock',
  'flame',
  'wine',
  'alert',
  'trash',
  'megaphone',
  'truck',
  'crane',
  'ruler',
  'layers',
  'spark',
  'eye-off',
  'circle-stop',
  'check',
  'sparkles',
]);

function extractApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const upper = raw.toUpperCase();
  if (upper.includes('API_KEY_INVALID') || upper.includes('MISSING')) {
    return {
      status: 400,
      message: 'API key Gemini belum valid. Periksa pengaturan di panel Settings > Secrets.',
    };
  }
  if (upper.includes('PERMISSION_DENIED') || upper.includes('403')) {
    return {
      status: 403,
      message: 'Akses ditolak oleh layanan Gemini. Periksa API key Anda di panel Settings > Secrets.',
    };
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return {
      status: 429,
      message: 'Kuota API Gemini sedang penuh atau terbatas. Coba kembali beberapa saat lagi.',
    };
  }
  return {
    status: 500,
    message: raw || 'Terjadi gangguan pada server saat memproses permintaan AI.',
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/tts', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({
        error: 'API key Gemini belum terpasang. Periksa panel Settings > Secrets.',
      });
      return;
    }

    const body = req.body ?? {};
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const requestedVoice = typeof body.voice === 'string' ? body.voice : 'Puck';
    const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Puck';
    const style =
      typeof body.style === 'string' && body.style.trim().length > 0
        ? body.style.trim().slice(0, 350)
        : 'Narator seorang pemuda Indonesia berusia awal 20-an yang sangat energik, antusias, ramah, percaya diri, dan penuh semangat. Artikulasi sangat jernih, tempo lincah namun tetap tegas dan mudah diikuti seperti pembawa acara video edukasi K3 modern.';

    if (!text) {
      res.status(400).json({ error: 'Teks narasi tidak boleh kosong.' });
      return;
    }
    if (text.length > 1500) {
      res.status(400).json({ error: 'Teks narasi maksimal 1.500 karakter per adegan.' });
      return;
    }

    const createSpeechInteraction = (model: string) =>
      audioAi.interactions.create({
        model,
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'id-ID',
              voice,
            },
          ],
        },
        store: false,
      });

    let interaction;
    try {
      interaction = await createSpeechInteraction('gemini-3.8-flash-tts');
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (msg.includes('429') || msg.toUpperCase().includes('RESOURCE_EXHAUSTED')) {
        interaction = await createSpeechInteraction('gemini-3.8-flash-lite-tts');
      } else {
        throw primaryErr;
      }
    }

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({
        error: 'Model suara tidak mengembalikan data audio. Silakan coba kembali.',
      });
      return;
    }

    // Calculate exact duration from WAV fmt and data chunks
    const rawBuffer = Buffer.from(audio.data, 'base64');
    let sampleRate = 24000;
    let numChannels = 1;
    let bitsPerSample = 16;
    let dataSize = Math.max(0, rawBuffer.length - 44);
    let offset = 12;
    while (offset + 8 <= rawBuffer.length) {
      const chunkId = rawBuffer.toString('ascii', offset, offset + 4);
      const chunkSize = rawBuffer.readUInt32LE(offset + 4);
      if (chunkId === 'fmt ') {
        numChannels = rawBuffer.readUInt16LE(offset + 10);
        sampleRate = rawBuffer.readUInt32LE(offset + 12);
        bitsPerSample = rawBuffer.readUInt16LE(offset + 22);
      } else if (chunkId === 'data') {
        dataSize = Math.min(chunkSize, rawBuffer.length - offset - 8);
        break;
      }
      offset += 8 + chunkSize;
    }
    const byteRate = Math.max(1, sampleRate * numChannels * (bitsPerSample / 8));
    const durationSec = Math.max(1.0, Number((dataSize / byteRate).toFixed(2)));

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      durationSec,
    });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/script/adapt', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({
        error: 'API key Gemini belum terpasang. Periksa panel Settings > Secrets.',
      });
      return;
    }

    const body = req.body ?? {};
    const rawText = typeof body.rawText === 'string' ? body.rawText.trim() : '';
    const tone = typeof body.tone === 'string' ? body.tone.trim() : 'tegas dan edukatif';

    if (!rawText || rawText.length < 15) {
      res.status(400).json({ error: 'Tempel daftar larangan atau naskah minimal 15 karakter.' });
      return;
    }
    if (rawText.length > 8000) {
      res.status(400).json({ error: 'Teks terlalu panjang (maksimal 8.000 karakter).' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Anda adalah penulis naskah video sosialisasi K3 dan Quality Management (QM-GP) untuk PT TTRI. Tugas Anda mengubah daftar larangan atau dokumen SOP yang diberikan pengguna menjadi tepat 10 adegan larangan (jika kurang dari 10, tetap hasilkan sebanyak aturan yang tertulis, maksimal 10) dalam Bahasa Indonesia profesional dengan nada ' +
        tone +
        '. Buat setiap poin ringkas, mudah dibaca di layar video 16:9, serta naskah narasi suara (voiceover) yang mengalir alami selama 7–12 detik per aturan tanpa markdown atau emoji.',
      input: `Susun menjadi struktur JSON daftar larangan untuk video sosialisasi divisi QM-GP PT TTRI berdasarkan teks berikut:\n\n${rawText}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            rules: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: {
                    type: 'string',
                    description: 'Judul larangan singkat maksimal 8 kata, misal: Dilarang Bekerja Tanpa APD Lengkap',
                  },
                  shortRule: {
                    type: 'string',
                    description: 'Ringkasan 1 kalimat tegas untuk ditampilkan di kartu layar video (maksimal 120 karakter).',
                  },
                  subtitle: {
                    type: 'string',
                    description: 'Teks subtitle layar video yang selaras dengan narasi (maksimal 140 karakter).',
                  },
                  narration: {
                    type: 'string',
                    description: 'Naskah narasi suara profesional Bahasa Indonesia berdurasi 7-12 detik.',
                  },
                  severity: {
                    type: 'string',
                    enum: ['kritis', 'tinggi', 'waspada'],
                  },
                  pose: {
                    type: 'string',
                    enum: ['stop', 'present', 'inspect', 'caution'],
                  },
                  iconKey: {
                    type: 'string',
                    enum: [
                      'shield',
                      'wrench',
                      'file-x',
                      'smartphone',
                      'lock',
                      'flame',
                      'wine',
                      'alert',
                      'trash',
                      'megaphone',
                    ],
                  },
                },
                required: ['title', 'shortRule', 'subtitle', 'narration', 'severity', 'pose', 'iconKey'],
              },
            },
          },
          required: ['rules'],
        },
      },
      store: false,
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Model AI tidak mengembalikan naskah terstruktur.' });
      return;
    }

    const parsed = JSON.parse(jsonText) as {
      rules?: Array<{
        title?: string;
        shortRule?: string;
        subtitle?: string;
        narration?: string;
        severity?: string;
        pose?: string;
        iconKey?: string;
      }>;
    };

    const rules = (Array.isArray(parsed.rules) ? parsed.rules : []).slice(0, 10).map((item, idx) => ({
      title: String(item.title || `Larangan #${idx + 1}`).trim(),
      shortRule: String(item.shortRule || '').trim(),
      subtitle: String(item.subtitle || '').trim(),
      narration: String(item.narration || '').trim(),
      severity:
        item.severity === 'kritis' || item.severity === 'tinggi' || item.severity === 'waspada'
          ? item.severity
          : 'tinggi',
      pose: ALLOWED_POSES.has(String(item.pose)) ? String(item.pose) : 'stop',
      iconKey: ALLOWED_ICONS.has(String(item.iconKey)) ? String(item.iconKey) : 'alert',
    }));

    if (rules.length === 0) {
      res.status(502).json({ error: 'Tidak ada aturan yang dapat diekstrak dari teks tersebut.' });
      return;
    }

    res.json({ rules });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

const MAX_UPLOAD_BYTES = 200 * 1024 * 1024; // 200 MB total safety cap
const MAX_CHUNK_BYTES = 16 * 1024 * 1024; // 16 MB per chunk (well below 32 MB proxy limit)
const JOB_TTL_MS = 30 * 60 * 1000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ExportUploadJob {
  inPath: string;
  outPath: string;
  totalBytes: number;
  createdAt: number;
  filename: string;
  converting: boolean;
}

const exportJobs = new Map<string, ExportUploadJob>();

function sanitizeMp4Filename(raw: unknown): string {
  const base = typeof raw === 'string' ? raw.trim() : '';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_{2,}/g, '_').slice(0, 80);
  if (!cleaned) return 'PT_TTRI_QM_GP_Video.mp4';
  const withoutExt = cleaned.replace(/\.(mp4|webm)$/i, '');
  return `${withoutExt || 'PT_TTRI_QM_GP_Video'}.mp4`;
}

function cleanupJobFiles(jobId: string, inPath: string, outPath: string) {
  exportJobs.delete(jobId);
  fs.promises.unlink(inPath).catch(() => {});
  fs.promises.unlink(outPath).catch(() => {});
}

// Periodically expire abandoned chunked upload sessions
setInterval(() => {
  const now = Date.now();
  for (const [id, job] of exportJobs.entries()) {
    if (!job.converting && now - job.createdAt > JOB_TTL_MS) {
      cleanupJobFiles(id, job.inPath, job.outPath);
    }
  }
}, 5 * 60 * 1000).unref();

function runFfmpegAndSendMp4(
  inPath: string,
  outPath: string,
  downloadFilename: string,
  res: express.Response,
  cleanup: () => void
) {
  const args = [
    '-y',
    '-fflags',
    '+genpts',
    '-i',
    inPath,
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-vsync',
    'cfr',
    '-r',
    '30',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-ar',
    '44100',
    '-movflags',
    '+faststart',
    outPath,
  ];

  const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderrTail = '';
  proc.stderr.on('data', (chunk: Buffer) => {
    stderrTail = (stderrTail + chunk.toString()).slice(-1800);
  });

  const killTimer = setTimeout(() => {
    try {
      proc.kill('SIGKILL');
    } catch {
      // ignore
    }
  }, 180_000);

  res.on('close', () => {
    if (!res.writableEnded) {
      clearTimeout(killTimer);
      try {
        proc.kill('SIGKILL');
      } catch {
        // ignore
      }
      cleanup();
    }
  });

  proc.on('error', () => {
    clearTimeout(killTimer);
    cleanup();
    if (!res.headersSent) {
      res.status(500).json({ error: 'Konverter MP4 (FFmpeg) tidak tersedia di server.' });
    }
  });

  proc.on('close', (code) => {
    clearTimeout(killTimer);
    if (res.headersSent) {
      cleanup();
      return;
    }
    if (code !== 0 || !fs.existsSync(outPath)) {
      console.error('FFmpeg conversion failed:', stderrTail);
      cleanup();
      res.status(500).json({ error: 'Gagal mengonversi rekaman menjadi MP4.' });
      return;
    }

    const stat = fs.statSync(outPath);
    if (stat.size < 1024) {
      cleanup();
      res.status(500).json({ error: 'Hasil konversi MP4 kosong.' });
      return;
    }

    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);

    const readStream = fs.createReadStream(outPath);
    readStream.on('error', () => {
      cleanup();
      res.end();
    });
    readStream.on('close', cleanup);
    readStream.pipe(res);
  });
}

// Chunked MP4 conversion endpoints (avoids reverse-proxy body limits on long HD exports)
app.post('/api/export/mp4/init', (req, res) => {
  const jobId = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `ttri-in-${jobId}.webm`);
  const outPath = path.join(os.tmpdir(), `ttri-out-${jobId}.mp4`);
  const filename = sanitizeMp4Filename(req.body?.filename ?? req.query?.filename);
  try {
    fs.writeFileSync(inPath, Buffer.alloc(0));
  } catch {
    res.status(500).json({ error: 'Gagal menyiapkan ruang unggahan sementara di server.' });
    return;
  }
  exportJobs.set(jobId, {
    inPath,
    outPath,
    totalBytes: 0,
    createdAt: Date.now(),
    filename,
    converting: false,
  });
  res.json({ jobId, filename });
});

app.post('/api/export/mp4/chunk/:jobId', (req, res) => {
  const jobId = String(req.params.jobId || '');
  if (!UUID_REGEX.test(jobId)) {
    res.status(400).json({ error: 'ID sesi unggahan tidak valid.' });
    return;
  }
  const job = exportJobs.get(jobId);
  if (!job || job.converting) {
    res.status(404).json({ error: 'Sesi unggahan video tidak ditemukan atau sudah diproses.' });
    return;
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > MAX_CHUNK_BYTES) {
    res.status(413).json({ error: 'Ukuran potongan video melebihi batas unggahan.' });
    return;
  }

  let chunkBytes = 0;
  let aborted = false;
  const writeStream = fs.createWriteStream(job.inPath, { flags: 'a' });

  req.on('data', (chunk: Buffer) => {
    chunkBytes += chunk.length;
    job.totalBytes += chunk.length;
    if (chunkBytes > MAX_CHUNK_BYTES || job.totalBytes > MAX_UPLOAD_BYTES) {
      if (!aborted) {
        aborted = true;
        writeStream.destroy();
        cleanupJobFiles(jobId, job.inPath, job.outPath);
        if (!res.headersSent) {
          res.status(413).json({ error: 'Ukuran berkas rekaman melebihi batas 200 MB.' });
        }
        req.destroy();
      }
    }
  });

  req.on('error', () => {
    if (!aborted) {
      aborted = true;
      writeStream.destroy();
      if (!res.headersSent) {
        res.status(400).json({ error: 'Potongan video terputus saat diunggah.' });
      }
    }
  });

  writeStream.on('error', () => {
    if (!aborted) {
      aborted = true;
      cleanupJobFiles(jobId, job.inPath, job.outPath);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Gagal menulis potongan video di server.' });
      }
    }
  });

  writeStream.on('finish', () => {
    if (aborted) return;
    res.json({ ok: true, receivedBytes: chunkBytes, totalBytes: job.totalBytes });
  });

  req.pipe(writeStream);
});

app.post('/api/export/mp4/finish/:jobId', (req, res) => {
  const jobId = String(req.params.jobId || '');
  if (!UUID_REGEX.test(jobId)) {
    res.status(400).json({ error: 'ID sesi unggahan tidak valid.' });
    return;
  }
  const job = exportJobs.get(jobId);
  if (!job || job.converting) {
    res.status(404).json({ error: 'Sesi unggahan video tidak ditemukan atau sudah diproses.' });
    return;
  }
  if (job.totalBytes < 1024 || !fs.existsSync(job.inPath)) {
    cleanupJobFiles(jobId, job.inPath, job.outPath);
    res.status(400).json({ error: 'Data video rekaman kosong atau terlalu kecil.' });
    return;
  }

  job.converting = true;
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    cleanupJobFiles(jobId, job.inPath, job.outPath);
  };
  runFfmpegAndSendMp4(job.inPath, job.outPath, job.filename, res, cleanup);
});

app.delete('/api/export/mp4/:jobId', (req, res) => {
  const jobId = String(req.params.jobId || '');
  if (!UUID_REGEX.test(jobId)) {
    res.status(400).json({ error: 'ID sesi tidak valid.' });
    return;
  }
  const job = exportJobs.get(jobId);
  if (job && !job.converting) {
    cleanupJobFiles(jobId, job.inPath, job.outPath);
  }
  res.json({ ok: true });
});

// Single-POST MP4 conversion endpoint (kept for short clips & backwards compatibility)
app.post('/api/export/mp4', (req, res) => {
  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > MAX_UPLOAD_BYTES) {
    res.status(413).json({ error: 'Ukuran berkas rekaman melebihi batas 200 MB.' });
    return;
  }

  const jobId = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `ttri-in-${jobId}.webm`);
  const outPath = path.join(os.tmpdir(), `ttri-out-${jobId}.mp4`);
  const downloadFilename = sanitizeMp4Filename(req.query?.filename);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    fs.promises.unlink(inPath).catch(() => {});
    fs.promises.unlink(outPath).catch(() => {});
  };

  let receivedBytes = 0;
  let aborted = false;
  const writeStream = fs.createWriteStream(inPath);

  req.on('data', (chunk: Buffer) => {
    receivedBytes += chunk.length;
    if (receivedBytes > MAX_UPLOAD_BYTES && !aborted) {
      aborted = true;
      writeStream.destroy();
      cleanup();
      if (!res.headersSent) {
        res.status(413).json({ error: 'Ukuran berkas rekaman melebihi batas 200 MB.' });
      }
      req.destroy();
    }
  });

  req.on('error', () => {
    if (!aborted) {
      aborted = true;
      writeStream.destroy();
      cleanup();
      if (!res.headersSent) {
        res.status(400).json({ error: 'Unggahan rekaman video terputus.' });
      }
    }
  });

  writeStream.on('error', () => {
    if (!aborted) {
      aborted = true;
      cleanup();
      if (!res.headersSent) {
        res.status(500).json({ error: 'Gagal menyimpan berkas sementara di server.' });
      }
    }
  });

  writeStream.on('finish', () => {
    if (aborted) return;
    if (receivedBytes < 1024) {
      cleanup();
      res.status(400).json({ error: 'Data video rekaman kosong atau terlalu kecil.' });
      return;
    }
    runFfmpegAndSendMp4(inPath, outPath, downloadFilename, res, cleanup);
  });

  req.pipe(writeStream);
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PT TTRI QM-GP Studio running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
