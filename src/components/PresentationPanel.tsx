import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  Presentation,
} from 'lucide-react';
import {
  PRESENTATION_BRAND,
  PRESENTATION_SLIDES,
  type PresentationSlide,
  type SlideCardItem,
} from '../data/presentationSlides';
import { buildPresentationPptxBlob, exportPresentationPptx } from '../utils/pptxExporter';

interface PresentationPanelProps {
  isDriveConnected?: boolean;
  onSaveBlobToDrive?: (filename: string, blob: Blob, mimeType: string) => Promise<string>;
  onOpenDrive?: () => void;
}

function accentBarClass(accent: SlideCardItem['accent']): string {
  switch (accent) {
    case 'yellow':
      return 'bg-[#FACC15]';
    case 'red':
      return 'bg-[#DC2626]';
    case 'emerald':
      return 'bg-[#059669]';
    case 'slate':
      return 'bg-slate-600';
    default:
      return 'bg-[#1E5CA8]';
  }
}

function accentTextClass(accent: SlideCardItem['accent'], dark = false): string {
  if (dark) return 'text-[#FACC15]';
  switch (accent) {
    case 'yellow':
      return 'text-amber-700';
    case 'red':
      return 'text-red-700';
    case 'emerald':
      return 'text-emerald-700';
    case 'slate':
      return 'text-slate-600';
    default:
      return 'text-[#1E5CA8]';
  }
}

function SlideImage({ src, alt, className = '' }: { src?: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-gradient-to-br from-sky-100 to-slate-200 text-xs font-semibold text-slate-500 ${className}`}
      >
        <Presentation className="h-6 w-6 opacity-50" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`rounded-xl object-cover ${className}`}
    />
  );
}

function TopRibbon() {
  return (
    <div className="flex h-2 w-full shrink-0">
      <div className="w-[45%] bg-[#1E5CA8]" />
      <div className="w-[22%] bg-[#FACC15]" />
      <div className="w-[18%] bg-[#DC2626]" />
      <div className="w-[15%] bg-[#059669]" />
    </div>
  );
}

function SlideFooter({ indexLabel, total, dark = false }: { indexLabel: string; total: number; dark?: boolean }) {
  return (
    <div
      className={`mt-auto flex items-center justify-between border-t px-6 py-2 text-[10px] sm:text-xs ${
        dark ? 'border-white/15 text-slate-300' : 'border-slate-300/80 text-slate-600'
      }`}
    >
      <span className="truncate">
        {PRESENTATION_BRAND.company} · {PRESENTATION_BRAND.division} · {PRESENTATION_BRAND.event}
      </span>
      <span className={`font-bold tabular-nums shrink-0 ml-3 ${dark ? 'text-[#FACC15]' : 'text-[#1E5CA8]'}`}>
        {indexLabel} / {String(total).padStart(2, '0')}
      </span>
    </div>
  );
}

function CardBox({ card, dark = false, compact = false }: { card: SlideCardItem; dark?: boolean; compact?: boolean }) {
  return (
    <div
      className={`flex flex-col rounded-xl border shadow-sm ${
        dark ? 'border-[#2A4E7A] bg-[#16355B]' : 'border-slate-200 bg-white'
      } ${compact ? 'p-3' : 'p-3.5 sm:p-4'}`}
    >
      <div className={`h-1.5 w-full rounded-full ${accentBarClass(card.accent)}`} />
      {card.num && (
        <span className={`mt-2 text-[10px] font-bold tracking-wide ${accentTextClass(card.accent, dark)}`}>
          {card.num}
        </span>
      )}
      <h4
        className={`mt-0.5 font-display text-xs sm:text-sm font-bold leading-snug ${
          dark ? 'text-white' : 'text-[#0F2744]'
        }`}
      >
        {card.heading}
      </h4>
      <p
        className={`mt-1 text-[10px] sm:text-xs leading-relaxed ${
          dark ? 'text-slate-200' : 'text-slate-600'
        }`}
      >
        {card.body}
      </p>
    </div>
  );
}

function SlideStageContent({ slide, total }: { slide: PresentationSlide; total: number }) {
  if (slide.layout === 'cover') {
    return (
      <div className="flex h-full w-full flex-col bg-[#0F2744] text-white">
        <TopRibbon />
        <div className="grid min-h-0 flex-1 grid-cols-12 items-center gap-6 px-7 py-5 sm:px-10">
          <div className="col-span-6 flex flex-col justify-center gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow">
                <img
                  src={PRESENTATION_BRAND.logoUrl}
                  alt="Logo PT TTRI"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="font-display text-xs sm:text-sm font-bold text-white truncate">
                  {PRESENTATION_BRAND.company}
                </p>
                <p className="text-[11px] font-medium text-[#FACC15]">
                  {PRESENTATION_BRAND.division} · {PRESENTATION_BRAND.event}
                </p>
              </div>
            </div>

            <h2 className="font-display text-2xl sm:text-4xl font-extrabold leading-[1.08] tracking-tight text-white">
              {slide.title}
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-200">{slide.subtitle}</p>
            <div className="inline-flex w-fit items-center rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-extrabold text-[#0F2744] shadow">
              2 Video AI · 23 Adegan · Indonesia &amp; 中文
            </div>
          </div>

          <div className="col-span-6 h-full max-h-[82%]">
            <div className="h-full w-full rounded-2xl bg-[#FACC15] p-1.5 shadow-xl">
              <SlideImage
                src={slide.images[0]}
                alt={slide.title}
                className="h-full w-full rounded-xl"
              />
            </div>
          </div>
        </div>
        <SlideFooter indexLabel={slide.indexLabel} total={total} dark />
      </div>
    );
  }

  if (slide.layout === 'closing') {
    return (
      <div className="flex h-full w-full flex-col bg-[#0F2744] text-white">
        <TopRibbon />
        <div className="flex min-h-0 flex-1 flex-col gap-4 px-7 py-4 sm:px-9">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1">
              <img
                src={PRESENTATION_BRAND.logoUrl}
                alt="Logo PT TTRI"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="text-[11px] font-bold text-[#FACC15]">{slide.section}</p>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                {slide.title}
              </h2>
            </div>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-4">
            <div className="col-span-7 flex items-center rounded-2xl border border-[#FACC15]/80 bg-[#16355B] p-6">
              <p className="font-display text-base sm:text-xl font-bold italic leading-relaxed text-white">
                {slide.quote}
              </p>
            </div>
            <div className="col-span-5 rounded-2xl bg-[#059669] p-1.5 shadow-lg">
              <SlideImage
                src={slide.images[0]}
                alt="Tim PT TTRI penutup"
                className="h-full w-full rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {(slide.cards || []).map((c, idx) => (
              <CardBox key={idx} card={c} dark compact />
            ))}
          </div>
        </div>
        <SlideFooter indexLabel={slide.indexLabel} total={total} dark />
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col bg-[#F4F8FC] text-[#0F2744]">
      <TopRibbon />
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-4 sm:px-8">
        {/* Shared modern cartoon slide header */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-display text-[11px] font-bold tracking-wide text-[#1E5CA8]">
              {slide.section}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F2744] truncate">
              {slide.title}
            </h2>
            <p className="mt-0.5 text-[11px] sm:text-xs text-slate-600 line-clamp-1">
              {slide.subtitle}
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
            <img
              src={PRESENTATION_BRAND.logoUrl}
              alt="Logo PT TTRI"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          </div>
        </div>

        {/* Layout body */}
        <div className="min-h-0 flex-1">
          {slide.layout === 'two-videos' && (
            <div className="grid h-full grid-cols-2 gap-5">
              {(slide.cards || []).map((c, idx) => (
                <div key={idx} className="flex min-h-0 flex-col gap-2.5">
                  <div className="min-h-0 flex-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
                    <SlideImage
                      src={slide.images[idx]}
                      alt={c.heading}
                      className="h-full w-full rounded-xl"
                    />
                  </div>
                  <CardBox card={c} compact />
                </div>
              ))}
            </div>
          )}

          {slide.layout === 'pillars' && (
            <div className="grid h-full grid-cols-12 gap-4">
              <div className="col-span-8 grid grid-cols-2 gap-3.5">
                {(slide.cards || []).map((c, idx) => (
                  <CardBox key={idx} card={c} />
                ))}
              </div>
              <div className="col-span-4 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
                <SlideImage
                  src={slide.images[0]}
                  alt="Maskot PT TTRI"
                  className="h-full w-full rounded-xl"
                />
              </div>
            </div>
          )}

          {slide.layout === 'ai-stack' && (
            <div className="flex h-full flex-col gap-3">
              <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <p className="font-display text-xs font-bold text-[#1E5CA8]">Teknologi AI Utama</p>
                  <div className="flex flex-1 flex-col justify-between gap-2.5">
                    {(slide.cards || []).map((c, idx) => (
                      <CardBox key={idx} card={c} compact />
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <p className="font-display text-xs font-bold text-[#059669]">
                    Support Aplikasi &amp; Platform Produksi
                  </p>
                  <div className="flex flex-1 flex-col justify-between gap-2.5">
                    {(slide.secondaryCards || []).map((c, idx) => (
                      <CardBox key={idx} card={c} compact />
                    ))}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[
                  { label: 'Dokumen SOP', bg: 'bg-[#0F2744]' },
                  { label: 'Naskah & Bahasa AI', bg: 'bg-[#1E5CA8]' },
                  { label: 'Visual 3D & Suara AI', bg: 'bg-[#1E5CA8]' },
                  { label: 'Video Studio', bg: 'bg-[#1E5CA8]' },
                  { label: 'Export MP4', bg: 'bg-[#059669]' },
                ].map((step, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-center rounded-lg px-2 py-1.5 text-center font-display text-[10px] sm:text-[11px] font-bold text-white shadow-sm ${step.bg}`}
                  >
                    {idx + 1}. {step.label}
                  </div>
                ))}
              </div>
            </div>
          )}

          {(slide.layout === 'prompts-visual' || slide.layout === 'prompts-audio') && (
            <div className="grid h-full grid-cols-12 gap-4">
              <div className="col-span-8 flex flex-col justify-between gap-3">
                {(slide.prompts || []).map((p, idx) => (
                  <div
                    key={idx}
                    className="flex flex-1 flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                  >
                    <div className={`h-1.5 w-full rounded-full ${accentBarClass(p.accent)}`} />
                    <p className={`mt-2 text-[11px] font-bold ${accentTextClass(p.accent)}`}>
                      {p.tag} · {p.label}
                    </p>
                    <div className="mt-2 flex-1 rounded-lg border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-[11px] sm:text-xs italic leading-relaxed text-[#0F2744]">
                      “{p.text}”
                    </div>
                  </div>
                ))}
              </div>
              <div className="col-span-4 flex flex-col justify-between gap-3">
                {slide.images.map((src, idx) => (
                  <div
                    key={idx}
                    className="min-h-0 flex-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm"
                  >
                    <SlideImage src={src} alt={slide.title} className="h-full w-full rounded-lg" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {slide.layout === 'impact' && (
            <div className="grid h-full grid-cols-12 gap-4">
              <div className="col-span-8 grid grid-cols-2 gap-3.5">
                {(slide.cards || []).map((c, idx) => (
                  <CardBox key={idx} card={c} />
                ))}
              </div>
              <div className="col-span-4 flex flex-col gap-3">
                <div className="min-h-0 flex-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
                  <SlideImage
                    src={slide.images[0]}
                    alt="Dampak keselamatan PT TTRI"
                    className="h-full w-full rounded-xl"
                  />
                </div>
                <div className="rounded-xl bg-[#0F2744] p-3.5 text-white shadow-sm">
                  <p className="font-display text-xs font-bold text-[#FACC15]">Sebelum vs Sesudah</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
                    Teks &amp; poster statis → Video kartun 3D bersuara AI dengan subtitle ganda Indonesia–中文.
                  </p>
                </div>
              </div>
            </div>
          )}

          {slide.layout === 'proof-compare' && (
            <div className="relative grid h-full grid-cols-2 gap-5">
              {(slide.cards || []).map((c, idx) => (
                <div key={idx} className="flex min-h-0 flex-col gap-2.5">
                  <div className="min-h-0 flex-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
                    <SlideImage
                      src={slide.images[idx]}
                      alt={c.heading}
                      className="h-full w-full rounded-xl"
                    />
                  </div>
                  <CardBox card={c} compact />
                </div>
              ))}
              <div className="pointer-events-none absolute left-1/2 top-[38%] flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#FACC15] font-display text-lg font-extrabold text-[#0F2744] shadow-lg">
                →
              </div>
            </div>
          )}
        </div>
      </div>
      <SlideFooter indexLabel={slide.indexLabel} total={total} />
    </div>
  );
}

export function PresentationPanel({
  isDriveConnected,
  onSaveBlobToDrive,
  onOpenDrive,
}: PresentationPanelProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExportingPptx, setIsExportingPptx] = useState(false);
  const [isSavingPptxDrive, setIsSavingPptxDrive] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const total = PRESENTATION_SLIDES.length;
  const activeSlide = PRESENTATION_SLIDES[slideIdx];

  const goPrev = useCallback(() => setSlideIdx((i) => Math.max(0, i - 1)), []);
  const goNext = useCallback(() => setSlideIdx((i) => Math.min(total - 1, i + 1)), [total]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const handleDownloadPptx = async () => {
    setExportError(null);
    setExportStatus('Menyiapkan slide PowerPoint...');
    setIsExportingPptx(true);
    try {
      const result = await exportPresentationPptx((label) => setExportStatus(label));
      setExportStatus(`Berhasil mengunduh ${result.filename} (${result.slideCount} slide).`);
    } catch (err) {
      setExportStatus(null);
      setExportError(err instanceof Error ? err.message : 'Gagal membuat file PowerPoint (.pptx).');
    } finally {
      setIsExportingPptx(false);
    }
  };

  const handleSavePptxToDrive = async () => {
    if (!onSaveBlobToDrive) return;
    if (!isDriveConnected) {
      onOpenDrive?.();
      return;
    }
    setExportError(null);
    setExportStatus('Menyusun slide PowerPoint untuk Google Drive...');
    setIsSavingPptxDrive(true);
    try {
      const { filename, blob } = await buildPresentationPptxBlob((label) => setExportStatus(label));
      setExportStatus(`Mengunggah ${filename} ke Google Drive...`);
      const message = await onSaveBlobToDrive(
        filename,
        blob,
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      );
      setExportStatus(message);
    } catch (err) {
      setExportStatus(null);
      setExportError(err instanceof Error ? err.message : 'Gagal menyimpan PPTX ke Google Drive.');
    } finally {
      setIsSavingPptxDrive(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 p-5 lg:p-7">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-400">
            {PRESENTATION_BRAND.event} · {PRESENTATION_BRAND.division} · {total} Slide 16:9
          </p>
          <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-white lg:text-2xl">
            Slide Presentasi Kreasi Publik (Tema Kartun Modern)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSaveBlobToDrive && (
            <button
              type="button"
              onClick={handleSavePptxToDrive}
              disabled={isExportingPptx || isSavingPptxDrive}
              className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 disabled:opacity-60 whitespace-nowrap"
            >
              {isSavingPptxDrive ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Cloud className="h-4 w-4" />
              )}
              <span>
                {isSavingPptxDrive
                  ? 'Menyimpan…'
                  : isDriveConnected
                    ? 'Simpan ke Drive'
                    : 'Hubungkan Drive'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPptx}
            disabled={isExportingPptx || isSavingPptxDrive}
            className="inline-flex items-center gap-2 rounded-lg bg-[#FACC15] px-5 py-2.5 text-xs font-extrabold text-[#0F2744] transition-colors hover:bg-yellow-300 disabled:opacity-60 whitespace-nowrap"
          >
            {isExportingPptx ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{isExportingPptx ? 'Menyusun PPTX...' : 'Unduh PowerPoint (.pptx)'}</span>
          </button>
        </div>
      </div>

      {exportStatus && !exportError && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {exportStatus}
        </div>
      )}
      {exportError && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
          {exportError}
        </div>
      )}

      {/* 16:9 Interactive Slide Stage */}
      <div
        ref={stageRef}
        className="overflow-hidden rounded-2xl border border-slate-700 bg-[#0E151D] shadow-2xl"
      >
        <div className="aspect-video w-full overflow-hidden">
          <SlideStageContent slide={activeSlide} total={total} />
        </div>

        {/* Slide navigation controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#0E151D] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={slideIdx === 0}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-700 px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-35 whitespace-nowrap"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={slideIdx >= total - 1}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-slate-100 px-3.5 text-xs font-bold text-slate-950 transition-colors hover:bg-white disabled:opacity-35 whitespace-nowrap"
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="ml-2 font-mono text-xs text-slate-400 tabular-nums">
              Slide {activeSlide.indexLabel} / {String(total).padStart(2, '0')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                showNotes
                  ? 'bg-teal-500/15 text-teal-300'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <FileText className="h-4 w-4" />
              <span>Catatan Pembicara</span>
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
              <span>{isFullscreen ? 'Keluar' : 'Presentasikan'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Speaker Notes Drawer */}
      {showNotes && (
        <div className="rounded-xl border border-slate-800 bg-[#0E151D] px-5 py-4">
          <p className="text-xs font-semibold text-teal-400">
            Catatan Pembicara · Slide {activeSlide.indexLabel} ({activeSlide.section})
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{activeSlide.speakerNotes}</p>
        </div>
      )}

      {/* Slide selector grid / strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 lg:grid-cols-9">
        {PRESENTATION_SLIDES.map((s, idx) => {
          const active = idx === slideIdx;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className={`flex flex-col rounded-xl border p-2.5 text-left transition-colors ${
                active
                  ? 'border-[#FACC15] bg-[#FACC15]/10 text-white'
                  : 'border-slate-800 bg-[#0E151D] text-slate-300 hover:border-slate-600'
              }`}
            >
              <span
                className={`font-mono text-[10px] font-bold tabular-nums ${
                  active ? 'text-[#FACC15]' : 'text-slate-500'
                }`}
              >
                {s.indexLabel}
              </span>
              <span className="mt-1 line-clamp-2 text-[11px] font-semibold leading-snug">
                {s.section.replace(/^\d+\s*·\s*/, '')}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
