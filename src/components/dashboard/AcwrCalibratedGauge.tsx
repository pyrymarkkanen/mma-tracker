import React, { useId } from 'react';
import { motion } from 'framer-motion';
import { AcwrResult, AcwrStatus, formatDecimalFi } from '../../utils/analytics';

interface AcwrCalibratedGaugeProps {
  acwr: AcwrResult;
}

export const ACWR_META: Record<
  AcwrStatus,
  { label: string; toneClass: string; hint: string; glowColor: string }
> = {
  insufficient: {
    label: 'Kerää 2 vko dataa',
    toneClass: 'acwr-tone-muted',
    hint: 'Tarvitaan väh. 4 treeniä ja 2 viikon historia.',
    glowColor: '#f4f4f2',
  },
  low: {
    label: 'Palauttava',
    toneClass: 'acwr-tone-muted',
    hint: 'Kevyt jakso (< 0,8) suhteessa 4 viikon keskiarvoon.',
    glowColor: '#f4f4f2',
  },
  optimal: {
    label: 'Optimaalinen',
    toneClass: 'acwr-tone-optimal',
    hint: 'Ihanteellinen kehitysalue (0,8–1,3).',
    glowColor: '#6ee7b7',
  },
  elevated: {
    label: 'Kohonnut kuorma',
    toneClass: 'acwr-tone-elevated',
    hint: 'Kuorma nousussa (1,3–1,5) — huolehdi palautumisesta.',
    glowColor: '#ebc06a',
  },
  high: {
    label: 'Ylikuormitusriski',
    toneClass: 'acwr-tone-high',
    hint: 'Terävä kuormituspiikki (> 1,5) — harkitse kevennystä.',
    glowColor: '#e58a95',
  },
};

const SVG_WIDTH = 360;
const PAD_X = 12;
const TRACK_WIDTH = SVG_WIDTH - PAD_X * 2;
const TICK_COUNT = 41; // 0.00 to 2.00 in 0.05 increments

function ratioToX(ratio: number): number {
  const clamped = Math.min(2, Math.max(0, ratio));
  return PAD_X + (clamped / 2) * TRACK_WIDTH;
}

export const AcwrCalibratedGauge: React.FC<AcwrCalibratedGaugeProps> = React.memo(({ acwr }) => {
  const uid = useId().replace(/:/g, '');
  const glowGradientId = `acwr-needle-glow-${uid}`;
  const glowOuterId = `acwr-needle-glow-outer-${uid}`;
  const meta = ACWR_META[acwr.status];
  const ratioFormatted = acwr.ratio !== null ? formatDecimalFi(acwr.ratio, 2) : '—';
  const needleX = acwr.ratio !== null ? ratioToX(acwr.ratio) : null;

  const optStart = ratioToX(0.8);
  const optEnd = ratioToX(1.3);
  const elevEnd = ratioToX(1.5);
  const maxEnd = ratioToX(2.0);

  return (
    <div className="acwr-gauge-block">
      <div className="acwr-gauge-top">
        <div className="acwr-gauge-title-group">
          <span className="hero-section-label">Kuormitus (ACWR)</span>
          <span className={`acwr-status-pill ${meta.toneClass}`}>{meta.label}</span>
        </div>
        <div className="acwr-gauge-readout tabular-nums">{ratioFormatted}</div>
      </div>

      <div
        className="acwr-vernier-wrap"
        role="meter"
        aria-label="Kuormitustasapaino ACWR"
        aria-valuemin={0}
        aria-valuemax={200}
        aria-valuenow={acwr.ratio !== null ? Math.round(acwr.ratio * 100) : 0}
        aria-valuetext={`${ratioFormatted} (${meta.label})`}
      >
        <svg
          className="acwr-vernier-svg"
          viewBox={`0 0 ${SVG_WIDTH} 50`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={glowGradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={meta.glowColor} stopOpacity={0.34} />
              <stop offset="50%" stopColor={meta.glowColor} stopOpacity={0.14} />
              <stop offset="100%" stopColor={meta.glowColor} stopOpacity={0} />
            </linearGradient>
            <linearGradient id={glowOuterId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={meta.glowColor} stopOpacity={0.14} />
              <stop offset="55%" stopColor={meta.glowColor} stopOpacity={0.05} />
              <stop offset="100%" stopColor={meta.glowColor} stopOpacity={0} />
            </linearGradient>
          </defs>

          {/* Faded underload (<0.8), optimal (0.8-1.3), elevated (1.3-1.5), high (>1.5) */}
          <rect
            x={PAD_X}
            y={15}
            width={optStart - PAD_X}
            height={14}
            rx={2}
            fill="rgba(255, 255, 255, 0.03)"
          />
          <rect
            x={optStart}
            y={13}
            width={optEnd - optStart}
            height={18}
            rx={2}
            fill="rgba(52, 168, 123, 0.14)"
          />
          <rect
            x={optEnd}
            y={15}
            width={elevEnd - optEnd}
            height={14}
            fill="rgba(217, 155, 38, 0.10)"
          />
          <rect
            x={elevEnd}
            y={15}
            width={maxEnd - elevEnd}
            height={14}
            rx={2}
            fill="rgba(201, 74, 90, 0.12)"
          />

          {/* Bracketed optimal zone edges */}
          <line
            x1={optStart}
            y1={10}
            x2={optStart}
            y2={33}
            stroke="rgba(52, 168, 123, 0.55)"
            strokeWidth={1.2}
          />
          <line
            x1={optEnd}
            y1={10}
            x2={optEnd}
            y2={33}
            stroke="rgba(52, 168, 123, 0.55)"
            strokeWidth={1.2}
          />

          {/* 41 precision Vernier calibration ticks */}
          {Array.from({ length: TICK_COUNT }, (_, idx) => {
            const val = idx * 0.05;
            const x = ratioToX(val);
            const isMajor = idx % 4 === 0; // every 0.20
            const isMid = idx % 2 === 0; // every 0.10
            const isInOptimal = idx >= 16 && idx <= 26;
            const y1 = isMajor ? 11 : isMid ? 15 : 18;
            const y2 = isMajor ? 31 : isMid ? 27 : 25;
            const stroke = isInOptimal
              ? isMajor
                ? 'rgba(110, 231, 183, 0.72)'
                : 'rgba(110, 231, 183, 0.35)'
              : isMajor
                ? 'rgba(244, 244, 242, 0.38)'
                : 'rgba(244, 244, 242, 0.16)';

            return (
              <line
                key={idx}
                x1={x}
                y1={y1}
                x2={x}
                y2={y2}
                stroke={stroke}
                strokeWidth={isMajor ? 1.25 : 0.85}
              />
            );
          })}

          {/* Calibrated scale labels */}
          <text x={PAD_X} y={46} className="acwr-scale-label" textAnchor="start">
            0,0
          </text>
          <text
            x={optStart}
            y={46}
            className="acwr-scale-label acwr-scale-label-opt"
            textAnchor="middle"
          >
            0,8
          </text>
          <text
            x={optEnd}
            y={46}
            className="acwr-scale-label acwr-scale-label-opt"
            textAnchor="middle"
          >
            1,3
          </text>
          <text x={maxEnd} y={46} className="acwr-scale-label" textAnchor="end">
            2,0
          </text>

          {/* Animated indicator needle + vertical gradient glow */}
          {needleX !== null && (
            <motion.g
              initial={false}
              animate={{ x: needleX }}
              transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            >
              <rect
                x={-11}
                y={7}
                width={22}
                height={35}
                rx={11}
                fill={`url(#${glowOuterId})`}
                className="acwr-needle-glow"
              />
              <rect
                x={-4}
                y={7}
                width={8}
                height={33}
                rx={4}
                fill={`url(#${glowGradientId})`}
              />
              <polygon
                points="-4,2 4,2 0,8"
                className={`acwr-needle-head ${meta.toneClass}`}
              />
              <line
                x1={0}
                y1={7}
                x2={0}
                y2={35}
                strokeWidth={2}
                strokeLinecap="round"
                className={`acwr-needle-stem ${meta.toneClass}`}
              />
            </motion.g>
          )}
        </svg>
      </div>

      <div className="acwr-gauge-footer">
        <span className="acwr-gauge-telemetry tabular-nums">
          7 pv {acwr.acuteLoad.toLocaleString('fi-FI')} &middot; 28 pv ka{' '}
          {acwr.chronicWeeklyLoad.toLocaleString('fi-FI')} / vko
        </span>
        <span className="acwr-gauge-hint">{meta.hint}</span>
      </div>
    </div>
  );
});
AcwrCalibratedGauge.displayName = 'AcwrCalibratedGauge';
