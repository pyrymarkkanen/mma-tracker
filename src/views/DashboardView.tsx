import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Clock,
  Flame,
  Gauge,
  PlusCircle,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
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
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ActivityHeatmap } from '../components/ActivityHeatmap';
import { useTraining } from '../context/TrainingContext';
import {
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
  calculateKpis,
  filterSessionsByRange,
  getCurrentWeekProgress,
  getSessionTypeBreakdown,
  getSparringStats,
  getTechniqueStats,
  getTopicDistribution,
  getWeeklyLoadTrend,
} from '../utils/analytics';
import { loadPreferences, savePreferences } from '../utils/preferences';

export interface QuickLogPreselect {
  topicId?: string;
  techniqueId?: string;
  date?: string;
  durationMinutes?: number;
  sessionTypes?: TrainingSession['sessionTypes'];
  sparringRounds?: number;
  roundDurationMinutes?: number;
}

interface DashboardViewProps {
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onEditSession: (session: TrainingSession) => void;
}

const RANGE_OPTIONS: { id: TimeRange; label: string }[] = [
  { id: '7d', label: '7 pv' },
  { id: '30d', label: '30 pv' },
  { id: '90d', label: '90 pv' },
  { id: 'all', label: 'Kaikki' },
];

const ACWR_STATUS_META: Record<
  AcwrStatus,
  { label: string; badgeClass: string; hint: string }
> = {
  insufficient: {
    label: 'Kerää 2 vko dataa',
    badgeClass: '',
    hint: 'Suositus: kirjaa treenejä vähintään 2 viikon ajalta kuormitustasapainon laskentaan.',
  },
  low: {
    label: 'Palauttava',
    badgeClass: '',
    hint: 'Viimeisen 7 pv kuorma on kevyempi kuin 4 viikon keskiarvo (< 0.8). Hyvä kevennysjakso.',
  },
  optimal: {
    label: 'Optimaalinen',
    badgeClass: 'badge-success',
    hint: 'Kuorma on ihanteellisella kehitysalueella (0.8–1.3) suhteessa viimeisen 4 viikon pohjaan.',
  },
  elevated: {
    label: 'Kohonnut kuorma',
    badgeClass: 'badge-warn',
    hint: 'Kuorma on selvästi noussut (1.3–1.5). Huolehdi unesta ja palautumisesta.',
  },
  high: {
    label: 'Ylikuormitusriski',
    badgeClass: 'badge-accent',
    hint: 'Terävä kuormituspiikki (> 1.5). Harkitse kevyempää tekniikka- tai palautuspäivää.',
  },
};

function formatDurationHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onQuickLog, onEditSession }) => {
  const { data, loadDemoData, showToast } = useTraining();
  const [range, setRange] = useState<TimeRange>('30d');
  const [topicFilterMode, setTopicFilterMode] = useState<'all' | 'mma'>('all');
  const [techTab, setTechTab] = useState<'rusty' | 'unpracticed'>('rusty');
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalModeDraft, setGoalModeDraft] = useState<WeeklyGoalMode>(prefs.weeklyGoalMode);
  const [goalValueDraft, setGoalValueDraft] = useState<string>(() =>
    String(
      prefs.weeklyGoalMode === 'sessions' ? prefs.weeklyGoalSessions : prefs.weeklyGoalMinutes
    )
  );

  const filteredSessions = useMemo(
    () => filterSessionsByRange(data.sessions, range),
    [data.sessions, range]
  );

  const kpis = useMemo(
    () => calculateKpis(data.sessions, filteredSessions),
    [data.sessions, filteredSessions]
  );

  const sparringStats = useMemo(() => getSparringStats(filteredSessions), [filteredSessions]);
  const weekProgress = useMemo(() => getCurrentWeekProgress(data.sessions), [data.sessions]);
  const acwr = useMemo(() => calculateAcwr(data.sessions), [data.sessions]);

  const visibleTopics = useMemo(
    () =>
      topicFilterMode === 'mma'
        ? data.topics.filter((t) => t.category === 'mma')
        : data.topics,
    [data.topics, topicFilterMode]
  );

  const topicDist = useMemo(
    () => getTopicDistribution(filteredSessions, visibleTopics),
    [filteredSessions, visibleTopics]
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
        .slice(0, 8)
        .map((t) => ({
          name: t.technique.name,
          count: t.countInRange,
          color: t.topic?.color ?? '#f43f5e',
        })),
    [techStats]
  );

  const rustyTechniques = useMemo(
    () =>
      techStats
        .filter((t) => t.isRusty)
        .sort((a, b) => (b.daysSinceLastPracticed ?? 0) - (a.daysSinceLastPracticed ?? 0))
        .slice(0, 6),
    [techStats]
  );

  const unpracticedTechniques = useMemo(
    () => techStats.filter((t) => t.daysSinceLastPracticed === null).slice(0, 6),
    [techStats]
  );

  const trendWeeks = range === 'all' ? 16 : range === '90d' ? 13 : 8;
  const weeklyTrend = useMemo(
    () => getWeeklyLoadTrend(data.sessions, trendWeeks),
    [data.sessions, trendWeeks]
  );

  const typeBreakdown = useMemo(
    () => getSessionTypeBreakdown(filteredSessions),
    [filteredSessions]
  );

  const hasAnySessions = data.sessions.length > 0;
  const hasTopicData = topicDist.some((d) => d.sessionCount > 0);
  const useBarForTopics = topicDist.length < 3;

  const goalTarget =
    prefs.weeklyGoalMode === 'sessions' ? prefs.weeklyGoalSessions : prefs.weeklyGoalMinutes;
  const goalCurrent =
    prefs.weeklyGoalMode === 'sessions' ? weekProgress.sessions : weekProgress.minutes;
  const goalPercent = goalTarget > 0 ? Math.min(100, Math.round((goalCurrent / goalTarget) * 100)) : 0;

  const handleOpenGoalEditor = () => {
    setGoalModeDraft(prefs.weeklyGoalMode);
    setGoalValueDraft(
      String(
        prefs.weeklyGoalMode === 'sessions' ? prefs.weeklyGoalSessions : prefs.weeklyGoalMinutes
      )
    );
    setEditingGoal(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(goalValueDraft);
    const nextPrefs: UserPreferences = {
      ...prefs,
      weeklyGoalMode: goalModeDraft,
      weeklyGoalSessions:
        goalModeDraft === 'sessions'
          ? Math.max(1, Math.min(21, Math.round(parsed) || 3))
          : prefs.weeklyGoalSessions,
      weeklyGoalMinutes:
        goalModeDraft === 'minutes'
          ? Math.max(15, Math.min(2400, Math.round(parsed) || 180))
          : prefs.weeklyGoalMinutes,
    };
    savePreferences(nextPrefs);
    setPrefs(nextPrefs);
    setEditingGoal(false);
    showToast('Viikkotavoite päivitetty.');
  };

  const acwrMeta = ACWR_STATUS_META[acwr.status];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Treenistatistiikat</h1>
          <p className="page-subtitle">
            Osa-alueiden tasapaino, tekniikkamäärät ja kuormituksen kehitys
          </p>
        </div>

        <div className="inline-row">
          <div className="segmented-control" role="tablist" aria-label="Aikaväli">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={range === opt.id}
                className={`segmented-btn ${range === opt.id ? 'active' : ''}`}
                onClick={() => setRange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm desktop-only"
            onClick={() => onQuickLog()}
          >
            <PlusCircle size={16} />
            Kirjaa treeni
          </button>
        </div>
      </div>

      {!hasAnySessions && (
        <div className="onboarding-banner">
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontFamily: 'var(--font-display)' }}>
              Tervetuloa MatLogiin!
            </h2>
            <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: 14 }}>
              Aloita kirjaamalla ensimmäinen treenisi tai lataa esimerkkidata nähdäksesi kaikki
              kaaviot toiminnassa.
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
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Treenit</span>
            <Trophy size={16} color="var(--accent)" />
          </div>
          <div className="kpi-value">{kpis.sessionCount}</div>
          <div className="kpi-meta">
            Valitulla aikavälillä
            {sparringStats.totalRounds > 0 && ` • ${sparringStats.totalRounds} sparrierää`}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Treeniaika</span>
            <Clock size={16} color="#38bdf8" />
          </div>
          <div className="kpi-value">{formatDurationHours(kpis.totalMinutes)}</div>
          <div className="kpi-meta">Kuormitus yhteensä: {kpis.totalLoad}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Keskim. RPE</span>
            <Activity size={16} color="#10b981" />
          </div>
          <div className="kpi-value">{kpis.avgRpe > 0 ? kpis.avgRpe : '—'}</div>
          <div className="kpi-meta">Asteikolla 1–10</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Viikkoputki</span>
            <Flame size={16} color="#f59e0b" />
          </div>
          <div className="kpi-value">{kpis.currentWeekStreak} vko</div>
          <div className="kpi-meta">Peräkkäisiä aktiivisia viikkoja</div>
        </div>
      </div>

      {/* Weekly Goal & ACWR */}
      <div className="cards-grid-2" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-header" style={{ marginBottom: 10 }}>
            <div>
              <h2 className="card-title">
                <Target size={17} color="var(--accent)" />
                Kuluvan viikon tavoite
              </h2>
              <p className="card-subtitle">
                Ma–su: {weekProgress.sessions} treeniä &bull;{' '}
                {formatDurationHours(weekProgress.minutes)}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => (editingGoal ? setEditingGoal(false) : handleOpenGoalEditor())}
              aria-label="Muokkaa viikkotavoitetta"
            >
              <SlidersHorizontal size={14} />
              Muokkaa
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
                <span style={{ fontWeight: 600 }}>
                  {prefs.weeklyGoalMode === 'sessions'
                    ? `${goalCurrent} / ${goalTarget} treeniä`
                    : `${goalCurrent} / ${goalTarget} min`}
                </span>
                <span
                  className={`badge ${goalPercent >= 100 ? 'badge-success' : ''}`}
                >
                  {goalPercent >= 100 ? 'Tavoite täynnä!' : `${goalPercent} %`}
                </span>
              </div>
              <div className="breakdown-track" style={{ height: 10 }}>
                <div
                  className="breakdown-fill"
                  style={{
                    width: `${goalPercent}%`,
                    backgroundColor: goalPercent >= 100 ? '#10b981' : 'var(--accent)',
                  }}
                />
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveGoal} className="inline-row">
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
                        ? prefs.weeklyGoalSessions
                        : prefs.weeklyGoalMinutes
                    )
                  );
                }}
              >
                <option value="sessions">Treenikerrat</option>
                <option value="minutes">Minuutit</option>
              </select>
              <input
                type="number"
                className="input"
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
            </form>
          )}
        </div>

        <div className="card">
          <div className="card-header" style={{ marginBottom: 10 }}>
            <div>
              <h2 className="card-title">
                <Gauge size={17} color="#38bdf8" />
                Kuormitustasapaino (ACWR)
              </h2>
              <p className="card-subtitle">Viimeiset 7 pv vs. 4 viikon viikkokeskiarvo</p>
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
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700 }}>
              {acwr.ratio !== null ? acwr.ratio.toFixed(2) : '—'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              7 pv: <strong>{acwr.acuteLoad}</strong> &bull; 28 pv ka:{' '}
              <strong>{acwr.chronicWeeklyLoad}</strong> / vko
            </div>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
            {acwrMeta.hint}
          </p>
        </div>
      </div>

      <ActivityHeatmap
        sessions={data.sessions}
        onSelectDayLog={(date) => onQuickLog({ date })}
        onEditSession={onEditSession}
      />

      <div className="charts-grid">
        {/* Radar / Bar Chart */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Target size={18} color="var(--accent)" />
                Osa-alueiden tasapaino
              </h2>
              <p className="card-subtitle">Treenikerrat aihealueittain</p>
            </div>

            <div className="segmented-control" role="tablist" aria-label="Aihealueiden suodatus">
              <button
                type="button"
                role="tab"
                aria-selected={topicFilterMode === 'all'}
                className={`segmented-btn ${topicFilterMode === 'all' ? 'active' : ''}`}
                onClick={() => setTopicFilterMode('all')}
              >
                Kaikki
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={topicFilterMode === 'mma'}
                className={`segmented-btn ${topicFilterMode === 'mma' ? 'active' : ''}`}
                onClick={() => setTopicFilterMode('mma')}
              >
                Kamppailu
              </button>
            </div>
          </div>

          {hasTopicData ? (
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                {useBarForTopics ? (
                  <BarChart
                    data={topicDist}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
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
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={104}
                      tick={{ fill: '#e2e8f0', fontSize: 12 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111622',
                        borderColor: 'rgba(148,163,184,0.25)',
                        borderRadius: 10,
                        color: '#f8fafc',
                      }}
                      formatter={(value) => [`${value} kertaa`, 'Treenikerrat']}
                    />
                    <Bar dataKey="sessionCount" radius={[0, 6, 6, 0]}>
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
                    <PolarGrid stroke="rgba(148, 163, 184, 0.2)" />
                    <PolarAngleAxis
                      dataKey="name"
                      tick={{ fill: '#cbd5e1', fontSize: 10.5 }}
                    />
                    <Radar
                      name="Treenikerrat"
                      dataKey="sessionCount"
                      stroke="#f43f5e"
                      fill="#f43f5e"
                      fillOpacity={0.35}
                      strokeWidth={2}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111622',
                        borderColor: 'rgba(148,163,184,0.25)',
                        borderRadius: 10,
                        color: '#f8fafc',
                      }}
                      itemStyle={{ color: '#f8fafc' }}
                      labelStyle={{ color: '#cbd5e1', fontWeight: 600 }}
                    />
                  </RadarChart>
                )}
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="empty-state">Ei vielä aihealuedataa valitulla aikavälillä.</div>
          )}
        </div>

        {/* Top Techniques Bar Chart */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <TrendingUp size={18} color="#38bdf8" />
                Eniten treenatut tekniikat
              </h2>
              <p className="card-subtitle">Top 8 tekniikkaa valitulla aikavälillä</p>
            </div>
          </div>

          {topTechniques.length > 0 ? (
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topTechniques}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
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
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={104}
                    tick={{ fill: '#e2e8f0', fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#111622',
                      borderColor: 'rgba(148,163,184,0.25)',
                      borderRadius: 10,
                      color: '#f8fafc',
                    }}
                    itemStyle={{ color: '#f8fafc' }}
                    labelStyle={{ color: '#cbd5e1', fontWeight: 600 }}
                    formatter={(value) => [`${value} kertaa`, 'Harjoiteltu']}
                  />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                    {topTechniques.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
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
                Viikoittainen kuormitus
              </h2>
              <p className="card-subtitle">Kesto (min) &times; RPE viimeiseltä {trendWeeks} viikolta</p>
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
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" />
                <XAxis dataKey="weekLabel" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111622',
                    borderColor: 'rgba(148,163,184,0.25)',
                    borderRadius: 10,
                    color: '#f8fafc',
                  }}
                  itemStyle={{ color: '#f8fafc' }}
                  labelStyle={{ color: '#cbd5e1', fontWeight: 600 }}
                  formatter={(value) => [`${value}`, 'Kuormitus']}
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

        {/* Session Types & Rustiness / Unpracticed */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div>
            <div className="card-header">
              <div>
                <h2 className="card-title">Treenityyppien jakauma</h2>
                <p className="card-subtitle">Tekniikka, drilli, sparri ja fysiikka</p>
              </div>
            </div>

            <div className="breakdown-list">
              {typeBreakdown.map((item) => (
                <div key={item.type} className="breakdown-row">
                  <div className="breakdown-header">
                    <span>{SESSION_TYPE_LABELS[item.type]}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>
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

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 16 }}>
            <div className="card-header" style={{ marginBottom: 10 }}>
              <div>
                <h2 className="card-title">
                  <AlertTriangle size={17} color="#f59e0b" />
                  Tekniikkanostot
                </h2>
              </div>

              <div className="segmented-control" role="tablist" aria-label="Tekniikkanostot">
                <button
                  type="button"
                  role="tab"
                  aria-selected={techTab === 'rusty'}
                  className={`segmented-btn ${techTab === 'rusty' ? 'active' : ''}`}
                  onClick={() => setTechTab('rusty')}
                >
                  Ruostumassa ({rustyTechniques.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={techTab === 'unpracticed'}
                  className={`segmented-btn ${techTab === 'unpracticed' ? 'active' : ''}`}
                  onClick={() => setTechTab('unpracticed')}
                >
                  Kokeilematta ({unpracticedTechniques.length})
                </button>
              </div>
            </div>

            {techTab === 'rusty' ? (
              rustyTechniques.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {rustyTechniques.map((item) => (
                    <div key={item.technique.id} className="tech-callout-row">
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <span
                          className="color-dot"
                          style={{ backgroundColor: item.topic?.color ?? '#94a3b8' }}
                        />
                        <span style={{ fontWeight: 600, fontSize: 13 }}>{item.technique.name}</span>
                        <span className="badge badge-warn">
                          {item.daysSinceLastPracticed} pv sitten
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {unpracticedTechniques.map((item) => (
                  <div key={item.technique.id} className="tech-callout-row">
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <span
                        className="color-dot"
                        style={{ backgroundColor: item.topic?.color ?? '#94a3b8' }}
                      />
                      <span style={{ fontWeight: 600, fontSize: 13 }}>{item.technique.name}</span>
                      <span className="badge">Ei vielä kirjattu</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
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
        </div>
      </div>
    </div>
  );
};
export default DashboardView;
