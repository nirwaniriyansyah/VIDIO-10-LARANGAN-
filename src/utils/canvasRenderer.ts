import { COMPANY_LOGO_URL, POSE_ASSETS } from '../data/defaultScenes';
import type { IconKey, PoseKey, ProgramId, SceneItem } from '../types/studio';

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export interface LoadedMedia {
  poses: Partial<Record<PoseKey, HTMLImageElement>>;
  logo: HTMLImageElement | null;
  sceneBgs: Record<string, HTMLImageElement>;
}

export async function preloadStudioMedia(extraBgUrls: string[] = []): Promise<LoadedMedia> {
  const loadImg = (url: string): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });

  const uniqueBgUrls = Array.from(new Set(extraBgUrls.filter(Boolean)));
  const [poseEntries, bgEntries, logo] = await Promise.all([
    Promise.all(
      (Object.keys(POSE_ASSETS) as PoseKey[]).map(async (key) => {
        const img = await loadImg(POSE_ASSETS[key].imageUrl);
        return [key, img] as const;
      })
    ),
    Promise.all(
      uniqueBgUrls.map(async (url) => {
        const img = await loadImg(url);
        return [url, img] as const;
      })
    ),
    loadImg(COMPANY_LOGO_URL),
  ]);

  const poses: Partial<Record<PoseKey, HTMLImageElement>> = {};
  for (const [k, img] of poseEntries) {
    if (img) poses[k] = img;
  }
  const sceneBgs: Record<string, HTMLImageElement> = {};
  for (const [url, img] of bgEntries) {
    if (img) sceneBgs[url] = img;
  }
  return { poses, logo, sceneBgs };
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  const pushLongToken = (token: string) => {
    let chunk = '';
    for (const char of Array.from(token)) {
      const next = chunk + char;
      if (ctx.measureText(next).width <= maxWidth) {
        chunk = next;
      } else {
        if (chunk) lines.push(chunk);
        chunk = char;
      }
    }
    return chunk;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (ctx.measureText(word).width <= maxWidth) {
      if (current) lines.push(current);
      current = word;
    } else {
      if (current) lines.push(current);
      current = pushLongToken(word);
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawVectorIcon(
  ctx: CanvasRenderingContext2D,
  iconKey: IconKey,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2.5, size * 0.1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = size * 0.44;

  switch (iconKey) {
    case 'shield':
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, -r * 0.55);
      ctx.lineTo(r * 0.72, r * 0.25);
      ctx.quadraticCurveTo(0, r * 1.05, 0, r * 1.05);
      ctx.quadraticCurveTo(0, r * 1.05, -r * 0.72, r * 0.25);
      ctx.lineTo(-r * 0.85, -r * 0.55);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.28, 0);
      ctx.lineTo(-r * 0.05, r * 0.24);
      ctx.lineTo(r * 0.34, -r * 0.22);
      ctx.stroke();
      break;

    case 'wrench':
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, r * 0.55);
      ctx.lineTo(r * 0.32, -r * 0.32);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.45, -r * 0.45, r * 0.32, 0.35, Math.PI * 1.6);
      ctx.stroke();
      break;

    case 'file-x':
      drawRoundedRect(ctx, -r * 0.65, -r * 0.85, r * 1.3, r * 1.7, r * 0.18);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, -r * 0.2);
      ctx.lineTo(r * 0.3, r * 0.4);
      ctx.moveTo(r * 0.3, -r * 0.2);
      ctx.lineTo(-r * 0.3, r * 0.4);
      ctx.stroke();
      break;

    case 'smartphone':
      drawRoundedRect(ctx, -r * 0.52, -r * 0.88, r * 1.04, r * 1.76, r * 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.55, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'lock':
      drawRoundedRect(ctx, -r * 0.68, -r * 0.08, r * 1.36, r * 0.96, r * 0.18);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 0.42, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.4, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'flame':
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.bezierCurveTo(r * 0.85, -r * 0.2, r * 0.78, r * 0.9, 0, r * 0.92);
      ctx.bezierCurveTo(-r * 0.78, r * 0.9, -r * 0.85, -r * 0.2, 0, -r * 0.92);
      ctx.closePath();
      ctx.stroke();
      break;

    case 'wine':
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.8);
      ctx.lineTo(r * 0.55, -r * 0.8);
      ctx.quadraticCurveTo(r * 0.5, 0, 0, r * 0.05);
      ctx.quadraticCurveTo(-r * 0.5, 0, -r * 0.55, -r * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, r * 0.05);
      ctx.lineTo(0, r * 0.75);
      ctx.moveTo(-r * 0.4, r * 0.75);
      ctx.lineTo(r * 0.4, r * 0.75);
      ctx.stroke();
      break;

    case 'alert':
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.86);
      ctx.lineTo(r * 0.86, r * 0.72);
      ctx.lineTo(-r * 0.86, r * 0.72);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.22);
      ctx.lineTo(0, r * 0.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.48, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'trash':
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, -r * 0.45);
      ctx.lineTo(r * 0.68, -r * 0.45);
      ctx.moveTo(-r * 0.3, -r * 0.75);
      ctx.lineTo(r * 0.3, -r * 0.75);
      ctx.stroke();
      drawRoundedRect(ctx, -r * 0.52, -r * 0.4, r * 1.04, r * 1.25, r * 0.12);
      ctx.stroke();
      break;

    case 'megaphone':
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 0.15);
      ctx.lineTo(r * 0.55, -r * 0.72);
      ctx.lineTo(r * 0.55, r * 0.52);
      ctx.lineTo(-r * 0.72, r * 0.12);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, r * 0.22);
      ctx.lineTo(-r * 0.25, r * 0.75);
      ctx.stroke();
      break;

    case 'truck':
      drawRoundedRect(ctx, -r * 0.85, -r * 0.45, r * 1.05, r * 0.8, r * 0.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 0.2, -r * 0.15);
      ctx.lineTo(r * 0.65, -r * 0.15);
      ctx.lineTo(r * 0.82, r * 0.12);
      ctx.lineTo(r * 0.82, r * 0.35);
      ctx.lineTo(r * 0.2, r * 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.42, r * 0.5, r * 0.2, 0, Math.PI * 2);
      ctx.arc(r * 0.48, r * 0.5, r * 0.2, 0, Math.PI * 2);
      ctx.stroke();
      break;

    case 'crane':
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, -r * 0.72);
      ctx.lineTo(r * 0.75, -r * 0.72);
      ctx.moveTo(0, -r * 0.72);
      ctx.lineTo(0, -r * 0.02);
      ctx.arc(0, r * 0.2, r * 0.22, -Math.PI / 2, Math.PI * 0.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, r * 0.72);
      ctx.lineTo(r * 0.55, r * 0.72);
      ctx.stroke();
      break;

    case 'ruler':
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, 0);
      ctx.lineTo(r * 0.78, 0);
      ctx.moveTo(-r * 0.78, -r * 0.32);
      ctx.lineTo(-r * 0.78, r * 0.32);
      ctx.moveTo(r * 0.78, -r * 0.32);
      ctx.lineTo(r * 0.78, r * 0.32);
      ctx.moveTo(-r * 0.38, -r * 0.18);
      ctx.lineTo(-r * 0.38, r * 0.18);
      ctx.moveTo(0, -r * 0.22);
      ctx.lineTo(0, r * 0.22);
      ctx.moveTo(r * 0.38, -r * 0.18);
      ctx.lineTo(r * 0.38, r * 0.18);
      ctx.stroke();
      break;

    case 'layers':
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.lineTo(r * 0.82, -r * 0.28);
      ctx.lineTo(0, r * 0.16);
      ctx.lineTo(-r * 0.82, -r * 0.28);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.82, r * 0.14);
      ctx.lineTo(0, r * 0.56);
      ctx.lineTo(r * 0.82, r * 0.14);
      ctx.moveTo(-r * 0.82, r * 0.44);
      ctx.lineTo(0, r * 0.84);
      ctx.lineTo(r * 0.82, r * 0.44);
      ctx.stroke();
      break;

    case 'spark':
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.86);
      ctx.lineTo(r * 0.22, -r * 0.22);
      ctx.lineTo(r * 0.86, 0);
      ctx.lineTo(r * 0.22, r * 0.22);
      ctx.lineTo(0, r * 0.86);
      ctx.lineTo(-r * 0.22, r * 0.22);
      ctx.lineTo(-r * 0.86, 0);
      ctx.lineTo(-r * 0.22, -r * 0.22);
      ctx.closePath();
      ctx.stroke();
      break;

    case 'eye-off':
      ctx.beginPath();
      ctx.moveTo(-r * 0.82, 0);
      ctx.quadraticCurveTo(0, -r * 0.68, r * 0.82, 0);
      ctx.quadraticCurveTo(0, r * 0.68, -r * 0.82, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      ctx.stroke();
      break;

    case 'circle-stop':
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, r * 0.62);
      ctx.lineTo(r * 0.72, r * 0.62);
      ctx.stroke();
      break;

    case 'check':
    default:
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, r * 0.05);
      ctx.lineTo(-r * 0.12, r * 0.45);
      ctx.lineTo(r * 0.56, -r * 0.38);
      ctx.stroke();
      break;
  }

  ctx.restore();
}

export interface TimedSubtitleCue {
  id: string;
  zh: string;
  startRatio: number;
  endRatio: number;
}

export function resolveTimedCues(scene: SceneItem): TimedSubtitleCue[] {
  const custom = scene.narrationCues;
  let raw: Array<{ id: string; zh: string }> = [];

  if (custom && custom.length > 0) {
    const joinedCustom = custom.map((c) => c.id.trim()).join(' ').replace(/\s+/g, ' ');
    const normNarration = scene.narration.trim().replace(/\s+/g, ' ');
    if (joinedCustom === normNarration) {
      raw = custom;
    }
  }

  if (raw.length === 0) {
    const sentences = scene.narration
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const fallbackZh = (scene.zhSubtitle || scene.zhText || '').trim();
    if (sentences.length > 0) {
      raw = sentences.map((s) => ({ id: s, zh: fallbackZh }));
    } else if (scene.subtitle.trim() || fallbackZh) {
      raw = [{ id: scene.subtitle.trim(), zh: fallbackZh }];
    }
  }

  const weights = raw.map((c) => Math.max(12, c.id.length + 10));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
  let cursor = 0;
  return raw.map((c, idx) => {
    const span = weights[idx] / totalWeight;
    const startRatio = cursor;
    const endRatio = idx === raw.length - 1 ? 1 : cursor + span;
    cursor = endRatio;
    return { ...c, startRatio, endRatio };
  });
}

export function getActiveSubtitleCueIndex(cues: TimedSubtitleCue[], progress: number): number {
  if (cues.length <= 1) return 0;
  const p = Math.max(0, Math.min(0.9999, progress));
  const idx = cues.findIndex((c) => p >= c.startRatio && p < c.endRatio);
  return idx >= 0 ? idx : cues.length - 1;
}

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  scene: SceneItem;
  sceneIndex: number;
  totalScenes: number;
  sceneTimeSec: number;
  sceneDurationSec: number;
  media: LoadedMedia;
  isPlaying: boolean;
  hasAudio: boolean;
  showSubtitles: boolean;
  audioLevel?: number;
  backgroundCanvas?: HTMLCanvasElement | null;
  program?: ProgramId;
}

export function renderVideoFrame({
  ctx,
  scene,
  sceneIndex,
  totalScenes,
  sceneTimeSec,
  sceneDurationSec,
  media,
  isPlaying,
  hasAudio,
  showSubtitles,
  audioLevel = 0,
  backgroundCanvas = null,
  program = 'larangan',
}: RenderFrameParams) {
  const W = CANVAS_WIDTH;
  const H = CANVAS_HEIGHT;
  const duration = Math.max(2, sceneDurationSec);
  const progress = Math.max(0, Math.min(1, sceneTimeSec / duration));
  const enter = easeOutCubic(Math.min(1, sceneTimeSec / 0.65));
  const enterDelayed = easeOutCubic(Math.min(1, Math.max(0, (sceneTimeSec - 0.12) / 0.65)));
  const enterBadge = easeOutCubic(Math.min(1, Math.max(0, (sceneTimeSec - 0.05) / 0.55)));
  const pose = POSE_ASSETS[scene.pose];
  const customBg = scene.bgImageUrl ? media.sceneBgs[scene.bgImageUrl] : undefined;
  const img = customBg ?? media.poses[scene.pose];
  const use3d = Boolean(backgroundCanvas);
  const hasCustomBg = Boolean(!use3d && customBg);
  const textSide: 'left' | 'right' = use3d
    ? 'left'
    : scene.textSide ?? (hasCustomBg ? 'left' : pose.textSide);

  ctx.clearRect(0, 0, W, H);

  // 1. Live 3D canvas OR ultra-crisp modern corporate scene with subtle cinema Ken Burns drift
  if (backgroundCanvas) {
    ctx.drawImage(backgroundCanvas, 0, 0, W, H);
  } else if (img) {
    const smoothP = progress * progress * (3 - 2 * progress);
    const zoom = 1.0 + smoothP * (hasCustomBg ? 0.055 : 0.05);
    const driftDir = textSide === 'left' ? -1 : 1;
    const panX = driftDir * smoothP * (hasCustomBg ? 14 : 12);
    const panY = hasCustomBg ? -smoothP * 6 : 0;
    const drawW = W * zoom;
    const drawH = H * zoom;
    const dx = (W - drawW) / 2 + panX;
    const dy = (H - drawH) / 2 + panY;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  } else {
    const fallbackGrad = ctx.createLinearGradient(0, 0, W, H);
    fallbackGrad.addColorStop(0, '#0f172a');
    fallbackGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Measured directional scrim keeping bright daylight scenes vivid while guaranteeing readable text
  const isBright3d = use3d && program === 'shisa-kanko';
  if (textSide === 'left') {
    const scrim = ctx.createLinearGradient(0, 0, W * (isBright3d ? 0.54 : use3d ? 0.58 : hasCustomBg ? 0.56 : 0.72), 0);
    scrim.addColorStop(
      0,
      isBright3d
        ? 'rgba(9, 14, 22, 0.76)'
        : hasCustomBg
          ? 'rgba(9, 14, 22, 0.78)'
          : use3d
            ? 'rgba(9, 14, 22, 0.88)'
            : 'rgba(9, 14, 22, 0.90)'
    );
    scrim.addColorStop(
      0.62,
      isBright3d
        ? 'rgba(9, 14, 22, 0.36)'
        : hasCustomBg
          ? 'rgba(9, 14, 22, 0.44)'
          : use3d
            ? 'rgba(9, 14, 22, 0.62)'
            : 'rgba(9, 14, 22, 0.72)'
    );
    scrim.addColorStop(1, 'rgba(9, 14, 22, 0.0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);
  } else {
    const scrim = ctx.createLinearGradient(W, 0, W * (hasCustomBg ? 0.42 : 0.28), 0);
    scrim.addColorStop(0, hasCustomBg ? 'rgba(9, 14, 22, 0.82)' : 'rgba(9, 14, 22, 0.92)');
    scrim.addColorStop(0.58, hasCustomBg ? 'rgba(9, 14, 22, 0.48)' : 'rgba(9, 14, 22, 0.74)');
    scrim.addColorStop(1, 'rgba(9, 14, 22, 0.0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);
  }

  // Subtle bottom vignette for subtitle bar contrast
  const bottomScrim = ctx.createLinearGradient(0, H - 175, 0, H);
  bottomScrim.addColorStop(0, 'rgba(9, 14, 22, 0.0)');
  bottomScrim.addColorStop(0.55, 'rgba(9, 14, 22, 0.72)');
  bottomScrim.addColorStop(1, 'rgba(9, 14, 22, 0.94)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, H - 175, W, 175);

  // 3. Sleek multi-scene progress rail across very top
  const railH = 4;
  const gap = 3;
  const segW = (W - gap * (totalScenes - 1)) / totalScenes;
  for (let i = 0; i < totalScenes; i++) {
    const sx = i * (segW + gap);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(sx, 0, segW, railH);
    if (i < sceneIndex) {
      ctx.fillStyle = '#00C4C4';
      ctx.fillRect(sx, 0, segW, railH);
    } else if (i === sceneIndex) {
      ctx.fillStyle =
        scene.kind === 'rule'
          ? program === 'shisa-kanko'
            ? '#22C55E'
            : '#EF4444'
          : '#00C4C4';
      ctx.fillRect(sx, 0, segW * progress, railH);
    }
  }

  // 4. Company header lockup (clean small white badge with attached PT TTRI logo)
  const textX = textSide === 'left' ? 58 : hasCustomBg ? 640 : 540;
  const maxTextW = hasCustomBg ? (textSide === 'left' ? 548 : 580) : use3d ? 548 : 668;

  ctx.save();
  drawRoundedRect(ctx, textX, 38, 42, 42, 10);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  if (media.logo) {
    ctx.save();
    drawRoundedRect(ctx, textX + 3, 41, 36, 36, 7);
    ctx.clip();
    ctx.drawImage(media.logo, textX + 3, 41, 36, 36);
    ctx.restore();
  }
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('PT TTRI', textX + 54, 52);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 13px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Divisi Inspeksi QM-GP  ·  Quality Management', textX + 54, 71);
  ctx.restore();

  // Subtle voice equalizer indicator in top opposite corner while speaking
  if (hasAudio && isPlaying) {
    const eqX = textSide === 'left' ? W - 92 : 68;
    const eqY = 58;
    ctx.save();
    const bars = 5;
    for (let i = 0; i < bars; i++) {
      const wave = Math.sin(sceneTimeSec * 9 + i * 1.15) * 0.5 + 0.5;
      const amp = Math.max(0.2, Math.min(1, audioLevel > 0.02 ? audioLevel * 1.8 * wave + 0.15 : wave * 0.65 + 0.2));
      const bh = 6 + amp * 20;
      ctx.fillStyle = '#2DD4BF';
      drawRoundedRect(ctx, eqX + i * 8, eqY - bh / 2, 4.5, bh, 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. Severity / Rule Accent Palette
  const isShisa = program === 'shisa-kanko';
  const accentColor =
    scene.kind === 'intro'
      ? '#00C4C4'
      : scene.kind === 'closing'
        ? '#22C55E'
        : isShisa
          ? '#22C55E'
          : scene.severity === 'kritis'
            ? '#EF4444'
            : scene.severity === 'tinggi'
              ? '#F59E0B'
              : '#38BDF8';

  // 6. Main Content Block
  const slideOffset = (1 - enter) * 28;
  const contentTopY = scene.kind === 'rule' ? 148 : 176;

  ctx.save();
  ctx.globalAlpha = enter;
  ctx.translate(0, slideOffset);

  if (scene.kind === 'rule') {
    const badgeCx = textX + 38;
    const badgeCy = contentTopY + 34;
    const scale = 0.78 + enterBadge * 0.22;

    ctx.save();
    ctx.translate(badgeCx, badgeCy);
    ctx.scale(scale, scale);

    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = isShisa ? '#22C55E' : '#EF4444';
    ctx.stroke();

    drawVectorIcon(ctx, scene.iconKey, 0, 0, 42, '#F8FAFC');

    if (!isShisa) {
      // Diagonal prohibition slash animated drawing
      const slashT = easeOutCubic(Math.min(1, Math.max(0, (sceneTimeSec - 0.18) / 0.35)));
      if (slashT > 0) {
        const len = 24;
        ctx.beginPath();
        ctx.moveTo(-len, -len);
        ctx.lineTo(-len + len * 2 * slashT, -len + len * 2 * slashT);
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#EF4444';
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }
    ctx.restore();

    // Index & severity line (clean unboxed typographic metadata)
    ctx.fillStyle = accentColor;
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.textBaseline = 'alphabetic';
    if (isShisa) {
      ctx.fillText(
        `SHISA KANKO ${scene.indexLabel} / 09  ·  LIHAT, TUNJUK, UCAPKAN`,
        textX + 90,
        contentTopY + 30
      );
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 15px "DM Sans", system-ui, sans-serif';
      ctx.fillText('Konfirmasi Aman · Stockpile & Area Gudang PT TTRI', textX + 90, contentTopY + 54);
    } else {
      const sevText =
        scene.severity === 'kritis'
          ? 'PELANGGARAN KRITIS'
          : scene.severity === 'tinggi'
            ? 'RISIKO TINGGI'
            : 'DISIPLIN WAJIB';
      ctx.fillText(`LARANGAN ${scene.indexLabel} / 10  ·  ${sevText}`, textX + 90, contentTopY + 30);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 15px "DM Sans", system-ui, sans-serif';
      ctx.fillText('Aturan Mutu & Keselamatan Kerja PT TTRI', textX + 90, contentTopY + 54);
    }
  } else {
    // Intro or Closing emblem + kicker
    ctx.fillStyle = accentColor;
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(scene.kicker.toUpperCase(), textX, contentTopY + 12);

    ctx.fillStyle = accentColor;
    ctx.fillRect(textX, contentTopY + 26, 72 * enterBadge, 4);
  }

  // Headline (crisp soft shadow ensures effortless readability over bright daylight steel bays)
  const titleY = scene.kind === 'rule' ? contentTopY + 132 : contentTopY + 92;
  ctx.fillStyle = '#FFFFFF';
  const titleFontSize = scene.kind === 'rule' ? 46 : 54;
  ctx.font = `800 ${titleFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const titleLines = wrapText(ctx, scene.title, maxTextW).slice(0, 3);
  if (hasCustomBg) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 2;
  }
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, textX, titleY + idx * (titleFontSize + 10));
  });
  ctx.restore();

  // Supporting rule summary line
  const afterTitleY = titleY + titleLines.length * (titleFontSize + 10) + 14;
  ctx.save();
  ctx.globalAlpha = enterDelayed;
  ctx.translate(0, (1 - enterDelayed) * 18);

  // Subtle translucent callout plate (all-around hairline, no thick left bar!)
  ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
  const ruleLines = wrapText(ctx, scene.shortRule, maxTextW - 44).slice(0, 3);
  const zhText = scene.zhText?.trim() || '';
  ctx.font = '500 15px "DM Sans", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif';
  const zhCardLines = zhText ? wrapText(ctx, zhText, maxTextW - 44).slice(0, 2) : [];
  const zhExtraH = zhCardLines.length > 0 ? zhCardLines.length * 22 + 10 : 0;
  const plateH = Math.max(64, ruleLines.length * 29 + 30 + zhExtraH);

  drawRoundedRect(ctx, textX, afterTitleY, maxTextW, plateH, 12);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.66)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();

  ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
  ctx.fillStyle = '#E2E8F0';
  ruleLines.forEach((line, idx) => {
    ctx.fillText(line, textX + 22, afterTitleY + 34 + idx * 29);
  });

  if (zhCardLines.length > 0) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 15px "DM Sans", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif';
    zhCardLines.forEach((line, idx) => {
      ctx.fillText(line, textX + 22, afterTitleY + 34 + ruleLines.length * 29 + 6 + idx * 22);
    });
  }

  if (isShisa && scene.kind === 'rule') {
    const stepY = afterTitleY + plateH + 30;
    const activeStep = progress < 0.34 ? 0 : progress < 0.68 ? 1 : 2;
    const steps = ['01  LIHAT', '02  TUNJUK', '03  UCAPKAN'];
    let curX = textX;
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    steps.forEach((label, idx) => {
      const isAct = idx === activeStep;
      const isDone = idx < activeStep;
      ctx.fillStyle = isAct ? '#34D399' : isDone ? '#E2E8F0' : 'rgba(226, 232, 240, 0.45)';
      ctx.fillText(label, curX, stepY);
      const w = ctx.measureText(label).width;
      if (isAct) {
        ctx.fillStyle = '#34D399';
        ctx.fillRect(curX, stepY + 12, w, 2.5);
      }
      curX += w;
      if (idx < steps.length - 1) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
        ctx.fillText('  →  ', curX, stepY);
        curX += ctx.measureText('  →  ').width;
      }
    });
  } else if (scene.kind === 'closing') {
    const tagY = afterTitleY + plateH + 26;
    ctx.fillStyle = '#4ADE80';
    ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Zero Accident  ·  Zero Defect  ·  Quality Management PT TTRI', textX, tagY);
  }
  ctx.restore();

  // 7. Synchronized live narrator subtitle bar (Bahasa Indonesia spoken text + 中文 dialog)
  if (showSubtitles) {
    const cues = resolveTimedCues(scene);
    const cueIdx = getActiveSubtitleCueIndex(cues, progress);
    const activeCue = cues[cueIdx];
    const idSubText = activeCue?.id?.trim() || scene.subtitle.trim();
    const zhSubText = activeCue?.zh?.trim() || (scene.zhSubtitle || scene.zhText || '').trim();

    if (idSubText || zhSubText) {
      ctx.save();
      const subMaxW = W - 140;

      ctx.font = '600 19px "DM Sans", system-ui, sans-serif';
      const idLines = idSubText ? wrapText(ctx, idSubText, subMaxW).slice(0, 2) : [];
      const maxIdW = idLines.length > 0 ? Math.max(...idLines.map((l) => ctx.measureText(l).width)) : 0;

      ctx.font = '500 16px "DM Sans", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif';
      const zhLines = zhSubText ? wrapText(ctx, zhSubText, subMaxW).slice(0, 2) : [];
      const maxZhW = zhLines.length > 0 ? Math.max(...zhLines.map((l) => ctx.measureText(l).width)) : 0;

      const idBlockH = idLines.length * 25;
      const gapBetween = idLines.length > 0 && zhLines.length > 0 ? 6 : 0;
      const zhBlockH = zhLines.length * 22;
      const boxW = Math.min(subMaxW + 56, Math.max(maxIdW, maxZhW) + 56);
      const boxH = idBlockH + gapBetween + zhBlockH + 22;
      const boxX = (W - boxW) / 2;
      const boxY = H - boxH - 20;

      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
      ctx.fillStyle = 'rgba(9, 14, 22, 0.88)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let cursorY = boxY + 23;
      if (idLines.length > 0) {
        ctx.font = '600 19px "DM Sans", system-ui, sans-serif';
        ctx.fillStyle = '#F8FAFC';
        idLines.forEach((line, idx) => {
          ctx.fillText(line, W / 2, cursorY + idx * 25);
        });
        cursorY += idBlockH + gapBetween - 2;
      }

      if (zhLines.length > 0) {
        ctx.font = '500 16px "DM Sans", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif';
        ctx.fillStyle = '#6EE7B7';
        zhLines.forEach((line, idx) => {
          ctx.fillText(line, W / 2, cursorY + idx * 22);
        });
      }
      ctx.restore();
    }
  }

  // Subtle scene transition fade at very start (first 0.35s) and very end (last 0.25s)
  const fadeIn = Math.max(0, 1 - sceneTimeSec / 0.3);
  const fadeOut = sceneDurationSec - sceneTimeSec < 0.22 ? Math.max(0, 1 - (sceneDurationSec - sceneTimeSec) / 0.22) : 0;
  const fadeAlpha = Math.max(fadeIn, fadeOut) * 0.65;
  if (fadeAlpha > 0.01) {
    ctx.fillStyle = `rgba(9, 14, 22, ${fadeAlpha})`;
    ctx.fillRect(0, 0, W, H);
  }
}
