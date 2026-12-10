import { useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Crown, Download, ExternalLink, Printer, Users } from 'lucide-react';
import type { GuestTier, ProjectionSettings } from '../types/event';
import { QrCodeDisplay } from './QrCodeDisplay';

const EVEREST_LOGO = '/assets/aistudio/everest-correo-2_3d65918a.png';
const EVARISTO_IMG = '/assets/aistudio/descarga__2__4357d661.jpeg';

interface QrPosterKitProps {
  guestUrl: string;
  guestPremiumUrl: string;
  projectionUrl: string;
  settings: ProjectionSettings;
  onOpenGuestPortal?: (tier: GuestTier) => void;
}

export function QrPosterKit({
  guestUrl,
  guestPremiumUrl,
  projectionUrl,
  settings,
  onOpenGuestPortal,
}: QrPosterKitProps) {
  const [posterTier, setPosterTier] = useState<GuestTier>('normal');
  const [posterTheme, setPosterTheme] = useState<'navy' | 'editorial'>('navy');
  const [ctaLineNormal, setCtaLineNormal] = useState(
    'Escaneá el QR, subí tus fotos o videos y miralos en vivo en la pantalla.'
  );
  const [ctaLinePremium, setCtaLinePremium] = useState(
    'Acceso Premium: subí fotos, videos, dedicatorias y mensajes en vivo a la pantalla.'
  );
  const [copiedTarget, setCopiedTarget] = useState<
    'guest-normal' | 'guest-premium' | 'projection' | null
  >(null);
  const [downloading, setDownloading] = useState(false);

  const isPremiumPoster = posterTier === 'premium';
  const activeQrUrl = isPremiumPoster ? guestPremiumUrl : guestUrl;
  const activeCtaLine = isPremiumPoster ? ctaLinePremium : ctaLineNormal;

  const handleCopy = async (
    text: string,
    target: 'guest-normal' | 'guest-premium' | 'projection'
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 2000);
    } catch {
      setCopiedTarget(null);
    }
  };

  const loadImage = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  const handleDownloadPosterPng = async () => {
    setDownloading(true);
    try {
      const width = 1200;
      const height = 1680;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const isNavy = posterTheme === 'navy';
      ctx.fillStyle = isNavy ? '#081428' : '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      // Subtle frame
      ctx.strokeStyle = '#EAB308';
      ctx.lineWidth = isPremiumPoster ? 12 : 8;
      ctx.strokeRect(48, 48, width - 96, height - 96);

      // Logo
      try {
        const logo = await loadImage(EVEREST_LOGO);
        const logoW = 460;
        const logoH = (logo.height / logo.width) * logoW;
        ctx.drawImage(logo, (width - logoW) / 2, 100, logoW, logoH);
      } catch {
        // fallback text if image fails
      }

      // Event title
      ctx.fillStyle = isNavy ? '#FFFFFF' : '#0A1628';
      ctx.font = 'bold 52px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(settings.eventName, width / 2, 310, width - 160);

      // Optional Premium Banner
      if (isPremiumPoster) {
        ctx.fillStyle = '#EAB308';
        ctx.beginPath();
        ctx.roundRect(width / 2 - 210, 336, 420, 48, 24);
        ctx.fill();
        ctx.fillStyle = '#071224';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText('★  ACCESO INVITADOS PREMIUM  ★', width / 2, 368);
      }

      // Evaristo circular/rounded portrait
      try {
        const evaristo = await loadImage(EVARISTO_IMG);
        const size = 270;
        const x = (width - size) / 2;
        const y = isPremiumPoster ? 410 : 385;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, 32);
        ctx.clip();
        ctx.drawImage(evaristo, x, y, size, size * (evaristo.height / evaristo.width));
        ctx.restore();

        ctx.strokeStyle = '#EAB308';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, 32);
        ctx.stroke();
      } catch {
        // ignore
      }

      // QR Code box
      const qrDataUrl = await QRCode.toDataURL(activeQrUrl, {
        width: 520,
        margin: 2,
        color: { dark: '#0A1628', light: '#FFFFFF' },
      });
      const qrImg = await loadImage(qrDataUrl);
      const qrBoxSize = 510;
      const qrX = (width - qrBoxSize) / 2;
      const qrY = 740;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(qrX - 24, qrY - 24, qrBoxSize + 48, qrBoxSize + 48, 28);
      ctx.fill();
      if (!isNavy) {
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.drawImage(qrImg, qrX, qrY, qrBoxSize, qrBoxSize);

      // Instructions
      ctx.fillStyle = '#EAB308';
      ctx.font = 'bold 42px sans-serif';
      ctx.fillText(
        isPremiumPoster ? '¡ESCANEÁ · ACCESO PREMIUM!' : '¡ESCANEÁ Y SALÍ EN PANTALLA!',
        width / 2,
        1375
      );

      ctx.fillStyle = isNavy ? '#CBD5E1' : '#334155';
      ctx.font = '28px sans-serif';
      ctx.fillText(activeCtaLine.slice(0, 76), width / 2, 1445, width - 180);
      ctx.fillText('Sin descargar aplicaciones · Directo desde tu celular', width / 2, 1500);

      const link = document.createElement('a');
      link.download = `cartel-qr-everest-${posterTier}-${posterTheme}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left: Configuration & Shareable Links */}
        <div className="no-print space-y-6 lg:col-span-5">
          <div>
            <h1 className="font-serif-display text-2xl font-semibold text-white sm:text-3xl">
              Códigos QR y Carteles para Mesas
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Generá y descargá carteles separados para <strong>Invitados Normal</strong> (solo fotos y videos) e <strong>Invitados Premium</strong> (con dedicatorias y mensajes en vivo).
            </p>
          </div>

          <section className="space-y-4 rounded-2xl border border-white/10 bg-[#0B172A] p-5">
            {/* Tier selector for QR Poster */}
            <div>
              <h2 className="text-xs font-semibold text-white">Tipo de QR para el cartel</h2>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPosterTier('normal')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    posterTier === 'normal'
                      ? 'border-[#EAB308] bg-[#132645] text-white'
                      : 'border-white/10 bg-[#081222] text-slate-300 hover:text-white'
                  }`}
                >
                  <Users className="h-3.5 w-3.5 text-[#F3C63F]" />
                  Invitados Normal
                </button>
                <button
                  type="button"
                  onClick={() => setPosterTier('premium')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    posterTier === 'premium'
                      ? 'border-[#EAB308] bg-[#EAB308]/15 text-[#F3C63F]'
                      : 'border-white/10 bg-[#081222] text-slate-300 hover:text-white'
                  }`}
                >
                  <Crown className="h-3.5 w-3.5 text-[#F3C63F]" />
                  Invitados Premium
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                {isPremiumPoster
                  ? 'Permite fotos, videos, comentarios/dedicatorias, Solo Mensaje y mostrar el nombre en pantalla.'
                  : 'Solo fotos y videos. Pide nombre o mesa únicamente como registro interno (oculto en pantalla).'}
              </p>
            </div>

            <div>
              <h2 className="text-xs font-semibold text-white">Estilo del cartel</h2>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPosterTheme('navy')}
                  className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    posterTheme === 'navy'
                      ? 'border-[#EAB308] bg-[#132645] text-white'
                      : 'border-white/10 bg-[#081222] text-slate-300'
                  }`}
                >
                  Azul Cumbre Everest
                </button>
                <button
                  type="button"
                  onClick={() => setPosterTheme('editorial')}
                  className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    posterTheme === 'editorial'
                      ? 'border-[#EAB308] bg-[#132645] text-white'
                      : 'border-white/10 bg-[#081222] text-slate-300'
                  }`}
                >
                  Blanco Editorial
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="poster-cta-input"
                className="mb-1.5 block text-xs font-semibold text-white"
              >
                Mensaje de invitación
              </label>
              <textarea
                id="poster-cta-input"
                rows={2}
                value={activeCtaLine}
                onChange={(e) =>
                  isPremiumPoster
                    ? setCtaLinePremium(e.target.value)
                    : setCtaLineNormal(e.target.value)
                }
                className="w-full rounded-lg border border-white/10 bg-[#081222] px-3 py-2 text-xs text-white focus:border-[#EAB308] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleDownloadPosterPng}
                disabled={downloading}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#EAB308] px-4 py-2.5 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                {downloading
                  ? 'Generando PNG…'
                  : isPremiumPoster
                  ? 'Descargar QR Premium PNG'
                  : 'Descargar QR Normal PNG'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#10203A] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#172C4D] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="h-4 w-4" />
                Imprimir
              </button>
            </div>
          </section>

          {/* Direct Event URLs (Normal, Premium, Projection) */}
          <section className="space-y-4 rounded-2xl border border-white/10 bg-[#0B172A] p-5">
            <h2 className="text-sm font-semibold text-white">Enlaces directos del evento</h2>

            {/* Normal Guest URL */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-200">
                  Panel Invitados Normal (solo foto/video)
                </p>
                {onOpenGuestPortal && (
                  <button
                    type="button"
                    onClick={() => onOpenGuestPortal('normal')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#F3C63F] hover:text-[#FEF08A] cursor-pointer"
                  >
                    Abrir
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={guestUrl}
                  aria-label="Enlace para invitados normal"
                  className="font-mono-tabular flex-1 truncate rounded-lg border border-white/10 bg-[#081222] px-3 py-2 text-xs text-slate-300"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(guestUrl, 'guest-normal')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#10203A] px-3 py-2 text-xs font-medium text-white hover:bg-[#172C4D] cursor-pointer whitespace-nowrap"
                >
                  {copiedTarget === 'guest-normal' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Premium Guest URL */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F3C63F]">
                  <Crown className="h-3.5 w-3.5" />
                  Panel Invitados Premium (fotos, dedicatorias y mensajes)
                </p>
                {onOpenGuestPortal && (
                  <button
                    type="button"
                    onClick={() => onOpenGuestPortal('premium')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#F3C63F] hover:text-[#FEF08A] cursor-pointer"
                  >
                    Abrir
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={guestPremiumUrl}
                  aria-label="Enlace para invitados premium"
                  className="font-mono-tabular flex-1 truncate rounded-lg border border-[#EAB308]/35 bg-[#081222] px-3 py-2 text-xs text-slate-200"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(guestPremiumUrl, 'guest-premium')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAB308]/40 bg-[#132645] px-3 py-2 text-xs font-medium text-[#F3C63F] hover:bg-[#1A335C] cursor-pointer whitespace-nowrap"
                >
                  {copiedTarget === 'guest-premium' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Projection URL */}
            <div>
              <p className="text-xs font-medium text-slate-300">
                Enlace de Pantalla de Proyección (TV / Proyector)
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={projectionUrl}
                  aria-label="Enlace de proyección en pantalla"
                  className="font-mono-tabular flex-1 truncate rounded-lg border border-white/10 bg-[#081222] px-3 py-2 text-xs text-slate-300"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(projectionUrl, 'projection')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#10203A] px-3 py-2 text-xs font-medium text-white hover:bg-[#172C4D] cursor-pointer whitespace-nowrap"
                >
                  {copiedTarget === 'projection' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Printable Poster Preview */}
        <div className="flex justify-center lg:col-span-7">
          <div
            data-testid="qr-poster-preview"
            data-poster-tier={posterTier}
            className={`w-full max-w-[460px] rounded-2xl border-2 p-8 text-center shadow-2xl ${
              posterTheme === 'navy'
                ? 'border-[#EAB308]/75 bg-gradient-to-b from-[#0C1D3A] via-[#091529] to-[#060E1B] text-white'
                : 'border-[#EAB308] bg-white text-[#0A1628]'
            }`}
          >
            <img
              src={EVEREST_LOGO}
              alt="Everest Soluciones Financieras"
              className="mx-auto h-12 w-auto object-contain"
              referrerPolicy="no-referrer"
            />

            <h2 className="font-serif-display mt-5 text-2xl font-semibold text-balance">
              {settings.eventName}
            </h2>

            {isPremiumPoster && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#EAB308] px-3.5 py-1 text-[11px] font-bold tracking-wide text-[#071224]">
                <Crown className="h-3.5 w-3.5" />
                ACCESO INVITADOS PREMIUM
              </div>
            )}

            <div className="mx-auto mt-5 h-32 w-32 overflow-hidden rounded-2xl border-2 border-[#EAB308]/75 shadow-lg">
              <img
                src={EVARISTO_IMG}
                alt="Evaristo anfitrión de Everest"
                className="h-full w-full object-cover object-top"
                referrerPolicy="no-referrer"
              />
            </div>

            <div
              className={`mx-auto mt-6 inline-block rounded-2xl p-3.5 ${
                posterTheme === 'navy'
                  ? 'bg-white shadow-xl'
                  : 'border border-slate-200 bg-white shadow-sm'
              }`}
            >
              <QrCodeDisplay value={activeQrUrl} size={210} darkColor="#0A1628" lightColor="#FFFFFF" />
            </div>

            <p className="mt-5 text-base font-bold tracking-tight text-[#EAB308]">
              {isPremiumPoster ? '¡Escaneá · Acceso Premium!' : '¡Escaneá y salí en pantalla!'}
            </p>
            <p
              className={`mt-2 text-xs leading-relaxed ${
                posterTheme === 'navy' ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {activeCtaLine}
            </p>
            <p
              className={`mt-4 border-t pt-4 text-[11px] ${
                posterTheme === 'navy'
                  ? 'border-white/10 text-slate-400'
                  : 'border-slate-200 text-slate-500'
              }`}
            >
              Sin descargar apps · Directo desde la cámara de tu celular
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
