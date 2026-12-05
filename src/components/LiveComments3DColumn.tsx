import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCheck, MessageCircleHeart } from 'lucide-react';
import type { CommentBubbleSize, MediaItem } from '../types/event';
import {
  formatRelativeTimeEs,
  getAuthorInitials,
  getCommentBubbleSizeSpec,
} from '../utils/projectionLogic';
import { QrCodeDisplay } from './QrCodeDisplay';

const EVARISTO_IMG = '/assets/aistudio/descarga__2__4357d661.jpeg';

interface LiveComments3DColumnProps {
  comments: MediaItem[];
  bubbleSize?: CommentBubbleSize;
  guestUrl: string;
  showQrOverlay: boolean;
  showEvaristoHost: boolean;
  isLightTheme: boolean;
  isPaused: boolean;
  compact?: boolean;
}

export function LiveComments3DColumn({
  comments,
  bubbleSize = 'md',
  guestUrl,
  showQrOverlay,
  showEvaristoHost,
  isLightTheme,
  isPaused,
  compact = false,
}: LiveComments3DColumnProps) {
  const sizeSpec = useMemo(() => getCommentBubbleSizeSpec(bubbleSize), [bubbleSize]);
  const maxVisible = compact ? 3 : sizeSpec.sidebarMaxVisible;
  const [windowOffset, setWindowOffset] = useState(0);

  // Smoothly roll through the comment feed when there are more messages than fit in the window
  useEffect(() => {
    if (isPaused || comments.length <= maxVisible) {
      setWindowOffset(0);
      return;
    }
    const timer = window.setInterval(() => {
      setWindowOffset((prev) => (prev + 1) % comments.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [comments.length, maxVisible, isPaused]);

  // Reset offset to newest immediately when a brand-new message arrives
  const newestId = comments[0]?.id;
  useEffect(() => {
    setWindowOffset(0);
  }, [newestId]);

  // Build chronological-feeling chat window (oldest at top, newest highlighted at bottom like WhatsApp)
  const visibleBubbles = useMemo(() => {
    if (comments.length === 0) return [];
    const count = Math.min(maxVisible, comments.length);
    const slice: { item: MediaItem; globalIdx: number }[] = [];
    for (let i = 0; i < count; i++) {
      const idx = (windowOffset + i) % comments.length;
      slice.push({ item: comments[idx], globalIdx: idx });
    }
    // Reverse so newest sits at the bottom (natural chat flow)
    return slice.reverse();
  }, [comments, maxVisible, windowOffset]);

  const showInviteDock = showQrOverlay || showEvaristoHost;

  return (
    <aside
      aria-label="Comentarios en vivo"
      data-testid="live-comments-column"
      className={`relative z-20 flex h-full w-1/4 shrink-0 flex-col overflow-hidden border-l backdrop-blur-xl ${
        isLightTheme
          ? 'border-slate-200/90 bg-white/82 text-[#0A1628]'
          : 'border-white/12 bg-gradient-to-b from-[#0A1830]/90 via-[#081326]/92 to-[#060E1B]/95 text-white'
      }`}
    >
      {/* Subtle 3D ambient accent line along the left edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-[#EAB308]/45 to-transparent"
      />

      {/* Chat Column Header */}
      <div
        className={`flex shrink-0 items-center justify-between gap-2 border-b ${
          isLightTheme ? 'border-slate-200/80' : 'border-white/10'
        } ${compact ? 'px-2.5 py-1.5' : 'px-4 py-3'}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`flex shrink-0 items-center justify-center rounded-lg ${
              isLightTheme
                ? 'bg-emerald-500/15 text-emerald-700'
                : 'bg-[#EAB308]/15 text-[#F3C63F]'
            } ${compact ? 'h-5 w-5' : 'h-7 w-7'}`}
          >
            <MessageCircleHeart className={compact ? 'h-3 w-3' : 'h-4 w-4'} />
          </span>
          <div className="min-w-0">
            <h2
              className={`truncate font-semibold tracking-tight ${
                compact ? 'text-[10px]' : 'text-sm'
              }`}
            >
              Comentarios en vivo
            </h2>
            {!compact && (
              <p
                className={`truncate text-[11px] ${
                  isLightTheme ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                Saludos y mensajes del salón
              </p>
            )}
          </div>
        </div>

        <span
          className={`font-mono-tabular shrink-0 font-semibold ${
            compact ? 'text-[9px]' : 'text-xs'
          } ${isLightTheme ? 'text-slate-600' : 'text-[#F3C63F]'}`}
        >
          {comments.length}
        </span>
      </div>

      {/* 3D Fluid WhatsApp / Mobile Chat Bubble Stream */}
      <div
        className={`relative flex flex-1 flex-col justify-end overflow-hidden ${
          compact ? 'gap-1.5 px-2 py-2' : `${sizeSpec.sidebarGapClass} px-4 py-4`
        }`}
        style={{
          perspective: '950px',
          perspectiveOrigin: '50% 60%',
        }}
      >
        {/* Soft top depth fade so older bubbles melt gracefully upward */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 z-10 ${
            compact ? 'h-4' : 'h-10'
          } ${
            isLightTheme
              ? 'bg-gradient-to-b from-white/90 to-transparent'
              : 'bg-gradient-to-b from-[#091529]/95 to-transparent'
          }`}
        />

        {visibleBubbles.length === 0 ? (
          <div className="my-auto flex flex-col items-center text-center px-2">
            <p
              className={`font-medium ${compact ? 'text-[10px]' : 'text-sm'} ${
                isLightTheme ? 'text-slate-600' : 'text-slate-300'
              }`}
            >
              Aún no hay mensajes
            </p>
            {!compact && (
              <p className="mt-1 text-xs text-slate-400">
                Escaneá el QR y mandá el primer saludo al salón.
              </p>
            )}
          </div>
        ) : (
          <AnimatePresence initial={false} mode="popLayout">
            {visibleBubbles.map(({ item, globalIdx }, posIdx) => {
              const total = visibleBubbles.length;
              const isNewest = posIdx === total - 1;
              const distanceFromBottom = total - 1 - posIdx;
              const isRight = globalIdx % 2 === 1;
              const depthScale = Math.max(0.9, 1 - distanceFromBottom * 0.025);
              const depthOpacity = Math.max(0.74, 1 - distanceFromBottom * 0.08);
              const depthZ = -distanceFromBottom * 14;
              const restRotateY = isRight ? -6.5 : 6.5;

              const bubbleSurfaceClass = isLightTheme
                ? isRight
                  ? 'bg-gradient-to-br from-[#ECFDF5] to-[#DCFCE7] border-emerald-300/80 text-[#0A1628]'
                  : 'bg-white border-slate-200 text-[#0A1628]'
                : isRight
                ? 'bg-gradient-to-br from-[#12384B]/95 via-[#0E2B3D]/95 to-[#0A2030]/95 border-[#EAB308]/40 text-white'
                : 'bg-gradient-to-br from-[#162D52]/95 via-[#102240]/95 to-[#0B1931]/95 border-white/15 text-white';

              return (
                <motion.div
                  key={item.id}
                  layout
                  data-testid="comment-bubble-3d"
                  initial={{
                    opacity: 0,
                    y: compact ? 26 : 52,
                    scale: 0.8,
                    rotateX: -32,
                    rotateY: isRight ? -18 : 18,
                    z: -40,
                  }}
                  animate={{
                    opacity: depthOpacity,
                    y: 0,
                    scale: depthScale,
                    rotateX: isNewest ? 0 : 3,
                    rotateY: restRotateY,
                    z: depthZ,
                  }}
                  exit={{
                    opacity: 0,
                    y: compact ? -20 : -44,
                    scale: 0.86,
                    rotateX: 24,
                    z: -60,
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 250,
                    damping: 24,
                    mass: 0.85,
                  }}
                  style={{
                    transformStyle: 'preserve-3d',
                    transformOrigin: isRight ? 'right center' : 'left center',
                  }}
                  className={`relative flex w-[93%] flex-col ${
                    isRight ? 'self-end' : 'self-start'
                  }`}
                >
                  <div
                    className={`relative overflow-hidden border backdrop-blur-md ${bubbleSurfaceClass} ${
                      isRight
                        ? 'rounded-2xl rounded-br-[4px]'
                        : 'rounded-2xl rounded-bl-[4px]'
                    } ${
                      compact ? 'px-2 py-1.5' : sizeSpec.sidebarPaddingClass
                    } ${
                      isNewest
                        ? 'shadow-[0_16px_34px_-8px_rgba(0,0,0,0.62)] ring-1 ring-[#EAB308]/35'
                        : 'shadow-[0_10px_22px_-8px_rgba(0,0,0,0.45)]'
                    }`}
                  >
                    {/* Top specular 3D glass highlight */}
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent ${
                        isRight ? 'via-[#EAB308]/60' : 'via-white/35'
                      } to-transparent`}
                    />

                    {/* Author row with monogram avatar */}
                    <div className="flex items-center gap-2">
                      {!compact && (
                        <span
                          aria-hidden="true"
                          className={`flex shrink-0 items-center justify-center rounded-full font-bold tracking-tight ${
                            sizeSpec.avatarSizeClass
                          } ${
                            isRight
                              ? 'bg-[#EAB308] text-[#071224]'
                              : isLightTheme
                              ? 'bg-[#0A1628] text-[#F3C63F]'
                              : 'bg-white/12 text-[#F3C63F] ring-1 ring-white/15'
                          }`}
                        >
                          {getAuthorInitials(item.author)}
                        </span>
                      )}
                      <span
                        className={`truncate font-semibold ${
                          compact ? 'text-[8px]' : sizeSpec.authorTextClass
                        } ${
                          isLightTheme
                            ? isRight
                              ? 'text-emerald-800'
                              : 'text-[#0A1628]'
                            : 'text-[#F3C63F]'
                        }`}
                      >
                        {item.author}
                      </span>
                    </div>

                    {/* Message body */}
                    <p
                      className={`leading-snug break-words ${
                        compact
                          ? 'mt-0.5 line-clamp-2 text-[8.5px]'
                          : `mt-1.5 line-clamp-3 ${sizeSpec.messageTextClass}`
                      } ${isLightTheme ? 'text-slate-800' : 'text-slate-100'}`}
                    >
                      {item.message}
                    </p>

                    {/* WhatsApp-style timestamp + double-check */}
                    {!compact && (
                      <div className="mt-1.5 flex items-center justify-end gap-1">
                        <span
                          className={`font-mono-tabular ${sizeSpec.timestampTextClass} ${
                            isLightTheme ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          {formatRelativeTimeEs(item.createdAt)}
                        </span>
                        <CheckCheck
                          aria-hidden="true"
                          className={`h-3.5 w-3.5 ${
                            isRight ? 'text-[#38BDF8]' : 'text-[#EAB308]/85'
                          }`}
                        />
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      {/* Compact Docked Evaristo + Scannable QR Invite Footer inside the 1/4 Column */}
      {showInviteDock && (
        <div
          className={`shrink-0 border-t ${
            isLightTheme
              ? 'border-slate-200/80 bg-slate-50/90'
              : 'border-white/10 bg-[#071224]/85'
          } ${compact ? 'p-1.5' : 'p-3.5'}`}
        >
          <div className={`flex items-center ${compact ? 'gap-1.5' : 'gap-3'}`}>
            {showEvaristoHost && (
              <div
                className={`shrink-0 overflow-hidden rounded-xl border border-[#EAB308]/60 shadow-md ${
                  compact ? 'h-8 w-8' : 'h-16 w-16'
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

            <div className="min-w-0 flex-1 text-left">
              <p
                className={`font-semibold leading-tight text-[#EAB308] ${
                  compact ? 'text-[8px]' : 'text-xs'
                }`}
              >
                ¡Sumate en vivo!
              </p>
              <p
                className={`mt-0.5 leading-snug ${
                  compact ? 'text-[7.5px]' : 'text-[11px]'
                } ${isLightTheme ? 'text-slate-600' : 'text-slate-300'}`}
              >
                Escaneá el QR y enviá tus fotos o mensajes.
              </p>
            </div>

            {showQrOverlay && (
              <div
                className={`shrink-0 rounded-lg bg-white shadow-inner ${
                  compact ? 'p-1' : 'p-1.5'
                }`}
              >
                <QrCodeDisplay
                  value={guestUrl}
                  size={compact ? 36 : 74}
                  darkColor="#0A1628"
                  lightColor="#FFFFFF"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
