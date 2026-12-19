import { Loader2, Mic, Play, Square } from 'lucide-react';
import { POSE_ASSETS, VOICE_OPTIONS } from '../data/defaultScenes';
import type {
  AudioStatus,
  IconKey,
  PoseKey,
  SceneAudioClip,
  SceneItem,
  Severity,
  VoiceId,
} from '../types/studio';

interface SceneEditorPanelProps {
  scene: SceneItem;
  selectedVoice: VoiceId;
  onVoiceChange: (voice: VoiceId) => void;
  audioClip?: SceneAudioClip;
  audioStatus: AudioStatus;
  audioError?: string;
  onUpdateScene: (sceneId: string, patch: Partial<SceneItem>) => void;
  onGenerateAudio: (sceneId: string) => void;
  isAuditioning: boolean;
  onToggleAudition: () => void;
}

const ICON_OPTIONS: Array<{ key: IconKey; label: string }> = [
  { key: 'shield', label: 'Perisai APD' },
  { key: 'truck', label: 'Kendaraan / Truk' },
  { key: 'crane', label: 'Crane / Beban Gantung' },
  { key: 'ruler', label: 'Jarak Aman (1m / 3m / 5m)' },
  { key: 'flame', label: 'Billet Panas / Api' },
  { key: 'alert', label: 'Tumpukan Miring / Bahaya' },
  { key: 'layers', label: 'Susunan Billet' },
  { key: 'spark', label: 'Percikan Gurinda' },
  { key: 'eye-off', label: 'Titik Buta (Blind Spot)' },
  { key: 'circle-stop', label: 'Billet Bulat / Pengganjal' },
  { key: 'wrench', label: 'Peralatan / Mesin' },
  { key: 'file-x', label: 'Data / Laporan' },
  { key: 'lock', label: 'LOTO / Pengaman' },
  { key: 'check', label: 'Komitmen' },
];

const SEVERITY_OPTIONS: Array<{ key: Severity; label: string }> = [
  { key: 'kritis', label: 'Kritis (Merah)' },
  { key: 'tinggi', label: 'Tinggi (Kuning)' },
  { key: 'waspada', label: 'Waspada (Biru)' },
];

export function SceneEditorPanel({
  scene,
  selectedVoice,
  onVoiceChange,
  audioClip,
  audioStatus,
  audioError,
  onUpdateScene,
  onGenerateAudio,
  isAuditioning,
  onToggleAudition,
}: SceneEditorPanelProps) {
  const poses = Object.values(POSE_ASSETS);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="font-mono text-xs text-teal-400">
            {scene.kind === 'intro'
              ? 'ADEGAN PEMBUKA'
              : scene.kind === 'closing'
                ? 'ADEGAN PENUTUP'
                : `LARANGAN ${scene.indexLabel} / 10`}
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-100">{scene.title}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {audioClip && (
            <button
              type="button"
              onClick={onToggleAudition}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap"
            >
              {isAuditioning ? (
                <Square className="h-3.5 w-3.5 fill-current text-red-400" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current text-teal-400" />
              )}
              <span>{isAuditioning ? 'Hentikan Audio' : `Putar Suara (${audioClip.durationSec.toFixed(1)} dtk)`}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onGenerateAudio(scene.id)}
            disabled={audioStatus === 'generating'}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 whitespace-nowrap"
          >
            {audioStatus === 'generating' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
            <span>
              {audioStatus === 'generating'
                ? 'Membuat Narasi...'
                : audioClip
                  ? 'Perbarui Narasi AI'
                  : 'Buat Narasi AI'}
            </span>
          </button>
        </div>
      </div>

      {audioError && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {audioError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div>
            <label htmlFor="scene-title" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Judul di Layar Video
            </label>
            <input
              id="scene-title"
              type="text"
              value={scene.title}
              onChange={(e) => onUpdateScene(scene.id, { title: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#0E151D] px-3.5 py-2.5 text-sm font-medium text-slate-100 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div>
            <label htmlFor="scene-short-rule" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Ringkasan Aturan (Kotak Info Video)
            </label>
            <textarea
              id="scene-short-rule"
              rows={2}
              value={scene.shortRule}
              onChange={(e) => onUpdateScene(scene.id, { shortRule: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#0E151D] px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div>
            <label htmlFor="scene-zh-text" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Teks Mandarin Poster (Opsional)
            </label>
            <input
              id="scene-zh-text"
              type="text"
              value={scene.zhText || ''}
              onChange={(e) => onUpdateScene(scene.id, { zhText: e.target.value })}
              placeholder="Kosongkan jika tidak ingin menampilkan teks Mandarin"
              className="w-full rounded-lg border border-slate-700 bg-[#0E151D] px-3.5 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div>
            <label htmlFor="scene-subtitle" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Teks Subtitle Bawah — Bahasa Indonesia
            </label>
            <textarea
              id="scene-subtitle"
              rows={2}
              value={scene.subtitle}
              onChange={(e) => onUpdateScene(scene.id, { subtitle: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#0E151D] px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div>
            <label htmlFor="scene-zh-subtitle" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Teks Subtitle Bawah — Bahasa Mandarin (中文)
            </label>
            <textarea
              id="scene-zh-subtitle"
              rows={2}
              value={scene.zhSubtitle || ''}
              onChange={(e) => onUpdateScene(scene.id, { zhSubtitle: e.target.value })}
              placeholder="Contoh: 禁止人员上车检验作业。"
              className="w-full rounded-lg border border-slate-700 bg-[#0E151D] px-3.5 py-2.5 text-sm leading-relaxed text-teal-200 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="scene-narration" className="text-xs font-semibold text-slate-300">
                Naskah Narasi Suara Profesional
              </label>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {scene.narration.length} karakter
              </span>
            </div>
            <textarea
              id="scene-narration"
              rows={4}
              value={scene.narration}
              onChange={(e) => onUpdateScene(scene.id, { narration: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#0E151D] px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="editor-voice" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Karakter Suara Narator
              </label>
              <select
                id="editor-voice"
                value={selectedVoice}
                onChange={(e) => onVoiceChange(e.target.value as VoiceId)}
                className="w-full rounded-lg border border-slate-700 bg-[#0E151D] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            {scene.kind === 'rule' && (
              <div>
                <label htmlFor="scene-severity" className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Tingkat Prioritas Larangan
                </label>
                <select
                  id="scene-severity"
                  value={scene.severity}
                  onChange={(e) => onUpdateScene(scene.id, { severity: e.target.value as Severity })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0E151D] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  {SEVERITY_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {scene.kind === 'rule' && (
            <div>
              <label htmlFor="scene-icon" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Simbol Larangan
              </label>
              <select
                id="scene-icon"
                value={scene.iconKey}
                onChange={(e) => onUpdateScene(scene.id, { iconKey: e.target.value as IconKey })}
                className="w-full rounded-lg border border-slate-700 bg-[#0E151D] px-3.5 py-2.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                {ICON_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="space-y-4 lg:col-span-5">
          <div>
            <h3 className="text-xs font-semibold text-slate-300">
              Pose Karakter Kartun PT TTRI (APD Lengkap)
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Baju krem reflektor silver, rompi merah reflektor hijau-silver, helm kuning berlogo PT TTRI.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {poses.map((pose) => {
              const active = scene.pose === pose.key;
              return (
                <button
                  key={pose.key}
                  type="button"
                  onClick={() => onUpdateScene(scene.id, { pose: pose.key as PoseKey })}
                  className={`overflow-hidden rounded-lg border text-left transition-all ${
                    active
                      ? 'border-teal-400 bg-teal-500/10 ring-1 ring-teal-400/50'
                      : 'border-slate-800 bg-[#0E151D] hover:border-slate-600'
                  }`}
                >
                  <div className="aspect-video w-full overflow-hidden bg-slate-900">
                    <img
                      src={pose.imageUrl}
                      alt={pose.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="px-2.5 py-2">
                    <p className={`text-xs font-semibold ${active ? 'text-teal-300' : 'text-slate-200'}`}>
                      {pose.label}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Teks di sisi {pose.textSide === 'left' ? 'kiri' : 'kanan'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
