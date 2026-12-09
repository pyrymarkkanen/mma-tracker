import React, { useEffect, useMemo, useState } from 'react';
import { Flame, PlusCircle, Sparkles, Target } from 'lucide-react';
import { ActivityHeatmap } from '../components/ActivityHeatmap';
import { AcwrCard } from '../components/dashboard/AcwrCard';
import { FocusBriefCard } from '../components/dashboard/FocusBriefCard';
import { KpiGrid } from '../components/dashboard/KpiGrid';
import { NudgeStack } from '../components/dashboard/NudgeStack';
import { SessionTypeCard } from '../components/dashboard/SessionTypeCard';
import { TechniqueHighlightsCard } from '../components/dashboard/TechniqueHighlightsCard';
import { TopicDistributionCard } from '../components/dashboard/TopicDistributionCard';
import { TopTechniquesCard } from '../components/dashboard/TopTechniquesCard';
import { WeeklyGoalCard } from '../components/dashboard/WeeklyGoalCard';
import { WeeklyLoadCard } from '../components/dashboard/WeeklyLoadCard';
import { useTraining } from '../context/TrainingContext';
import {
  PROFICIENCY_LABELS,
  QuickLogPreselect,
  TimeRange,
  TrainingSession,
} from '../types/training';
import {
  calculateAcwr,
  calculateKpiDeltas,
  calculateKpis,
  filterSessionsByPreviousRange,
  filterSessionsByRange,
  getActiveFocusNote,
  getCurrentWeekProgress,
  getLatestSessionWithFocusId,
  getProficiencyNudges,
  getSessionTypeBreakdown,
  getSparringStats,
  getTechniqueStats,
  getTopicDistribution,
  getWeeklyLoadTrend,
  toISODate,
} from '../utils/analytics';

export type { QuickLogPreselect };

interface DashboardViewProps {
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onEditSession: (session: TrainingSession) => void;
  onOpenTechniques?: () => void;
}

const DASHBOARD_STATE_KEY = 'matlog_dashboard_filters_v1';

const RANGE_OPTIONS: { id: TimeRange; label: string; longLabel: string }[] = [
  { id: '7d', label: '7 pv', longLabel: '7 päivää' },
  { id: '30d', label: '30 pv', longLabel: '30 päivää' },
  { id: '90d', label: '90 pv', longLabel: '90 päivää' },
  { id: 'all', label: 'Kaikki', longLabel: 'koko historia' },
];

function loadDashboardState(): {
  range: TimeRange;
  topicChartMode: 'radar' | 'bar';
  topicMetric: 'sessions' | 'minutes';
} {
  const defaultChartMode: 'radar' | 'bar' =
    typeof window !== 'undefined' && window.innerWidth < 480 ? 'bar' : 'radar';
  try {
    const raw = window.sessionStorage.getItem(DASHBOARD_STATE_KEY);
    if (!raw) {
      return {
        range: '30d',
        topicChartMode: defaultChartMode,
        topicMetric: 'sessions',
      };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const range: TimeRange =
      parsed.range === '7d' ||
      parsed.range === '30d' ||
      parsed.range === '90d' ||
      parsed.range === 'all'
        ? parsed.range
        : '30d';
    const topicChartMode =
      parsed.topicChartMode === 'bar' || parsed.topicChartMode === 'radar'
        ? parsed.topicChartMode
        : defaultChartMode;
    const topicMetric = parsed.topicMetric === 'minutes' ? 'minutes' : 'sessions';
    return { range, topicChartMode, topicMetric };
  } catch {
    return {
      range: '30d',
      topicChartMode: defaultChartMode,
      topicMetric: 'sessions',
    };
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onQuickLog,
  onEditSession,
  onOpenTechniques,
}) => {
  const {
    data,
    preferences,
    updatePreferences,
    toggleFocusTechnique,
    dismissProficiencyNudge,
    updateTechnique,
    loadDemoData,
    showToast,
  } = useTraining();

  const initialState = useMemo(() => loadDashboardState(), []);
  const [range, setRange] = useState<TimeRange>(initialState.range);
  const [topicChartMode, setTopicChartMode] = useState<'radar' | 'bar'>(
    initialState.topicChartMode
  );
  const [topicMetric, setTopicMetric] = useState<'sessions' | 'minutes'>(initialState.topicMetric);
  const [todayKey, setTodayKey] = useState(() => toISODate(new Date()));

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        const next = toISODate(new Date());
        setTodayKey((prev) => (prev === next ? prev : next));
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        DASHBOARD_STATE_KEY,
        JSON.stringify({ range, topicChartMode, topicMetric })
      );
    } catch {
      // Ignore storage errors
    }
  }, [range, topicChartMode, topicMetric]);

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

  const weekProgress = useMemo(
    () => getCurrentWeekProgress(data.sessions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, todayKey]
  );

  const acwr = useMemo(
    () => calculateAcwr(data.sessions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, todayKey]
  );

  const topicDist = useMemo(
    () => getTopicDistribution(filteredSessions, data.topics),
    [filteredSessions, data.topics]
  );

  const techStats = useMemo(
    () => getTechniqueStats(data.sessions, filteredSessions, data.techniques, data.topics),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, filteredSessions, data.techniques, data.topics, todayKey]
  );

  const topTechniques = useMemo(
    () =>
      [...techStats]
        .filter((t) => t.countInRange > 0)
        .sort((a, b) => b.countInRange - a.countInRange)
        .slice(0, 8),
    [techStats]
  );

  const allRustyTechniques = useMemo(
    () =>
      techStats
        .filter((t) => t.isRusty)
        .sort((a, b) => (b.daysSinceLastPracticed ?? 0) - (a.daysSinceLastPracticed ?? 0)),
    [techStats]
  );

  const allUnpracticedTechniques = useMemo(
    () => techStats.filter((t) => t.daysSinceLastPracticed === null),
    [techStats]
  );

  const proficiencyNudges = useMemo(
    () => getProficiencyNudges(techStats, preferences.dismissedProficiencyNudges),
    [techStats, preferences.dismissedProficiencyNudges]
  );

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);
  const techMap = useMemo(() => new Map(data.techniques.map((t) => [t.id, t])), [data.techniques]);

  const focusTechniques = useMemo(
    () =>
      preferences.focusTechniqueIds
        .map((id) => techMap.get(id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [preferences.focusTechniqueIds, techMap]
  );

  const focusTechDaysMap = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const s of techStats) {
      map.set(s.technique.id, s.daysSinceLastPracticed);
    }
    return map;
  }, [techStats]);

  const activeFocus = useMemo(
    () => getActiveFocusNote(data.sessions, preferences),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, preferences, todayKey]
  );

  const latestFocusSessionId = useMemo(
    () => getLatestSessionWithFocusId(data.sessions),
    [data.sessions]
  );

  const handleSaveFocusNote = (text: string) => {
    const trimmed = text.trim().slice(0, 280);
    if (!trimmed) {
      handleDismissFocusNote();
      return;
    }
    updatePreferences({
      customFocusNote: trimmed,
      customFocusUpdatedAt: new Date().toISOString(),
    });
    showToast('Fokushuomio päivitetty.');
  };

  const handleDismissFocusNote = () => {
    const prevCustomNote = preferences.customFocusNote;
    const prevCustomUpdatedAt = preferences.customFocusUpdatedAt;
    const prevDismissedSessionId = preferences.dismissedFocusSessionId;

    updatePreferences({
      customFocusNote: undefined,
      customFocusUpdatedAt: undefined,
      dismissedFocusSessionId: latestFocusSessionId ?? prevDismissedSessionId,
    });

    showToast('Fokus kuitattu tehdyksi.', 'info', {
      label: 'Kumoa',
      onAction: () => {
        updatePreferences({
          customFocusNote: prevCustomNote,
          customFocusUpdatedAt: prevCustomUpdatedAt,
          dismissedFocusSessionId: prevDismissedSessionId,
        });
      },
    });
  };

  const trendWeeks = range === 'all' ? 16 : range === '90d' ? 13 : 8;
  const weeklyTrend = useMemo(
    () => getWeeklyLoadTrend(data.sessions, trendWeeks),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, trendWeeks, todayKey]
  );

  const typeBreakdown = useMemo(
    () =>
      getSessionTypeBreakdown(filteredSessions).filter(
        (item) => item.type !== 'other' || item.count > 0
      ),
    [filteredSessions]
  );

  const hasAnySessions = data.sessions.length > 0;
  const activeRangeLong =
    RANGE_OPTIONS.find((opt) => opt.id === range)?.longLabel ?? '30 päivää';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Tilastot</h1>
        </div>

        <div className="inline-row">
          {hasAnySessions && (
            <div className="segmented-control" role="group" aria-label="Aikaväli">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={range === opt.id}
                  className={`segmented-btn ${range === opt.id ? 'active' : ''}`}
                  onClick={() => setRange(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {!hasAnySessions ? (
        <>
          <div className="onboarding-banner">
            <div>
              <h2 className="onboarding-title">Tervetuloa Reflexioniin</h2>
              <p className="onboarding-subtitle">
                Kirjaa ensimmäinen treenisi tai lataa esimerkkidata nähdäksesi tilastot.
              </p>
            </div>
            <div className="inline-row">
              <button type="button" className="btn btn-primary" onClick={() => onQuickLog()}>
                <PlusCircle size={17} />
                Kirjaa ensimmäinen treeni
              </button>
              <button type="button" className="btn btn-secondary" onClick={loadDemoData}>
                <Sparkles size={17} />
                Lataa esimerkkidata
              </button>
            </div>
          </div>

          {(focusTechniques.length > 0 || activeFocus !== null) && (
            <FocusBriefCard
              focusTechniques={focusTechniques}
              allTechniques={data.techniques}
              topics={data.topics}
              topicMap={topicMap}
              activeFocus={activeFocus}
              focusTechDaysMap={focusTechDaysMap}
              rustySuggestions={[]}
              onToggleFocusTechnique={toggleFocusTechnique}
              onSaveFocusNote={handleSaveFocusNote}
              onDismissFocusNote={handleDismissFocusNote}
              onQuickLog={onQuickLog}
            />
          )}

          <div className="cards-grid-2">
            <div className="card">
              <h2 className="card-title mb-sm">
                <Target size={17} color="var(--accent)" />
                Mitä näet ensimmäisen treenin jälkeen?
              </h2>
              <p className="card-subtitle onboarding-card-text">
                Kun kirjaat harjoituksia, tämä näkymä laskee automaattisesti viikkotavoitteen,
                akuutin/kroonisen kuormitustasapainon (ACWR), 16 viikon aktiivisuusheatmapin sekä
                lajitasapainon ja unohtumaan jääneet tekniikat.
              </p>
            </div>

            <div className="card">
              <h2 className="card-title mb-sm">
                <Flame size={17} color="var(--warning)" />
                Valmiina käytettäväksi
              </h2>
              <p className="card-subtitle onboarding-card-text">
                Kirjastossa on valmiina <strong>{data.topics.length} aihealuetta</strong> ja{' '}
                <strong>{data.techniques.length} tekniikkaa</strong>, joita voit vapaasti muokata
                tai täydentää omalla pelisuunnitelmalla.
              </p>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="section-kicker">
            <span>Nyt</span>
          </div>

          <FocusBriefCard
            focusTechniques={focusTechniques}
            allTechniques={data.techniques}
            topics={data.topics}
            topicMap={topicMap}
            activeFocus={activeFocus}
            focusTechDaysMap={focusTechDaysMap}
            rustySuggestions={allRustyTechniques}
            onToggleFocusTechnique={toggleFocusTechnique}
            onSaveFocusNote={handleSaveFocusNote}
            onDismissFocusNote={handleDismissFocusNote}
            onQuickLog={onQuickLog}
          />

          <NudgeStack
            nudges={proficiencyNudges}
            onPromote={(techId, techName, suggestedLevel) => {
              updateTechnique(techId, { proficiency: suggestedLevel });
              showToast(`${techName}: ${PROFICIENCY_LABELS[suggestedLevel]}`);
            }}
            onDismiss={dismissProficiencyNudge}
          />

          <div className="cards-grid-2 mb-md">
            <WeeklyGoalCard
              preferences={preferences}
              weekProgress={weekProgress}
              onSavePreferences={updatePreferences}
              onNotify={(msg) => showToast(msg)}
            />
            <AcwrCard acwr={acwr} />
          </div>

          <div className="section-kicker">
            <span>Valittu jakso: {activeRangeLong}</span>
          </div>

          <KpiGrid
            kpis={kpis}
            kpiDeltas={kpiDeltas}
            sparringStats={sparringStats}
            weekProgress={weekProgress}
            range={range}
          />

          <div className="charts-grid">
            <TopicDistributionCard
              topicDist={topicDist}
              topicChartMode={topicChartMode}
              topicMetric={topicMetric}
              onChangeChartMode={setTopicChartMode}
              onChangeMetric={setTopicMetric}
            />

            <TopTechniquesCard topTechniques={topTechniques} onQuickLog={onQuickLog} />

            <WeeklyLoadCard
              weeklyTrend={weeklyTrend}
              trendWeeks={trendWeeks}
              chronicWeeklyLoad={acwr.chronicWeeklyLoad}
            />

            <SessionTypeCard typeBreakdown={typeBreakdown} />
          </div>

          <div className="section-kicker">
            <span>Aktiivisuus &amp; tekniikat</span>
          </div>

          <ActivityHeatmap
            sessions={data.sessions}
            onSelectDayLog={(date) => onQuickLog({ date })}
            onEditSession={onEditSession}
          />

          <TechniqueHighlightsCard
            allRustyTechniques={allRustyTechniques}
            allUnpracticedTechniques={allUnpracticedTechniques}
            onQuickLog={onQuickLog}
            onOpenTechniques={onOpenTechniques}
          />
        </>
      )}
    </div>
  );
};
export default DashboardView;
