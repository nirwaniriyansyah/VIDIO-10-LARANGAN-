export type PoseKey = 'intro' | 'stop' | 'present' | 'inspect' | 'caution' | 'closing';

export type IconKey =
  | 'shield'
  | 'wrench'
  | 'file-x'
  | 'smartphone'
  | 'lock'
  | 'flame'
  | 'wine'
  | 'alert'
  | 'trash'
  | 'megaphone'
  | 'truck'
  | 'crane'
  | 'ruler'
  | 'layers'
  | 'spark'
  | 'eye-off'
  | 'circle-stop'
  | 'check'
  | 'sparkles';

export type Severity = 'info' | 'kritis' | 'tinggi' | 'waspada';

export type VoiceId = 'Charon' | 'Kore' | 'Zephyr' | 'Puck' | 'Fenrir';

export interface VoiceOption {
  id: VoiceId;
  name: string;
  gender: string;
  description: string;
  stylePrompt: string;
}

export interface PoseAsset {
  key: PoseKey;
  label: string;
  imageUrl: string;
  textSide: 'left' | 'right';
  isDarkBg: boolean;
}

export interface NarrationCue {
  id: string;
  zh: string;
}

export interface SceneItem {
  id: string;
  indexLabel: string;
  kind: 'intro' | 'rule' | 'closing';
  kicker: string;
  title: string;
  shortRule: string;
  zhText?: string;
  subtitle: string;
  zhSubtitle?: string;
  narration: string;
  narrationCues?: NarrationCue[];
  severity: Severity;
  pose: PoseKey;
  iconKey: IconKey;
  defaultDurationSec: number;
  bgImageUrl?: string;
  textSide?: 'left' | 'right';
}

export interface SceneAudioClip {
  audioBase64?: string;
  mimeType: string;
  durationSec: number;
  voiceId: VoiceId;
  narrationHash: string;
  objectUrl: string;
  isPreloaded?: boolean;
}

export type AudioStatus = 'idle' | 'generating' | 'ready' | 'error';

export type ActiveTab = 'pipeline' | 'preview' | 'editor' | 'presentation' | 'export' | 'drive';

export type BuiltInProgramId = 'larangan' | 'shisa-kanko';
export type ProgramId = string;

export interface StudioProject {
  id: string;
  title: string;
  division: string;
  targetDurationLabel: string;
  brief: string;
  createdAt: string;
  updatedAt: string;
  scenes: SceneItem[];
}

export type AiAdminId =
  | 'brief-planner'
  | 'script-writer'
  | 'visual-director'
  | 'audio-director'
  | 'qa-auditor'
  | 'release-coordinator';

export type AiAdminStatus =
  | 'idle'
  | 'running'
  | 'review'
  | 'revision_needed'
  | 'approved'
  | 'error';

export interface AiAdminOutput {
  summary: string;
  deliverables: string[];
  highlights: string[];
  warnings: string[];
  checklist: string[];
  nextAction: string;
}

export interface AiAdminRecord {
  adminId: AiAdminId;
  status: AiAdminStatus;
  output: AiAdminOutput | null;
  revisionNote: string;
  errorMessage: string | null;
  updatedAt: string | null;
  runCount: number;
  manuallyEdited?: boolean;
}

export interface PipelineLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  detail: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface PipelineAttachment {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'video' | 'document';
  sizeBytes: number;
  base64Data?: string;
  textContent?: string;
  metaNote?: string;
  previewUrl?: string;
  isFramePreview?: boolean;
}

export interface ProductionPipelineState {
  programId: ProgramId;
  customTitle?: string;
  customDivision?: string;
  targetDurationLabel?: string;
  brief: string;
  customPrompt?: string;
  reviewerName: string;
  approvedForRender: boolean;
  approvedAt: string | null;
  videoReviewed?: boolean;
  videoReviewedAt?: string | null;
  records: Record<AiAdminId, AiAdminRecord>;
  logs: PipelineLogEntry[];
}

