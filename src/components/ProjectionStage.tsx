import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  ArrowLeft,
  Sparkles,
} from 'lucide-react';
import type {
  Album,
  LiveReaction,
  MediaItem,
  ProjectionSettings,
} from '../types/event';
import type { NavigateSignal } from '../hooks/useEventRealtime';
import {
  formatRelativeTimeEs,
  getCarousel3DSlotTransform,
  getCollageGridSpec,
  getCollagePageItems,
  getNextSlideIndex,
  getPolaroidTiltDeg,
  parseBackgroundVideoSource,
  selectProjectionCommentStream,
  selectProjectionVisualPlaylist,
  shouldDisplayAuthorOnScreen,
} from '../utils/projectionLogic';
import { AmbientEffectsLayer } from './AmbientEffectsLayer';
import { FloatingComments3DLayer } from './FloatingComments3DLayer';
import { LiveComments3DColumn } from './LiveComments3DColumn';
import { QrCodeDisplay } from './QrCodeDisplay';

const EVEREST_LOGO = '/assets/aistudio/everest-correo-2_3d65918a.png';
const EVARISTO_IMG = '/assets/aistudio/descarga__2__4357d661.jpeg';

interface ProjectionStageProps {
  items: MediaItem[];
  albums: Album[];
  settings: ProjectionSettings;
  reactions: LiveReaction[];
  navigateSignal: NavigateSignal;
  guestUrl: string;
  compact?: boolean;
  onExitProjection?: () => void;
  onTogglePause?: () => void;
  onNavigate?: (dir: 'next' | 'prev') => void;
  onClearSpotlight?: () => void;
}

export function ProjectionStage({
  items,
  albums,
  settings,
  reactions,
  navigateSignal,
  guestUrl,
  compact = false,
  onExitProjection,
  onTogglePause,
  onNavigate,
  onClearSpotlight,
}: ProjectionStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [transitionReplaySeq, setTransitionReplaySeq] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [audioActive, setAudioActive] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioRafRef = useRef<number | null>(null);
  const lastSeqRef = useRef(navigateSignal.seq);
  const prevTransitionRef = useRef(settings.transition);

  // Left 3/4 stage shows ONLY photos & videos so text comments shine exclusively in the Right 1/4 3D bubble stream
  const playlist = useMemo(
    () => selectProjectionVisualPlaylist(items, settings),
    [items, settings]
  );

  // Right 1/4 stage shows live approved text comments & captions as fluid 3D chat bubbles
  const liveComments = useMemo(
    () => selectProjectionCommentStream(items, settings.activeAlbumId),
    [items, settings.activeAlbumId]
  );

  const isCollage = settings.rhythm === 'collage' && !settings.spotlightItemId;
  const collageCount = Math.min(6, Math.max(1, settings.collageCount || 3));
  const collagePageCount = useMemo(() => {
    if (!isCollage || playlist.length === 0) return playlist.length;
    return Math.max(1, Math.ceil(playlist.length / collageCount));
  }, [isCollage, playlist.length, collageCount]);

  const effectiveStepCount = isCollage ? collagePageCount : playlist.length;

  const collageItems = useMemo(
    () => (isCollage ? getCollagePageItems(playlist, slideIndex, collageCount) : []),
    [isCollage, playlist, slideIndex, collageCount]
  );

  const collageSpec = useMemo(
    () => getCollageGridSpec(collageCount, settings.mediaOrientation),
    [collageCount, settings.mediaOrientation]
  );

  const parsedBgVideo = useMemo(
    () =>
      settings.background === 'video'
        ? parseBackgroundVideoSource(settings.backgroundVideoUrl)
        : ({ kind: 'none' } as const),
    [settings.background, settings.backgroundVideoUrl]
  );

  const approvedPhotos = useMemo(
    () => items.filter((i) => i.status === 'approved' && i.type === 'photo' && i.imageUrl),
    [items]
  );

  const activeAlbumName = useMemo(() => {
    if (settings.activeAlbumId === 'all') return 'Todos los álbumes';
    return albums.find((a) => a.id === settings.activeAlbumId)?.name || 'En Vivo';
  }, [albums, settings.activeAlbumId]);

  // Replay animation immediately when switching transition style so user sees the 3D effect right away
  useEffect(() => {
    if (prevTransitionRef.current !== settings.transition) {
      prevTransitionRef.current = settings.transition;
      setDirection(1);
      setTransitionReplaySeq((s) => s + 1);
    }
  }, [settings.transition]);

  useEffect(() => {
    if (effectiveStepCount === 0) {
      setSlideIndex(0);
    } else if (slideIndex >= effectiveStepCount) {
      setSlideIndex(0);
    }
  }, [effectiveStepCount, slideIndex]);

  useEffect(() => {
    if (navigateSignal.seq !== lastSeqRef.current) {
      lastSeqRef.current = navigateSignal.seq;
      setDirection(navigateSignal.direction === 'prev' ? -1 : 1);
      setSlideIndex((prev) =>
        getNextSlideIndex(prev, effectiveStepCount, navigateSignal.direction)
      );
      setTransitionReplaySeq((s) => s + 1);
    }
  }, [navigateSignal, effectiveStepCount]);

  useEffect(() => {
    if (
      settings.isPaused ||
      effectiveStepCount <= 1 ||
      Boolean(settings.spotlightItemId)
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setDirection(1);
      setSlideIndex((prev) => getNextSlideIndex(prev, effectiveStepCount, 'next'));
    }, Math.max(3, settings.intervalSeconds) * 1000);

    return () => window.clearInterval(timer);
  }, [
    settings.isPaused,
    settings.intervalSeconds,
    settings.spotlightItemId,
    effectiveStepCount,
  ]);

  useEffect(() => {
    if (compact) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setDirection(1);
        setSlideIndex((prev) => getNextSlideIndex(prev, effectiveStepCount, 'next'));
      } else if (e.key === 'ArrowLeft') {
        setDirection(-1);
        setSlideIndex((prev) => getNextSlideIndex(prev, effectiveStepCount, 'prev'));
      } else if (e.key === ' ') {
        e.preventDefault();
        onTogglePause?.();
      } else if (e.key === 'Escape' && !document.fullscreenElement) {
        onExitProjection?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [compact, effectiveStepCount, onTogglePause, onExitProjection]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleAudioReactive = async () => {
    if (audioActive) {
      if (audioRafRef.current) cancelAnimationFrame(audioRafRef.current);
      audioStreamRef.current?.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
      setAudioActive(false);
      setAudioLevel(0);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      setAudioActive(true);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((sum, v) => sum + v, 0) / data.length;
        setAudioLevel(Math.min(1, avg / 140));
        audioRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setAudioActive(false);
    }
  };

  useEffect(() => {
    return () => {
      if (audioRafRef.current) cancelAnimationFrame(audioRafRef.current);
      audioStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  };

  const currentItem = playlist[slideIndex] || playlist[0] || null;
  const isLightTheme = settings.background === 'nieve';
  const isVertical = settings.mediaOrientation === 'vertical';
  const transition = settings.transition;
  const commentLayout = settings.commentLayout || 'sidebar';
  const commentBubbleSize = settings.commentBubbleSize || 'md';
  const showSidebarColumn = settings.showMessageRibbon && commentLayout === 'sidebar';
  const showFloatingComments = settings.showMessageRibbon && commentLayout === 'floating';
  const showBottomRibbon =
    settings.showMessageRibbon && commentLayout === 'ribbon' && liveComments.length > 0;
  const showClassicCompanionCard =
    commentLayout === 'ribbon' && (settings.showQrOverlay || settings.showEvaristoHost);
  const showFloatingQrDock =
    !showSidebarColumn &&
    !showClassicCompanionCard &&
    (settings.showQrOverlay || settings.showEvaristoHost);

  const prevItem =
    playlist.length > 1
      ? playlist[getNextSlideIndex(slideIndex, playlist.length, 'prev')]
      : null;
  const nextItem =
    playlist.length > 1
      ? playlist[getNextSlideIndex(slideIndex, playlist.length, 'next')]
      : null;

  const rainDrops = useMemo(() => {
    if (!settings.showThumbnailRain || approvedPhotos.length === 0) return [];
    const count = compact ? 5 : 9;
    return Array.from({ length: count }, (_, idx) => {
      const photo = approvedPhotos[idx % approvedPhotos.length];
      return {
        key: `rain-${idx}-${photo.id}`,
        imageUrl: photo.imageUrl!,
        left: `${6 + ((idx * 11) % 86)}%`,
        duration: `${16 + (idx % 5) * 3.5}s`,
        delay: `${-(idx * 2.7)}s`,
        width: compact ? 46 : isVertical ? 70 : 96,
        height: compact ? (isVertical ? 70 : 38) : isVertical ? 108 : 72,
      };
    });
  }, [settings.showThumbnailRain, approvedPhotos, compact, isVertical]);

  // Distinct, genuine 3D motion presets for Single focus mode
  const singleMotion = useMemo(() => {
    const dir = direction;
    switch (transition) {
      case 'carousel':
        return {
          initial: {
            opacity: 0,
            x: dir * (compact ? 110 : 280),
            rotateY: dir * -44,
            scale: 0.72,
            z: -140,
          },
          animate: {
            opacity: 1,
            x: 0,
            rotateY: 0,
            scale: 1,
            z: 36,
          },
          exit: {
            opacity: 0,
            x: dir * (compact ? -110 : -280),
            rotateY: dir * 44,
            scale: 0.72,
            z: -140,
          },
          transition: { duration: 0.72, ease: [0.22, 1, 0.36, 1] as const },
        };
      case 'flip':
        return {
          initial: {
            opacity: 0,
            rotateY: dir * -170,
            scale: 0.82,
          },
          animate: {
            opacity: 1,
            rotateY: 0,
            scale: 1,
          },
          exit: {
            opacity: 0,
            rotateY: dir * 170,
            scale: 0.82,
          },
          transition: { duration: 0.82, ease: [0.22, 1, 0.36, 1] as const },
        };
      case 'polaroid': {
        const tilt = dir > 0 ? -3.6 : 3.6;
        return {
          initial: {
            opacity: 0,
            y: compact ? -70 : -180,
            scale: 0.76,
            rotate: tilt * 3.2,
          },
          animate: {
            opacity: 1,
            y: 0,
            scale: 1,
            rotate: tilt,
          },
          exit: {
            opacity: 0,
            y: compact ? 60 : 150,
            scale: 0.84,
            rotate: -tilt * 2.4,
          },
          transition: { duration: 0.7, ease: [0.16, 1, 0.3, 1] as const },
        };
      }
      case 'slide':
        return {
          initial: { opacity: 0, x: dir * (compact ? 140 : 340) },
          animate: { opacity: 1, x: 0 },
          exit: { opacity: 0, x: dir * (compact ? -140 : -340) },
          transition: { duration: 0.56, ease: [0.22, 1, 0.36, 1] as const },
        };
      case 'zoom':
        return {
          initial: { opacity: 0, scale: 0.62 },
          animate: { opacity: 1, scale: 1 },
          exit: { opacity: 0, scale: 1.2 },
          transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] as const },
        };
      case 'fade':
      default:
        return {
          initial: { opacity: 0 },
          animate: { opacity: 1 },
          exit: { opacity: 0 },
          transition: { duration: 0.68, ease: 'easeInOut' as const },
        };
    }
  }, [transition, direction, compact]);

  // Distinct per-card 3D / Polaroid / Flip / Slide / Zoom / Fade motion for Collage mode!
  const getCollageCardMotion = (idx: number, total: number) => {
    const dir = direction;
    const stagger = idx * 0.085;

    switch (transition) {
      case 'carousel': {
        const slot = getCarousel3DSlotTransform(idx, total);
        return {
          initial: {
            opacity: 0,
            x: dir * (compact ? 95 : 230),
            rotateY: dir * -46,
            scale: 0.68,
            z: -120,
          },
          animate: {
            opacity: slot.opacity,
            x: 0,
            rotateY: slot.rotateY,
            scale: slot.scale,
            z: slot.translateZ,
          },
          exit: {
            opacity: 0,
            x: dir * (compact ? -95 : -230),
            rotateY: dir * 46,
            scale: 0.68,
            z: -120,
          },
          transition: {
            duration: 0.72,
            delay: stagger,
            ease: [0.22, 1, 0.36, 1] as const,
          },
          zIndex: slot.zIndex,
          isCenter: slot.isCenter,
        };
      }
      case 'flip': {
        // Subtle 3D book-page resting angle so even static frame looks unmistakably 3D-flipped
        const restRotateY = total === 1 ? 0 : idx % 2 === 0 ? 7 : -7;
        return {
          initial: {
            opacity: 0,
            rotateY: dir * -175,
            scale: 0.8,
          },
          animate: {
            opacity: 1,
            rotateY: restRotateY,
            scale: 1,
          },
          exit: {
            opacity: 0,
            rotateY: dir * 175,
            scale: 0.8,
          },
          transition: {
            duration: 0.82,
            delay: idx * 0.11,
            ease: [0.22, 1, 0.36, 1] as const,
          },
          zIndex: 10 + idx,
          isCenter: false,
        };
      }
      case 'polaroid': {
        const tilt = getPolaroidTiltDeg(idx) * (compact ? 0.85 : 1);
        return {
          initial: {
            opacity: 0,
            y: compact ? -65 : -160,
            scale: 0.74,
            rotate: tilt * 2.8,
          },
          animate: {
            opacity: 1,
            y: 0,
            scale: 1,
            rotate: tilt,
          },
          exit: {
            opacity: 0,
            y: compact ? 55 : 130,
            scale: 0.84,
            rotate: -tilt * 2.2,
          },
          transition: {
            duration: 0.68,
            delay: idx * 0.09,
            ease: [0.16, 1, 0.3, 1] as const,
          },
          zIndex: 10 + idx,
          isCenter: false,
        };
      }
      case 'slide':
        return {
          initial: { opacity: 0, x: dir * (compact ? 110 : 280) },
          animate: { opacity: 1, x: 0 },
          exit: { opacity: 0, x: dir * (compact ? -110 : -280) },
          transition: {
            duration: 0.54,
            delay: idx * 0.06,
            ease: [0.22, 1, 0.36, 1] as const,
          },
          zIndex: 10,
          isCenter: false,
        };
      case 'zoom':
        return {
          initial: { opacity: 0, scale: 0.62 },
          animate: { opacity: 1, scale: 1 },
          exit: { opacity: 0, scale: 1.18 },
          transition: {
            duration: 0.62,
            delay: idx * 0.07,
            ease: [0.16, 1, 0.3, 1] as const,
          },
          zIndex: 10,
          isCenter: false,
        };
      case 'fade':
      default:
        return {
          initial: { opacity: 0 },
          animate: { opacity: 1 },
          exit: { opacity: 0 },
          transition: {
            duration: 0.65,
            delay: idx * 0.05,
            ease: 'easeInOut' as const,
          },
          zIndex: 10,
          isCenter: false,
        };
    }
  };

  const bgClasses: Record<ProjectionSettings['background'], string> = {
    cumbre: 'bg-[#071224] text-slate-100',
    gala: 'bg-[#0C0B09] text-amber-50',
    nieve: 'bg-[#F5F7FA] text-[#0A1628]',
    aura: 'bg-[#08101D] text-slate-100',
    video: 'bg-[#060E1B] text-slate-100',
  };

  const renderMediaVisual = (item: MediaItem, applyKenBurns: boolean) => {
    if (item.type === 'video' && item.videoUrl) {
      return (
        <video
          src={item.videoUrl}
          autoPlay
          loop
          muted
          playsInline
          className="h-full w-full object-cover"
        />
      );
    }
    if (item.imageUrl) {
      return (
        <img
          src={item.imageUrl}
          alt={item.message || `Foto compartida por ${item.author}`}
          className={`h-full w-full object-cover ${applyKenBurns ? 'animate-ken-burns' : ''}`}
          referrerPolicy="no-referrer"
        />
      );
    }
    return null;
  };

  const renderPolaroidCardContent = (item: MediaItem, isSingle: boolean) => (
    <>
      {/* Subtle gold tape strip at top center of physical Polaroid print */}
      {!compact && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1 left-1/2 z-20 h-3.5 w-14 -translate-x-1/2 rounded-sm bg-[#EAB308]/55 shadow-sm backdrop-blur-xs"
        />
      )}
      {item.type === 'photo' || item.type === 'video' ? (
        <div className="flex h-full w-full flex-col">
          <div className="relative flex-1 overflow-hidden rounded-sm bg-slate-900">
            {renderMediaVisual(item, false)}
          </div>
          {/* Authentic wide Polaroid white paper caption margin BELOW photo */}
          <div
            className={`shrink-0 bg-[#FAFAFA] text-left text-[#0A1628] ${
              compact
                ? 'px-1.5 pt-1.5 pb-1'
                : isSingle
                ? 'px-3 pt-3.5 pb-2.5'
                : collageCount >= 5
                ? 'px-2 pt-2 pb-1'
                : 'px-2.5 pt-3 pb-1.5'
            }`}
          >
            {shouldDisplayAuthorOnScreen(item) ? (
              <p
                className={`font-serif-display truncate font-semibold text-[#0A1628] ${
                  compact
                    ? 'text-[8px]'
                    : isSingle
                    ? 'text-base'
                    : collageCount >= 5
                    ? 'text-xs'
                    : 'text-sm'
                }`}
              >
                {item.author}
              </p>
            ) : (
              <p
                className={`font-serif-display truncate font-semibold text-[#B45309] ${
                  compact
                    ? 'text-[8px]'
                    : isSingle
                    ? 'text-sm'
                    : collageCount >= 5
                    ? 'text-[11px]'
                    : 'text-xs'
                }`}
              >
                Everest Live
              </p>
            )}
            {item.message && !compact && (
              <p
                className={`mt-0.5 line-clamp-2 text-slate-600 ${
                  isSingle ? 'text-xs' : 'text-[11px]'
                }`}
              >
                {item.message}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`flex h-full w-full flex-col justify-between rounded-sm bg-[#FFFDF7] text-[#0A1628] ${
            compact ? 'p-2' : 'p-5'
          }`}
        >
          <span
            className={`font-semibold text-[#B45309] ${compact ? 'text-[8px]' : 'text-xs'}`}
          >
            Dedicatoria Everest
          </span>
          <p
            className={`font-serif-display leading-snug text-[#0A1628] ${
              compact ? 'text-[10px] line-clamp-3' : isSingle ? 'text-2xl lg:text-3xl' : 'text-base lg:text-lg line-clamp-5'
            }`}
          >
            “{item.message}”
          </p>
          <p
            className={`truncate border-t border-slate-200 pt-2 font-serif-display font-semibold text-[#0A1628] ${
              compact ? 'text-[9px]' : 'text-xs'
            }`}
          >
            — {item.author}
          </p>
        </div>
      )}
    </>
  );

  // Use 3D horizontal Coverflow flex arc for Carousel 3D when <= 3 items, or 3D perspective grid for 4-6 items
  const isCarouselArcCollage = isCollage && transition === 'carousel' && collageItems.length <= 3;

  return (
    <div
      ref={containerRef}
      data-testid={compact ? 'projection-monitor' : 'projection-stage'}
      data-orientation={settings.mediaOrientation}
      data-rhythm={settings.rhythm}
      data-transition={transition}
      data-collage-count={collageCount}
      data-comment-layout={commentLayout}
      data-bubble-size={commentBubbleSize}
      className={`group relative flex flex-col overflow-hidden select-none ${
        compact ? 'aspect-video w-full rounded-xl border border-slate-800' : 'h-screen w-screen'
      } ${bgClasses[settings.background]}`}
    >
      {/* Background Video Layer (Direct MP4/WebM Upload or Link / YouTube Embed) */}
      {settings.background === 'video' && parsedBgVideo.kind !== 'none' && (
        <div
          aria-hidden="true"
          data-testid="background-video-layer"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
        >
          {parsedBgVideo.kind === 'direct' ? (
            <video
              key={parsedBgVideo.url}
              src={parsedBgVideo.url}
              autoPlay
              loop
              muted
              playsInline
              className="h-full w-full object-cover"
            />
          ) : (
            <iframe
              key={parsedBgVideo.embedUrl}
              src={parsedBgVideo.embedUrl}
              title="Video de fondo en proyección"
              allow="autoplay; encrypted-media"
              className="pointer-events-none absolute top-1/2 left-1/2 h-[125%] w-[125%] -translate-x-1/2 -translate-y-1/2 border-0"
            />
          )}
          <div
            className="absolute inset-0 transition-opacity duration-300"
            style={{
              backgroundColor: `rgba(6, 14, 27, ${settings.backgroundVideoDim ?? 0.45})`,
            }}
          />
        </div>
      )}

      {/* Standard Everest Theme Backgrounds (or fallback when video URL is empty) */}
      {(settings.background === 'cumbre' ||
        (settings.background === 'video' && parsedBgVideo.kind === 'none')) && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute inset-0 opacity-90"
            style={{
              background:
                'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(28, 63, 122, 0.45), transparent 72%), radial-gradient(ellipse 55% 40% at 85% 95%, rgba(234, 179, 8, 0.14), transparent 70%)',
            }}
          />
          <svg
            viewBox="0 0 1440 320"
            preserveAspectRatio="none"
            className="absolute bottom-0 left-0 h-1/3 w-full opacity-20"
          >
            <path
              d="M0,320 L0,235 L210,130 L390,220 L660,72 L890,195 L1120,105 L1440,210 L1440,320 Z"
              fill="#1E3A6D"
            />
            <path
              d="M0,320 L0,275 L290,190 L520,255 L780,140 L1020,235 L1260,165 L1440,255 L1440,320 Z"
              fill="#0F2344"
            />
          </svg>
        </div>
      )}

      {settings.background === 'gala' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 50% at 20% 10%, rgba(234, 179, 8, 0.2), transparent 65%), radial-gradient(ellipse 65% 55% at 80% 90%, rgba(180, 120, 24, 0.16), transparent 65%)',
          }}
        />
      )}

      {settings.background === 'aura' && currentItem?.imageUrl && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src={currentItem.imageUrl}
            alt=""
            className="h-full w-full scale-110 object-cover opacity-28 blur-3xl transition-opacity duration-700"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-[#071224]/68" />
        </div>
      )}

      {settings.background === 'nieve' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 50% at 50% 0%, rgba(234, 179, 8, 0.08), transparent 68%)',
          }}
        />
      )}

      {/* Atmospheric Particle Effects (Snow, Gold Sparkles, Alpine Aurora, Gala Confetti) */}
      <AmbientEffectsLayer
        effect={settings.ambientEffect || 'snow'}
        compact={compact}
        isLight={isLightTheme}
      />

      {/* Optional Audio-Reactive subtle horizon glow */}
      {audioActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-25 h-1.5 bg-[#EAB308] transition-transform duration-100"
          style={{
            transform: `scaleX(${0.25 + audioLevel * 0.75})`,
            opacity: 0.4 + audioLevel * 0.6,
          }}
        />
      )}

      {/* Lluvia de Miniaturas (Thumbnail Rain Layer) */}
      {settings.showThumbnailRain && rainDrops.length > 0 && (
        <div
          aria-hidden="true"
          data-testid="thumbnail-rain-layer"
          className="pointer-events-none absolute inset-0 z-5 overflow-hidden"
        >
          {rainDrops.map((drop) => (
            <div
              key={drop.key}
              className="animate-thumb-rain absolute top-0 overflow-hidden rounded-lg border border-white/20 shadow-lg"
              style={
                {
                  left: drop.left,
                  width: drop.width,
                  height: drop.height,
                  '--rain-duration': drop.duration,
                  '--rain-delay': drop.delay,
                } as React.CSSProperties
              }
            >
              <img
                src={drop.imageUrl}
                alt=""
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          ))}
        </div>
      )}

      {/* Top Projection Bar */}
      <header
        className={`relative z-20 flex items-center justify-between gap-4 border-b ${
          isLightTheme ? 'border-slate-200/80 bg-white/75' : 'border-white/10 bg-[#071224]/60'
        } backdrop-blur-md ${compact ? 'px-4 py-2' : 'px-8 py-4'}`}
      >
        <div className="flex items-center gap-4 min-w-0">
          <img
            src={EVEREST_LOGO}
            alt="Everest Soluciones Financieras"
            className={compact ? 'h-6 w-auto object-contain' : 'h-11 w-auto object-contain'}
            referrerPolicy="no-referrer"
          />
          <div
            className={`h-6 w-px shrink-0 ${isLightTheme ? 'bg-slate-300' : 'bg-white/15'}`}
          />
          <div className="min-w-0">
            <h1
              className={`font-serif-display truncate font-semibold tracking-tight ${
                compact ? 'text-xs' : 'text-xl lg:text-2xl'
              }`}
            >
              {settings.eventName}
            </h1>
            {!compact && (
              <p
                className={`truncate text-xs ${
                  isLightTheme ? 'text-slate-600' : 'text-slate-300/80'
                }`}
              >
                {settings.eventSubtitle}
              </p>
            )}
          </div>
        </div>

        <div
          className={`flex items-center gap-3 shrink-0 font-mono-tabular ${
            compact ? 'text-[10px]' : 'text-xs'
          } ${isLightTheme ? 'text-slate-600' : 'text-slate-300'}`}
        >
          <span className="truncate max-w-[200px]">{activeAlbumName}</span>
          <span aria-hidden="true">·</span>
          <span>
            {effectiveStepCount > 0
              ? `${Math.min(slideIndex + 1, effectiveStepCount)} / ${effectiveStepCount}`
              : '0 / 0'}
          </span>
          {settings.spotlightItemId && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#EAB308]">Fijada en pantalla</span>
            </>
          )}
        </div>
      </header>

      {/* Center Projection Area: Adapts cleanly to sidebar (3/4 + 1/4), ribbon, or fullscreen floating bubbles */}
      <main className="relative z-20 flex flex-1 min-h-0 w-full items-stretch overflow-hidden">
        {/* Main Photo & Video Canvas with true 3D Perspective */}
        <div
          data-testid="projection-photos-stage"
          className={`relative flex h-full min-w-0 items-center justify-center ${
            showSidebarColumn ? 'w-3/4' : 'flex-1 w-full'
          } ${compact ? 'p-3' : 'px-8 py-6'}`}
          style={{
            perspective: transition === 'carousel' || transition === 'flip' ? '1150px' : '1400px',
            perspectiveOrigin: '50% 50%',
          }}
        >
          {/* Subtle 3D Stage Floor Glow for Carousel 3D */}
          {transition === 'carousel' && playlist.length > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1 left-1/2 h-10 w-3/4 -translate-x-1/2 rounded-full blur-2xl"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(234,179,8,0.28) 0%, rgba(30,58,109,0.22) 55%, transparent 80%)',
              }}
            />
          )}

          {playlist.length === 0 ? (
            <div
              className={`flex max-w-xl flex-col items-center text-center ${
                compact ? 'gap-2 p-4' : 'gap-5 p-10'
              }`}
            >
              <img
                src={EVARISTO_IMG}
                alt="Evaristo anfitrión Everest"
                className={`rounded-2xl object-cover object-top shadow-2xl border border-[#EAB308]/40 ${
                  compact ? 'h-20 w-20' : 'h-44 w-44'
                }`}
                referrerPolicy="no-referrer"
              />
              <h2
                className={`font-serif-display font-semibold text-balance ${
                  compact ? 'text-sm' : 'text-3xl'
                }`}
              >
                ¡Escaneá el QR y estrená la pantalla!
              </h2>
              <p
                className={`max-w-md ${compact ? 'text-[11px]' : 'text-base'} ${
                  isLightTheme ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                Evaristo te invita a subir la primera foto o video en este álbum.
              </p>
            </div>
          ) : isCollage ? (
            /* Dynamic Vertical / Horizontal Collage (1 to 6 items per screen) with TRUE 3D Transitions */
            <AnimatePresence mode="wait">
              <motion.div
                key={`collage-${slideIndex}-${collageCount}-${settings.mediaOrientation}-${transition}-${transitionReplaySeq}`}
                initial={{ opacity: 0.99 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0.99 }}
                transition={{ duration: 0.45 }}
                data-testid="collage-grid"
                className={
                  isCarouselArcCollage
                    ? `flex h-full w-full items-center justify-center ${
                        compact ? 'gap-1.5 px-3' : 'gap-5 px-8'
                      }`
                    : `grid h-full w-full items-center justify-items-center ${
                        collageSpec.maxWidthClass
                      } ${compact ? 'gap-2' : transition === 'polaroid' ? 'gap-7 px-6 py-4' : 'gap-4'}`
                }
                style={{
                  transformStyle: 'preserve-3d',
                  ...(isCarouselArcCollage
                    ? {}
                    : {
                        gridTemplateColumns: `repeat(${collageSpec.cols}, minmax(0, 1fr))`,
                        gridTemplateRows: `repeat(${collageSpec.rows}, minmax(0, 1fr))`,
                      }),
                }}
              >
                {collageItems.map((item, idx) => {
                  const cardMotion = getCollageCardMotion(idx, collageItems.length);
                  const isPolaroid = transition === 'polaroid';
                  const isCarousel = transition === 'carousel';
                  const isFlip = transition === 'flip';

                  return (
                    <motion.article
                      key={`${item.id}-${idx}-${transition}-${transitionReplaySeq}`}
                      initial={cardMotion.initial}
                      animate={cardMotion.animate}
                      exit={cardMotion.exit}
                      transition={cardMotion.transition}
                      data-testid="collage-card"
                      style={{
                        transformStyle: 'preserve-3d',
                        backfaceVisibility: 'hidden',
                        zIndex: cardMotion.zIndex,
                      }}
                      className={`relative flex max-h-full flex-col overflow-hidden ${
                        isCarouselArcCollage
                          ? isVertical
                            ? 'h-[86%] max-w-[30%] aspect-[9/16] shrink-0'
                            : 'h-[78%] w-[30%] shrink-0'
                          : isPolaroid
                          ? isVertical
                            ? 'h-[92%] w-full'
                            : 'h-[92%] w-full'
                          : isVertical
                          ? collageCount >= 4 && collageCount <= 5
                            ? 'aspect-[9/16] w-full'
                            : 'h-full w-full'
                          : 'h-full w-full'
                      } ${
                        isPolaroid
                          ? compact
                            ? 'rounded-sm bg-[#FAFAFA] p-1 pb-0.5 text-[#0A1628] shadow-[0_14px_30px_rgba(0,0,0,0.48)] ring-1 ring-black/10'
                            : 'rounded-sm bg-[#FAFAFA] p-2.5 pb-1 text-[#0A1628] shadow-[0_24px_50px_rgba(0,0,0,0.62)] ring-1 ring-black/10'
                          : isCarousel
                          ? cardMotion.isCenter
                            ? 'rounded-2xl border-2 border-[#EAB308]/80 bg-[#0A1628] shadow-[0_28px_65px_rgba(0,0,0,0.75)]'
                            : 'rounded-2xl border border-white/25 bg-[#0A1628]/90 shadow-[0_20px_48px_rgba(0,0,0,0.62)]'
                          : isFlip
                          ? 'rounded-2xl border border-[#EAB308]/40 bg-[#0A1628] shadow-[0_26px_55px_rgba(0,0,0,0.68)]'
                          : isLightTheme
                          ? 'rounded-2xl border border-slate-200 bg-white shadow-xl'
                          : 'rounded-2xl border border-white/15 bg-[#0A1628]/92 shadow-2xl'
                      }`}
                    >
                      {isPolaroid ? (
                        renderPolaroidCardContent(item, false)
                      ) : item.type === 'photo' || item.type === 'video' ? (
                        <div className="relative h-full w-full flex-1 overflow-hidden rounded-xl bg-black/40">
                          {renderMediaVisual(item, transition === 'zoom')}
                          {(shouldDisplayAuthorOnScreen(item) || Boolean(item.message)) && (
                            <>
                              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
                              <div
                                className={`absolute inset-x-0 bottom-0 text-white ${
                                  compact ? 'p-2' : collageCount >= 5 ? 'p-3' : 'p-4'
                                }`}
                              >
                                {shouldDisplayAuthorOnScreen(item) && (
                                  <p
                                    className={`truncate font-semibold text-[#F3C63F] ${
                                      compact ? 'text-[9px]' : collageCount >= 5 ? 'text-xs' : 'text-sm'
                                    }`}
                                  >
                                    {item.author}
                                  </p>
                                )}
                                {item.message && !compact && (
                                  <p
                                    className={`mt-0.5 line-clamp-2 text-slate-100/95 ${
                                      collageCount >= 5 ? 'text-[11px]' : 'text-xs'
                                    }`}
                                  >
                                    {item.message}
                                  </p>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`flex h-full w-full flex-col justify-between rounded-xl ${
                            isLightTheme
                              ? 'bg-slate-50 text-[#0A1628]'
                              : 'bg-gradient-to-br from-[#0F2344] to-[#081326] text-white'
                          } ${compact ? 'p-2.5' : 'p-5'}`}
                        >
                          <span
                            className={`font-semibold text-[#EAB308] ${
                              compact ? 'text-[8px]' : 'text-xs'
                            }`}
                          >
                            Mensaje en vivo
                          </span>
                          <p
                            className={`font-serif-display leading-snug ${
                              compact
                                ? 'text-[10px] line-clamp-3'
                                : collageCount >= 5
                                ? 'text-sm line-clamp-5'
                                : 'text-lg lg:text-xl line-clamp-5'
                            }`}
                          >
                            “{item.message}”
                          </p>
                          <p
                            className={`truncate font-semibold text-[#EAB308] ${
                              compact ? 'text-[9px]' : 'text-xs'
                            }`}
                          >
                            {item.author}
                          </p>
                        </div>
                      )}
                    </motion.article>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          ) : (
            /* Single Focus / 3D Coverflow Carousel / Polaroid / 3D Flip Stage */
            <div
              className="relative flex h-full w-full items-center justify-center"
              style={{ transformStyle: 'preserve-3d' }}
            >
              {/* Carousel 3D Angled Side Cards (Visible in both full projection and compact monitor!) */}
              {transition === 'carousel' && prevItem && nextItem && (
                <>
                  <motion.div
                    key={`carousel-prev-${prevItem.id}`}
                    initial={{ opacity: 0, x: -40, rotateY: 44 }}
                    animate={{ opacity: 0.68, x: 0, rotateY: 34 }}
                    transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                    className={`pointer-events-none absolute overflow-hidden rounded-2xl border border-white/25 shadow-[0_24px_55px_rgba(0,0,0,0.65)] ${
                      compact
                        ? isVertical
                          ? 'left-4 h-[74%] aspect-[9/16]'
                          : 'left-2 h-[58%] w-[26%]'
                        : isVertical
                        ? 'left-6 h-[76%] aspect-[9/16]'
                        : 'left-4 h-[64%] w-[27%]'
                    }`}
                    style={{
                      transform: 'scale(0.84) translateZ(-70px)',
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    {prevItem.type === 'video' && prevItem.videoUrl ? (
                      <video
                        src={prevItem.videoUrl}
                        muted
                        loop
                        autoPlay
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : prevItem.imageUrl ? (
                      <img
                        src={prevItem.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-[#0F2344] p-4 text-center text-xs">
                        {prevItem.message}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-r from-[#071224]/55 via-transparent to-transparent" />
                  </motion.div>

                  <motion.div
                    key={`carousel-next-${nextItem.id}`}
                    initial={{ opacity: 0, x: 40, rotateY: -44 }}
                    animate={{ opacity: 0.68, x: 0, rotateY: -34 }}
                    transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                    className={`pointer-events-none absolute overflow-hidden rounded-2xl border border-white/25 shadow-[0_24px_55px_rgba(0,0,0,0.65)] ${
                      compact
                        ? isVertical
                          ? 'right-4 h-[74%] aspect-[9/16]'
                          : 'right-2 h-[58%] w-[26%]'
                        : isVertical
                        ? 'right-6 h-[76%] aspect-[9/16]'
                        : 'right-4 h-[64%] w-[27%]'
                    }`}
                    style={{
                      transform: 'scale(0.84) translateZ(-70px)',
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    {nextItem.type === 'video' && nextItem.videoUrl ? (
                      <video
                        src={nextItem.videoUrl}
                        muted
                        loop
                        autoPlay
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : nextItem.imageUrl ? (
                      <img
                        src={nextItem.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-[#0F2344] p-4 text-center text-xs">
                        {nextItem.message}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-l from-[#071224]/55 via-transparent to-transparent" />
                  </motion.div>
                </>
              )}

              <AnimatePresence mode="wait">
                {currentItem && (
                  <motion.div
                    key={`${currentItem.id}-${settings.mediaOrientation}-${transition}-${transitionReplaySeq}`}
                    initial={singleMotion.initial}
                    animate={singleMotion.animate}
                    exit={singleMotion.exit}
                    transition={singleMotion.transition}
                    style={{
                      transformStyle: 'preserve-3d',
                      backfaceVisibility: 'hidden',
                    }}
                    className={`relative z-20 flex h-full items-center justify-center ${
                      isVertical
                        ? 'aspect-[9/16] max-h-full w-auto max-w-full'
                        : transition === 'carousel'
                        ? 'w-full max-w-[66%]'
                        : 'w-full max-w-5xl'
                    }`}
                  >
                    {transition === 'polaroid' ? (
                      <figure
                        className={`relative flex h-full max-h-full w-full flex-col overflow-hidden rounded-sm bg-[#FAFAFA] text-[#0A1628] shadow-[0_28px_60px_rgba(0,0,0,0.68)] ring-1 ring-black/10 ${
                          compact ? 'p-1.5 pb-1' : 'p-3.5 pb-2'
                        }`}
                      >
                        {renderPolaroidCardContent(currentItem, true)}
                      </figure>
                    ) : currentItem.type === 'photo' || currentItem.type === 'video' ? (
                      <figure
                        className={`relative flex h-full max-h-full w-full flex-col overflow-hidden shadow-2xl ${
                          transition === 'carousel'
                            ? 'rounded-2xl border-2 border-[#EAB308]/80 bg-[#0A1628] shadow-[0_32px_70px_rgba(0,0,0,0.8)]'
                            : transition === 'flip'
                            ? 'rounded-2xl border border-[#EAB308]/45 bg-[#0A1628] shadow-[0_28px_65px_rgba(0,0,0,0.75)]'
                            : isLightTheme
                            ? 'rounded-2xl border border-slate-200 bg-white'
                            : 'rounded-2xl border border-white/15 bg-[#0A1628]'
                        }`}
                      >
                        <div className="relative flex-1 overflow-hidden rounded-lg bg-black/40">
                          {renderMediaVisual(currentItem, transition === 'zoom')}
                          {(shouldDisplayAuthorOnScreen(currentItem) || Boolean(currentItem.message)) && (
                            <>
                              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
                              <figcaption
                                className={`absolute inset-x-0 bottom-0 text-white ${
                                  compact ? 'p-2.5' : isVertical ? 'p-5' : 'p-6 lg:p-8'
                                }`}
                              >
                                {currentItem.message && (
                                  <p
                                    className={`font-medium leading-snug text-white drop-shadow ${
                                      compact
                                        ? 'text-[11px] line-clamp-2'
                                        : isVertical
                                        ? 'text-base lg:text-lg'
                                        : 'text-xl lg:text-2xl max-w-3xl'
                                    }`}
                                  >
                                    {currentItem.message}
                                  </p>
                                )}
                                {shouldDisplayAuthorOnScreen(currentItem) && (
                                  <div
                                    className={`mt-1.5 flex items-center gap-2 text-slate-200/90 ${
                                      compact ? 'text-[9px]' : 'text-sm'
                                    }`}
                                  >
                                    <span className="font-semibold text-[#F3C63F]">
                                      {currentItem.author}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono-tabular">
                                      {formatRelativeTimeEs(currentItem.createdAt)}
                                    </span>
                                  </div>
                                )}
                              </figcaption>
                            </>
                          )}
                        </div>
                      </figure>
                    ) : (
                      /* Featured Guest Message Card */
                      <div
                        className={`relative flex w-full max-w-3xl flex-col justify-between overflow-hidden rounded-2xl border shadow-2xl ${
                          isLightTheme
                            ? 'border-slate-200 bg-white text-[#0A1628]'
                            : 'border-[#EAB308]/35 bg-gradient-to-br from-[#0F2344] to-[#081326] text-white'
                        } ${compact ? 'p-5' : 'p-12 lg:p-16'}`}
                      >
                        <div className="flex items-center justify-between gap-4">
                          <span
                            className={`font-semibold tracking-wide text-[#EAB308] ${
                              compact ? 'text-[10px]' : 'text-sm'
                            }`}
                          >
                            Mensaje en vivo
                          </span>
                          <span
                            className={`font-mono-tabular ${
                              compact ? 'text-[10px]' : 'text-xs'
                            } ${isLightTheme ? 'text-slate-500' : 'text-slate-400'}`}
                          >
                            {formatRelativeTimeEs(currentItem.createdAt)}
                          </span>
                        </div>
                        <blockquote
                          className={`font-serif-display my-6 leading-tight text-balance ${
                            compact ? 'text-base my-3' : 'text-3xl lg:text-5xl my-10'
                          }`}
                        >
                          “{currentItem.message}”
                        </blockquote>
                        <div className="flex items-center gap-3">
                          <div className="h-0.5 w-8 bg-[#EAB308]" />
                          <span className={`font-semibold ${compact ? 'text-xs' : 'text-lg'}`}>
                            {currentItem.author}
                          </span>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Mode 1: Right 1/4 Panel — Fluid 3D Mobile/WhatsApp Comment Bubbles + Docked Evaristo & QR */}
        {showSidebarColumn && (
          <LiveComments3DColumn
            comments={liveComments}
            bubbleSize={commentBubbleSize}
            guestUrl={guestUrl}
            showQrOverlay={settings.showQrOverlay}
            showEvaristoHost={settings.showEvaristoHost}
            isLightTheme={isLightTheme}
            isPaused={settings.isPaused}
            compact={compact}
          />
        )}

        {/* Mode 2 (Classic Ribbon Companion): Right Evaristo + Scannable QR Card */}
        {showClassicCompanionCard && (
          <aside
            aria-label="Invitación QR Everest"
            className={`relative z-20 flex shrink-0 flex-col items-center justify-center border-l backdrop-blur-md ${
              isLightTheme
                ? 'border-slate-200/80 bg-white/75 text-[#0A1628]'
                : 'border-white/10 bg-[#0A1628]/78 text-white'
            } ${compact ? 'w-[120px] gap-1.5 px-2.5 py-2' : 'w-[248px] gap-4 px-5 py-6'}`}
          >
            {settings.showEvaristoHost && (
              <div
                className={`overflow-hidden rounded-xl border border-[#EAB308]/55 shadow-lg ${
                  compact ? 'h-12 w-12' : 'h-28 w-28'
                }`}
              >
                <img
                  src={EVARISTO_IMG}
                  alt="Evaristo anfitrión Everest"
                  className="h-full w-full object-cover object-top"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}

            <div className="text-center">
              <p
                className={`font-semibold text-[#EAB308] ${
                  compact ? 'text-[9px]' : 'text-sm'
                }`}
              >
                ¡Sumate a la pantalla!
              </p>
              {!compact && (
                <p
                  className={`mt-1 text-xs leading-relaxed ${
                    isLightTheme ? 'text-slate-600' : 'text-slate-300'
                  }`}
                >
                  Escaneá el QR y compartí tus fotos y mensajes en vivo.
                </p>
              )}
            </div>

            {settings.showQrOverlay && (
              <div className={`rounded-xl bg-white shadow-inner ${compact ? 'p-1' : 'p-2.5'}`}>
                <QrCodeDisplay
                  value={guestUrl}
                  size={compact ? 54 : 138}
                  darkColor="#0A1628"
                  lightColor="#FFFFFF"
                />
              </div>
            )}
          </aside>
        )}

        {/* Mode 3 (Fullscreen Floating 3D Bubbles): Full-screen photos + gliding 3D comments */}
        {showFloatingComments && (
          <FloatingComments3DLayer
            comments={liveComments}
            bubbleSize={commentBubbleSize}
            isLightTheme={isLightTheme}
            isPaused={settings.isPaused}
            compact={compact}
          />
        )}

        {/* Unobtrusive Corner QR + Evaristo Dock when in Full-Screen Floating mode (or comments hidden) */}
        {showFloatingQrDock && (
          <div
            aria-label="Código QR flotante Everest"
            className={`pointer-events-none absolute right-4 bottom-4 z-35 flex items-center rounded-2xl border backdrop-blur-xl shadow-2xl ${
              isLightTheme
                ? 'border-slate-200/90 bg-white/88 text-[#0A1628]'
                : 'border-[#EAB308]/40 bg-[#071224]/86 text-white'
            } ${compact ? 'gap-1.5 p-1.5 right-2 bottom-2' : 'gap-3 p-3'}`}
          >
            {settings.showEvaristoHost && (
              <div
                className={`shrink-0 overflow-hidden rounded-xl border border-[#EAB308]/60 ${
                  compact ? 'h-7 w-7' : 'h-14 w-14'
                }`}
              >
                <img
                  src={EVARISTO_IMG}
                  alt="Evaristo anfitrión Everest"
                  className="h-full w-full object-cover object-top"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}
            {!compact && (
              <div className="max-w-[126px] text-left">
                <p className="text-xs font-semibold leading-tight text-[#EAB308]">
                  ¡Sumate en vivo!
                </p>
                <p
                  className={`mt-0.5 text-[11px] leading-snug ${
                    isLightTheme ? 'text-slate-600' : 'text-slate-300'
                  }`}
                >
                  Escaneá y mandá fotos o saludos
                </p>
              </div>
            )}
            {settings.showQrOverlay && (
              <div className={`shrink-0 rounded-lg bg-white shadow-inner ${compact ? 'p-0.5' : 'p-1.5'}`}>
                <QrCodeDisplay
                  value={guestUrl}
                  size={compact ? 30 : 68}
                  darkColor="#0A1628"
                  lightColor="#FFFFFF"
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* Mode 2 (Classic Bottom Ticker Ribbon) */}
      {showBottomRibbon && (
        <footer
          aria-label="Cinta de comentarios en vivo"
          data-testid="message-ribbon"
          className={`relative z-25 shrink-0 overflow-hidden border-t backdrop-blur-md ${
            isLightTheme
              ? 'border-slate-200/90 bg-white/88 text-[#0A1628]'
              : 'border-white/10 bg-[#071224]/88 text-white'
          } ${compact ? 'py-1' : 'py-2.5'}`}
        >
          <div className="animate-marquee-ribbon flex w-max items-center gap-10 whitespace-nowrap">
            {[...liveComments, ...liveComments].map((msg, idx) => (
              <span
                key={`ribbon-${msg.id}-${idx}`}
                className={`inline-flex items-center gap-2 ${
                  compact ? 'text-[9px]' : 'text-sm'
                }`}
              >
                <span className="font-semibold text-[#EAB308]">{msg.author}:</span>
                <span className={isLightTheme ? 'text-slate-700' : 'text-slate-100'}>
                  {msg.message}
                </span>
                <span aria-hidden="true" className="ml-4 text-[#EAB308]/45">
                  ◆
                </span>
              </span>
            ))}
          </div>
        </footer>
      )}

      {/* Floating Live Reactions Overlay */}
      <div
        aria-live="polite"
        aria-label="Reacciones en vivo"
        data-testid="live-reactions-layer"
        className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
      >
        {reactions.map((rx) => (
          <div
            key={rx.id}
            className="animate-float-reaction absolute bottom-12 flex flex-col items-center"
            style={{ left: `${rx.x}%` }}
          >
            <span className={compact ? 'text-2xl' : 'text-5xl drop-shadow-lg'}>
              {rx.emoji}
            </span>
            {rx.author && !compact && (
              <span className="mt-1 rounded bg-black/65 px-2 py-0.5 text-xs font-medium text-white backdrop-blur-sm">
                {rx.author}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Hover-revealed Fullscreen Broadcast Toolbar */}
      {!compact && (
        <div className="absolute bottom-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-white/15 bg-[#071224]/90 px-3 py-2 text-white opacity-0 shadow-2xl backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100">
          {onExitProjection && (
            <button
              type="button"
              onClick={onExitProjection}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver al panel
            </button>
          )}
          <div className="h-4 w-px bg-white/15" />
          <button
            type="button"
            onClick={() => {
              setDirection(-1);
              setSlideIndex((prev) => getNextSlideIndex(prev, effectiveStepCount, 'prev'));
              onNavigate?.('prev');
            }}
            aria-label="Diapositiva anterior"
            className="rounded-lg p-2 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onTogglePause?.()}
            aria-label={settings.isPaused ? 'Reanudar proyección' : 'Pausar proyección'}
            className="rounded-lg p-2 hover:bg-white/10 transition-colors cursor-pointer"
          >
            {settings.isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setDirection(1);
              setSlideIndex((prev) => getNextSlideIndex(prev, effectiveStepCount, 'next'));
              onNavigate?.('next');
            }}
            aria-label="Siguiente diapositiva"
            className="rounded-lg p-2 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {settings.spotlightItemId && onClearSpotlight && (
            <button
              type="button"
              onClick={onClearSpotlight}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#EAB308]/20 px-2.5 py-1.5 text-xs font-medium text-[#F3C63F] hover:bg-[#EAB308]/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Soltar foto fijada
            </button>
          )}
          <div className="h-4 w-px bg-white/15" />
          <button
            type="button"
            onClick={toggleAudioReactive}
            aria-label={audioActive ? 'Desactivar audio reactivo' : 'Activar audio reactivo'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              audioActive ? 'bg-[#EAB308] text-[#071224]' : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            {audioActive ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Audio
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#EAB308] px-3 py-1.5 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {isFullscreen ? 'Salir' : 'Pantalla completa'}
          </button>
        </div>
      )}
    </div>
  );
}
