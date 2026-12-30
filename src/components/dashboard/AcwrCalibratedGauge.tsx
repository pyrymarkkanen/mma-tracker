import React, { useEffect, useRef, useState } from 'react';
import { AcwrResult, AcwrStatus, formatDecimalFi } from '../../utils/analytics';
import { shouldSkipMotion } from '../../utils/motion';
import { RollingNumber } from '../RollingNumber';

interface AcwrCalibratedGaugeProps {
  acwr: AcwrResult;
}

export const ACWR_META: Record<
  AcwrStatus,
  { label: string; toneClass: string; hint: string }
> = {
  insufficient: {
    label: 'Kerää 2 vko dataa',
    toneClass: 'acwr-tone-muted',
    hint: 'Tarvitaan väh. 4 treeniä ja 2 viikon historia',
  },
  low: {
    label: 'Palauttava',
    toneClass: 'acwr-tone-muted',
    hint: 'Kevyt jakso (< 0,8) suhteessa 4 viikon keskiarvoon',
  },
  optimal: {
    label: 'Optimaalinen',
    toneClass: 'acwr-tone-optimal',
    hint: 'Ihanteellinen kehitysalue (0,8–1,3)',
  },
  elevated: {
    label: 'Kohonnut kuorma',
    toneClass: 'acwr-tone-elevated',
    hint: 'Kuorma nousussa (1,3–1,5), huolehdi palautumisesta',
  },
  high: {
    label: 'Ylikuormitusriski',
    toneClass: 'acwr-tone-high',
    hint: 'Terävä kuormituspiikki (> 1,5), harkitse kevennystä',
  },
};

const DEFAULT_SVG_WIDTH = 360;
const PAD_X = 12;
const TICK_COUNT = 41; // 0.00 to 2.00 in 0.05 increments

export const AcwrCalibratedGauge: React.FC<AcwrCalibratedGaugeProps> = React.memo(({ acwr }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [svgWidth, setSvgWidth] = useState(DEFAULT_SVG_WIDTH);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const next = Math.max(240, Math.round(el.getBoundingClientRect().width));
      if (next > 0) {
        setSvgWidth((prev) => (Math.abs(prev - next) >= 1 ? next : prev));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const trackWidth = svgWidth - PAD_X * 2;
  const ratioToX = (ratio: number): number => {
    const clamped = Math.min(2, Math.max(0, ratio));
    return PAD_X + (clamped / 2) * trackWidth;
  };

  const meta = ACWR_META[acwr.status];
  const ratioFormatted = acwr.ratio !== null ? formatDecimalFi(acwr.ratio, 2) : '—';
  const needleX = acwr.ratio !== null ? ratioToX(acwr.ratio) : null;
  const skipMotion = shouldSkipMotion();
  const [calibrated, setCalibrated] = useState(skipMotion);
  const [isCalibrating, setIsCalibrating] = useState(false);

  useEffect(() => {
    if (needleX === null || calibrated) return undefined;
    setIsCalibrating(true);
    let innerRaf: number | null = null;
    const outerRaf = window.requestAnimationFrame(() => {
      innerRaf = window.requestAnimationFrame(() => {
        setCalibrated(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(outerRaf);
      if (innerRaf !== null) window.cancelAnimationFrame(innerRaf);
    };
  }, [needleX, calibrated]);

  useEffect(() => {
    if (!isCalibrating) return undefined;
    const tid = window.setTimeout(() => {
      setIsCalibrating(false);
    }, 560);
    return () => window.clearTimeout(tid);
  }, [isCalibrating]);

  const displayNeedleX = needleX !== null ? (calibrated ? needleX : PAD_X) : null;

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
        <div className="acwr-gauge-readout tabular-nums">
          <RollingNumber value={ratioFormatted} />
        </div>
      </div>

      <div
        ref={wrapRef}
        className="acwr-vernier-wrap"
        role="meter"
        aria-label="Kuormitustasapaino ACWR"
        aria-valuemin={0}
        aria-valuemax={200}
        aria-valuenow={acwr.ratio !== null ? Math.min(200, Math.max(0, Math.round(acwr.ratio * 100))) : 0}
        aria-valuetext={`${ratioFormatted} (${meta.label})`}
      >
        <svg
          className="acwr-vernier-svg"
          viewBox={`0 0 ${svgWidth} 50`}
          aria-hidden="true"
        >
          {/* Faded underload (<0.8), optimal (0.8-1.3), elevated (1.3-1.5), high (>1.5) */}
          <rect
            x={PAD_X}
            y={15}
            width={optStart - PAD_X}
            height={14}
            rx={2}
            fill="rgba(245, 244, 240, 0.04)"
          />
          <rect
            x={optStart}
            y={13}
            width={optEnd - optStart}
            height={18}
            rx={2}
            fill="rgba(52, 211, 153, 0.16)"
          />
          <rect
            x={optEnd}
            y={15}
            width={elevEnd - optEnd}
            height={14}
            fill="rgba(245, 158, 11, 0.14)"
          />
          <rect
            x={elevEnd}
            y={15}
            width={maxEnd - elevEnd}
            height={14}
            rx={2}
            fill="rgba(244, 63, 94, 0.18)"
          />

          {/* Bracketed optimal zone edges */}
          <line
            x1={optStart}
            y1={10}
            x2={optStart}
            y2={33}
            stroke="rgba(52, 211, 153, 0.65)"
            strokeWidth={1.2}
          />
          <line
            x1={optEnd}
            y1={10}
            x2={optEnd}
            y2={33}
            stroke="rgba(52, 211, 153, 0.65)"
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

          {/* Animated indicator needle */}
          {displayNeedleX !== null && (
            <g
              className={`acwr-needle-group${isCalibrating ? ' is-calibrating' : ''}`}
              style={{ transform: `translateX(${displayNeedleX}px)` }}
            >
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
            </g>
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
