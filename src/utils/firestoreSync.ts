import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AI_ADMINS, createInitialPipelineState } from '../data/aiAdmins';
import type {
  AiAdminId,
  AiAdminRecord,
  ProductionPipelineState,
  ProgramId,
  SceneItem,
  StudioProject,
  VoiceId,
} from '../types/studio';
import { OperationType, db, handleFirestoreError } from './firebase';

const VALID_ID_RE = /^[a-zA-Z0-9_\-]+$/;
const VALID_VOICES = new Set<VoiceId>(['Charon', 'Kore', 'Zephyr', 'Puck', 'Fenrir']);

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  return cleaned.length > 0 && VALID_ID_RE.test(cleaned) ? cleaned : 'default';
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function sanitizeNullableStr(val: unknown, maxLen: number): string | null {
  if (val === null || val === undefined || val === '') return null;
  return clampStr(val, maxLen);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

function sanitizeSceneForFirestore(scene: SceneItem): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    id: sanitizeId(scene.id),
    indexLabel: clampStr(scene.indexLabel, 20, '01'),
    kind: scene.kind === 'intro' || scene.kind === 'closing' ? scene.kind : 'rule',
    kicker: clampStr(scene.kicker, 120),
    title: clampStr(scene.title, 200),
    shortRule: clampStr(scene.shortRule, 500),
    subtitle: clampStr(scene.subtitle, 600),
    narration: clampStr(scene.narration, 2000),
    severity: scene.severity,
    pose: scene.pose,
    iconKey: scene.iconKey,
    defaultDurationSec: Number.isFinite(scene.defaultDurationSec)
      ? Math.max(2, Math.min(120, Math.round(scene.defaultDurationSec)))
      : 10,
  };
  if (scene.zhText) clean.zhText = clampStr(scene.zhText, 300);
  if (scene.zhSubtitle) clean.zhSubtitle = clampStr(scene.zhSubtitle, 600);
  if (scene.textSide) clean.textSide = scene.textSide;
  // Never store base64 data URLs inside Firestore documents
  if (scene.bgImageUrl && !scene.bgImageUrl.startsWith('data:')) {
    clean.bgImageUrl = clampStr(scene.bgImageUrl, 500);
  }
  if (Array.isArray(scene.narrationCues) && scene.narrationCues.length > 0) {
    clean.narrationCues = scene.narrationCues.slice(0, 12).map((c) => ({
      id: clampStr(c.id, 600),
      zh: clampStr(c.zh, 600),
    }));
  }
  return clean;
}

function sanitizeRecordsForFirestore(
  records: Record<AiAdminId, AiAdminRecord>
): Record<AiAdminId, Record<string, unknown>> {
  const out = {} as Record<AiAdminId, Record<string, unknown>>;
  for (const admin of AI_ADMINS) {
    const rec = records[admin.id];
    const hasOutput = Boolean(rec?.output);
    const status =
      rec?.status === 'running'
        ? hasOutput
          ? 'review'
          : 'idle'
        : rec?.status === 'approved' && !hasOutput
          ? 'idle'
          : rec?.status || 'idle';
    out[admin.id] = {
      adminId: admin.id,
      status,
      output: rec?.output
        ? {
            summary: clampStr(rec.output.summary, 2000),
            deliverables: (rec.output.deliverables || []).slice(0, 20).map((s) => clampStr(s, 500)),
            highlights: (rec.output.highlights || []).slice(0, 15).map((s) => clampStr(s, 400)),
            warnings: (rec.output.warnings || []).slice(0, 15).map((s) => clampStr(s, 400)),
            checklist: (rec.output.checklist || []).slice(0, 15).map((s) => clampStr(s, 400)),
            nextAction: clampStr(rec.output.nextAction, 500),
          }
        : null,
      revisionNote: clampStr(rec?.revisionNote, 2000),
      errorMessage: sanitizeNullableStr(rec?.errorMessage, 1000),
      updatedAt: sanitizeNullableStr(rec?.updatedAt, 60),
      runCount: Number.isFinite(rec?.runCount) ? Math.max(0, Math.round(rec.runCount)) : 0,
      manuallyEdited: Boolean(rec?.manuallyEdited),
    };
  }
  return out;
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.trim()) return value;
  return new Date().toISOString();
}

export interface RemoteStudioSnapshot {
  projects: StudioProject[];
  pipelines: Record<ProgramId, ProductionPipelineState>;
  selectedVoice?: VoiceId;
  showSubtitles?: boolean;
}

export async function fetchUserStudioData(uid: string): Promise<RemoteStudioSnapshot> {
  const safeUid = sanitizeId(uid);
  const projectsPath = `users/${safeUid}/studioProjects`;
  const pipelinesPath = `users/${safeUid}/pipelines`;
  const prefsPath = `users/${safeUid}/settings/preferences`;

  const projects: StudioProject[] = [];
  const pipelines: Record<ProgramId, ProductionPipelineState> = {};

  try {
    const pq = query(
      collection(db, projectsPath),
      where('ownerId', '==', safeUid),
      limit(50)
    );
    const snap = await getDocs(pq);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!Array.isArray(d.scenes) || d.scenes.length === 0) return;
      projects.push({
        id: sanitizeId(String(d.projectId || docSnap.id)),
        title: clampStr(d.title, 200, 'Proyek Baru'),
        division: clampStr(d.division, 150, 'Umum'),
        targetDurationLabel: clampStr(d.targetDurationLabel, 80, '120 detik · 16:9'),
        brief: clampStr(d.brief, 4000),
        scenes: d.scenes as SceneItem[],
        createdAt: timestampToIso(d.createdAt),
        updatedAt: timestampToIso(d.updatedAt),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, projectsPath);
  }

  try {
    const aq = query(
      collection(db, pipelinesPath),
      where('ownerId', '==', safeUid),
      limit(50)
    );
    const snap = await getDocs(aq);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const pid = sanitizeId(String(d.programId || docSnap.id));
      const base = createInitialPipelineState(pid, {
        customTitle: typeof d.customTitle === 'string' ? d.customTitle : undefined,
        customDivision: typeof d.customDivision === 'string' ? d.customDivision : undefined,
        targetDurationLabel:
          typeof d.targetDurationLabel === 'string' ? d.targetDurationLabel : undefined,
      });
      const rawRecords = (d.records || {}) as Partial<Record<AiAdminId, AiAdminRecord>>;
      const mergedRecords = { ...base.records };
      for (const admin of AI_ADMINS) {
        const rec = rawRecords[admin.id];
        if (rec) {
          const hasOutput = Boolean(rec.output);
          mergedRecords[admin.id] = {
            ...base.records[admin.id],
            ...rec,
            status:
              rec.status === 'running'
                ? hasOutput
                  ? 'review'
                  : 'idle'
                : rec.status === 'approved' && !hasOutput
                  ? 'idle'
                  : rec.status,
          };
        }
      }
      const allValid = AI_ADMINS.every(
        (a) => Boolean(mergedRecords[a.id].output) && mergedRecords[a.id].status === 'approved'
      );
      const approvedForRender = Boolean(d.approvedForRender) && allValid;
      const videoReviewed = approvedForRender ? Boolean(d.videoReviewed) : false;

      pipelines[pid] = {
        ...base,
        customTitle: typeof d.customTitle === 'string' ? d.customTitle : undefined,
        customDivision: typeof d.customDivision === 'string' ? d.customDivision : undefined,
        targetDurationLabel:
          typeof d.targetDurationLabel === 'string' ? d.targetDurationLabel : undefined,
        brief: clampStr(d.brief, 4000, base.brief),
        customPrompt: clampStr(d.customPrompt, 4000, ''),
        reviewerName: clampStr(d.reviewerName, 120, base.reviewerName) || base.reviewerName,
        approvedForRender,
        approvedAt: approvedForRender ? sanitizeNullableStr(d.approvedAt, 60) : null,
        videoReviewed,
        videoReviewedAt: videoReviewed ? sanitizeNullableStr(d.videoReviewedAt, 60) : null,
        records: mergedRecords,
        logs: Array.isArray(d.logs) ? d.logs.slice(0, 30) : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pipelinesPath);
  }

  let selectedVoice: VoiceId | undefined;
  let showSubtitles: boolean | undefined;
  try {
    const prefSnap = await getDoc(doc(db, prefsPath));
    if (prefSnap.exists()) {
      const p = prefSnap.data();
      if (typeof p.selectedVoice === 'string' && VALID_VOICES.has(p.selectedVoice as VoiceId)) {
        selectedVoice = p.selectedVoice as VoiceId;
      }
      if (typeof p.showSubtitles === 'boolean') {
        showSubtitles = p.showSubtitles;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, prefsPath);
  }

  return { projects, pipelines, selectedVoice, showSubtitles };
}

export async function saveStudioProjectToFirestore(
  uid: string,
  project: StudioProject
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const projectId = sanitizeId(project.id);
  const path = `users/${safeUid}/studioProjects/${projectId}`;
  const ref = doc(db, path);
  const mutableFields = {
    title: clampStr(project.title, 200, 'Proyek Baru') || 'Proyek Baru',
    division: clampStr(project.division, 150, 'Umum') || 'Umum',
    targetDurationLabel: clampStr(project.targetDurationLabel, 80, '120 detik · 16:9'),
    brief: clampStr(project.brief, 4000),
    scenes: (project.scenes || []).slice(0, 30).map(sanitizeSceneForFirestore),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: safeUid,
        projectId,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudioProjectFromFirestore(
  uid: string,
  projectId: string
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safePid = sanitizeId(projectId);
  const path = `users/${safeUid}/studioProjects/${safePid}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function savePipelineToFirestore(
  uid: string,
  pipeline: ProductionPipelineState
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const programId = sanitizeId(pipeline.programId);
  const path = `users/${safeUid}/pipelines/${programId}`;
  const ref = doc(db, path);

  const mutableFields = stripUndefined({
    customTitle: pipeline.customTitle ? clampStr(pipeline.customTitle, 200) : undefined,
    customDivision: pipeline.customDivision ? clampStr(pipeline.customDivision, 150) : undefined,
    targetDurationLabel: pipeline.targetDurationLabel
      ? clampStr(pipeline.targetDurationLabel, 80)
      : undefined,
    brief: clampStr(pipeline.brief, 4000),
    customPrompt: clampStr(pipeline.customPrompt, 4000),
    reviewerName: clampStr(pipeline.reviewerName, 120, 'Administrator QM-GP') || 'Administrator QM-GP',
    approvedForRender: Boolean(pipeline.approvedForRender),
    approvedAt: sanitizeNullableStr(pipeline.approvedAt, 60),
    videoReviewed: Boolean(pipeline.videoReviewed),
    videoReviewedAt: sanitizeNullableStr(pipeline.videoReviewedAt, 60),
    records: sanitizeRecordsForFirestore(pipeline.records),
    logs: (pipeline.logs || []).slice(0, 30).map((log) => ({
      id: clampStr(log.id, 80),
      timestamp: clampStr(log.timestamp, 40),
      actor: clampStr(log.actor, 120),
      action: clampStr(log.action, 120),
      detail: clampStr(log.detail, 600),
      tone: log.tone,
    })),
  });

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: safeUid,
        programId,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserPreferencesToFirestore(
  uid: string,
  prefs: { selectedVoice: VoiceId; showSubtitles: boolean }
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}/settings/preferences`;
  const ref = doc(db, path);
  const safeVoice: VoiceId = VALID_VOICES.has(prefs.selectedVoice) ? prefs.selectedVoice : 'Puck';
  const mutableFields = {
    selectedVoice: safeVoice,
    showSubtitles: Boolean(prefs.showSubtitles),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: safeUid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
