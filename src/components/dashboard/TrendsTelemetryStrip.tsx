import React from 'react';
import { Activity, Clock, Flame, Gauge } from 'lucide-react';
import { TimeRange } from '../../types/training';
import {
  formatDecimalFi,
  KpiDeltas,
  KpiStats,
  SparringStats,
} from '../../utils/analytics';

interface TrendsTelemetryStripProps {
  kpis: KpiStats;
  kpiDeltas: KpiDeltas | null;
  sparringStats: SparringStats;
  range: TimeRange;
}

const RANGE_COMPARE_TEXT: Record<TimeRange, string> = {
  '7d': 'edelliseen 7 pv jaksoon',
  '30d': 'edelliseen 30 pv jaksoon',
  '90d': 'edelliseen 90 pv jaksoon',
  all: 'edelliseen jaksoon',
};

const TelemetryDeltaBadge: React.FC<{
  value: number | null | undefined;
  suffix: string;
  compareLabel: string;
  neutralTone?: boolean;
}> = ({ value, suffix, compareLabel, neutralTone = false }) => {
  if (value === null || value === undefined) return null;

  const formatted =
    suffix === '' ? formatDecimalFi(Math.abs(value), 1) : String(Math.abs(value));
  const arrow = value > 0 ? '↗ ' : value < 0 ? '↘ ' : '';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  const signedText = `${sign}${formatted}${suffix}`;
  const toneClass =
    neutralTone || value === 0
      ? 'telemetry-delta-neutral'
      : value > 0
        ? 'telemetry-delta-up'
        : 'telemetry-delta-down';

  return (
    <span
      className={`telemetry-delta tabular-nums ${toneClass}`}
      title={`Muutos verrattuna ${compareLabel}`}
      aria-label={`Muutos ${signedText} verrattuna ${compareLabel}`}
    >
      {arrow}
      {signedText}
    </span>
  );
};

const TelemetryDurationValue: React.FC<{ minutes: number }> = ({ minutes }) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) {
    return (
      <>
        {m}
        <span className="telemetry-cell-unit"> min</span>
      </>
    );
  }
  if (m === 0) {
    return (
      <>
        {h}
        <span className="telemetry-cell-unit">h</span>
      </>
    );
  }
  return (
    <>
      {h}
      <span className="telemetry-cell-unit">h</span> {m}
      <span className="telemetry-cell-unit">m</span>
    </>
  );
};

function getAvgRpeLabel(avgRpe: number): string {
  if (avgRpe <= 0) return 'Ei arvioita';
  if (avgRpe < 4.5) return 'Kevyt';
  if (avgRpe < 6.5) return 'Kohtalainen';
  if (avgRpe < 8.0) return 'Reipas';
  if (avgRpe < 9.0) return 'Kova';
  return 'Maksimaalinen';
}

export const TrendsTelemetryStrip: React.FC<TrendsTelemetryStripProps> = React.memo(
  ({ kpis, kpiDeltas, sparringStats, range }) => {
    const compareLabel = RANGE_COMPARE_TEXT[range];
    const avgDuration =
      kpis.sessionCount > 0 ? Math.round(kpis.totalMinutes / kpis.sessionCount) : 0;
    const avgLoad =
      kpis.sessionCount > 0 ? Math.round(kpis.totalLoad / kpis.sessionCount) : 0;

    return (
      <section className="card telemetry-strip" aria-label="Jakson tunnusluvut">
        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Treenit</span>
            <Activity size={14} className="telemetry-cell-icon" aria-hidden="true" />
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">{kpis.sessionCount}</div>
            <TelemetryDeltaBadge
              value={kpiDeltas?.sessionCountPct}
              suffix=" %"
              compareLabel={compareLabel}
            />
          </div>
          <div className="telemetry-cell-sub tabular-nums">
            {sparringStats.totalRounds > 0
              ? `${sparringStats.totalRounds} sparrierää`
              : 'Valittu jakso'}
          </div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Treeniaika</span>
            <Clock size={14} className="telemetry-cell-icon" aria-hidden="true" />
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">
              <TelemetryDurationValue minutes={kpis.totalMinutes} />
            </div>
            <TelemetryDeltaBadge
              value={kpiDeltas?.totalMinutesPct}
              suffix=" %"
              compareLabel={compareLabel}
            />
          </div>
          <div className="telemetry-cell-sub tabular-nums">
            {avgDuration > 0 ? `ka. ${avgDuration} min / treeni` : 'Ei treenejä'}
          </div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Kuorma</span>
            <Flame size={14} className="telemetry-cell-icon" aria-hidden="true" />
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">
              {kpis.totalLoad.toLocaleString('fi-FI')}
            </div>
            <TelemetryDeltaBadge
              value={kpiDeltas?.totalLoadPct}
              suffix=" %"
              compareLabel={compareLabel}
            />
          </div>
          <div className="telemetry-cell-sub tabular-nums">
            {avgLoad > 0 ? `ka. ${avgLoad.toLocaleString('fi-FI')} / treeni` : 'Kesto × RPE'}
          </div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Keskim. RPE</span>
            <Gauge size={14} className="telemetry-cell-icon" aria-hidden="true" />
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">
              {kpis.avgRpe > 0 ? formatDecimalFi(kpis.avgRpe, 1) : '—'}
            </div>
            <TelemetryDeltaBadge
              value={kpiDeltas?.avgRpeDiff}
              suffix=""
              compareLabel={compareLabel}
              neutralTone
            />
          </div>
          <div className="telemetry-cell-sub">{getAvgRpeLabel(kpis.avgRpe)}</div>
        </div>
      </section>
    );
  }
);
TrendsTelemetryStrip.displayName = 'TrendsTelemetryStrip';
