import React, { useEffect, useMemo, useState } from 'react';
import { useTrainingData } from '../../context/TrainingContext';
import { useTabDirection } from '../../hooks/useTabDirection';
import { QuickLogPreselect, TimeRange, TrainingSession } from '../../types/training';
import {
  AcwrResult,
  calculateAcwr,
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
import { isMmaSession } from '../../utils/gymAnalytics';
import { ActivityHeatmap } from '../ActivityHeatmap';
import { SegmentedControl } from '../SegmentedControl';
import { HeroTrendCard } from './HeroTrendCard';
import { StrengthTrendsSection } from './StrengthTrendsSection';
import { TechniqueOverviewCard } from './TechniqueOverviewCard';
import { TrainingDistributionCard } from './TrainingDistributionCard';
import { TrendsTelemetryStrip } from './TrendsTelemetryStrip';

export type TrendsCategory = 'overview' | 'mma' | 'strength';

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
  onOpenExerciseDetail: (exerciseId: string, sourceEl?: HTMLElement | null) => void;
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

function loadSavedTrendsCategory(): TrendsCategory {
  try {
    const raw = window.sessionStorage.getItem(DASHBOARD_STATE_KEY);
    if (!raw) return 'overview';
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.category === 'mma' || parsed.category === 'strength') {
      return parsed.category;
    }
    return 'overview';
  } catch {
    return 'overview';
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
  onOpenExerciseDetail,
}) => {
  const { data } = useTrainingData();
  const [topicMetric, setTopicMetric] = useState<'sessions' | 'minutes'>(() =>
    loadSavedTopicMetric()
  );
  const [category, setCategory] = useState<TrendsCategory>(() => loadSavedTrendsCategory());
  const categoryDir = useTabDirection(category, ['overview', 'mma', 'strength'] as const);
  const [hasExplicitStrengthRange, setHasExplicitStrengthRange] = useState(false);

  const handleChangeRange = (nextRange: TimeRange) => {
    if (category === 'strength') {
      setHasExplicitStrengthRange(true);
    }
    onChangeRange(nextRange);
  };

  const handleChangeCategory = (nextCategory: TrendsCategory) => {
    setCategory(nextCategory);
    if (nextCategory !== 'strength') {
      setHasExplicitStrengthRange(false);
    } else if (range === '7d') {
      onChangeRange('30d');
    }
  };

  useEffect(() => {
    if (category === 'strength' && range === '7d' && !hasExplicitStrengthRange) {
      onChangeRange('30d');
    }
  }, [category, range, hasExplicitStrengthRange, onChangeRange]);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(DASHBOARD_STATE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      window.sessionStorage.setItem(
        DASHBOARD_STATE_KEY,
        JSON.stringify({ ...parsed, range, topicMetric, category })
      );
    } catch {
      // Ignore storage errors
    }
  }, [range, topicMetric, category]);

  const isStrength = category === 'strength';
  const isMma = category === 'mma';

  const baseSessions = useMemo(
    () => (isMma ? data.sessions.filter(isMmaSession) : data.sessions),
    [data.sessions, isMma]
  );

  const activeAcwr = useMemo(
    () => (isStrength ? acwr : isMma ? calculateAcwr(baseSessions) : acwr),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStrength, isMma, baseSessions, acwr, todayKey]
  );

  const filteredSessions = useMemo(
    () => (isStrength ? [] : filterSessionsByRange(baseSessions, range)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStrength, baseSessions, range, todayKey]
  );

  const kpis = useMemo(
    () => (isStrength ? null : calculateKpis(baseSessions, filteredSessions)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStrength, baseSessions, filteredSessions, todayKey]
  );

  const previousSessions = useMemo(
    () => (isStrength ? null : filterSessionsByPreviousRange(baseSessions, range)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStrength, baseSessions, range, todayKey]
  );

  const previousKpis = useMemo(
    () => (isStrength || !previousSessions ? null : calculateKpis(baseSessions, previousSessions)),
    [isStrength, baseSessions, previousSessions]
  );

  const kpiDeltas = useMemo(
    () => (kpis ? calculateKpiDeltas(kpis, previousKpis) : null),
    [kpis, previousKpis]
  );

  const sparringStats = useMemo(
    () => (isStrength ? { totalRounds: 0, sparringSessions: 0 } : getSparringStats(filteredSessions)),
    [isStrength, filteredSessions]
  );

  const topicDist = useMemo(
    () => (isMma ? getTopicDistribution(filteredSessions, data.topics) : []),
    [isMma, filteredSessions, data.topics]
  );

  const rangeTechStats = useMemo(
    () =>
      isMma
        ? getTechniqueStats(baseSessions, filteredSessions, data.techniques, data.topics)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMma, baseSessions, filteredSessions, data.techniques, data.topics, todayKey]
  );

  const topTechniques = useMemo(
    () =>
      isMma
        ? [...rangeTechStats]
            .filter((t) => t.countInRange > 0)
            .sort((a, b) => b.countInRange - a.countInRange)
            .slice(0, 8)
        : [],
    [isMma, rangeTechStats]
  );

  const trendWeeks = range === 'all' ? 16 : range === '90d' ? 13 : 8;
  const weeklyTrend = useMemo(
    () => (isStrength ? [] : getWeeklyLoadTrend(baseSessions, trendWeeks)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStrength, baseSessions, trendWeeks, todayKey]
  );

  const acwrDays = range === '7d' ? 14 : range === '90d' ? 60 : range === 'all' ? 90 : 28;
  const acwrTrend = useMemo(
    () => (isStrength ? [] : getAcwrTrend(baseSessions, acwrDays)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStrength, baseSessions, acwrDays, todayKey]
  );

  const typeBreakdown = useMemo(
    () =>
      isMma
        ? getSessionTypeBreakdown(filteredSessions).filter(
            (item) => item.type !== 'other' || item.count > 0
          )
        : [],
    [isMma, filteredSessions]
  );

  return (
    <div className="trends-panel">
      <div className="trends-toolbar trends-toolbar-split">
        <SegmentedControl<TrendsCategory>
          role="tablist"
          ariaLabel="Trendien näkymä"
          layoutGroupId="trends-category-tab"
          value={category}
          onChange={handleChangeCategory}
          options={[
            { value: 'overview', label: 'Yhteenveto' },
            { value: 'mma', label: 'Laji' },
            { value: 'strength', label: 'Voima' },
          ]}
        />

        <SegmentedControl<TimeRange>
          role="group"
          ariaLabel="Aikaväli"
          layoutGroupId="trends-range-tab"
          value={range}
          onChange={handleChangeRange}
          options={RANGE_OPTIONS.map((opt) => ({ value: opt.id, label: opt.label }))}
        />
      </div>

      {category === 'overview' && kpis && (
        <div
          key="overview"
          className={`trends-category-stage tab-panel-slide ${
            categoryDir !== 'none' ? `is-dir-${categoryDir}` : ''
          }`}
        >
          <div className="stagger-item" style={{ '--stagger-i': 0 } as React.CSSProperties}>
            <TrendsTelemetryStrip
              kpis={kpis}
              kpiDeltas={kpiDeltas}
              sparringStats={sparringStats}
              range={range}
            />
          </div>

          <div className="stagger-item" style={{ '--stagger-i': 1 } as React.CSSProperties}>
            <HeroTrendCard
              weeklyTrend={weeklyTrend}
              trendWeeks={trendWeeks}
              acwr={activeAcwr}
              acwrTrend={acwrTrend}
              acwrDays={acwrDays}
              sessions={baseSessions}
              onEditSession={onEditSession}
            />
          </div>

          <div className="stagger-item" style={{ '--stagger-i': 2 } as React.CSSProperties}>
            <ActivityHeatmap
              sessions={data.sessions}
              onSelectDayLog={(date) => onQuickLog({ date })}
              onEditSession={onEditSession}
            />
          </div>
        </div>
      )}

      {category === 'mma' && kpis && (
        <div
          key="mma"
          className={`trends-category-stage tab-panel-slide ${
            categoryDir !== 'none' ? `is-dir-${categoryDir}` : ''
          }`}
        >
          <div className="stagger-item" style={{ '--stagger-i': 0 } as React.CSSProperties}>
            <TrendsTelemetryStrip
              kpis={kpis}
              kpiDeltas={kpiDeltas}
              sparringStats={sparringStats}
              range={range}
            />
          </div>

          <div className="stagger-item" style={{ '--stagger-i': 1 } as React.CSSProperties}>
            <HeroTrendCard
              weeklyTrend={weeklyTrend}
              trendWeeks={trendWeeks}
              acwr={activeAcwr}
              acwrTrend={acwrTrend}
              acwrDays={acwrDays}
              sessions={baseSessions}
              onEditSession={onEditSession}
            />
          </div>

          <div className="stagger-item" style={{ '--stagger-i': 2 } as React.CSSProperties}>
            <TrainingDistributionCard
              topicDist={topicDist}
              topicMetric={topicMetric}
              onChangeMetric={setTopicMetric}
              typeBreakdown={typeBreakdown}
            />
          </div>

          <div className="stagger-item" style={{ '--stagger-i': 3 } as React.CSSProperties}>
            <TechniqueOverviewCard
              topTechniques={topTechniques}
              allRustyTechniques={allRustyTechniques}
              allUnpracticedTechniques={allUnpracticedTechniques}
              onQuickLog={onQuickLog}
              onOpenTechniques={onOpenTechniques}
            />
          </div>
        </div>
      )}

      {category === 'strength' && (
        <div
          key="strength"
          className={`trends-category-stage tab-panel-slide ${
            categoryDir !== 'none' ? `is-dir-${categoryDir}` : ''
          }`}
        >
          <StrengthTrendsSection
            sessions={data.sessions}
            range={range}
            todayKey={todayKey}
            onOpenExerciseDetail={onOpenExerciseDetail}
          />
        </div>
      )}
    </div>
  );
};
export default TrendsPanel;
