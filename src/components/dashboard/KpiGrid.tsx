import React from 'react';
import { Activity, Clock, Flame, Trophy } from 'lucide-react';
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

export const KpiGrid: React.FC<KpiGridProps> = React.memo(
  ({ kpis, kpiDeltas, sparringStats, weekProgress, range }) => {
    const compareLabel = RANGE_COMPARE_TEXT[range];

    return (
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Treenit</span>
            <Trophy size={18} color="var(--accent)" />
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
          {sparringStats.totalRounds > 0 && (
            <div className="kpi-submeta tabular-nums">{sparringStats.totalRounds} sparrierää</div>
          )}
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Treeniaika</span>
            <Clock size={18} color="var(--info)" />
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
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Keskim. RPE</span>
            <Activity size={18} color="var(--success)" />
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
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Viikkoputki</span>
            <Flame size={18} color="var(--warning)" />
          </div>
          <div className="kpi-value-row">
            <div className="kpi-value">
              {kpis.currentWeekStreak} <span className="kpi-unit">vko</span>
            </div>
            {weekProgress.sessions === 0 && (
              <span
                className="kpi-missing-pill"
                title="Treenaa tällä viikolla säilyttääksesi viikkoputken"
              >
                Putki vaarassa
              </span>
            )}
          </div>
          <div className="kpi-submeta">Koko historia</div>
        </div>
      </div>
    );
  }
);
KpiGrid.displayName = 'KpiGrid';
