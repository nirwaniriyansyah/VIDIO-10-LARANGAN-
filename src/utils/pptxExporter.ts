import PptxGenJS from 'pptxgenjs';
import {
  PRESENTATION_BRAND,
  PRESENTATION_SLIDES,
  type SlideCardItem,
} from '../data/presentationSlides';

const COLORS = {
  bg: 'F4F8FC',
  bgDark: '0F2744',
  navy: '0F2744',
  navySoft: '1E3A5F',
  blue: '1E5CA8',
  blueSoft: 'E6F0FA',
  yellow: 'FACC15',
  yellowDeep: 'B45309',
  yellowSoft: 'FEF9C3',
  red: 'DC2626',
  redSoft: 'FEE2E2',
  emerald: '059669',
  emeraldSoft: 'D1FAE5',
  slate: '334155',
  muted: '475569',
  slateSoft: 'E2E8F0',
  white: 'FFFFFF',
  border: 'CBD5E1',
};

const FONT_HEAD = 'Trebuchet MS';
const FONT_BODY = 'Calibri';

function accentPalette(accent: SlideCardItem['accent']) {
  switch (accent) {
    case 'yellow':
      return { solid: COLORS.yellow, ink: '92400E', soft: COLORS.yellowSoft };
    case 'red':
      return { solid: COLORS.red, ink: COLORS.red, soft: COLORS.redSoft };
    case 'emerald':
      return { solid: COLORS.emerald, ink: COLORS.emerald, soft: COLORS.emeraldSoft };
    case 'slate':
      return { solid: COLORS.slate, ink: COLORS.slate, soft: COLORS.slateSoft };
    default:
      return { solid: COLORS.blue, ink: COLORS.blue, soft: COLORS.blueSoft };
  }
}

interface LoadedDataImage {
  dataUri: string;
  width: number;
  height: number;
}

async function fetchImageAsDataUri(url: string): Promise<LoadedDataImage | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const dataUri = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('FileReader error'));
      reader.readAsDataURL(blob);
    });
    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () =>
        resolve({ width: img.naturalWidth || 16, height: img.naturalHeight || 9 });
      img.onerror = () => resolve({ width: 16, height: 9 });
      img.src = dataUri;
    });
    return { dataUri, ...dims };
  } catch {
    return null;
  }
}

function addTopRibbon(slide: PptxGenJS.Slide, pptx: PptxGenJS) {
  // Playful industrial cartoon stripe bar echoing PT TTRI hard hat, vest & blue rack
  const stripes = [
    { x: 0, w: 6.0, color: COLORS.blue },
    { x: 6.0, w: 3.0, color: COLORS.yellow },
    { x: 9.0, w: 2.3, color: COLORS.red },
    { x: 11.3, w: 2.033, color: COLORS.emerald },
  ];
  for (const s of stripes) {
    slide.addShape(pptx.ShapeType.rect, {
      x: s.x,
      y: 0,
      w: s.w,
      h: 0.13,
      fill: { color: s.color },
      line: { type: 'none' },
    });
  }
}

function addSlideHeader(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  section: string,
  title: string,
  subtitle: string,
  logo: LoadedDataImage | null
) {
  addTopRibbon(slide, pptx);

  // Small white logo frame on top-right
  if (logo) {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 12.15,
      y: 0.28,
      w: 0.72,
      h: 0.72,
      rectRadius: 0.12,
      fill: { color: COLORS.white },
      line: { color: COLORS.border, width: 1 },
    });
    slide.addImage({
      data: logo.dataUri,
      x: 12.22,
      y: 0.35,
      w: 0.58,
      h: 0.58,
      sizing: { type: 'contain', w: 0.58, h: 0.58 },
    });
  }

  slide.addText(section.toUpperCase(), {
    x: 0.55,
    y: 0.28,
    w: 11.2,
    h: 0.28,
    fontFace: FONT_HEAD,
    fontSize: 10.5,
    bold: true,
    color: COLORS.blue,
    charSpacing: 1.5,
  });

  slide.addText(title, {
    x: 0.55,
    y: 0.54,
    w: 11.35,
    h: 0.54,
    fontFace: FONT_HEAD,
    fontSize: 25,
    bold: true,
    color: COLORS.navy,
  });

  slide.addText(subtitle, {
    x: 0.55,
    y: 1.07,
    w: 11.5,
    h: 0.36,
    fontFace: FONT_BODY,
    fontSize: 12.5,
    color: COLORS.muted,
  });
}

function addSlideFooter(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  indexLabel: string,
  total: number,
  dark = false
) {
  slide.addShape(pptx.ShapeType.line, {
    x: 0.55,
    y: 6.96,
    w: 12.23,
    h: 0,
    line: { color: dark ? '2A4B73' : COLORS.border, width: 0.75 },
  });
  slide.addText(`${PRESENTATION_BRAND.company}  ·  ${PRESENTATION_BRAND.division}  ·  ${PRESENTATION_BRAND.event}`, {
    x: 0.55,
    y: 7.03,
    w: 10.5,
    h: 0.3,
    fontFace: FONT_BODY,
    fontSize: 9,
    color: dark ? 'CBD5E1' : COLORS.muted,
  });
  slide.addText(`${indexLabel} / ${String(total).padStart(2, '0')}`, {
    x: 11.5,
    y: 7.03,
    w: 1.28,
    h: 0.3,
    fontFace: FONT_HEAD,
    fontSize: 9.5,
    bold: true,
    align: 'right',
    color: dark ? COLORS.yellow : COLORS.blue,
  });
}

function addFramedImage(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  img: LoadedDataImage | null,
  x: number,
  y: number,
  w: number,
  h: number,
  borderColor = COLORS.white
) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x: x - 0.05,
    y: y - 0.05,
    w: w + 0.1,
    h: h + 0.1,
    rectRadius: 0.16,
    fill: { color: borderColor },
    line: { color: COLORS.border, width: 1 },
    shadow: { type: 'outer', color: '0F172A', blur: 8, offset: 3, angle: 45, opacity: 0.14 },
  });
  if (img) {
    slide.addImage({
      data: img.dataUri,
      x,
      y,
      w,
      h,
      sizing: { type: 'cover', w, h },
      rounding: true,
    });
  } else {
    slide.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w,
      h,
      rectRadius: 0.12,
      fill: { color: COLORS.blueSoft },
      line: { type: 'none' },
    });
  }
}

function addCartoonCard(
  slide: PptxGenJS.Slide,
  pptx: PptxGenJS,
  card: SlideCardItem,
  x: number,
  y: number,
  w: number,
  h: number,
  dark = false
) {
  const pal = accentPalette(card.accent);
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.15,
    fill: { color: dark ? '16355B' : COLORS.white },
    line: { color: dark ? '2A4E7A' : COLORS.border, width: 1 },
    shadow: { type: 'outer', color: '0F172A', blur: 6, offset: 2, angle: 45, opacity: dark ? 0.25 : 0.08 },
  });

  // Top color accent cap bar (modern cartoon card signature)
  slide.addShape(pptx.ShapeType.roundRect, {
    x: x + 0.16,
    y: y + 0.16,
    w: w - 0.32,
    h: 0.09,
    rectRadius: 0.04,
    fill: { color: pal.solid },
    line: { type: 'none' },
  });

  let textY = y + 0.34;
  if (card.num) {
    slide.addText(card.num.toUpperCase(), {
      x: x + 0.22,
      y: textY,
      w: w - 0.44,
      h: 0.24,
      fontFace: FONT_HEAD,
      fontSize: 9.5,
      bold: true,
      color: dark ? COLORS.yellow : pal.ink,
    });
    textY += 0.24;
  }

  slide.addText(card.heading, {
    x: x + 0.22,
    y: textY,
    w: w - 0.44,
    h: 0.42,
    fontFace: FONT_HEAD,
    fontSize: 13.5,
    bold: true,
    color: dark ? COLORS.white : COLORS.navy,
    valign: 'top',
  });

  slide.addText(card.body, {
    x: x + 0.22,
    y: textY + 0.44,
    w: w - 0.44,
    h: Math.max(0.45, h - (textY - y) - 0.56),
    fontFace: FONT_BODY,
    fontSize: 10.8,
    color: dark ? 'E2E8F0' : COLORS.muted,
    valign: 'top',
    lineSpacingMultiple: 1.18,
  });
}

export async function buildPresentationPptxBlob(
  onStatus?: (label: string) => void
): Promise<{ filename: string; slideCount: number; blob: Blob }> {
  onStatus?.('Memuat aset visual & logo PT TTRI...');

  const allUrls = Array.from(
    new Set([
      PRESENTATION_BRAND.logoUrl,
      ...PRESENTATION_SLIDES.flatMap((s) => s.images),
    ])
  );
  const loadedEntries = await Promise.all(
    allUrls.map(async (url) => [url, await fetchImageAsDataUri(url)] as const)
  );
  const imgMap = new Map<string, LoadedDataImage | null>(loadedEntries);
  const logo = imgMap.get(PRESENTATION_BRAND.logoUrl) ?? null;

  onStatus?.('Menyusun 9 slide PowerPoint modern...');

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Divisi Inspeksi QM-GP · PT TTRI';
  pptx.company = PRESENTATION_BRAND.company;
  pptx.subject = PRESENTATION_BRAND.event;
  pptx.title = PRESENTATION_BRAND.deckTitle;

  const total = PRESENTATION_SLIDES.length;

  for (const s of PRESENTATION_SLIDES) {
    const slide = pptx.addSlide();
    slide.addNotes(s.speakerNotes);

    if (s.layout === 'cover') {
      slide.background = { color: COLORS.bgDark };
      addTopRibbon(slide, pptx);

      // Decorative playful cartoon circles in background corner
      slide.addShape(pptx.ShapeType.ellipse, {
        x: -1.1,
        y: 4.9,
        w: 3.6,
        h: 3.6,
        fill: { color: '173B68' },
        line: { type: 'none' },
      });
      slide.addShape(pptx.ShapeType.ellipse, {
        x: 5.5,
        y: -0.9,
        w: 2.2,
        h: 2.2,
        fill: { color: '1B4A82' },
        line: { type: 'none' },
      });

      // Right hero image (modern sunlit warehouse + mascot)
      addFramedImage(
        slide,
        pptx,
        imgMap.get(s.images[0]) ?? null,
        6.55,
        1.15,
        6.2,
        4.95,
        COLORS.yellow
      );

      // Brand header lockup
      if (logo) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.65,
          y: 0.95,
          w: 0.85,
          h: 0.85,
          rectRadius: 0.14,
          fill: { color: COLORS.white },
          line: { type: 'none' },
        });
        slide.addImage({
          data: logo.dataUri,
          x: 0.74,
          y: 1.04,
          w: 0.67,
          h: 0.67,
          sizing: { type: 'contain', w: 0.67, h: 0.67 },
        });
      }
      slide.addText(PRESENTATION_BRAND.company, {
        x: 1.68,
        y: 1.03,
        w: 4.6,
        h: 0.34,
        fontFace: FONT_HEAD,
        fontSize: 12.5,
        bold: true,
        color: COLORS.white,
      });
      slide.addText(`${PRESENTATION_BRAND.division}  ·  ${PRESENTATION_BRAND.event}`, {
        x: 1.68,
        y: 1.37,
        w: 4.6,
        h: 0.3,
        fontFace: FONT_BODY,
        fontSize: 10.5,
        color: COLORS.yellow,
      });

      slide.addText(s.title, {
        x: 0.65,
        y: 2.35,
        w: 5.55,
        h: 1.75,
        fontFace: FONT_HEAD,
        fontSize: 38,
        bold: true,
        color: COLORS.white,
        lineSpacingMultiple: 1.08,
      });

      slide.addText(s.subtitle, {
        x: 0.65,
        y: 4.2,
        w: 5.45,
        h: 1.05,
        fontFace: FONT_BODY,
        fontSize: 14.5,
        color: 'CBD5E1',
        lineSpacingMultiple: 1.25,
      });

      // Highlight strip summarizing 2 videos & 5 topics
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65,
        y: 5.52,
        w: 5.2,
        h: 0.62,
        rectRadius: 0.12,
        fill: { color: COLORS.yellow },
        line: { type: 'none' },
      });
      slide.addText('2 Video AI  ·  23 Adegan  ·  Indonesia & 中文', {
        x: 0.65,
        y: 5.52,
        w: 5.2,
        h: 0.62,
        fontFace: FONT_HEAD,
        fontSize: 12.5,
        bold: true,
        align: 'center',
        valign: 'middle',
        color: COLORS.navy,
      });

      addSlideFooter(slide, pptx, s.indexLabel, total, true);
      continue;
    }

    if (s.layout === 'closing') {
      slide.background = { color: COLORS.bgDark };
      addTopRibbon(slide, pptx);

      if (logo) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.6,
          y: 0.35,
          w: 0.68,
          h: 0.68,
          rectRadius: 0.12,
          fill: { color: COLORS.white },
          line: { type: 'none' },
        });
        slide.addImage({
          data: logo.dataUri,
          x: 0.67,
          y: 0.42,
          w: 0.54,
          h: 0.54,
          sizing: { type: 'contain', w: 0.54, h: 0.54 },
        });
      }

      slide.addText(s.section.toUpperCase(), {
        x: 1.45,
        y: 0.4,
        w: 6.5,
        h: 0.28,
        fontFace: FONT_HEAD,
        fontSize: 11,
        bold: true,
        color: COLORS.yellow,
        charSpacing: 1.4,
      });
      slide.addText(s.title, {
        x: 1.45,
        y: 0.68,
        w: 11.2,
        h: 0.55,
        fontFace: FONT_HEAD,
        fontSize: 27,
        bold: true,
        color: COLORS.white,
      });

      // Quote box
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.6,
        y: 1.5,
        w: 7.45,
        h: 1.95,
        rectRadius: 0.18,
        fill: { color: '16355B' },
        line: { color: COLORS.yellow, width: 1.5 },
      });
      slide.addText(s.quote || '', {
        x: 0.9,
        y: 1.72,
        w: 6.85,
        h: 1.5,
        fontFace: FONT_HEAD,
        fontSize: 17,
        italic: true,
        bold: true,
        color: COLORS.white,
        valign: 'middle',
        lineSpacingMultiple: 1.25,
      });

      // Closing image
      addFramedImage(
        slide,
        pptx,
        imgMap.get(s.images[0]) ?? null,
        8.35,
        1.5,
        4.4,
        2.95,
        COLORS.emerald
      );

      // 3 commitment cards
      const cards = s.cards || [];
      cards.forEach((c, idx) => {
        addCartoonCard(slide, pptx, c, 0.6 + idx * 4.12, 4.78, 3.88, 1.82, true);
      });

      addSlideFooter(slide, pptx, s.indexLabel, total, true);
      continue;
    }

    // Bright modern cartoon canvas for content slides
    slide.background = { color: COLORS.bg };
    addSlideHeader(slide, pptx, s.section, s.title, s.subtitle, logo);

    if (s.layout === 'two-videos') {
      const cards = s.cards || [];
      cards.forEach((c, idx) => {
        const colX = 0.55 + idx * 6.26;
        addFramedImage(
          slide,
          pptx,
          imgMap.get(s.images[idx]) ?? null,
          colX,
          1.72,
          5.97,
          3.35
        );
        addCartoonCard(slide, pptx, c, colX, 5.24, 5.97, 1.52);
      });
    } else if (s.layout === 'pillars') {
      const cards = s.cards || [];
      cards.forEach((c, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        addCartoonCard(slide, pptx, c, 0.55 + col * 4.05, 1.72 + row * 2.55, 3.84, 2.34);
      });
      addFramedImage(
        slide,
        pptx,
        imgMap.get(s.images[0]) ?? null,
        8.75,
        1.72,
        4.02,
        4.89
      );
    } else if (s.layout === 'ai-stack') {
      slide.addText('Teknologi AI Utama', {
        x: 0.55,
        y: 1.58,
        w: 5.9,
        h: 0.34,
        fontFace: FONT_HEAD,
        fontSize: 13.5,
        bold: true,
        color: COLORS.blue,
      });
      slide.addText('Support Aplikasi & Platform Produksi', {
        x: 6.75,
        y: 1.58,
        w: 5.9,
        h: 0.34,
        fontFace: FONT_HEAD,
        fontSize: 13.5,
        bold: true,
        color: COLORS.emerald,
      });

      (s.cards || []).forEach((c, idx) => {
        addCartoonCard(slide, pptx, c, 0.55, 2.0 + idx * 1.46, 5.98, 1.32);
      });
      (s.secondaryCards || []).forEach((c, idx) => {
        addCartoonCard(slide, pptx, c, 6.78, 2.0 + idx * 1.46, 5.98, 1.32);
      });

      // Workflow strip at bottom
      const steps = ['Dokumen SOP', 'Naskah & Bahasa AI', 'Visual 3D & Suara AI', 'Video Studio', 'Export MP4'];
      steps.forEach((st, idx) => {
        const bx = 0.55 + idx * 2.5;
        slide.addShape(pptx.ShapeType.roundRect, {
          x: bx,
          y: 6.4,
          w: 2.22,
          h: 0.42,
          rectRadius: 0.1,
          fill: { color: idx === 4 ? COLORS.emerald : idx === 0 ? COLORS.navy : COLORS.blue },
          line: { type: 'none' },
        });
        slide.addText(st, {
          x: bx,
          y: 6.4,
          w: 2.22,
          h: 0.42,
          fontFace: FONT_HEAD,
          fontSize: 10,
          bold: true,
          align: 'center',
          valign: 'middle',
          color: COLORS.white,
        });
        if (idx < steps.length - 1) {
          slide.addText('→', {
            x: bx + 2.22,
            y: 6.4,
            w: 0.28,
            h: 0.42,
            fontFace: FONT_HEAD,
            fontSize: 14,
            bold: true,
            align: 'center',
            valign: 'middle',
            color: COLORS.navy,
          });
        }
      });
    } else if (s.layout === 'prompts-visual' || s.layout === 'prompts-audio') {
      const prompts = s.prompts || [];
      prompts.forEach((p, idx) => {
        const pal = accentPalette(p.accent);
        const py = 1.7 + idx * 2.58;
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.55,
          y: py,
          w: 7.55,
          h: 2.34,
          rectRadius: 0.16,
          fill: { color: COLORS.white },
          line: { color: COLORS.border, width: 1 },
          shadow: { type: 'outer', color: '0F172A', blur: 6, offset: 2, angle: 45, opacity: 0.08 },
        });
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.72,
          y: py + 0.18,
          w: 7.21,
          h: 0.09,
          rectRadius: 0.04,
          fill: { color: pal.solid },
          line: { type: 'none' },
        });
        slide.addText(`${p.tag.toUpperCase()}  ·  ${p.label}`, {
          x: 0.78,
          y: py + 0.36,
          w: 7.05,
          h: 0.32,
          fontFace: FONT_HEAD,
          fontSize: 11.5,
          bold: true,
          color: pal.ink,
        });
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.78,
          y: py + 0.74,
          w: 7.08,
          h: 1.4,
          rectRadius: 0.1,
          fill: { color: 'F1F5F9' },
          line: { color: 'E2E8F0', width: 0.75 },
        });
        slide.addText(`“${p.text}”`, {
          x: 0.96,
          y: py + 0.84,
          w: 6.72,
          h: 1.2,
          fontFace: FONT_BODY,
          fontSize: 11.2,
          italic: true,
          color: COLORS.navy,
          valign: 'middle',
          lineSpacingMultiple: 1.2,
        });
      });

      s.images.forEach((url, idx) => {
        addFramedImage(
          slide,
          pptx,
          imgMap.get(url) ?? null,
          8.4,
          1.7 + idx * 2.58,
          4.38,
          2.34
        );
      });
    } else if (s.layout === 'impact') {
      const cards = s.cards || [];
      cards.forEach((c, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        addCartoonCard(slide, pptx, c, 0.55 + col * 4.05, 1.7 + row * 2.55, 3.84, 2.34);
      });
      addFramedImage(
        slide,
        pptx,
        imgMap.get(s.images[0]) ?? null,
        8.75,
        1.7,
        4.02,
        3.2
      );
      // Summary callout card under image
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 8.75,
        y: 5.08,
        w: 4.02,
        h: 1.52,
        rectRadius: 0.15,
        fill: { color: COLORS.navy },
        line: { type: 'none' },
      });
      slide.addText('Sebelum vs Sesudah', {
        x: 8.98,
        y: 5.26,
        w: 3.56,
        h: 0.3,
        fontFace: FONT_HEAD,
        fontSize: 11.5,
        bold: true,
        color: COLORS.yellow,
      });
      slide.addText('Teks & poster statis  →  Video kartun 3D bersuara AI dengan subtitle ganda Indonesia–中文.', {
        x: 8.98,
        y: 5.6,
        w: 3.56,
        h: 0.85,
        fontFace: FONT_BODY,
        fontSize: 11,
        color: COLORS.white,
        lineSpacingMultiple: 1.2,
      });
    } else if (s.layout === 'proof-compare') {
      const cards = s.cards || [];
      cards.forEach((c, idx) => {
        const colX = 0.55 + idx * 6.26;
        addFramedImage(
          slide,
          pptx,
          imgMap.get(s.images[idx]) ?? null,
          colX,
          1.72,
          5.97,
          3.48
        );
        addCartoonCard(slide, pptx, c, colX, 5.36, 5.97, 1.4);
      });
      // Center arrow badge
      slide.addShape(pptx.ShapeType.ellipse, {
        x: 6.32,
        y: 3.12,
        w: 0.68,
        h: 0.68,
        fill: { color: COLORS.yellow },
        line: { color: COLORS.white, width: 2 },
      });
      slide.addText('→', {
        x: 6.32,
        y: 3.12,
        w: 0.68,
        h: 0.68,
        fontFace: FONT_HEAD,
        fontSize: 22,
        bold: true,
        align: 'center',
        valign: 'middle',
        color: COLORS.navy,
      });
    }

    addSlideFooter(slide, pptx, s.indexLabel, total, false);
  }

  const filename = 'PT_TTRI_Kreasi_Publik_Presentasi.pptx';
  onStatus?.('Menyusun berkas .pptx...');
  const rawOutput = await pptx.write({ outputType: 'blob' });
  const blob =
    rawOutput instanceof Blob
      ? rawOutput
      : new Blob([rawOutput as ArrayBuffer], {
          type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        });
  return { filename, slideCount: total, blob };
}

export async function exportPresentationPptx(
  onStatus?: (label: string) => void
): Promise<{ filename: string; slideCount: number }> {
  const { filename, slideCount, blob } = await buildPresentationPptxBlob(onStatus);
  onStatus?.('Menyiapkan file unduhan .pptx...');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { filename, slideCount };
}
