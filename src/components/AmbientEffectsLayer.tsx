import { useMemo } from 'react';
import type { AmbientEffect } from '../types/event';

interface AmbientEffectsLayerProps {
  effect: AmbientEffect;
  compact?: boolean;
  isLight?: boolean;
}

export function AmbientEffectsLayer({
  effect,
  compact = false,
  isLight = false,
}: AmbientEffectsLayerProps) {
  const snowflakes = useMemo(() => {
    const count = compact ? 18 : 44;
    return Array.from({ length: count }, (_, i) => {
      const size = compact ? 3 + (i % 4) * 1.5 : 4 + (i % 5) * 2.2;
      const isSoftBokeh = i % 6 === 0;
      return {
        id: `snow-${i}`,
        left: `${(i * 37 + 5) % 98}%`,
        size: isSoftBokeh ? size * 1.9 : size,
        duration: `${7.5 + (i % 7) * 1.7}s`,
        delay: `${-((i * 1.35) % 14)}s`,
        drift: `${(i % 2 === 0 ? 1 : -1) * (16 + (i % 5) * 9)}px`,
        opacity: isSoftBokeh ? 0.42 : 0.65 + (i % 3) * 0.12,
        blur: isSoftBokeh ? 'blur-[1.5px]' : '',
      };
    });
  }, [compact]);

  const sparkles = useMemo(() => {
    const count = compact ? 14 : 32;
    return Array.from({ length: count }, (_, i) => ({
      id: `spark-${i}`,
      left: `${(i * 29 + 3) % 96}%`,
      size: compact ? 4 + (i % 3) * 2 : 5 + (i % 5) * 2.5,
      duration: `${6.5 + (i % 6) * 1.6}s`,
      delay: `${-((i * 1.2) % 12)}s`,
      drift: `${(i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 8)}px`,
      opacity: 0.55 + (i % 4) * 0.1,
    }));
  }, [compact]);

  const confettiPieces = useMemo(() => {
    const colors = ['#EAB308', '#FDE047', '#FFFFFF', '#60A5FA', '#F59E0B'];
    const count = compact ? 14 : 34;
    return Array.from({ length: count }, (_, i) => ({
      id: `conf-${i}`,
      left: `${(i * 31 + 4) % 96}%`,
      width: compact ? 5 + (i % 3) : 7 + (i % 4) * 2,
      height: compact ? 8 + (i % 4) * 2 : 12 + (i % 4) * 3,
      color: colors[i % colors.length],
      duration: `${6.2 + (i % 6) * 1.35}s`,
      delay: `${-((i * 0.95) % 10)}s`,
      drift: `${(i % 2 === 0 ? 1 : -1) * (18 + (i % 5) * 10)}px`,
    }));
  }, [compact]);

  if (effect === 'none') return null;

  const layerZ = effect === 'aurora' ? 'z-5' : 'z-25';

  return (
    <div
      aria-hidden="true"
      data-testid={`ambient-effect-${effect}`}
      className={`pointer-events-none absolute inset-0 ${layerZ} overflow-hidden`}
    >
      {effect === 'snow' &&
        snowflakes.map((flake) => (
          <span
            key={flake.id}
            className={`animate-everest-snow absolute top-0 rounded-full ${flake.blur} ${
              isLight ? 'bg-sky-400/75 shadow-sm' : 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.65)]'
            }`}
            style={
              {
                left: flake.left,
                width: flake.size,
                height: flake.size,
                '--flake-duration': flake.duration,
                '--flake-delay': flake.delay,
                '--flake-drift': flake.drift,
                '--flake-opacity': flake.opacity,
              } as React.CSSProperties
            }
          />
        ))}

      {effect === 'goldSparkles' &&
        sparkles.map((spark) => (
          <span
            key={spark.id}
            className="animate-gold-sparkle absolute top-0 rounded-full bg-[#FDE047] shadow-[0_0_12px_rgba(234,179,8,0.85)]"
            style={
              {
                left: spark.left,
                width: spark.size,
                height: spark.size,
                '--spark-duration': spark.duration,
                '--spark-delay': spark.delay,
                '--spark-drift': spark.drift,
                '--spark-opacity': spark.opacity,
              } as React.CSSProperties
            }
          />
        ))}

      {effect === 'aurora' && (
        <>
          <div
            className="animate-alpine-aurora absolute -top-1/4 -left-1/4 h-[75%] w-[150%] rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(ellipse 60% 45% at 30% 45%, rgba(56, 189, 248, 0.28), transparent 70%), radial-gradient(ellipse 55% 45% at 72% 40%, rgba(234, 179, 8, 0.24), transparent 72%)',
            }}
          />
          <div
            className="animate-alpine-aurora absolute top-[15%] -right-1/4 h-[60%] w-[130%] rounded-full blur-3xl"
            style={{
              animationDelay: '-6s',
              background:
                'radial-gradient(ellipse 50% 40% at 65% 50%, rgba(99, 102, 241, 0.22), transparent 70%)',
            }}
          />
        </>
      )}

      {effect === 'confetti' &&
        confettiPieces.map((piece) => (
          <span
            key={piece.id}
            className="animate-gala-confetti absolute top-0 rounded-[2px]"
            style={
              {
                left: piece.left,
                width: piece.width,
                height: piece.height,
                backgroundColor: piece.color,
                '--confetti-duration': piece.duration,
                '--confetti-delay': piece.delay,
                '--confetti-drift': piece.drift,
              } as React.CSSProperties
            }
          />
        ))}
    </div>
  );
}
