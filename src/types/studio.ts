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

export type ActiveTab = 'preview' | 'editor' | 'export';

export type ProgramId = 'larangan' | 'shisa-kanko';
