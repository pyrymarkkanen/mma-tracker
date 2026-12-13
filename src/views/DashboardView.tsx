import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { PlusCircle, Sparkles } from 'lucide-react';
import { FocusBriefCard } from '../components/dashboard/FocusBriefCard';
import { SmartInsightsSection } from '../components/dashboard/SmartInsightsSection';
import { TodayHeroRings } from '../components/dashboard/TodayHeroRings';
import { WeekRhythmStrip } from '../components/dashboard/WeekRhythmStrip';
import { useTraining } from '../context/TrainingContext';
import {
  PROFICIENCY_LABELS,
  QuickLogPreselect,
  TimeRange,
  TrainingSession,
} from '../types/training';
import {
  calculateAcwr,
  calculateWeekStreak,
  getActiveFocusNote,
  getCurrentWeekDays,
  getCurrentWeekProgress,
  getLatestSessionWithFocusId,
  getProficiencyNudges,
  getTechniqueStats,
  parseISODate,
  toISODate,
} from '../utils/analytics';

const TrendsPanel = lazy(() => import('../components/dashboard/TrendsPanel'));

export type { QuickLogPreselect };

interface DashboardViewProps {
  subView?: 'today' | 'trends';
  onChangeSubView?: (subView: 'today' | 'trends') => void;
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onEditSession: (session: TrainingSession) => void;
  onOpenTechniques?: () => void;
}

const DASHBOARD_STATE_KEY = 'reflexion_dashboard_filters_v1';

const TRENDS_EYEBROW_LABELS: Record<TimeRange, string> = {
  '7d': 'ANALYTIIKKA · 7 PV',
  '30d': 'ANALYTIIKKA · 30 PV',
  '90d': 'ANALYTIIKKA · 90 PV',
  all: 'ANALYTIIKKA · KOKO HISTORIA',
};

function loadSavedTrendsRange(): TimeRange {
  try {
    const raw = window.sessionStorage.getItem(DASHBOARD_STATE_KEY);
    if (!raw) return '30d';
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (
      parsed.range === '7d' ||
      parsed.range === '30d' ||
      parsed.range === '90d' ||
      parsed.range === 'all'
    ) {
      return parsed.range;
    }
    return '30d';
  } catch {
    return '30d';
  }
}

const WEEKDAYS_FI_UPPER = [
  'SUNNUNTAI',
  'MAANANTAI',
  'TIISTAI',
  'KESKIVIIKKO',
  'TORSTAI',
  'PERJANTAI',
  'LAUANTAI',
] as const;

function formatTodayEyebrow(isoDate: string): string {
  const date = parseISODate(isoDate);
  const weekday = WEEKDAYS_FI_UPPER[date.getDay()];
  return `${weekday} ${date.getDate()}.${date.getMonth() + 1}.`;
}

const TrendsSkeleton: React.FC = () => (
  <div className="view-skeleton" aria-busy="true" aria-label="Ladataan trendejä">
    <div className="skeleton-card telemetry-strip-skeleton" />
    <div className="skeleton-card skeleton-card-tall" />
    <div className="skeleton-card" />
  </div>
);

export const DashboardView: React.FC<DashboardViewProps> = ({
  subView = 'today',
  onChangeSubView,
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

  const [todayKey, setTodayKey] = useState(() => toISODate(new Date()));
  const [trendsRange, setTrendsRange] = useState<TimeRange>(() => loadSavedTrendsRange());

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(DASHBOARD_STATE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      window.sessionStorage.setItem(
        DASHBOARD_STATE_KEY,
        JSON.stringify({ ...parsed, range: trendsRange })
      );
    } catch {
      // Ignore storage errors
    }
  }, [trendsRange]);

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

  const weekProgress = useMemo(
    () => getCurrentWeekProgress(data.sessions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, todayKey]
  );

  const weekDays = useMemo(
    () => getCurrentWeekDays(data.sessions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, todayKey]
  );

  const currentWeekStreak = useMemo(
    () => calculateWeekStreak(data.sessions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, todayKey]
  );

  const acwr = useMemo(
    () => calculateAcwr(data.sessions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, todayKey]
  );

  const techStats = useMemo(
    () => getTechniqueStats(data.sessions, data.sessions, data.techniques, data.topics),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.sessions, data.techniques, data.topics, todayKey]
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

  const hasAnySessions = data.sessions.length > 0;
  const todayEyebrow = useMemo(() => formatTodayEyebrow(todayKey), [todayKey]);
  const isTrendsView = hasAnySessions && subView === 'trends';

  const handleSwitcherKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!onChangeSubView) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChangeSubView(subView === 'today' ? 'trends' : 'today');
    }
  };

  return (
    <div className="stack-md">
      <div className="page-header page-header-tight">
        <div>
          <div className="home-date-eyebrow tabular-nums">
            {isTrendsView ? TRENDS_EYEBROW_LABELS[trendsRange] : todayEyebrow}
          </div>
          <h1 className="page-title">{isTrendsView ? 'Trendit' : 'Tänään'}</h1>
        </div>

        {hasAnySessions && onChangeSubView && (
          <div className="segmented-control" role="tablist" aria-label="Etusivun näkymä">
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'today'}
              className={`segmented-btn ${subView === 'today' ? 'active' : ''}`}
              onClick={() => onChangeSubView('today')}
              onKeyDown={handleSwitcherKeyDown}
            >
              Tänään
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'trends'}
              className={`segmented-btn ${subView === 'trends' ? 'active' : ''}`}
              onClick={() => onChangeSubView('trends')}
              onKeyDown={handleSwitcherKeyDown}
            >
              Trendit
            </button>
          </div>
        )}
      </div>

      {!hasAnySessions ? (
        <>
          <div className="card onboarding-card card-ambient-sapphire">
            <div>
              <h2 className="onboarding-title">Tervetuloa Reflexioniin</h2>
              <p className="onboarding-subtitle">
                Kirjaa ensimmäinen treenisi tai lataa esimerkkidata nähdäksesi viikon
                kuormitusrenkaat ja trendit.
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
              <h2 className="card-title mb-sm">Mitä näet ensimmäisen treenin jälkeen?</h2>
              <p className="card-subtitle onboarding-card-text">
                Kun kirjaat harjoituksia, Tänään-näkymä näyttää viikkotavoitteen ja ACWR-kuormituksen
                renkaina, viikon harjoitusrytmin sekä seuraavan treenin fokuksen.
              </p>
            </div>

            <div className="card">
              <h2 className="card-title mb-sm">Valmiina käytettäväksi</h2>
              <p className="card-subtitle onboarding-card-text">
                Kirjastossa on valmiina <strong>{data.topics.length} aihealuetta</strong> ja{' '}
                <strong>{data.techniques.length} tekniikkaa</strong>, joita voit vapaasti muokata
                tai täydentää omalla pelisuunnitelmalla.
              </p>
            </div>
          </div>
        </>
      ) : subView === 'trends' ? (
        <Suspense fallback={<TrendsSkeleton />}>
          <TrendsPanel
            todayKey={todayKey}
            acwr={acwr}
            range={trendsRange}
            onChangeRange={setTrendsRange}
            allRustyTechniques={allRustyTechniques}
            allUnpracticedTechniques={allUnpracticedTechniques}
            onQuickLog={onQuickLog}
            onEditSession={onEditSession}
            onOpenTechniques={onOpenTechniques}
          />
        </Suspense>
      ) : (
        <div className="today-stack">
          <TodayHeroRings
            preferences={preferences}
            weekProgress={weekProgress}
            acwr={acwr}
            onSavePreferences={updatePreferences}
            onNotify={(msg) => showToast(msg)}
          />

          <WeekRhythmStrip
            weekDays={weekDays}
            currentWeekStreak={currentWeekStreak}
            sessionsThisWeek={weekProgress.sessions}
            onQuickLog={onQuickLog}
          />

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

          <SmartInsightsSection
            nudges={proficiencyNudges}
            rustyTechniques={allRustyTechniques}
            focusTechniqueIds={preferences.focusTechniqueIds}
            onPromote={(techId, techName, suggestedLevel) => {
              updateTechnique(techId, { proficiency: suggestedLevel });
              showToast(`${techName}: ${PROFICIENCY_LABELS[suggestedLevel]}`);
            }}
            onDismissNudge={dismissProficiencyNudge}
            onToggleFocusTechnique={toggleFocusTechnique}
            onQuickLog={onQuickLog}
          />
        </div>
      )}
    </div>
  );
};
export default DashboardView;
