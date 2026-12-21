import { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type { IconKey, PoseKey, Severity } from '../types/studio';
import { safeApiFetch } from '../utils/safeApiFetch';

interface AdaptedRule {
  title: string;
  shortRule: string;
  subtitle: string;
  narration: string;
  severity: Severity;
  pose: PoseKey;
  iconKey: IconKey;
}

interface AdaptScriptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyRules: (rules: AdaptedRule[]) => void;
}

const SAMPLE_PLACEHOLDER = `Contoh daftar asli 10 Larangan divisi QM-GP PT TTRI:
1. Dilarang bekerja tanpa APD lengkap di area produksi.
2. Dilarang merokok di luar area khusus merokok.
3. Dilarang menggunakan handphone saat bekerja di area operasional.
4. ... (tempel seluruh 10 poin SOP resmi Anda di sini)`;

export function AdaptScriptModal({ isOpen, onClose, onApplyRules }: AdaptScriptModalProps) {
  const [rawText, setRawText] = useState('');
  const [tone, setTone] = useState('tegas, jelas, dan profesional');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = rawText.trim();
    if (trimmed.length < 15) {
      setError('Mohon masukkan teks daftar larangan minimal 15 karakter.');
      return;
    }

    setIsLoading(true);
    try {
      const data = await safeApiFetch<{ rules?: AdaptedRule[] }>(
        '/api/script/adapt',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rawText: trimmed, tone }),
        },
        {
          maxRetries: 2,
          baseDelayMs: 800,
          fallbackError: 'Gagal menyusun ulang naskah.',
        }
      );
      if (!Array.isArray(data?.rules) || data.rules.length === 0) {
        throw new Error('Tidak ada aturan yang ditemukan dari teks tersebut.');
      }
      onApplyRules(data.rules as AdaptedRule[]);
      setRawText('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi gangguan jaringan.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adapt-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-700/80 bg-[#111923] shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 id="adapt-modal-title" className="text-lg font-bold text-slate-100">
              Sesuaikan 10 Larangan QM-GP dari SOP Anda
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Tempel teks resmi PT TTRI Anda. AI akan merapikan judul, teks layar, subtitle, dan naskah narasi suara secara otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label htmlFor="sop-input" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Isi Dokumen / Poin 10 Larangan Asli
            </label>
            <textarea
              id="sop-input"
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={SAMPLE_PLACEHOLDER}
              className="w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div>
            <label htmlFor="tone-select" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Gaya Bahasa Narasi
            </label>
            <select
              id="tone-select"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#0B1117] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              <option value="tegas, jelas, dan profesional">Tegas, Jelas &amp; Profesional</option>
              <option value="ramah, edukatif, dan mudah dipahami">Ramah, Edukatif &amp; Persuasif</option>
              <option value="formal sesuai standar audit K3">Formal Standar Audit K3</option>
            </select>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 whitespace-nowrap"
            >
              {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isLoading ? 'Menyusun Naskah...' : 'Terapkan ke Video'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
