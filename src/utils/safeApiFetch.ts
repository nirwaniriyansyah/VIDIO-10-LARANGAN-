export const QUOTA_EXCEEDED_MESSAGE = 'Kuota Gemini sedang terbatas. Silakan coba kembali nanti';

const TRANSIENT_STATUSES = new Set([500, 502, 503, 504]);
const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 413, 429]);

type ResponseFormat = 'json' | 'html' | 'text' | 'empty';

export class ApiClientError extends Error {
  status: number;
  isQuota: boolean;
  isTransient: boolean;
  responseFormat: ResponseFormat;

  constructor(
    message: string,
    opts: {
      status?: number;
      isQuota?: boolean;
      isTransient?: boolean;
      responseFormat?: ResponseFormat;
    } = {}
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = opts.status ?? 0;
    this.isQuota = Boolean(opts.isQuota);
    this.isTransient = Boolean(opts.isTransient);
    this.responseFormat = opts.responseFormat ?? 'text';
  }
}

function redactPotentialSecrets(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]');
}

function detectResponseFormat(rawText: string, contentType: string): ResponseFormat {
  const trimmed = rawText.trim();
  if (!trimmed) return 'empty';
  const lowerType = contentType.toLowerCase();
  if (lowerType.includes('text/html') || /^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) {
    return 'html';
  }
  if (lowerType.includes('application/json') || lowerType.includes('+json')) {
    return 'json';
  }
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    return 'json';
  }
  return 'text';
}

function tryParseJson(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

function mapStatusMessage(
  status: number,
  serverMessage: string | null,
  format: ResponseFormat,
  fallbackError: string
): { message: string; isQuota: boolean; isTransient: boolean } {
  if (status === 429) {
    return { message: QUOTA_EXCEEDED_MESSAGE, isQuota: true, isTransient: false };
  }
  if (serverMessage) {
    const upper = serverMessage.toUpperCase();
    if (upper.includes('KUOTA') || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
      return { message: QUOTA_EXCEEDED_MESSAGE, isQuota: true, isTransient: false };
    }
    return {
      message: redactPotentialSecrets(serverMessage),
      isQuota: false,
      isTransient: TRANSIENT_STATUSES.has(status),
    };
  }
  switch (status) {
    case 400:
      return {
        message: 'Permintaan tidak valid. Periksa kembali isi brief, prompt, atau lampiran Anda.',
        isQuota: false,
        isTransient: false,
      };
    case 401:
      return {
        message: 'Autentikasi layanan Gemini gagal. Periksa konfigurasi API key di Settings > Secrets.',
        isQuota: false,
        isTransient: false,
      };
    case 403:
      return {
        message: 'Akses ke layanan Gemini ditolak. Periksa izin API key di Settings > Secrets.',
        isQuota: false,
        isTransient: false,
      };
    case 404:
      return {
        message:
          format === 'html' || format === 'text'
            ? 'Endpoint layanan AI tidak ditemukan di server (404). Muat ulang halaman atau coba kembali.'
            : 'Model atau endpoint layanan AI tidak ditemukan (404).',
        isQuota: false,
        isTransient: false,
      };
    case 413:
      return {
        message: 'Ukuran data atau lampiran terlalu besar. Kurangi jumlah/ukuran lampiran lalu coba lagi.',
        isQuota: false,
        isTransient: false,
      };
    case 502:
    case 503:
    case 504:
      return {
        message: 'Layanan AI sedang sibuk atau sementara tidak tersedia. Silakan coba beberapa saat lagi.',
        isQuota: false,
        isTransient: true,
      };
    case 500:
      return {
        message: 'Terjadi gangguan sementara pada server AI. Silakan coba kembali.',
        isQuota: false,
        isTransient: true,
      };
    default:
      if (format === 'html') {
        return {
          message: `Server mengembalikan halaman HTML tak terduga (HTTP ${status || '?'}). Periksa koneksi server.`,
          isQuota: false,
          isTransient: status >= 500,
        };
      }
      if (format === 'empty') {
        return {
          message: `Server mengembalikan respons kosong (HTTP ${status || '?'}). Silakan coba kembali.`,
          isQuota: false,
          isTransient: status >= 500,
        };
      }
      return {
        message: fallbackError,
        isQuota: false,
        isTransient: status >= 500,
      };
  }
}

function logClientApiError(info: {
  url: string;
  status: number;
  contentType: string;
  format: ResponseFormat;
  attempt: number;
  message: string;
  snippet?: string;
}) {
  const payload = {
    url: info.url,
    status: info.status,
    contentType: info.contentType || 'unknown',
    format: info.format,
    attempt: info.attempt,
    message: redactPotentialSecrets(info.message),
    ...(info.snippet ? { snippet: redactPotentialSecrets(info.snippet).slice(0, 180) } : {}),
  };
  if (info.status === 429) {
    console.warn('[QM-GP API]', payload);
  } else {
    console.error('[QM-GP API]', payload);
  }
}

function delayWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface SafeApiFetchOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  fallbackError?: string;
}

export async function safeApiFetch<T = Record<string, unknown>>(
  url: string,
  init: RequestInit = {},
  options: SafeApiFetchOptions = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 800;
  const fallbackError = options.fallbackError ?? 'Terjadi gangguan pada layanan AI.';

  let lastError: ApiClientError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, init);
      const status = response.status;
      const contentType = response.headers.get('content-type') ?? '';
      const rawText = await response.text();
      const format = detectResponseFormat(rawText, contentType);
      const parsedJson = format === 'json' ? tryParseJson(rawText) : null;

      let serverMessage: string | null = null;
      if (parsedJson && typeof parsedJson === 'object') {
        const record = parsedJson as Record<string, unknown>;
        if (typeof record.error === 'string' && record.error.trim()) {
          serverMessage = record.error.trim();
        } else if (typeof record.message === 'string' && record.message.trim()) {
          serverMessage = record.message.trim();
        }
      }

      if (!response.ok) {
        const mapped = mapStatusMessage(status, serverMessage, format, fallbackError);
        const err = new ApiClientError(mapped.message, {
          status,
          isQuota: mapped.isQuota,
          isTransient: mapped.isTransient,
          responseFormat: format,
        });

        logClientApiError({
          url,
          status,
          contentType,
          format,
          attempt: attempt + 1,
          message: mapped.message,
          snippet: parsedJson ? undefined : rawText,
        });

        lastError = err;
        const canRetry =
          !init.signal?.aborted &&
          attempt < maxRetries &&
          mapped.isTransient &&
          !mapped.isQuota &&
          !NON_RETRYABLE_STATUSES.has(status);

        if (canRetry) {
          const waitMs = baseDelayMs * Math.pow(2, attempt);
          await delayWithAbort(waitMs, init.signal ?? undefined);
          continue;
        }
        throw err;
      }

      if (format === 'empty') {
        const err = new ApiClientError('Server mengembalikan respons kosong. Silakan coba kembali.', {
          status,
          isTransient: true,
          responseFormat: 'empty',
        });
        logClientApiError({ url, status, contentType, format, attempt: attempt + 1, message: err.message });
        throw err;
      }

      if (parsedJson === null || typeof parsedJson !== 'object') {
        const friendly =
          format === 'html'
            ? 'Server mengembalikan halaman HTML, bukan data JSON. Pastikan server backend aktif lalu coba kembali.'
            : 'Respons server bukan format JSON yang valid. Silakan coba kembali beberapa saat lagi.';
        const err = new ApiClientError(friendly, {
          status,
          isTransient: false,
          responseFormat: format,
        });
        logClientApiError({
          url,
          status,
          contentType,
          format,
          attempt: attempt + 1,
          message: err.message,
          snippet: rawText,
        });
        throw err;
      }

      return parsedJson as T;
    } catch (err) {
      if (init.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      if (err instanceof ApiClientError) {
        throw err;
      }

      const networkMsg =
        err instanceof Error ? redactPotentialSecrets(err.message) : 'Koneksi jaringan terputus.';
      const wrapped = new ApiClientError('Tidak dapat terhubung ke server AI. Periksa koneksi jaringan Anda.', {
        status: 0,
        isTransient: true,
        responseFormat: 'empty',
      });
      logClientApiError({
        url,
        status: 0,
        contentType: '',
        format: 'empty',
        attempt: attempt + 1,
        message: networkMsg,
      });
      lastError = wrapped;

      if (attempt < maxRetries) {
        const waitMs = baseDelayMs * Math.pow(2, attempt);
        await delayWithAbort(waitMs, init.signal ?? undefined);
        continue;
      }
      throw wrapped;
    }
  }

  throw lastError ?? new ApiClientError(fallbackError);
}
