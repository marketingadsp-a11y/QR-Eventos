import { useMemo } from 'react';
import { CheckCheck } from 'lucide-react';
import type { CommentBubbleSize, MediaItem } from '../types/event';
import {
  buildFloatingBubbleLanes,
  formatRelativeTimeEs,
  getAuthorInitials,
  getCommentBubbleSizeSpec,
} from '../utils/projectionLogic';

interface FloatingComments3DLayerProps {
  comments: MediaItem[];
  bubbleSize: CommentBubbleSize;
  isLightTheme: boolean;
  isPaused: boolean;
  compact?: boolean;
}

const COMPACT_WIDTH_MAP: Record<CommentBubbleSize, string> = {
  sm: 'w-[120px]',
  md: 'w-[145px]',
  lg: 'w-[170px]',
  xl: 'w-[195px]',
};

export function FloatingComments3DLayer({
  comments,
  bubbleSize,
  isLightTheme,
  isPaused,
  compact = false,
}: FloatingComments3DLayerProps) {
  const sizeSpec = useMemo(() => getCommentBubbleSizeSpec(bubbleSize), [bubbleSize]);

  const lanes = useMemo(() => {
    const maxCount = compact
      ? Math.min(4, sizeSpec.floatingMaxCount)
      : sizeSpec.floatingMaxCount;
    return buildFloatingBubbleLanes(comments, maxCount, bubbleSize);
  }, [comments, compact, sizeSpec.floatingMaxCount, bubbleSize]);

  if (lanes.length === 0) return null;

  return (
    <div
      aria-label="Comentarios flotantes en 3D"
      data-testid="floating-comments-layer"
      data-bubble-size={bubbleSize}
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
      style={
        {
          perspective: '1150px',
          perspectiveOrigin: '50% 50%',
          '--bubble-vh': compact ? '3.4px' : '1vh',
        } as React.CSSProperties
      }
    >
      {lanes.map((lane) => {
        const isGold = lane.variant === 'gold';
        const surfaceClass = isLightTheme
          ? isGold
            ? 'bg-white/92 border-[#EAB308]/65 text-[#0A1628] shadow-[0_18px_42px_-10px_rgba(10,22,40,0.28)]'
            : 'bg-[#F0FDF4]/94 border-emerald-400/70 text-[#0A1628] shadow-[0_18px_42px_-10px_rgba(10,22,40,0.24)]'
          : isGold
          ? 'bg-gradient-to-br from-[#12384B]/90 via-[#0E2B3D]/90 to-[#081A2B]/92 border-[#EAB308]/55 text-white shadow-[0_22px_50px_-10px_rgba(0,0,0,0.72)]'
          : 'bg-gradient-to-br from-[#162D52]/90 via-[#0F2240]/90 to-[#08152B]/92 border-white/25 text-white shadow-[0_22px_50px_-10px_rgba(0,0,0,0.68)]';

        return (
          <div
            key={`${lane.item.id}-${lane.laneIndex}-${bubbleSize}`}
            data-testid="floating-comment-bubble"
            className={`animate-float-comment-3d absolute top-0 ${
              isPaused ? 'bubble-paused' : ''
            } ${compact ? COMPACT_WIDTH_MAP[bubbleSize] : sizeSpec.floatingWidthClass}`}
            style={
              {
                left: `${lane.leftPercent}%`,
                transformStyle: 'preserve-3d',
                '--bubble-duration': `${lane.durationSec}s`,
                '--bubble-delay': `${lane.delaySec}s`,
                '--bubble-sway': `${compact ? Math.round(lane.swayPx * 0.45) : lane.swayPx}px`,
                '--bubble-ry': `${lane.rotateYDeg}deg`,
                '--bubble-rx': `${lane.rotateXDeg}deg`,
              } as React.CSSProperties
            }
          >
            <div
              className={`relative overflow-hidden border backdrop-blur-xl ${surfaceClass} ${
                isGold ? 'rounded-2xl rounded-br-[4px]' : 'rounded-2xl rounded-bl-[4px]'
              } ${compact ? 'px-2 py-1.5' : sizeSpec.floatingPaddingClass}`}
            >
              {/* Top specular 3D glass rim */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent ${
                  isGold ? 'via-[#EAB308]/75' : 'via-white/45'
                } to-transparent`}
              />

              {/* Author header */}
              <div className="flex items-center gap-2">
                {!compact && (
                  <span
                    aria-hidden="true"
                    className={`flex shrink-0 items-center justify-center rounded-full font-bold tracking-tight ${
                      sizeSpec.avatarSizeClass
                    } ${
                      isGold
                        ? 'bg-[#EAB308] text-[#071224]'
                        : isLightTheme
                        ? 'bg-[#0A1628] text-[#F3C63F]'
                        : 'bg-white/15 text-[#F3C63F] ring-1 ring-white/20'
                    }`}
                  >
                    {getAuthorInitials(lane.item.author)}
                  </span>
                )}
                <span
                  className={`truncate font-semibold ${
                    compact ? 'text-[8px]' : sizeSpec.authorTextClass
                  } ${
                    isLightTheme
                      ? isGold
                        ? 'text-[#0A1628]'
                        : 'text-emerald-800'
                      : 'text-[#F3C63F]'
                  }`}
                >
                  {lane.item.author}
                </span>
              </div>

              {/* Comment text */}
              <p
                className={`leading-snug break-words ${
                  compact
                    ? 'mt-0.5 line-clamp-2 text-[8.5px]'
                    : `mt-1.5 line-clamp-3 ${sizeSpec.messageTextClass}`
                } ${isLightTheme ? 'text-slate-800' : 'text-slate-50'}`}
              >
                {lane.item.message}
              </p>

              {/* Timestamp + double-check */}
              {!compact && (
                <div className="mt-1.5 flex items-center justify-end gap-1">
                  <span
                    className={`font-mono-tabular ${sizeSpec.timestampTextClass} ${
                      isLightTheme ? 'text-slate-500' : 'text-slate-300/80'
                    }`}
                  >
                    {formatRelativeTimeEs(lane.item.createdAt)}
                  </span>
                  <CheckCheck
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 ${
                      isGold ? 'text-[#38BDF8]' : 'text-[#EAB308]/90'
                    }`}
                  />
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
