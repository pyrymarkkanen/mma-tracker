import React, { useEffect, useRef, useState } from 'react';
import { shouldSkipMotion } from '../utils/motion';

export type ChronographTone = 'idle' | 'work' | 'warning' | 'rest' | 'prep' | 'finished';

export interface ChronographRingProps {
  /** Normalized remaining ratio in [0, 1]; non-finite defaults to 0 and >= 1 lights all 60 ticks. */
  progress: number;
  tone?: ChronographTone;
  pulse?: boolean;
  sweepKey?: string | number;
  finalCountdownSecond?: 1 | 2 | 3 | null;
  className?: string;
  ariaLabel?: string;
  valueNow?: number;
  valueMin?: number;
  valueMax?: number;
  valueText?: string;
  children?: React.ReactNode;
}

const VIEWBOX = 260;
const CENTER = VIEWBOX / 2;
const OUTER_RADIUS = 122;
const TICK_COUNT = 60;

interface TickGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeWidth: number;
  isCardinal: boolean;
}

const TICK_GEOMETRY: readonly TickGeometry[] = Array.from({ length: TICK_COUNT }, (_, idx) => {
  const angleDeg = idx * 6 - 90;
  const rad = (angleDeg * Math.PI) / 180;
  const isCardinal = idx % 15 === 0;
  const isMajor = idx % 5 === 0;
  const tickLen = isCardinal ? 14 : isMajor ? 10 : 6.5;
  const r1 = OUTER_RADIUS - tickLen;
  const r2 = OUTER_RADIUS;
  return {
    x1: CENTER + r1 * Math.cos(rad),
    y1: CENTER + r1 * Math.sin(rad),
    x2: CENTER + r2 * Math.cos(rad),
    y2: CENTER + r2 * Math.sin(rad),
    strokeWidth: isCardinal ? 2.1 : isMajor ? 1.5 : 1.1,
    isCardinal,
  };
});

/** 60-tick precision chronograph bezel ring with countdown depletion. */
export const ChronographRing: React.FC<ChronographRingProps> = React.memo(({
  progress,
  tone = 'idle',
  pulse = false,
  sweepKey,
  finalCountdownSecond = null,
  className,
  ariaLabel,
  valueNow,
  valueMin,
  valueMax,
  valueText,
  children,
}) => {
  const clamped = Number.isFinite(progress) ? Math.min(Math.max(progress, 0), 1) : 0;
  const activeTicks = Math.ceil(clamped * TICK_COUNT);
  const elapsedTicks = TICK_COUNT - activeTicks;

  const prevSweepKeyRef = useRef<string | number | undefined>(sweepKey);
  const [isSweeping, setIsSweeping] = useState(false);

  useEffect(() => {
    const prev = prevSweepKeyRef.current;
    prevSweepKeyRef.current = sweepKey;
    if (sweepKey === undefined || prev === sweepKey || shouldSkipMotion()) {
      return undefined;
    }
    setIsSweeping(true);
    const tid = window.setTimeout(() => setIsSweeping(false), 460);
    return () => window.clearTimeout(tid);
  }, [sweepKey]);

  const classes = [
    'chronograph-ring',
    `chronograph-tone-${tone}`,
    pulse ? 'chronograph-pulse' : '',
    isSweeping ? 'is-sweeping' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const meterProps = ariaLabel
    ? {
        role: 'meter' as const,
        'aria-label': ariaLabel,
        'aria-valuemin': valueMin ?? 0,
        'aria-valuemax': valueMax ?? 100,
        'aria-valuenow': valueNow ?? Math.round(clamped * 100),
        ...(valueText !== undefined ? { 'aria-valuetext': valueText } : {}),
      }
    : {};

  return (
    <div className={classes} {...meterProps}>
      <div className="chronograph-halo" aria-hidden="true" />
      {isSweeping && (tone === 'work' || tone === 'rest' || tone === 'finished') && (
        <div key={String(sweepKey)} className="chronograph-shockwave" aria-hidden="true" />
      )}
      <svg
        className="chronograph-svg"
        viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
        aria-hidden="true"
      >
        {/* Subtle inner bezel hairline */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={OUTER_RADIUS - 17}
          fill="none"
          stroke="rgba(245, 244, 240, 0.08)"
          strokeWidth={1}
        />

        {TICK_GEOMETRY.map((tick, idx) => {
          const isLit = idx >= elapsedTicks;
          return (
            <line
              key={idx}
              x1={tick.x1}
              y1={tick.y1}
              x2={tick.x2}
              y2={tick.y2}
              strokeWidth={tick.strokeWidth}
              strokeLinecap="round"
              className={`chronograph-tick ${isLit ? 'is-lit' : 'is-dim'} ${
                tick.isCardinal ? 'is-cardinal' : ''
              } ${
                tick.isCardinal && finalCountdownSecond !== null ? 'is-clapper-cardinal' : ''
              }`}
              style={{ '--tick-idx': idx } as React.CSSProperties}
            />
          );
        })}
      </svg>

      {children !== undefined && children !== null ? (
        <div className="chronograph-center">{children}</div>
      ) : null}
    </div>
  );
});
ChronographRing.displayName = 'ChronographRing';
