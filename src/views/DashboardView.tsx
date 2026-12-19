import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Database, Plus } from 'lucide-react';
import { FocusBriefCard } from '../components/dashboard/FocusBriefCard';
import { SmartInsightsSection } from '../components/dashboard/SmartInsightsSection';
import { TodayHero } from '../components/dashboard/TodayHero';
import { WeekRhythmStrip } from '../components/dashboard/WeekRhythmStrip';
import { MobileHeaderActions } from '../components/MobileHeaderActions';
import { SegmentedControl } from '../components/SegmentedControl';
import { useTraining } from '../context/TrainingContext';
import { useTabDirection } from '../hooks/useTabDirection';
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
  onOpenExerciseDetail: (exerciseId: string) => void;
}

const DASHBOARD_STATE_KEY = 'reflexion_dashboard_filters_v1';

const TRENDS_EYEBROW_LABELS: Record<TimeRange, string> = {
  '7d': 'Analytiikka · 7 pv',
  '30d': 'Analytiikka · 30 pv',
  '90d': 'Analytiikka · 90 pv',
  all: 'Analytiikka · Koko historia',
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

const WEEKDAYS_FI_TITLE = [
  'Sunnuntai',
  'Maanantai',
  'Tiistai',
  'Keskiviikko',
  'Torstai',
  'Perjantai',
  'Lauantai',
] as const;

function formatTodayParts(isoDate: string): { weekday: string; datePart: string } {
  const date = parseISODate(isoDate);
  const weekday = WEEKDAYS_FI_TITLE[date.getDay()];
  return { weekday, datePart: `${date.getDate()}.${date.getMonth() + 1}.` };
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
  onOpenExerciseDetail,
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
    showToast('Focushuomio päivitetty.');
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

    showToast('Focus kuitattu tehdyksi.', 'info', {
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
  const todayParts = useMemo(() => formatTodayParts(todayKey), [todayKey]);
  const isTrendsView = hasAnySessions && subView === 'trends';
  const subViewDir = useTabDirection(subView, ['today', 'trends'] as const);

  return (
    <div className="stack-sm home-view-root">
      <div className="page-header page-header-tight home-page-header">
        <div className="home-page-header-top">
          <div className="home-page-title-block">
            {isTrendsView && (
              <div className="home-date-eyebrow">
                {TRENDS_EYEBROW_LABELS[trendsRange]}
              </div>
            )}
            <h1 className="page-title">
              {isTrendsView ? (
                'Trendit'
              ) : (
                <>
                  <span>{todayParts.weekday}</span>{' '}
                  <span className="page-title-muted">{todayParts.datePart}</span>
                </>
              )}
            </h1>
          </div>
          <MobileHeaderActions />
        </div>

        {hasAnySessions && onChangeSubView && (
          <div className="home-subview-switch">
            <SegmentedControl
              role="tablist"
              ariaLabel="Etusivun näkymä"
              size="sm"
              layoutGroupId="home-subview-tab"
              value={subView}
              onChange={onChangeSubView}
              options={[
                { value: 'today', label: 'Tänään' },
                { value: 'trends', label: 'Trendit' },
              ]}
            />
          </div>
        )}
      </div>

      {!hasAnySessions ? (
        <>
          <div className="card onboarding-card">
            <div>
              <h2 className="onboarding-title">Aloita harjoituspäiväkirja</h2>
              <p className="onboarding-subtitle">
                Kirjaa ensimmäinen treeni tai lataa esimerkkidata nähdäksesi viikon
                kuormitusasteikon ja trendit.
              </p>
            </div>
            <div className="inline-row">
              <button type="button" className="btn btn-primary" onClick={() => onQuickLog()}>
                <Plus size={16} strokeWidth={1.75} />
                Kirjaa ensimmäinen treeni
              </button>
              <button type="button" className="btn btn-secondary" onClick={loadDemoData}>
                <Database size={16} strokeWidth={1.6} />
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
                asteikkona, viikon harjoitusrytmin sekä seuraavan treenin focuksen.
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
        <div
          key="trends"
          className={`tab-panel-slide ${subViewDir !== 'none' ? `is-dir-${subViewDir}` : ''}`}
        >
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
              onOpenExerciseDetail={onOpenExerciseDetail}
            />
          </Suspense>
        </div>
      ) : (
        <div
          key="today"
          className={`today-stack tab-panel-slide ${subViewDir !== 'none' ? `is-dir-${subViewDir}` : ''}`}
        >
          <div className="stagger-item" style={{ '--stagger-i': 0 } as React.CSSProperties}>
            <TodayHero
              preferences={preferences}
              weekProgress={weekProgress}
              weekDays={weekDays}
              acwr={acwr}
              onSavePreferences={updatePreferences}
              onNotify={(msg) => showToast(msg)}
            />
          </div>

          <div
            className="today-secondary-grid stagger-item"
            style={{ '--stagger-i': 1 } as React.CSSProperties}
          >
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
              onToggleFocusTechnique={toggleFocusTechnique}
              onSaveFocusNote={handleSaveFocusNote}
              onDismissFocusNote={handleDismissFocusNote}
              onQuickLog={onQuickLog}
            />
          </div>

          <div className="stagger-item" style={{ '--stagger-i': 2 } as React.CSSProperties}>
            <SmartInsightsSection
              nudges={proficiencyNudges}
              onPromote={(techId, techName, suggestedLevel) => {
                updateTechnique(techId, { proficiency: suggestedLevel });
                showToast(`${techName}: ${PROFICIENCY_LABELS[suggestedLevel]}`);
              }}
              onDismissNudge={dismissProficiencyNudge}
            />
          </div>
        </div>
      )}
    </div>
  );
};
export default DashboardView;
