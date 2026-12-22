import type {
  AiAdminId,
  AiAdminRecord,
  ProductionPipelineState,
  ProgramId,
} from '../types/studio';

export interface AiAdminDefinition {
  id: AiAdminId;
  code: string;
  shortLabel: string;
  name: string;
  roleTitle: string;
  description: string;
  deliverableHint: string;
  accent: 'teal' | 'sky' | 'indigo' | 'amber' | 'rose' | 'emerald';
}

export const AI_ADMINS: AiAdminDefinition[] = [
  {
    id: 'brief-planner',
    code: '01',
    shortLabel: 'Brief & K3',
    name: 'Admin AI 01 · Brief',
    roleTitle: 'Perencana Brief & Kebijakan K3',
    description:
      'Merumuskan tujuan video, target audiens pabrik, pesan inti K3, dan acuan SOP PT TTRI sebelum produksi dimulai.',
    deliverableHint: 'Ringkasan brief, tujuan komunikasi, dan poin wajib K3.',
    accent: 'teal',
  },
  {
    id: 'script-writer',
    code: '02',
    shortLabel: 'Naskah',
    name: 'Admin AI 02 · Naskah',
    roleTitle: 'Penulis Naskah & Dialog Dua Bahasa',
    description:
      'Mengevaluasi serta merapikan alur naskah adegan, ketegasan kalimat Indonesia, dan keselarasan subtitle Mandarin (中文).',
    deliverableHint: 'Struktur naskah pembuka–inti–penutup dan catatan dialog ganda.',
    accent: 'sky',
  },
  {
    id: 'visual-director',
    code: '03',
    shortLabel: 'Visual 3D',
    name: 'Admin AI 03 · Visual',
    roleTitle: 'Pengarah Visual & Prompt 3D',
    description:
      'Menyusun panduan visual kartun 3D modern, konsistensi maskot ber-APD PT TTRI, pencahayaan area gudang, dan keakuratan alat aktual.',
    deliverableHint: 'Arahan prompt visual per adegan & standar konsistensi aset.',
    accent: 'indigo',
  },
  {
    id: 'audio-director',
    code: '04',
    shortLabel: 'Audio & VO',
    name: 'Admin AI 04 · Audio',
    roleTitle: 'Sutradara Audio & Voiceover',
    description:
      'Merencanakan gaya vokal narator energik, tempo bicara, jeda penekanan pesan kritis, dan kesiapan audio per adegan.',
    deliverableHint: 'Arahan suara, ritme baca, dan estimasi durasi narasi.',
    accent: 'amber',
  },
  {
    id: 'qa-auditor',
    code: '05',
    shortLabel: 'Audit K3',
    name: 'Admin AI 05 · Audit',
    roleTitle: 'Auditor Kualitas, K3 & Kepatuhan',
    description:
      'Mengaudit kesesuaian naskah, visual, suara, dan akurasi istilah K3 perusahaan serta mencatat temuan yang perlu direvisi.',
    deliverableHint: 'Laporan temuan mutu, risiko salah tafsir, dan checklist revisi.',
    accent: 'rose',
  },
  {
    id: 'release-coordinator',
    code: '06',
    shortLabel: 'Rilis',
    name: 'Admin AI 06 · Rilis',
    roleTitle: 'Koordinator Rilis & Kesiapan Render',
    description:
      'Menyiapkan paket final spesifikasi ekspor MP4 720p, penamaan berkas standar, dan rencana distribusi ke layar TV pabrik & WhatsApp.',
    deliverableHint: 'Checklist pra-render, nama file final, dan ringkasan distribusi.',
    accent: 'emerald',
  },
];

export const AI_ADMIN_MAP: Record<AiAdminId, AiAdminDefinition> = AI_ADMINS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AiAdminId, AiAdminDefinition>
);

export const DEFAULT_BRIEFS: Record<string, string> = {
  'shisa-kanko':
    'Video sosialisasi keselamatan kerja Shisa Kanko di area stockpile & gudang PT TTRI menggunakan gaya kartun 3D modern, model penyangga baja biru sesuai foto aktual lapangan, narasi suara pemuda energik, serta subtitle ganda Bahasa Indonesia dan Mandarin untuk karyawan produksi.',
  larangan:
    'Video sosialisasi resmi 10 Larangan Divisi Inspeksi QM-GP PT TTRI untuk seluruh operator dan tim inspeksi. Menampilkan visual modern bergaya kartun 3D ber-APD lengkap, narasi tegas dan mudah dipahami, subtitle dua bahasa, serta siap diputar di TV area kerja dan grup WhatsApp perusahaan.',
};

function createEmptyRecord(adminId: AiAdminId): AiAdminRecord {
  return {
    adminId,
    status: 'idle',
    output: null,
    revisionNote: '',
    errorMessage: null,
    updatedAt: null,
    runCount: 0,
    manuallyEdited: false,
  };
}

export function createInitialPipelineState(
  programId: ProgramId,
  overrides?: {
    customTitle?: string;
    customDivision?: string;
    targetDurationLabel?: string;
    brief?: string;
  }
): ProductionPipelineState {
  const defaultBrief =
    overrides?.brief?.trim() ||
    DEFAULT_BRIEFS[programId] ||
    (overrides?.customTitle
      ? `Video sosialisasi "${overrides.customTitle}" untuk ${overrides.customDivision || 'Divisi QM-GP PT TTRI'} dengan target durasi ${overrides.targetDurationLabel || '120 detik · 16:9'}, gaya visual modern ber-APD lengkap, narasi tegas dan jelas, serta subtitle ganda Indonesia & Mandarin.`
      : 'Video sosialisasi K3 dan Quality Management (QM-GP) PT TTRI dengan gaya visual modern, narasi tegas dan jelas, serta subtitle ganda Bahasa Indonesia dan Mandarin.');

  return {
    programId,
    customTitle: overrides?.customTitle,
    customDivision: overrides?.customDivision,
    targetDurationLabel: overrides?.targetDurationLabel,
    brief: defaultBrief,
    customPrompt: '',
    reviewerName: 'Administrator QM-GP',
    approvedForRender: false,
    approvedAt: null,
    videoReviewed: false,
    videoReviewedAt: null,
    records: {
      'brief-planner': createEmptyRecord('brief-planner'),
      'script-writer': createEmptyRecord('script-writer'),
      'visual-director': createEmptyRecord('visual-director'),
      'audio-director': createEmptyRecord('audio-director'),
      'qa-auditor': createEmptyRecord('qa-auditor'),
      'release-coordinator': createEmptyRecord('release-coordinator'),
    },
    logs: [],
  };
}
