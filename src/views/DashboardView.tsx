import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  Clock,
  Flame,
  Gauge,
  Hash,
  Plus,
  PlusCircle,
  Radar as RadarIcon,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ActivityHeatmap } from '../components/ActivityHeatmap';
import { useTraining } from '../context/TrainingContext';
import {
  PROFICIENCY_LABELS,
  SESSION_TYPE_COLORS,
  SESSION_TYPE_LABELS,
  TimeRange,
  TrainingSession,
  UserPreferences,
  WeeklyGoalMode,
} from '../types/training';
import {
  AcwrStatus,
  calculateAcwr,
  calculateKpiDeltas,
  calculateKpis,
  filterSessionsByPreviousRange,
  filterSessionsByRange,
  getCurrentWeekProgress,
  getProficiencyNudges,
  getSessionTypeBreakdown,
  getSparringStats,
  getTechniqueStats,
  getTopicDistribution,
  getWeeklyLoadTrend,
  parseISODate,
} from '../utils/analytics';
import { MAX_FOCUS_TECHNIQUES } from '../utils/preferences';

export interface QuickLogPreselect {
  topicId?: string;
  topicIds?: string[];
  techniqueId?: string;
  techniqueIds?: string[];
  date?: string;
  durationMinutes?: number;
  rpe?: number;
  notes?: string;
  sessionTypes?: TrainingSession['sessionTypes'];
  sparringRounds?: number;
  roundDurationMinutes?: number;
}

interface DashboardViewProps {
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onEditSession: (session: TrainingSession) => void;
  onOpenTechniques?: () => void;
}

const DASHBOARD_STATE_KEY = 'matlog_dashboard_filters_v1';

const RANGE_OPTIONS: { id: TimeRange; label: string }[] = [
  { id: '7d', label: '7 pv' },
  { id: '30d', label: '30 pv' },
  { id: '90d', label: '90 pv' },
  { id: 'all', label: 'Kaikki' },
];

const GOAL_SESSION_PRESETS = [3, 4, 5, 6];
const GOAL_MINUTE_PRESETS = [180, 240, 300, 360];

const ACWR_STATUS_META: Record<
  AcwrStatus,
  { label: string; badgeClass: string; hint: string }
> = {
  insufficient: {
    label: 'Kerää 2 vko dataa',
    badgeClass: '',
    hint: 'Vaatii vähintään 4 treeniä 2–4 viikon ajalta.',
  },
  low: {
    label: 'Palauttava',
    badgeClass: 'badge-info',
    hint: 'Kevyt jakso (< 0.8) suhteessa 4 viikon keskiarvoon.',
  },
  optimal: {
    label: 'Optimaalinen',
    badgeClass: 'badge-success',
    hint: 'Ihanteellinen kehitysalue (0.8–1.3).',
  },
  elevated: {
    label: 'Kohonnut kuorma',
    badgeClass: 'badge-warn',
    hint: 'Kuorma nousussa (1.3–1.5) — huolehdi palautumisesta.',
  },
  high: {
    label: 'Ylikuormitusriski',
    badgeClass: 'badge-accent',
    hint: 'Terävä kuormituspiikki (> 1.5) — harkitse kevennystä.',
  },
};

function formatDurationHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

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
  const [techTab, setTechTab] = useState<'rusty' | 'unpracticed'>('rusty');
  const [showFocusPicker, setShowFocusPicker] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalModeDraft, setGoalModeDraft] = useState<WeeklyGoalMode>(preferences.weeklyGoalMode);
  const [goalValueDraft, setGoalValueDraft] = useState<string>(() =>
    String(
      preferences.weeklyGoalMode === 'sessions'
        ? preferences.weeklyGoalSessions
        : preferences.weeklyGoalMinutes
    )
  );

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
    [data.sessions, range]
  );

  const kpis = useMemo(
    () => calculateKpis(data.sessions, filteredSessions),
    [data.sessions, filteredSessions]
  );

  const previousSessions = useMemo(
    () => filterSessionsByPreviousRange(data.sessions, range),
    [data.sessions, range]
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

  const weekProgress = useMemo(() => getCurrentWeekProgress(data.sessions), [data.sessions]);
  const acwr = useMemo(() => calculateAcwr(data.sessions), [data.sessions]);

  const topicDist = useMemo(
    () => getTopicDistribution(filteredSessions, data.topics),
    [filteredSessions, data.topics]
  );

  const techStats = useMemo(
    () => getTechniqueStats(data.sessions, filteredSessions, data.techniques, data.topics),
    [data.sessions, filteredSessions, data.techniques, data.topics]
  );

  const topTechniques = useMemo(
    () =>
      [...techStats]
        .filter((t) => t.countInRange > 0)
        .sort((a, b) => b.countInRange - a.countInRange)
        .slice(0, 8),
    [techStats]
  );

  const maxTopTechCount = topTechniques[0]?.countInRange ?? 1;

  const allRustyTechniques = useMemo(
    () =>
      techStats
        .filter((t) => t.isRusty)
        .sort((a, b) => (b.daysSinceLastPracticed ?? 0) - (a.daysSinceLastPracticed ?? 0)),
    [techStats]
  );

  const rustyTechniques = useMemo(() => allRustyTechniques.slice(0, 6), [allRustyTechniques]);

  const allUnpracticedTechniques = useMemo(
    () => techStats.filter((t) => t.daysSinceLastPracticed === null),
    [techStats]
  );

  const unpracticedTechniques = useMemo(
    () => allUnpracticedTechniques.slice(0, 6),
    [allUnpracticedTechniques]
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

  const latestNextFocus = useMemo(() => {
    const sorted = [...data.sessions]
      .filter((s) => Boolean(s.nextFocus && s.nextFocus.trim().length > 0))
      .sort((a, b) =>
        b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
      );
    const hit = sorted[0];
    if (!hit || !hit.nextFocus) return null;
    return { text: hit.nextFocus, date: hit.date };
  }, [data.sessions]);

  const availableFocusCandidates = useMemo(() => {
    const pinnedSet = new Set(preferences.focusTechniqueIds);
    return data.techniques.filter((t) => !pinnedSet.has(t.id));
  }, [data.techniques, preferences.focusTechniqueIds]);

  const trendWeeks = range === 'all' ? 16 : range === '90d' ? 13 : 8;
  const weeklyTrend = useMemo(
    () => getWeeklyLoadTrend(data.sessions, trendWeeks),
    [data.sessions, trendWeeks]
  );

  const typeBreakdown = useMemo(
    () =>
      getSessionTypeBreakdown(filteredSessions).filter(
        (item) => item.type !== 'other' || item.count > 0
      ),
    [filteredSessions]
  );

  const hasAnySessions = data.sessions.length > 0;
  const hasTopicData = topicDist.some((d) =>
    topicMetric === 'minutes' ? d.minutes > 0 : d.sessionCount > 0
  );
  const useBarForTopics = topicChartMode === 'bar' || topicDist.length < 3;

  const goalTarget =
    preferences.weeklyGoalMode === 'sessions'
      ? preferences.weeklyGoalSessions
      : preferences.weeklyGoalMinutes;
  const goalCurrent =
    preferences.weeklyGoalMode === 'sessions' ? weekProgress.sessions : weekProgress.minutes;
  const rawGoalPercent = goalTarget > 0 ? Math.round((goalCurrent / goalTarget) * 100) : 0;
  const goalBarPercent = Math.min(100, rawGoalPercent);

  const acwrNeedlePercent = useMemo(() => {
    if (acwr.ratio === null) return null;
    const clamped = Math.max(0, Math.min(2.0, acwr.ratio));
    return Math.round((clamped / 2.0) * 100);
  }, [acwr.ratio]);

  const handleOpenGoalEditor = () => {
    setGoalModeDraft(preferences.weeklyGoalMode);
    setGoalValueDraft(
      String(
        preferences.weeklyGoalMode === 'sessions'
          ? preferences.weeklyGoalSessions
          : preferences.weeklyGoalMinutes
      )
    );
    setEditingGoal(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(goalValueDraft);
    const patch: Partial<UserPreferences> = {
      weeklyGoalMode: goalModeDraft,
      weeklyGoalSessions:
        goalModeDraft === 'sessions'
          ? Math.max(1, Math.min(21, Math.round(parsed) || 3))
          : preferences.weeklyGoalSessions,
      weeklyGoalMinutes:
        goalModeDraft === 'minutes'
          ? Math.max(15, Math.min(2400, Math.round(parsed) || 180))
          : preferences.weeklyGoalMinutes,
    };
    updatePreferences(patch);
    setEditingGoal(false);
    showToast('Viikkotavoite päivitetty.');
  };

  const acwrMeta = ACWR_STATUS_META[acwr.status];
  const topicMetricKey = topicMetric === 'minutes' ? 'minutes' : 'sessionCount';
  const topicMetricLabel = topicMetric === 'minutes' ? 'Aika' : 'Treenikerrat';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Treenistatistiikat</h1>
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
              <h2 style={{ margin: 0, fontSize: 18, fontFamily: 'var(--font-display)' }}>
                Tervetuloa Reflexioniin!
              </h2>
              <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: 14 }}>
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

          <div className="cards-grid-2">
            <div className="card">
              <h2 className="card-title" style={{ marginBottom: 8 }}>
                <Target size={17} color="var(--accent)" />
                Mitä näet ensimmäisen treenin jälkeen?
              </h2>
              <p className="card-subtitle" style={{ fontSize: 13, lineHeight: 1.55 }}>
                Kun kirjaat harjoituksia, tämä näkymä laskee automaattisesti viikkotavoitteen,
                akuutin/kroonisen kuormitustasapainon (ACWR), 16 viikon aktiivisuusheatmapin sekä
                lajitasapainon ja unohtumaan jääneet tekniikat.
              </p>
            </div>

            <div className="card">
              <h2 className="card-title" style={{ marginBottom: 8 }}>
                <Flame size={17} color="#f59e0b" />
                Valmiina käytettäväksi
              </h2>
              <p className="card-subtitle" style={{ fontSize: 13, lineHeight: 1.55 }}>
                Kirjastossa on valmiina <strong>{data.topics.length} aihealuetta</strong> ja{' '}
                <strong>{data.techniques.length} tekniikkaa</strong>, joita voit vapaasti muokata
                tai täydentää omalla Gameplanilla.
              </p>
            </div>
          </div>
        </>
      ) : (
        <>
          {(hasAnySessions || focusTechniques.length > 0) && (
            <section className="card focus-brief-card" aria-label="Seuraava treeni">
              <div className="card-header" style={{ marginBottom: 10 }}>
                <div>
                  <h2 className="card-title">
                    <Target size={18} color="var(--accent)" />
                    Seuraava treeni
                  </h2>
                  <p className="card-subtitle">
                    Edellisen treenin huomio ja kiinnitetyt fokustekniikat (max {MAX_FOCUS_TECHNIQUES})
                  </p>
                </div>
                <div className="inline-row">
                  {focusTechniques.length < MAX_FOCUS_TECHNIQUES && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setShowFocusPicker((v) => !v)}
                    >
                      <Plus size={14} />
                      Lisää fokus
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      const focusTopicIds = Array.from(
                        new Set(focusTechniques.map((t) => t.topicId))
                      );
                      const focusTechIds = focusTechniques.map((t) => t.id);
                      onQuickLog({
                        ...(focusTopicIds.length > 0 ? { topicIds: focusTopicIds } : {}),
                        ...(focusTechIds.length > 0 ? { techniqueIds: focusTechIds } : {}),
                      });
                    }}
                  >
                    <PlusCircle size={15} />
                    Kirjaa fokus-treeni
                  </button>
                </div>
              </div>

              {latestNextFocus && (
                <div className="focus-quote-box">
                  <span className="focus-quote-label">
                    Fokus ({parseISODate(latestNextFocus.date).toLocaleDateString('fi-FI')}):
                  </span>{' '}
                  <span>{latestNextFocus.text}</span>
                </div>
              )}

              {focusTechniques.length > 0 ? (
                <div className="pill-group" style={{ marginTop: latestNextFocus ? 10 : 0 }}>
                  {focusTechniques.map((tech) => {
                    const topic = topicMap.get(tech.topicId);
                    return (
                      <div key={tech.id} className="focus-tech-chip">
                        <span
                          className="color-dot"
                          style={{ backgroundColor: topic?.color ?? '#94a3b8' }}
                        />
                        <span>{tech.name}</span>
                        <button
                          type="button"
                          className="focus-tech-chip-remove"
                          aria-label={`Poista fokustekniikka ${tech.name}`}
                          onClick={() => toggleFocusTechnique(tech.id)}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                !latestNextFocus && (
                  <p className="card-subtitle" style={{ margin: 0 }}>
                    Kiinnitä 1–3 tekniikkaa tai kirjaa treenille &ldquo;Seuraavan treenin fokus&rdquo;,
                    niin ne nousevat tähän ennen seuraavaa harjoitusta.
                  </p>
                )
              )}

              {focusTechniques.length === 0 && rustyTechniques.length > 0 && (
                <div className="inline-row" style={{ marginTop: 10 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Ehdotus:</span>
                  {rustyTechniques.slice(0, 2).map((item) => (
                    <button
                      key={item.technique.id}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => toggleFocusTechnique(item.technique.id)}
                    >
                      <Plus size={13} />
                      Kiinnitä {item.technique.name}
                    </button>
                  ))}
                </div>
              )}

              {showFocusPicker && availableFocusCandidates.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <select
                    className="select"
                    aria-label="Valitse kiinnitettävä fokustekniikka"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        toggleFocusTechnique(e.target.value);
                        if (preferences.focusTechniqueIds.length + 1 >= MAX_FOCUS_TECHNIQUES) {
                          setShowFocusPicker(false);
                        }
                      }
                    }}
                  >
                    <option value="">Valitse tekniikka kiinnitettäväksi...</option>
                    {availableFocusCandidates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({topicMap.get(t.topicId)?.name ?? ''})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </section>
          )}

          {proficiencyNudges.length > 0 && (
            <div className="nudge-stack" style={{ marginBottom: 16 }}>
              {proficiencyNudges.map((nudge) => (
                <div key={nudge.technique.id} className="nudge-banner" role="status">
                  <div className="nudge-banner-text">
                    <ArrowUpRight size={16} color="#10b981" />
                    <span>
                      <strong>{nudge.technique.name}</strong>: {nudge.totalCount} treeniä tasolla{' '}
                      {PROFICIENCY_LABELS[nudge.currentLevel]} — nostetaanko tasolle{' '}
                      <strong>{PROFICIENCY_LABELS[nudge.suggestedLevel]}</strong>?
                    </span>
                  </div>
                  <div className="inline-row">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        updateTechnique(nudge.technique.id, { proficiency: nudge.suggestedLevel });
                        showToast(
                          `${nudge.technique.name}: ${PROFICIENCY_LABELS[nudge.suggestedLevel]}`
                        );
                      }}
                    >
                      Nosta tasolle {PROFICIENCY_LABELS[nudge.suggestedLevel]}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        dismissProficiencyNudge(nudge.technique.id, nudge.currentLevel)
                      }
                    >
                      Ohita
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Section 1: Selected Range Analysis */}
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Treenit</span>
                <Trophy size={18} color="var(--accent)" />
              </div>
              <div className="kpi-value-row">
                <div className="kpi-value">{kpis.sessionCount}</div>
                {kpiDeltas?.sessionCountPct !== null && kpiDeltas?.sessionCountPct !== undefined && (
                  <span
                    className={`kpi-delta ${
                      kpiDeltas.sessionCountPct >= 0 ? 'kpi-delta-up' : 'kpi-delta-down'
                    }`}
                  >
                    {kpiDeltas.sessionCountPct >= 0
                      ? `+${kpiDeltas.sessionCountPct} %`
                      : `${kpiDeltas.sessionCountPct} %`}
                  </span>
                )}
              </div>
              {sparringStats.totalRounds > 0 && (
                <div className="kpi-submeta tabular-nums">{sparringStats.totalRounds} sparrierää</div>
              )}
            </div>

            <div className="kpi-card">
              <div className="kpi-label">
                <span>Treeniaika</span>
                <Clock size={18} color="#38bdf8" />
              </div>
              <div className="kpi-value-row">
                <div className="kpi-value">{formatDurationHours(kpis.totalMinutes)}</div>
                {kpiDeltas?.totalMinutesPct !== null &&
                  kpiDeltas?.totalMinutesPct !== undefined && (
                    <span
                      className={`kpi-delta ${
                        kpiDeltas.totalMinutesPct >= 0 ? 'kpi-delta-up' : 'kpi-delta-down'
                      }`}
                    >
                      {kpiDeltas.totalMinutesPct >= 0
                        ? `+${kpiDeltas.totalMinutesPct} %`
                        : `${kpiDeltas.totalMinutesPct} %`}
                    </span>
                  )}
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">
                <span>Keskim. RPE</span>
                <Activity size={18} color="#10b981" />
              </div>
              <div className="kpi-value-row">
                <div className="kpi-value">{kpis.avgRpe > 0 ? kpis.avgRpe : '—'}</div>
                {kpiDeltas?.avgRpeDiff !== null && kpiDeltas?.avgRpeDiff !== undefined && (
                  <span className="kpi-delta">
                    {kpiDeltas.avgRpeDiff >= 0
                      ? `+${kpiDeltas.avgRpeDiff}`
                      : `${kpiDeltas.avgRpeDiff}`}
                  </span>
                )}
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">
                <span>Viikkoputki</span>
                <Flame size={18} color="#f59e0b" />
              </div>
              <div className="kpi-value-row">
                <div className="kpi-value">{kpis.currentWeekStreak} vko</div>
                {weekProgress.sessions === 0 && (
                  <span className="kpi-missing-pill">1 treeni puuttuu</span>
                )}
              </div>
            </div>
          </div>

          <div className="charts-grid">
            {/* Radar / Bar Chart */}
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <Target size={18} color="var(--accent)" />
                    Osa-alueet
                  </h2>
                  <p className="card-subtitle">
                    {topicMetric === 'minutes'
                      ? 'Harjoitusaika osa-alueittain (min)'
                      : 'Harjoittelukerrat osa-alueittain (kpl)'}
                  </p>
                </div>

                <div className="topic-chart-toolbar">
                  <div className="chart-toggle-group" role="group" aria-label="Mittari">
                    <button
                      type="button"
                      aria-pressed={topicMetric === 'sessions'}
                      className={`chart-toggle-btn ${topicMetric === 'sessions' ? 'active' : ''}`}
                      onClick={() => setTopicMetric('sessions')}
                    >
                      <Hash size={13} />
                      <span>Kerrat</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={topicMetric === 'minutes'}
                      className={`chart-toggle-btn ${topicMetric === 'minutes' ? 'active' : ''}`}
                      onClick={() => setTopicMetric('minutes')}
                    >
                      <Clock size={13} />
                      <span>Aika</span>
                    </button>
                  </div>

                  {topicDist.length >= 3 && (
                    <div className="chart-toggle-group" role="group" aria-label="Kaaviotyyppi">
                      <button
                        type="button"
                        aria-pressed={topicChartMode === 'radar'}
                        className={`chart-toggle-btn ${topicChartMode === 'radar' ? 'active' : ''}`}
                        onClick={() => setTopicChartMode('radar')}
                      >
                        <RadarIcon size={13} />
                        <span>Tutka</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={topicChartMode === 'bar'}
                        className={`chart-toggle-btn ${topicChartMode === 'bar' ? 'active' : ''}`}
                        onClick={() => setTopicChartMode('bar')}
                      >
                        <BarChart3 size={13} />
                        <span>Palkki</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {hasTopicData ? (
                <>
                  <div className="chart-container">
                    <ResponsiveContainer width="100%" height="100%">
                      {useBarForTopics ? (
                        <BarChart
                          data={topicDist}
                          layout="vertical"
                          margin={{ top: 4, right: 20, left: 6, bottom: 4 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="rgba(148, 163, 184, 0.12)"
                            horizontal={false}
                          />
                          <XAxis
                            type="number"
                            allowDecimals={false}
                            tick={{ fill: '#94a3b8', fontSize: 12 }}
                            tickFormatter={(v) => (topicMetric === 'minutes' ? `${v} min` : `${v}`)}
                          />
                          <YAxis
                            type="category"
                            dataKey="name"
                            width={116}
                            tick={{ fill: '#e2e8f0', fontSize: 12 }}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#1b1d22',
                              border: 'none',
                              boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
                              borderRadius: 10,
                              color: '#f8fafc',
                            }}
                            itemStyle={{ color: '#f8fafc' }}
                            labelStyle={{ color: '#d4d4d8', fontWeight: 600 }}
                            formatter={(value) => [
                              topicMetric === 'minutes' ? `${value} min` : `${value} kertaa`,
                              topicMetricLabel,
                            ]}
                          />
                          <Bar dataKey={topicMetricKey} radius={[0, 6, 6, 0]}>
                            {topicDist.map((entry) => (
                              <Cell key={entry.topicId} fill={entry.color} />
                            ))}
                          </Bar>
                        </BarChart>
                      ) : (
                        <RadarChart
                          data={topicDist}
                          outerRadius="54%"
                          margin={{ top: 8, right: 28, bottom: 8, left: 28 }}
                        >
                          <PolarGrid stroke="rgba(161, 161, 170, 0.18)" />
                          <PolarAngleAxis
                            dataKey="name"
                            tick={{ fill: '#d4d4d8', fontSize: 10.5 }}
                          />
                          <Radar
                            name={topicMetricLabel}
                            dataKey={topicMetricKey}
                            stroke="#f43f5e"
                            fill="#f43f5e"
                            fillOpacity={0.35}
                            strokeWidth={2}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#1b1d22',
                              border: 'none',
                              boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
                              borderRadius: 10,
                              color: '#f8fafc',
                            }}
                            itemStyle={{ color: '#f8fafc' }}
                            labelStyle={{ color: '#d4d4d8', fontWeight: 600 }}
                            formatter={(value) => [
                              topicMetric === 'minutes' ? `${value} min` : `${value} kertaa`,
                              topicMetricLabel,
                            ]}
                          />
                        </RadarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                  <p className="chart-caption">
                    {!useBarForTopics
                      ? topicMetric === 'minutes'
                        ? 'Säde kuvaa harjoitusaikaa minuutteina (jaettu tasan treenin aihealueiden kesken).'
                        : 'Säde kuvaa treenikertojen määrää (kpl) — paina tai osoita osa-aluetta nähdäksesi tarkan määrän.'
                      : topicMetric === 'minutes'
                        ? 'Palkin pituus kuvaa harjoitusaikaa minuutteina (jaettu tasan treenin aihealueiden kesken).'
                        : 'Palkin pituus kuvaa treenikertojen määrää (kpl) valitulla aikavälillä.'}
                  </p>
                </>
              ) : (
                <div className="empty-state">
                  <p style={{ margin: 0 }}>Ei vielä aihealuedataa valitulla aikavälillä.</p>
                </div>
              )}
            </div>

            {/* Interactive Top 8 Techniques */}
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <TrendingUp size={18} color="#38bdf8" />
                    Top tekniikat
                  </h2>
                </div>
              </div>

              {topTechniques.length > 0 ? (
                <div className="top-tech-list">
                  {topTechniques.map((item) => {
                    const widthPct = Math.max(
                      10,
                      Math.round((item.countInRange / maxTopTechCount) * 100)
                    );
                    const color = item.topic?.color ?? '#f43f5e';
                    return (
                      <button
                        key={item.technique.id}
                        type="button"
                        className="top-tech-item"
                        onClick={() =>
                          onQuickLog({
                            topicId: item.technique.topicId,
                            techniqueId: item.technique.id,
                          })
                        }
                        title={`Kirjaa treeni tekniikalle ${item.technique.name}`}
                      >
                        <span
                          className="top-tech-bar-fill"
                          style={
                            {
                              width: `${widthPct}%`,
                              '--bar-color': color,
                            } as React.CSSProperties
                          }
                          aria-hidden="true"
                        />
                        <div className="top-tech-header">
                          <span className="top-tech-name">{item.technique.name}</span>
                          <div className="top-tech-meta">
                            <span
                              className={`badge top-tech-proficiency proficiency-${item.technique.proficiency}`}
                            >
                              {PROFICIENCY_LABELS[item.technique.proficiency]}
                            </span>
                            <span className="top-tech-count tabular-nums">
                              {item.countInRange} krt
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state">Merkitse tekniikoita treeneihin nähdäksesi jakauman.</div>
              )}
            </div>

            {/* Weekly Load Area Chart */}
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <Activity size={18} color="#10b981" />
                    Kuormitustrendi
                  </h2>
                  <p className="card-subtitle">
                    {trendWeeks} vko
                    {acwr.chronicWeeklyLoad > 0 &&
                      ` • ka ${acwr.chronicWeeklyLoad.toLocaleString('fi-FI')}`}
                  </p>
                </div>
              </div>

              <div className="chart-container">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="loadGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(161, 161, 170, 0.1)" />
                    <XAxis
                      dataKey="weekLabel"
                      minTickGap={26}
                      tick={{ fill: '#a1a1aa', fontSize: 12 }}
                    />
                    <YAxis width={42} tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                    {acwr.chronicWeeklyLoad > 0 && (
                      <ReferenceLine
                        y={acwr.chronicWeeklyLoad}
                        stroke="#38bdf8"
                        strokeDasharray="4 4"
                        strokeWidth={1.5}
                      />
                    )}
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1b1d22',
                        border: 'none',
                        boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
                        borderRadius: 10,
                        color: '#f8fafc',
                      }}
                      itemStyle={{ color: '#f8fafc' }}
                      labelStyle={{ color: '#d4d4d8', fontWeight: 600 }}
                      formatter={(value, _name, item) => {
                        const p = item?.payload as
                          | { minutes?: number; sessions?: number }
                          | undefined;
                        const detail =
                          p && typeof p.sessions === 'number'
                            ? ` (${p.sessions} treeniä, ${p.minutes ?? 0} min)`
                            : '';
                        return [`${Number(value).toLocaleString('fi-FI')}${detail}`, 'Kuorma'];
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="load"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fill="url(#loadGradient)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Session Type Breakdown */}
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Treenityypit</h2>
                </div>
              </div>

              <div className="breakdown-list">
                {typeBreakdown.map((item) => (
                  <div key={item.type} className="breakdown-row">
                    <div className="breakdown-header">
                      <span>{SESSION_TYPE_LABELS[item.type]}</span>
                      <span style={{ color: 'var(--text-secondary)' }} className="tabular-nums">
                        {item.count} kpl ({item.percentage} %)
                      </span>
                    </div>
                    <div className="breakdown-track">
                      <div
                        className="breakdown-fill"
                        style={{
                          width: `${item.percentage}%`,
                          backgroundColor: SESSION_TYPE_COLORS[item.type],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Section 2: Current Status (Fixed Time Windows) */}
          <div className="section-kicker">
            <span>Nyt</span>
          </div>

          {/* Activity Heatmap + Weekly Goal & ACWR */}
          <div className="dashboard-now-grid">
            <ActivityHeatmap
              sessions={data.sessions}
              onSelectDayLog={(date) => onQuickLog({ date })}
              onEditSession={onEditSession}
            />

            <div className="dashboard-now-stack">
              <div className="card">
                <div className="card-header" style={{ marginBottom: 10 }}>
                  <div>
                    <h2 className="card-title">
                      <Target size={17} color="var(--accent)" />
                      Viikkotavoite
                    </h2>
                    <p className="card-subtitle tabular-nums">
                      {weekProgress.sessions} krt &bull; {formatDurationHours(weekProgress.minutes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => (editingGoal ? setEditingGoal(false) : handleOpenGoalEditor())}
                    aria-label={editingGoal ? 'Peruuta viikkotavoitteen muokkaus' : 'Muokkaa viikkotavoitetta'}
                  >
                    {editingGoal ? (
                      <>
                        <X size={14} />
                        Peruuta
                      </>
                    ) : (
                      <>
                        <SlidersHorizontal size={14} />
                        Muokkaa
                      </>
                    )}
                  </button>
                </div>

                {!editingGoal ? (
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 13,
                        marginBottom: 8,
                      }}
                    >
                      <span style={{ fontWeight: 600 }} className="tabular-nums">
                        {preferences.weeklyGoalMode === 'sessions'
                          ? `${goalCurrent} / ${goalTarget} treeniä`
                          : `${goalCurrent} / ${goalTarget} min`}
                      </span>
                      <span
                        className={`badge tabular-nums ${rawGoalPercent >= 100 ? 'badge-success' : ''}`}
                      >
                        {rawGoalPercent >= 100
                          ? `Tavoite täynnä (${rawGoalPercent} %)`
                          : `${rawGoalPercent} %`}
                      </span>
                    </div>
                    <div className="breakdown-track" style={{ height: 10 }}>
                      <div
                        className="breakdown-fill"
                        style={{
                          width: `${goalBarPercent}%`,
                          backgroundColor: rawGoalPercent >= 100 ? '#10b981' : 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSaveGoal}
                    style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                  >
                    <div className="pill-group">
                      {(goalModeDraft === 'sessions'
                        ? GOAL_SESSION_PRESETS
                        : GOAL_MINUTE_PRESETS
                      ).map((val) => (
                        <button
                          key={val}
                          type="button"
                          className={`pill-btn ${goalValueDraft === String(val) ? 'active' : ''}`}
                          onClick={() => setGoalValueDraft(String(val))}
                        >
                          {goalModeDraft === 'sessions' ? `${val} krt` : `${val} min`}
                        </button>
                      ))}
                    </div>
                    <div className="inline-row">
                      <select
                        className="select"
                        aria-label="Tavoitteen yksikkö"
                        style={{ width: 140 }}
                        value={goalModeDraft}
                        onChange={(e) => {
                          const nextMode = e.target.value as WeeklyGoalMode;
                          setGoalModeDraft(nextMode);
                          setGoalValueDraft(
                            String(
                              nextMode === 'sessions'
                                ? preferences.weeklyGoalSessions
                                : preferences.weeklyGoalMinutes
                            )
                          );
                        }}
                      >
                        <option value="sessions">Treenikerrat</option>
                        <option value="minutes">Minuutit</option>
                      </select>
                      <input
                        type="number"
                        inputMode="numeric"
                        className="input tabular-nums"
                        aria-label="Tavoitemäärä"
                        style={{ width: 96 }}
                        min={goalModeDraft === 'sessions' ? 1 : 15}
                        max={goalModeDraft === 'sessions' ? 21 : 2400}
                        value={goalValueDraft}
                        onChange={(e) => setGoalValueDraft(e.target.value)}
                      />
                      <button type="submit" className="btn btn-primary btn-sm">
                        <Check size={14} />
                        Tallenna
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="card">
                <div className="card-header" style={{ marginBottom: 10 }}>
                  <div>
                    <h2 className="card-title">
                      <Gauge size={17} color="#38bdf8" />
                      Kuormitustasapaino
                    </h2>
                    <p className="card-subtitle">7 pv / 28 pv</p>
                  </div>
                  <span className={`badge ${acwrMeta.badgeClass}`}>{acwrMeta.label}</span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700 }}
                    className="tabular-nums"
                  >
                    {acwr.ratio !== null ? acwr.ratio.toFixed(2) : '—'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }} className="tabular-nums">
                    7 pv: <strong>{acwr.acuteLoad.toLocaleString('fi-FI')}</strong> &bull; 28 pv ka:{' '}
                    <strong>{acwr.chronicWeeklyLoad.toLocaleString('fi-FI')}</strong> / vko
                  </div>
                </div>

                <div className="acwr-gauge" aria-hidden="true">
                  <div className="acwr-gauge-track">
                    <div className="acwr-zone-low" title="< 0.8 Palauttava" />
                    <div className="acwr-zone-optimal" title="0.8–1.3 Optimaalinen" />
                    <div className="acwr-zone-elevated" title="1.3–1.5 Kohonnut" />
                    <div className="acwr-zone-high" title="> 1.5 Ylikuormitusriski" />
                  </div>
                  {acwrNeedlePercent !== null && (
                    <div className="acwr-needle" style={{ left: `${acwrNeedlePercent}%` }} />
                  )}
                  <div className="acwr-gauge-labels">
                    <span>0.0</span>
                    <span>0.8</span>
                    <span>1.3</span>
                    <span>1.5</span>
                    <span>2.0+</span>
                  </div>
                </div>

                <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                  {acwrMeta.hint}
                </p>
              </div>
            </div>
          </div>

          {/* Dedicated Technique Highlights Card */}
          <div className="card" style={{ marginTop: 16 }}>
            <div className="card-header" style={{ marginBottom: 12 }}>
              <div>
                <h2 className="card-title">
                  <AlertTriangle size={17} color="#f59e0b" />
                  Tekniikkanostot
                </h2>
              </div>

              <div className="inline-row">
                <div className="segmented-control" role="group" aria-label="Tekniikkanostot">
                  <button
                    type="button"
                    aria-pressed={techTab === 'rusty'}
                    className={`segmented-btn ${techTab === 'rusty' ? 'active' : ''}`}
                    onClick={() => setTechTab('rusty')}
                  >
                    Ruostumassa ({allRustyTechniques.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={techTab === 'unpracticed'}
                    className={`segmented-btn ${techTab === 'unpracticed' ? 'active' : ''}`}
                    onClick={() => setTechTab('unpracticed')}
                  >
                    Kokeilematta ({allUnpracticedTechniques.length})
                  </button>
                </div>

                {onOpenTechniques && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={onOpenTechniques}
                  >
                    Kaikki tekniikat
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>

            {techTab === 'rusty' ? (
              rustyTechniques.length > 0 ? (
                <div className="cards-grid-2">
                  {rustyTechniques.map((item) => (
                    <div key={item.technique.id} className="tech-callout-row">
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <span
                          className="color-dot"
                          style={{ backgroundColor: item.topic?.color ?? '#94a3b8' }}
                        />
                        <span style={{ fontWeight: 600, fontSize: 13 }}>{item.technique.name}</span>
                        {item.topic && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {item.topic.name}
                          </span>
                        )}
                        <span className="badge badge-warn">
                          {item.daysSinceLastPracticed} pv sitten
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          onQuickLog({
                            topicId: item.technique.topicId,
                            techniqueId: item.technique.id,
                          })
                        }
                      >
                        Kirjaa
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                  Ei yli 21 päivää tauolla olleita tekniikoita.
                </p>
              )
            ) : unpracticedTechniques.length > 0 ? (
              <div className="cards-grid-2">
                {unpracticedTechniques.map((item) => (
                  <div key={item.technique.id} className="tech-callout-row">
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <span
                        className="color-dot"
                        style={{ backgroundColor: item.topic?.color ?? '#94a3b8' }}
                      />
                      <span style={{ fontWeight: 600, fontSize: 13 }}>{item.technique.name}</span>
                      {item.topic && (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {item.topic.name}
                        </span>
                      )}
                      <span className={`badge proficiency-${item.technique.proficiency}`}>
                        {PROFICIENCY_LABELS[item.technique.proficiency]}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        onQuickLog({
                          topicId: item.technique.topicId,
                          techniqueId: item.technique.id,
                        })
                      }
                    >
                      Kirjaa
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                Kaikkia tekniikoita on jo harjoiteltu vähintään kerran!
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
};
export default DashboardView;
