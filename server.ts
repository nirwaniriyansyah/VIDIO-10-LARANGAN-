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

app.use(express.json({ limit: '25mb' }));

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

const QUOTA_EXCEEDED_MESSAGE = 'Kuota Gemini sedang terbatas. Silakan coba kembali nanti';

interface ParsedApiError {
  status: number;
  message: string;
  isQuota: boolean;
  isDailyQuota: boolean;
  isTransient: boolean;
  code: string;
}

function redactSecrets(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/(x-goog-api-key["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]');
}

function extractNumericStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const obj = err as Record<string, unknown>;
  for (const key of ['status', 'statusCode', 'code']) {
    const val = obj[key];
    if (typeof val === 'number' && val >= 400 && val <= 599) return val;
    if (typeof val === 'string') {
      const parsed = Number(val);
      if (Number.isInteger(parsed) && parsed >= 400 && parsed <= 599) return parsed;
    }
  }
  return null;
}

function extractApiError(err: unknown): ParsedApiError {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const sanitizedRaw = redactSecrets(rawMessage);
  const upper = sanitizedRaw.toUpperCase();
  const numericStatus = extractNumericStatus(err);

  const isDailyQuota =
    upper.includes('PER_DAY') ||
    upper.includes('DAILY') ||
    upper.includes('FREE_TIER') ||
    upper.includes('BILLING') ||
    upper.includes('QUOTA EXCEEDED') ||
    upper.includes('EXCEEDED YOUR CURRENT QUOTA');

  if (
    numericStatus === 429 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('TOO MANY REQUESTS') ||
    /\b429\b/.test(upper)
  ) {
    return {
      status: 429,
      message: QUOTA_EXCEEDED_MESSAGE,
      isQuota: true,
      isDailyQuota,
      isTransient: false,
      code: isDailyQuota ? 'DAILY_QUOTA_EXHAUSTED' : 'RESOURCE_EXHAUSTED',
    };
  }

  if (numericStatus === 401 || upper.includes('UNAUTHENTICATED') || /\b401\b/.test(upper)) {
    return {
      status: 401,
      message: 'Autentikasi API Gemini gagal. Periksa API key di panel Settings > Secrets.',
      isQuota: false,
      isDailyQuota: false,
      isTransient: false,
      code: 'UNAUTHENTICATED',
    };
  }

  if (numericStatus === 403 || upper.includes('PERMISSION_DENIED') || /\b403\b/.test(upper)) {
    return {
      status: 403,
      message: 'Akses ditolak oleh layanan Gemini. Periksa izin API key Anda di panel Settings > Secrets.',
      isQuota: false,
      isDailyQuota: false,
      isTransient: false,
      code: 'PERMISSION_DENIED',
    };
  }

  if (numericStatus === 404 || upper.includes('NOT_FOUND') || /\b404\b/.test(upper)) {
    return {
      status: 404,
      message: 'Model atau endpoint Gemini tidak ditemukan. Periksa konfigurasi model di server.',
      isQuota: false,
      isDailyQuota: false,
      isTransient: false,
      code: 'NOT_FOUND',
    };
  }

  if (
    numericStatus === 400 ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('INVALID_ARGUMENT') ||
    upper.includes('API KEY NOT VALID')
  ) {
    return {
      status: 400,
      message: upper.includes('API_KEY') || upper.includes('API KEY')
        ? 'API key Gemini belum valid. Periksa pengaturan di panel Settings > Secrets.'
        : 'Permintaan ke layanan Gemini tidak valid. Periksa isi brief, prompt, atau format lampiran.',
      isQuota: false,
      isDailyQuota: false,
      isTransient: false,
      code: upper.includes('API_KEY') ? 'API_KEY_INVALID' : 'INVALID_ARGUMENT',
    };
  }

  if (numericStatus === 413 || upper.includes('PAYLOAD TOO LARGE') || upper.includes('ENTITY.TOO.LARGE')) {
    return {
      status: 413,
      message: 'Ukuran data atau lampiran terlalu besar untuk diproses sekaligus.',
      isQuota: false,
      isDailyQuota: false,
      isTransient: false,
      code: 'PAYLOAD_TOO_LARGE',
    };
  }

  if (
    numericStatus === 503 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('OVERLOADED') ||
    /\b503\b/.test(upper)
  ) {
    return {
      status: 503,
      message: 'Layanan Gemini sedang sibuk sementara. Silakan coba kembali beberapa saat lagi.',
      isQuota: false,
      isDailyQuota: false,
      isTransient: true,
      code: 'UNAVAILABLE',
    };
  }

  if (
    numericStatus === 502 ||
    numericStatus === 504 ||
    upper.includes('DEADLINE_EXCEEDED') ||
    upper.includes('TIMEOUT') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('FETCH FAILED')
  ) {
    return {
      status: numericStatus === 504 || upper.includes('TIMEOUT') ? 504 : 502,
      message: 'Koneksi ke layanan Gemini mengalami gangguan sementara. Silakan coba kembali.',
      isQuota: false,
      isDailyQuota: false,
      isTransient: true,
      code: 'UPSTREAM_TRANSIENT',
    };
  }

  return {
    status: numericStatus === 500 ? 500 : 500,
    message: 'Terjadi gangguan pada server saat memproses permintaan AI. Silakan coba kembali.',
    isQuota: false,
    isDailyQuota: false,
    isTransient: true,
    code: 'INTERNAL_ERROR',
  };
}

function logGeminiError(
  endpoint: string,
  context: Record<string, unknown>,
  err: unknown,
  parsed: ParsedApiError
) {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  console.error(
    JSON.stringify({
      scope: 'gemini-api',
      timestamp: new Date().toISOString(),
      endpoint,
      ...context,
      status: parsed.status,
      code: parsed.code,
      isQuota: parsed.isQuota,
      isDailyQuota: parsed.isDailyQuota,
      detail: redactSecrets(rawMessage).slice(0, 400),
    })
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function callGeminiWithRetry<T>(
  endpoint: string,
  context: Record<string, unknown>,
  fn: () => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number } = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 700;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const parsed = extractApiError(err);
      logGeminiError(endpoint, { ...context, attempt: attempt + 1 }, err, parsed);

      // Never retry quota exhaustion (429) or non-transient 4xx errors
      if (!parsed.isTransient || parsed.isQuota || attempt >= maxRetries) {
        throw err;
      }

      await sleep(baseDelayMs * Math.pow(2, attempt));
    }
  }
  throw lastErr;
}

const TEXT_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'] as const;
const modelCooldownUntil = new Map<string, number>();

function parseRetryDelayMs(err: unknown, isDailyQuota: boolean): number {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const match = raw.match(/retry\s+in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (match && (match[1] || match[2] || match[3])) {
    const hours = Number(match[1] || 0);
    const minutes = Number(match[2] || 0);
    const seconds = Number(match[3] || 0);
    const totalMs = (hours * 3600 + minutes * 60 + seconds) * 1000;
    if (Number.isFinite(totalMs) && totalMs > 0) {
      return Math.min(Math.max(totalMs, 60_000), 6 * 60 * 60 * 1000);
    }
  }
  return isDailyQuota ? 15 * 60 * 1000 : 60_000;
}

async function runTextModelWithFallback<T>(
  endpoint: string,
  context: Record<string, unknown>,
  invoke: (model: string) => Promise<T>
): Promise<{ result: T; modelUsed: string }> {
  const now = Date.now();
  const activeModels = TEXT_MODELS.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  const candidates = activeModels.length > 0 ? activeModels : [TEXT_MODELS[TEXT_MODELS.length - 1]];
  let lastErr: unknown;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    try {
      const result = await callGeminiWithRetry(
        endpoint,
        { ...context, model, ...(i > 0 ? { fallbackFrom: candidates[i - 1] } : {}) },
        () => invoke(model),
        { maxRetries: 1, baseDelayMs: 600 }
      );
      return { result, modelUsed: model };
    } catch (err) {
      lastErr = err;
      const parsed = extractApiError(err);
      if (parsed.isQuota) {
        const cooldownMs = parseRetryDelayMs(err, parsed.isDailyQuota);
        modelCooldownUntil.set(model, Date.now() + cooldownMs);
        if (i < candidates.length - 1) {
          continue;
        }
      }
      throw err;
    }
  }

  throw lastErr;
}

function parseJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;

  try {
    const val = JSON.parse(cleaned);
    return val && typeof val === 'object' && !Array.isArray(val)
      ? (val as Record<string, unknown>)
      : null;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const val = JSON.parse(cleaned.slice(start, end + 1));
        return val && typeof val === 'object' && !Array.isArray(val)
          ? (val as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    }
    return null;
  }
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
      interaction = await callGeminiWithRetry(
        '/api/tts',
        { model: 'gemini-3.8-flash-tts', voice },
        () => createSpeechInteraction('gemini-3.8-flash-tts'),
        { maxRetries: 1, baseDelayMs: 600 }
      );
    } catch (primaryErr) {
      const parsedPrimary = extractApiError(primaryErr);
      if (parsedPrimary.isQuota && !parsedPrimary.isDailyQuota) {
        interaction = await callGeminiWithRetry(
          '/api/tts',
          { model: 'gemini-3.8-flash-lite-tts', voice, fallbackFrom: 'gemini-3.8-flash-tts' },
          () => createSpeechInteraction('gemini-3.8-flash-lite-tts'),
          { maxRetries: 0 }
        );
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
    const parsed = extractApiError(err);
    logGeminiError('/api/tts', { stage: 'response' }, err, parsed);
    res.status(parsed.status).json({ error: parsed.message });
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

    const { result: interaction } = await runTextModelWithFallback(
      '/api/script/adapt',
      {},
      (model) =>
        ai.interactions.create({
          model,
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
      })
    );

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Model AI tidak mengembalikan naskah terstruktur.' });
      return;
    }

    const parsed = parseJsonObject(jsonText) as {
      rules?: Array<{
        title?: string;
        shortRule?: string;
        subtitle?: string;
        narration?: string;
        severity?: string;
        pose?: string;
        iconKey?: string;
      }>;
    } | null;

    if (!parsed) {
      console.error(
        JSON.stringify({
          scope: 'gemini-api',
          timestamp: new Date().toISOString(),
          endpoint: '/api/script/adapt',
          code: 'INVALID_JSON_OUTPUT',
          detail: redactSecrets(jsonText).slice(0, 240),
        })
      );
      res.status(502).json({ error: 'Format respons naskah dari AI tidak valid. Silakan coba kembali.' });
      return;
    }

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
    const parsed = extractApiError(err);
    logGeminiError('/api/script/adapt', { stage: 'response' }, err, parsed);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

interface AdminPromptMeta {
  title: string;
  mission: string;
  outputFocus: string;
}

const AI_ADMIN_PROMPTS: Record<string, AdminPromptMeta> = {
  'brief-planner': {
    title: 'Admin AI 01 — Perencana Brief & Kebijakan K3',
    mission:
      'Menyusun fondasi strategi dan brief produksi video edukasi K3 PT TTRI QM-GP Studio agar tepat sasaran bagi operator lapangan dan manajemen.',
    outputFocus:
      'deliverables berisi 3–5 poin objektif, target audiens, pesan kunci K3, dan ruang lingkup adegan.',
  },
  'script-writer': {
    title: 'Admin AI 02 — Penulis Naskah & Dialog Dua Bahasa',
    mission:
      'Meninjau dan mengarahkan kualitas naskah narasi Bahasa Indonesia serta subtitle Mandarin (中文) agar ringkas, tegas, sopan, dan mudah dipahami.',
    outputFocus:
      'deliverables berisi evaluasi alur pembuka–inti–penutup serta contoh penyempurnaan kalimat kunci Indonesia/中文.',
  },
  'visual-director': {
    title: 'Admin AI 03 — Pengarah Visual & Prompt 3D',
    mission:
      'Menetapkan arahan visual kartun 3D modern bergaya industrial Pixar-3D untuk PT TTRI, termasuk konsistensi maskot ber-APD, tata letak gudang modern, dan kesesuaian bentuk alat/penyangga aktual.',
    outputFocus:
      'deliverables berisi arahan prompt gambar/3D untuk adegan utama, konsistensi warna & APD, dan catatan framing 16:9.',
  },
  'audio-director': {
    title: 'Admin AI 04 — Sutradara Audio & Voiceover',
    mission:
      'Mengatur strategi suara narator pemuda Indonesia yang energik & tegas (voice preset seperti Puck/Charon), tempo baca, penekanan larangan kritis, dan keseimbangan jeda subtitle.',
    outputFocus:
      'deliverables berisi arahan intonasi per bagian, estimasi durasi realistis, dan panduan sinkronisasi audio-visual.',
  },
  'qa-auditor': {
    title: 'Admin AI 05 — Auditor Kualitas, K3 & Kepatuhan',
    mission:
      'Mengaudit secara objektif kesiapan naskah, visual, audio, kejelasan istilah K3, dan potensi salah tafsir sebelum masuk tahap rilis.',
    outputFocus:
      'deliverables berisi hasil audit tiap aspek (K3, konsistensi visual, naskah ganda, audio) dan warnings berisi hal nyata yang perlu dicek/direvisi Administrator.',
  },
  'release-coordinator': {
    title: 'Admin AI 06 — Koordinator Rilis & Kesiapan Render',
    mission:
      'Menyusun paket final serah-terima produksi kepada Administrator QM-GP Studio untuk disetujui, dirender ke MP4 1280x720, dan didistribusikan ke TV pabrik/WhatsApp.',
    outputFocus:
      'deliverables berisi spesifikasi teknis ekspor, standar penamaan berkas, dan rencana distribusi internal.',
  },
};

const ALLOWED_ADMIN_IDS = new Set(Object.keys(AI_ADMIN_PROMPTS));

app.post('/api/ai-admins/step', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({
        error: 'API key Gemini belum terpasang. Periksa panel Settings > Secrets.',
      });
      return;
    }

    const body = req.body ?? {};
    const adminId = typeof body.adminId === 'string' ? body.adminId.trim() : '';
    if (!ALLOWED_ADMIN_IDS.has(adminId)) {
      res.status(400).json({ error: 'ID Admin AI tidak dikenali.' });
      return;
    }

    const programTitle =
      typeof body.programTitle === 'string' && body.programTitle.trim()
        ? body.programTitle.trim().slice(0, 140)
        : 'Video Sosialisasi K3 QM-GP Studio';
    const brief =
      typeof body.brief === 'string' ? body.brief.trim().slice(0, 1800) : '';
    const revisionNote =
      typeof body.revisionNote === 'string' ? body.revisionNote.trim().slice(0, 1200) : '';
    const voiceName =
      typeof body.voiceName === 'string' ? body.voiceName.trim().slice(0, 60) : 'Puck';
    const readyAudioCount = Number.isFinite(Number(body.readyAudioCount))
      ? Math.max(0, Math.round(Number(body.readyAudioCount)))
      : 0;
    const totalDurationSec = Number.isFinite(Number(body.totalDurationSec))
      ? Math.max(0, Math.round(Number(body.totalDurationSec)))
      : 0;
    const showSubtitles = Boolean(body.showSubtitles);

    const rawScenes = Array.isArray(body.scenes) ? body.scenes.slice(0, 20) : [];
    const sceneLines = rawScenes
      .map((s: unknown, i: number) => {
        const item = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
        const label = String(item.indexLabel ?? String(i + 1).padStart(2, '0')).slice(0, 10);
        const title = String(item.title ?? '').trim().slice(0, 120);
        const narration = String(item.narration ?? '').trim().slice(0, 220);
        const hasZh = Boolean(item.hasZh);
        const hasCustomVisual = Boolean(item.hasCustomVisual);
        return `- [${label}] ${title} | zh:${hasZh ? 'ya' : 'tidak'} | visual:${hasCustomVisual ? 'khusus' : 'standar'} | narasi: "${narration}"`;
      })
      .join('\n');

    const rawPrev = Array.isArray(body.previousOutputs) ? body.previousOutputs.slice(0, 6) : [];
    const prevContext = rawPrev
      .map((p: unknown) => {
        const item = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
        const name = String(item.name ?? item.adminId ?? '').slice(0, 80);
        const status = String(item.status ?? '').slice(0, 30);
        const summary = String(item.summary ?? '').trim().slice(0, 360);
        return summary ? `- ${name} (${status}): ${summary}` : '';
      })
      .filter(Boolean)
      .join('\n');

    const meta = AI_ADMIN_PROMPTS[adminId];
    const customPrompt =
      typeof body.customPrompt === 'string' ? body.customPrompt.trim().slice(0, 2400) : '';

    const ALLOWED_IMG_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
    const rawAttachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 6) : [];

    type MediaBlock = {
      type: 'image' | 'video' | 'document';
      mime_type: string;
      data: string;
    };
    const mediaBlocks: MediaBlock[] = [];
    const attachmentSummaries: string[] = [];
    const documentTexts: string[] = [];

    for (const raw of rawAttachments) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const name = String(item.name ?? 'lampiran').trim().slice(0, 140);
      const mimeType = String(item.mimeType ?? '').trim().toLowerCase();
      const base64Data = typeof item.base64Data === 'string' ? item.base64Data.trim() : '';
      const textContent = typeof item.textContent === 'string' ? item.textContent.trim().slice(0, 12000) : '';
      const metaNote = typeof item.metaNote === 'string' ? item.metaNote.trim().slice(0, 240) : '';
      const isFramePreview = Boolean(item.isFramePreview);

      if (base64Data && base64Data.length <= 12_000_000) {
        if (ALLOWED_IMG_MIMES.has(mimeType)) {
          mediaBlocks.push({ type: 'image', mime_type: mimeType, data: base64Data });
          attachmentSummaries.push(
            `- ${name} (${isFramePreview ? 'cuplikan frame video' : 'foto referensi'}, ${mimeType}${metaNote ? `; ${metaNote}` : ''})`
          );
          continue;
        }
        if (mimeType === 'application/pdf') {
          mediaBlocks.push({ type: 'document', mime_type: 'application/pdf', data: base64Data });
          attachmentSummaries.push(`- ${name} (dokumen PDF${metaNote ? `; ${metaNote}` : ''})`);
          continue;
        }
        if (ALLOWED_VIDEO_MIMES.has(mimeType)) {
          mediaBlocks.push({ type: 'video', mime_type: mimeType, data: base64Data });
          attachmentSummaries.push(`- ${name} (video referensi ${mimeType}${metaNote ? `; ${metaNote}` : ''})`);
          continue;
        }
      }

      if (textContent) {
        documentTexts.push(`[Isi Dokumen: ${name}]\n${textContent}`);
        attachmentSummaries.push(`- ${name} (dokumen teks${metaNote ? `; ${metaNote}` : ''})`);
      } else {
        attachmentSummaries.push(
          `- ${name} (file terlampir${metaNote ? `; ${metaNote}` : ''})`
        );
      }
    }

    const promptLines = [
      `Program Video: ${programTitle}`,
      `Brief & Arahan Produksi Divisi: ${brief || '(Belum diisi khusus)'}`,
      customPrompt
        ? `\nPROMPT TAMBAHAN ADMINISTRATOR (OPSIONAL — IKUTI BILA RELEVAN):\n"${customPrompt}"`
        : '',
      attachmentSummaries.length > 0
        ? `\nLampiran Referensi Divisi (${attachmentSummaries.length} file):\n${attachmentSummaries.join('\n')}`
        : '',
      documentTexts.length > 0 ? `\n${documentTexts.join('\n\n')}` : '',
      `\nStatus Teknis Saat Ini: ${rawScenes.length} adegan, ${readyAudioCount}/${rawScenes.length} audio narasi siap, estimasi durasi ${totalDurationSec} detik, suara: ${voiceName}, subtitle ganda: ${showSubtitles ? 'aktif' : 'nonaktif'}.`,
      '',
      'Daftar Adegan Aktual:',
      sceneLines || '- (Tidak ada daftar adegan dikirim)',
      prevContext ? `\nRingkasan Hasil Admin AI Sebelumnya:\n${prevContext}` : '',
      revisionNote
        ? `\nINSTRUKSI REVISI DARI ADMINISTRATOR (WAJIB DITINDAKLANJUTI SECARA SPESIFIK):\n"${revisionNote}"`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const interactionInput =
      mediaBlocks.length > 0
        ? [...mediaBlocks, { type: 'text' as const, text: promptLines }]
        : promptLines;

    const runInteraction = async (model: string) =>
      ai.interactions.create({
        model,
        system_instruction: [
          `Anda adalah ${meta.title} pada platform produksi video perusahaan **QM-GP Studio** milik PT Tsingjian Technology Research Indonesia (PT TTRI).`,
          `Tugas utama: ${meta.mission}`,
          `Fokus keluaran: ${meta.outputFocus}`,
          'Aturan wajib:',
          '1. Gunakan Bahasa Indonesia profesional, lugas, praktis, dan langsung merujuk pada data adegan/brief/prompt/lampiran aktual yang diberikan.',
          '2. Jika ada lampiran foto, frame video, atau dokumen referensi, jadikan acuan nyata (sebutkan detail penting yang terlihat/terbaca).',
          '3. Jangan mengarang angka skor persentase palsu, metrik server fiktif, atau klaim fitur yang tidak ada.',
          '4. Bila ada instruksi revisi dari Administrator, jelaskan dengan tegas penyesuaian apa yang sudah diperbarui.',
          '5. Isi SELURUH properti JSON secara lengkap dan nyata (dilarang mengisi "..." atau array kosong pada deliverables/highlights/checklist).',
        ].join('\n'),
        input: interactionInput,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: {
                type: 'string',
                description: 'Ringkasan eksekutif 2-3 kalimat padat yang merujuk data aktual.',
              },
              deliverables: {
                type: 'array',
                items: { type: 'string' },
                description: 'Minimal 3 hingga 5 butir keluaran prosedur konkret sesuai peran Admin AI.',
              },
              highlights: {
                type: 'array',
                items: { type: 'string' },
                description: '2-3 kekuatan atau hal yang sudah siap.',
              },
              warnings: {
                type: 'array',
                items: { type: 'string' },
                description: '0-4 risiko atau catatan evaluasi jujur untuk dicek Administrator.',
              },
              checklist: {
                type: 'array',
                items: { type: 'string' },
                description: '3-4 butir checklist verifikasi bagi Administrator.',
              },
              nextAction: {
                type: 'string',
                description: '1 kalimat tindak lanjut singkat.',
              },
            },
            required: ['summary', 'deliverables', 'highlights', 'warnings', 'checklist', 'nextAction'],
          },
        },
        store: false,
      });

    const toList = (val: unknown, max: number) =>
      Array.isArray(val)
        ? val
            .map((v) => String(v ?? '').trim())
            .filter(Boolean)
            .slice(0, max)
        : [];

    let parsed: Record<string, unknown> | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const { result: interaction } = await runTextModelWithFallback(
        '/api/ai-admins/step',
        { adminId, schemaAttempt: attempt + 1 },
        runInteraction
      );
      const jsonText = interaction.output_text?.trim();
      if (!jsonText) continue;
      const candidate = parseJsonObject(jsonText);
      if (!candidate) {
        console.error(
          JSON.stringify({
            scope: 'gemini-api',
            timestamp: new Date().toISOString(),
            endpoint: '/api/ai-admins/step',
            adminId,
            code: 'INVALID_JSON_OUTPUT',
            schemaAttempt: attempt + 1,
            detail: redactSecrets(jsonText).slice(0, 240),
          })
        );
        continue;
      }
      const candSummary = String(candidate.summary ?? '').trim();
      const candDeliverables = toList(candidate.deliverables, 6);
      if (candSummary && candSummary !== '...' && candDeliverables.length > 0) {
        parsed = candidate;
        break;
      }
      if (!parsed) parsed = candidate;
    }

    if (!parsed) {
      res.status(502).json({ error: `${meta.title} tidak mengembalikan hasil terstruktur yang valid.` });
      return;
    }

    const output = {
      summary: String(parsed.summary ?? '').trim() || 'Analisis selesai tanpa ringkasan.',
      deliverables: toList(parsed.deliverables, 6),
      highlights: toList(parsed.highlights, 5),
      warnings: toList(parsed.warnings, 5),
      checklist: toList(parsed.checklist, 6),
      nextAction:
        String(parsed.nextAction ?? '').trim() ||
        'Silakan evaluasi hasil ini lalu setujui atau ajukan revisi.',
    };

    res.json({
      adminId,
      output,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const parsed = extractApiError(err);
    logGeminiError('/api/ai-admins/step', { stage: 'response' }, err, parsed);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

app.post('/api/projects/generate-scenes', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({
        error: 'API key Gemini belum terpasang. Periksa panel Settings > Secrets.',
      });
      return;
    }

    const body = req.body ?? {};
    const projectId =
      typeof body.projectId === 'string' && body.projectId.trim()
        ? body.projectId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60)
        : `proj-${Date.now().toString(36)}`;
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
    const division =
      typeof body.division === 'string' && body.division.trim()
        ? body.division.trim().slice(0, 120)
        : 'Divisi QM-GP PT TTRI';
    const targetDurationSec = Math.max(30, Math.min(300, Number(body.targetDurationSec) || 120));
    const brief = typeof body.brief === 'string' ? body.brief.trim().slice(0, 2000) : '';
    const customPrompt =
      typeof body.customPrompt === 'string' ? body.customPrompt.trim().slice(0, 2000) : '';

    if (title.length < 3) {
      res.status(400).json({ error: 'Judul proyek video minimal 3 karakter.' });
      return;
    }

    const ruleCount = targetDurationSec <= 75 ? 4 : targetDurationSec <= 135 ? 6 : 8;
    const targetTotalScenes = ruleCount + 2; // intro + core points + closing
    const perSceneSec = Math.max(7, Math.min(18, Math.round(targetDurationSec / targetTotalScenes)));

    const ALLOWED_IMG_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
    const rawAttachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 6) : [];
    const mediaBlocks: Array<{ type: 'image' | 'video' | 'document'; mime_type: string; data: string }> = [];
    const documentTexts: string[] = [];
    const attachmentNames: string[] = [];

    for (const raw of rawAttachments) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const name = String(item.name ?? 'lampiran').trim().slice(0, 140);
      const mimeType = String(item.mimeType ?? '').trim().toLowerCase();
      const base64Data = typeof item.base64Data === 'string' ? item.base64Data.trim() : '';
      const textContent =
        typeof item.textContent === 'string' ? item.textContent.trim().slice(0, 12000) : '';
      if (base64Data && base64Data.length <= 12_000_000) {
        if (ALLOWED_IMG_MIMES.has(mimeType)) {
          mediaBlocks.push({ type: 'image', mime_type: mimeType, data: base64Data });
          attachmentNames.push(name);
          continue;
        }
        if (mimeType === 'application/pdf') {
          mediaBlocks.push({ type: 'document', mime_type: 'application/pdf', data: base64Data });
          attachmentNames.push(name);
          continue;
        }
        if (ALLOWED_VIDEO_MIMES.has(mimeType)) {
          mediaBlocks.push({ type: 'video', mime_type: mimeType, data: base64Data });
          attachmentNames.push(name);
          continue;
        }
      }
      if (textContent) {
        documentTexts.push(`[Isi Dokumen: ${name}]\n${textContent}`);
        attachmentNames.push(name);
      }
    }

    const promptText = [
      `Buat rancangan video edukasi/sosialisasi BARU dari nol untuk platform QM-GP Studio PT TTRI:`,
      `Judul Proyek: ${title}`,
      `Divisi / Area: ${division}`,
      `Target Durasi Total: sekitar ${targetDurationSec} detik (${targetTotalScenes} adegan: 1 intro + ${ruleCount} poin inti + 1 penutup, rata-rata ±${perSceneSec} detik per adegan)`,
      brief ? `Brief & Arahan Produksi: ${brief}` : '',
      customPrompt ? `Prompt Tambahan Administrator: ${customPrompt}` : '',
      attachmentNames.length > 0 ? `Lampiran Referensi: ${attachmentNames.join(', ')}` : '',
      documentTexts.length > 0 ? `\n${documentTexts.join('\n\n')}` : '',
      '',
      'Pastikan seluruh adegan benar-benar baru dan khusus membahas topik proyek di atas (bukan menyalin "10 Larangan" atau "Shisa Kanko" kecuali diminta). Sertakan judul singkat Bahasa Indonesia, terjemahan ringkas Bahasa Mandarin (中文), subtitle dua bahasa, serta naskah voiceover yang energik, jelas, dan alami tanpa markdown atau emoji.',
    ]
      .filter(Boolean)
      .join('\n');

    const inputPayload =
      mediaBlocks.length > 0 ? [...mediaBlocks, { type: 'text' as const, text: promptText }] : promptText;

    const { result: interaction, modelUsed } = await runTextModelWithFallback(
      '/api/projects/generate-scenes',
      { projectId, targetTotalScenes },
      (model) =>
        ai.interactions.create({
          model,
          system_instruction:
            'Anda adalah Produser & Penulis Naskah Video Edukasi Korporat di QM-GP Studio milik PT Tsingjian Technology Research Indonesia (PT TTRI). Susun storyboard lengkap dalam format JSON ketat berisi tepat 1 adegan pembuka (intro), beberapa adegan poin inti (rule), dan 1 adegan penutup (closing). Semua kalimat Bahasa Indonesia harus tegas, profesional, ramah operator lapangan, disertai padanan Bahasa Mandarin (中文) yang akurat dan ringkas.',
          input: inputPayload,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                scenes: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      kind: { type: 'string', enum: ['intro', 'rule', 'closing'] },
                      kicker: { type: 'string', description: 'Label singkat di atas judul, misal: Poin 01 atau Pembuka' },
                      title: { type: 'string', description: 'Judul adegan singkat maksimal 8 kata.' },
                      shortRule: { type: 'string', description: 'Ringkasan 1 kalimat tegas untuk layar video (maks 120 karakter).' },
                      zhText: { type: 'string', description: 'Judul ringkas dalam Bahasa Mandarin.' },
                      subtitle: { type: 'string', description: 'Subtitle Bahasa Indonesia selaras narasi (maks 140 karakter).' },
                      zhSubtitle: { type: 'string', description: 'Subtitle Bahasa Mandarin yang sesuai.' },
                      narration: { type: 'string', description: 'Naskah voiceover Bahasa Indonesia alami berdurasi 7-15 detik tanpa emoji.' },
                      severity: { type: 'string', enum: ['info', 'kritis', 'tinggi', 'waspada'] },
                      pose: { type: 'string', enum: ['intro', 'stop', 'present', 'inspect', 'caution', 'closing'] },
                      iconKey: {
                        type: 'string',
                        enum: [
                          'shield', 'wrench', 'file-x', 'smartphone', 'lock', 'flame',
                          'wine', 'alert', 'trash', 'megaphone', 'truck', 'crane',
                          'ruler', 'layers', 'spark', 'eye-off', 'circle-stop', 'check', 'sparkles',
                        ],
                      },
                      defaultDurationSec: { type: 'integer', description: 'Estimasi durasi detik antara 6 hingga 18.' },
                    },
                    required: [
                      'kind',
                      'kicker',
                      'title',
                      'shortRule',
                      'zhText',
                      'subtitle',
                      'zhSubtitle',
                      'narration',
                      'severity',
                      'pose',
                      'iconKey',
                      'defaultDurationSec',
                    ],
                  },
                },
              },
              required: ['scenes'],
            },
          },
          store: false,
        })
    );

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Model AI tidak mengembalikan daftar adegan proyek baru.' });
      return;
    }

    const parsed = parseJsonObject(jsonText) as { scenes?: Array<Record<string, unknown>> } | null;
    if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
      res.status(502).json({ error: 'Format adegan dari AI tidak valid. Silakan coba kembali.' });
      return;
    }

    const rawList = parsed.scenes.slice(0, 12);
    const total = rawList.length;
    const ruleTotal = Math.max(1, total - 2);
    let ruleCounter = 0;

    const scenes = rawList.map((item, idx) => {
      const forcedKind =
        idx === 0 ? 'intro' : idx === total - 1 ? 'closing' : 'rule';
      if (forcedKind === 'rule') ruleCounter++;
      const indexLabel =
        forcedKind === 'intro'
          ? '00'
          : forcedKind === 'closing'
            ? String(ruleTotal + 1).padStart(2, '0')
            : String(ruleCounter).padStart(2, '0');
      const severityRaw = String(item.severity ?? 'info');
      const severity =
        severityRaw === 'info' ||
        severityRaw === 'kritis' ||
        severityRaw === 'tinggi' ||
        severityRaw === 'waspada'
          ? severityRaw
          : forcedKind === 'rule'
            ? 'tinggi'
            : 'info';
      const poseRaw = String(item.pose ?? (forcedKind === 'intro' ? 'intro' : forcedKind === 'closing' ? 'closing' : 'present'));
      const pose = ALLOWED_POSES.has(poseRaw)
        ? poseRaw
        : forcedKind === 'intro'
          ? 'intro'
          : forcedKind === 'closing'
            ? 'closing'
            : 'present';
      const iconRaw = String(item.iconKey ?? 'sparkles');
      const iconKey = ALLOWED_ICONS.has(iconRaw) ? iconRaw : forcedKind === 'closing' ? 'check' : 'shield';
      const dur = Math.max(6, Math.min(18, Math.round(Number(item.defaultDurationSec) || perSceneSec)));

      return {
        id: `${projectId}-s${String(idx + 1).padStart(2, '0')}`,
        indexLabel,
        kind: forcedKind,
        kicker:
          String(item.kicker ?? '').trim() ||
          (forcedKind === 'intro'
            ? division
            : forcedKind === 'closing'
              ? 'Penutup'
              : `Poin ${indexLabel} dari ${String(ruleTotal).padStart(2, '0')}`),
        title: String(item.title ?? '').trim() || `${title} — Bagian ${idx + 1}`,
        shortRule: String(item.shortRule ?? '').trim(),
        zhText: String(item.zhText ?? '').trim() || undefined,
        subtitle: String(item.subtitle ?? '').trim(),
        zhSubtitle: String(item.zhSubtitle ?? '').trim() || undefined,
        narration: String(item.narration ?? '').trim(),
        severity,
        pose,
        iconKey,
        defaultDurationSec: dur,
      };
    });

    res.json({
      projectId,
      scenes,
      modelUsed,
    });
  } catch (err) {
    const parsed = extractApiError(err);
    logGeminiError('/api/projects/generate-scenes', { stage: 'response' }, err, parsed);
    res.status(parsed.status).json({ error: parsed.message });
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

// Ensure unknown API endpoints always return JSON 404 (never HTML SPA fallback)
app.all(/^\/api(?:\/.*)?$/, (req, res) => {
  res.status(404).json({
    error: `Endpoint API tidak ditemukan: ${req.method} ${req.path}`,
  });
});

// Ensure Express/body-parser errors on API routes return JSON instead of HTML stack traces
app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  const errObj = err && typeof err === 'object' ? (err as Record<string, unknown>) : {};
  const errType = String(errObj.type ?? '');
  const isApi = req.path.startsWith('/api');

  if (!isApi && !errType) {
    next(err);
    return;
  }

  if (errType === 'entity.parse.failed') {
    res.status(400).json({ error: 'Format JSON permintaan tidak valid.' });
    return;
  }
  if (errType === 'entity.too.large') {
    res.status(413).json({
      error: 'Ukuran data atau lampiran melebihi batas unggahan server (25 MB).',
    });
    return;
  }

  const parsed = extractApiError(err);
  logGeminiError(req.path, { stage: 'express-middleware', method: req.method }, err, parsed);
  if (!res.headersSent) {
    res.status(parsed.status).json({ error: parsed.message });
  }
});

async function startServer() {
  const videosDir = isProduction
    ? path.resolve(process.cwd(), 'dist/videos')
    : path.resolve(process.cwd(), 'public/videos');
  app.use(
    '/videos',
    express.static(videosDir, {
      setHeaders: (res, filePath) => {
        if (filePath.toLowerCase().endsWith('.mp4')) {
          res.setHeader('Content-Type', 'video/mp4');
          res.setHeader('Accept-Ranges', 'bytes');
        }
      },
    })
  );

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
    console.log(`QM-GP Studio running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
