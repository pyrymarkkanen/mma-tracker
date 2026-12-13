import React, { useEffect, useMemo, useState } from 'react';
import { useTraining } from '../../context/TrainingContext';
import { QuickLogPreselect, TimeRange, TrainingSession } from '../../types/training';
import {
  AcwrResult,
  calculateKpiDeltas,
  calculateKpis,
  filterSessionsByPreviousRange,
  filterSessionsByRange,
  getAcwrTrend,
  getSessionTypeBreakdown,
  getSparringStats,
  getTechniqueStats,
  getTopicDistribution,
  getWeeklyLoadTrend,
  TechniqueStat,
} from '../../utils/analytics';
import { ActivityHeatmap } from '../ActivityHeatmap';
import { HeroTrendCard } from './HeroTrendCard';
import { TechniqueOverviewCard } from './TechniqueOverviewCard';
import { TrainingDistributionCard } from './TrainingDistributionCard';
import { TrendsTelemetryStrip } from './TrendsTelemetryStrip';

interface TrendsPanelProps {
  todayKey: string;
  acwr: AcwrResult;
  range: TimeRange;
  onChangeRange: (range: TimeRange) => void;
  allRustyTechniques: TechniqueStat[];
  allUnpracticedTechniques: TechniqueStat[];
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onEditSession: (session: TrainingSession) => void;
  onOpenTechniques?: () => void;
}

const DASHBOARD_STATE_KEY = 'reflexion_dashboard_filters_v1';

const RANGE_OPTIONS: { id: TimeRange; label: string }[] = [
  { id: '7d', label: '7 pv' },
  { id: '30d', label: '30 pv' },
  { id: '90d', label: '90 pv' },
  { id: 'all', label: 'Kaikki' },
];

function loadSavedTopicMetric(): 'sessions' | 'minutes' {
  try {
    const raw = window.sessionStorage.getItem(DASHBOARD_STATE_KEY);
    if (!raw) return 'sessions';
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parsed.topicMetric === 'minutes' ? 'minutes' : 'sessions';
  } catch {
    return 'sessions';
  }
}

export const TrendsPanel: React.FC<TrendsPanelProps> = ({
  todayKey,
  acwr,
  range,
  onChangeRange,
  allRustyTechniques,
  allUnpracticedTechniques,
  onQuickLog,
  onEditSession,
  onOpenTechniques,
}) => {
  const { data } = useTraining();
  const [topicMetric, setTopicMetric] = useState<'sessions' | 'minutes'>(() =>
    loadSavedTopicMetric()
  );

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(DASHBOARD_STATE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      window.sessionStorage.setItem(
        DASHBOARD_STATE_KEY,
        JSON.stringify({ ...parsed, range, topicMetric })
      );
    } catch {
      // Ignore storage errors
    }
  }, [range, topicMetric]);

  const filteredSessions = useMemo(
    () => filterSessionsByRange(data.sessions, range),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, range, todayKey]
  );

  const kpis = useMemo(
    () => calculateKpis(data.sessions, filteredSessions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, filteredSessions, todayKey]
  );

  const previousSessions = useMemo(
    () => filterSessionsByPreviousRange(data.sessions, range),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, range, todayKey]
  );

  const previousKpis = useMemo(
    () => (previousSessions ? calculateKpis(data.sessions, previousSessions) : null),
    [data.sessions, previousSessions]
  );

  const kpiDeltas = useMemo(
    () => calculateKpiDeltas(kpis, previousKpis),
    [kpis, previousKpis]
  );

  const sparringStats = useMemo(
    () => getSparringStats(filteredSessions),
    [filteredSessions]
  );

  const topicDist = useMemo(
    () => getTopicDistribution(filteredSessions, data.topics),
    [filteredSessions, data.topics]
  );

  const rangeTechStats = useMemo(
    () => getTechniqueStats(data.sessions, filteredSessions, data.techniques, data.topics),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, filteredSessions, data.techniques, data.topics, todayKey]
  );

  const topTechniques = useMemo(
    () =>
      [...rangeTechStats]
        .filter((t) => t.countInRange > 0)
        .sort((a, b) => b.countInRange - a.countInRange)
        .slice(0, 8),
    [rangeTechStats]
  );

  const trendWeeks = range === 'all' ? 16 : range === '90d' ? 13 : 8;
  const weeklyTrend = useMemo(
    () => getWeeklyLoadTrend(data.sessions, trendWeeks),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, trendWeeks, todayKey]
  );

  const acwrDays = range === '7d' ? 14 : range === '90d' ? 60 : range === 'all' ? 90 : 28;
  const acwrTrend = useMemo(
    () => getAcwrTrend(data.sessions, acwrDays),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, acwrDays, todayKey]
  );

  const typeBreakdown = useMemo(
    () =>
      getSessionTypeBreakdown(filteredSessions).filter(
        (item) => item.type !== 'other' || item.count > 0
      ),
    [filteredSessions]
  );

  return (
    <div className="trends-panel">
      <div className="trends-toolbar">
        <div className="segmented-control" role="group" aria-label="Aikaväli">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={range === opt.id}
              className={`segmented-btn ${range === opt.id ? 'active' : ''}`}
              onClick={() => onChangeRange(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <TrendsTelemetryStrip
        kpis={kpis}
        kpiDeltas={kpiDeltas}
        sparringStats={sparringStats}
        range={range}
      />

      <HeroTrendCard
        weeklyTrend={weeklyTrend}
        trendWeeks={trendWeeks}
        acwr={acwr}
        acwrTrend={acwrTrend}
        acwrDays={acwrDays}
      />

      <TrainingDistributionCard
        topicDist={topicDist}
        topicMetric={topicMetric}
        onChangeMetric={setTopicMetric}
        typeBreakdown={typeBreakdown}
      />

      <ActivityHeatmap
        sessions={data.sessions}
        onSelectDayLog={(date) => onQuickLog({ date })}
        onEditSession={onEditSession}
      />

      <TechniqueOverviewCard
        topTechniques={topTechniques}
        allRustyTechniques={allRustyTechniques}
        allUnpracticedTechniques={allUnpracticedTechniques}
        onQuickLog={onQuickLog}
        onOpenTechniques={onOpenTechniques}
      />
    </div>
  );
};
export default TrendsPanel;
