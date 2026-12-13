import React from 'react';

export type TelemetryTone = 'sapphire' | 'gold' | 'emerald' | 'amber' | 'coral' | 'slate';

export interface TelemetryRingProps {
  /** Normalized fill ratio in [0, 1]; non-finite values default to 0 and values >= 1 render a full ring. */
  progress: number;
  tone?: TelemetryTone;
  size?: number;
  strokeWidth?: number;
  glow?: boolean;
  pulse?: boolean;
  className?: string;
  ariaLabel?: string;
  valueNow?: number;
  valueMin?: number;
  valueMax?: number;
  valueText?: string;
  children?: React.ReactNode;
}

const VIEWBOX_SIZE = 120;
const CENTER = VIEWBOX_SIZE / 2;

/** Reusable pure-SVG circular telemetry gauge shared by Today hero rings and TimerView. */
export function TelemetryRing({
  progress,
  tone = 'sapphire',
  size,
  strokeWidth = 8,
  glow = false,
  pulse = false,
  className,
  ariaLabel,
  valueNow,
  valueMin,
  valueMax,
  valueText,
  children,
}: TelemetryRingProps) {
  const clampedStroke = Number.isFinite(strokeWidth)
    ? Math.min(Math.max(strokeWidth, 2), 28)
    : 8;
  const radius = (VIEWBOX_SIZE - clampedStroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedProgress = Number.isFinite(progress) ? Math.min(Math.max(progress, 0), 1) : 0;
  const dashOffset = circumference * (1 - clampedProgress);

  const classes = [
    'telemetry-ring',
    `telemetry-tone-${tone}`,
    glow ? 'telemetry-ring-glow' : '',
    pulse ? 'telemetry-ring-pulse' : '',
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
        'aria-valuenow': valueNow ?? Math.round(clampedProgress * 100),
        ...(valueText !== undefined ? { 'aria-valuetext': valueText } : {}),
      }
    : {};

  return (
    <div
      className={classes}
      style={size !== undefined ? { width: size, height: size } : undefined}
      {...meterProps}
    >
      <svg
        className="telemetry-ring-svg"
        viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
        aria-hidden="true"
      >
        <circle
          className="telemetry-ring-track"
          cx={CENTER}
          cy={CENTER}
          r={radius}
          strokeWidth={clampedStroke}
          fill="none"
        />
        <circle
          className={`telemetry-ring-arc${clampedProgress <= 0 ? ' telemetry-ring-arc-empty' : ''}`}
          cx={CENTER}
          cy={CENTER}
          r={radius}
          strokeWidth={clampedStroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      {children !== undefined && children !== null ? (
        <div className="telemetry-ring-center">{children}</div>
      ) : null}
    </div>
  );
}
