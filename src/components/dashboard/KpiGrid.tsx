import React from 'react';
import { Activity, Clock, Flame, Gauge } from 'lucide-react';
import { TimeRange } from '../../types/training';
import {
  formatDecimalFi,
  KpiDeltas,
  KpiStats,
  SparringStats,
  WeekProgress,
} from '../../utils/analytics';

interface KpiGridProps {
  kpis: KpiStats;
  kpiDeltas: KpiDeltas | null;
  sparringStats: SparringStats;
  weekProgress: WeekProgress;
  range: TimeRange;
}

const RANGE_COMPARE_TEXT: Record<TimeRange, string> = {
  '7d': 'edelliseen 7 pv jaksoon',
  '30d': 'edelliseen 30 pv jaksoon',
  '90d': 'edelliseen 90 pv jaksoon',
  all: 'edelliseen jaksoon',
};

const KpiDeltaBadge: React.FC<{
  value: number | null | undefined;
  suffix: string;
  compareLabel: string;
  neutralTone?: boolean;
}> = ({ value, suffix, compareLabel, neutralTone = false }) => {
  if (value === null || value === undefined) return null;
  const formatted =
    suffix === '' ? formatDecimalFi(Math.abs(value), 1) : String(Math.abs(value));
  const signed = `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatted}${suffix}`;
  const toneClass = neutralTone
    ? ''
    : value > 0
      ? 'kpi-delta-up'
      : value < 0
        ? 'kpi-delta-down'
        : '';

  return (
    <span
      className={`kpi-delta ${toneClass}`}
      title={`Muutos verrattuna ${compareLabel}`}
      aria-label={`Muutos ${signed} verrattuna ${compareLabel}`}
    >
      {signed}
    </span>
  );
};

const DurationKpiValue: React.FC<{ minutes: number }> = ({ minutes }) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) {
    return (
      <>
        {m} <span className="kpi-unit">min</span>
      </>
    );
  }
  if (m === 0) {
    return (
      <>
        {h} <span className="kpi-unit">h</span>
      </>
    );
  }
  return (
    <>
      {h}
      <span className="kpi-unit">h</span> {m}
      <span className="kpi-unit">m</span>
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

export const KpiGrid: React.FC<KpiGridProps> = React.memo(
  ({ kpis, kpiDeltas, sparringStats, weekProgress, range }) => {
    const compareLabel = RANGE_COMPARE_TEXT[range];
    const avgDuration =
      kpis.sessionCount > 0 ? Math.round(kpis.totalMinutes / kpis.sessionCount) : 0;

    return (
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Treenit</span>
            <Activity size={15} className="kpi-label-icon" aria-hidden="true" />
          </div>
          <div className="kpi-value-row">
            <div className="kpi-value">{kpis.sessionCount}</div>
            <KpiDeltaBadge
              value={kpiDeltas?.sessionCountPct}
              suffix=" %"
              compareLabel={compareLabel}
              neutralTone
            />
          </div>
          <div className="kpi-submeta tabular-nums">
            {sparringStats.totalRounds > 0
              ? `${sparringStats.totalRounds} sparrierää`
              : 'Valittu jakso'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Treeniaika</span>
            <Clock size={15} className="kpi-label-icon" aria-hidden="true" />
          </div>
          <div className="kpi-value-row">
            <div className="kpi-value">
              <DurationKpiValue minutes={kpis.totalMinutes} />
            </div>
            <KpiDeltaBadge
              value={kpiDeltas?.totalMinutesPct}
              suffix=" %"
              compareLabel={compareLabel}
              neutralTone
            />
          </div>
          <div className="kpi-submeta tabular-nums">
            {avgDuration > 0 ? `ka. ${avgDuration} min / treeni` : 'Ei treenejä'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Keskim. RPE</span>
            <Gauge size={15} className="kpi-label-icon" aria-hidden="true" />
          </div>
          <div className="kpi-value-row">
            <div className="kpi-value">
              {kpis.avgRpe > 0 ? formatDecimalFi(kpis.avgRpe, 1) : '—'}
            </div>
            <KpiDeltaBadge
              value={kpiDeltas?.avgRpeDiff}
              suffix=""
              compareLabel={compareLabel}
              neutralTone
            />
          </div>
          <div className="kpi-submeta">{getAvgRpeLabel(kpis.avgRpe)}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Viikkoputki</span>
            <Flame size={15} className="kpi-label-icon" aria-hidden="true" />
          </div>
          <div className="kpi-value-row">
            <div className="kpi-value">
              {kpis.currentWeekStreak} <span className="kpi-unit">vko</span>
            </div>
          </div>
          {weekProgress.sessions > 0 ? (
            <div className="kpi-submeta kpi-submeta-ok">Varmistettu ✓</div>
          ) : (
            <div
              className="kpi-submeta kpi-submeta-warn"
              title="Treenaa tällä viikolla säilyttääksesi viikkoputken"
            >
              Putki vaarassa
            </div>
          )}
        </div>
      </div>
    );
  }
);
KpiGrid.displayName = 'KpiGrid';
