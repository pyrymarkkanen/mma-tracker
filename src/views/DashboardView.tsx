import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Flame,
  PlusCircle,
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
} from '../types/training';
import {
  calculateKpis,
  filterSessionsByRange,
  getSessionTypeBreakdown,
  getTechniqueStats,
  getTopicDistribution,
  getWeeklyLoadTrend,
} from '../utils/analytics';

interface DashboardViewProps {
  onQuickLog: (preselect?: { topicId?: string; techniqueId?: string }) => void;
}

const RANGE_OPTIONS: { id: TimeRange; label: string }[] = [
  { id: '7d', label: '7 pv' },
  { id: '30d', label: '30 pv' },
  { id: '90d', label: '90 pv' },
  { id: 'all', label: 'Kaikki' },
];

function formatDurationHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onQuickLog }) => {
  const { data, loadDemoData } = useTraining();
  const [range, setRange] = useState<TimeRange>('30d');

  const filteredSessions = useMemo(
    () => filterSessionsByRange(data.sessions, range),
    [data.sessions, range]
  );

  const kpis = useMemo(
    () => calculateKpis(data.sessions, filteredSessions),
    [data.sessions, filteredSessions]
  );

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

  const weeklyTrend = useMemo(() => getWeeklyLoadTrend(data.sessions, 8), [data.sessions]);
  const typeBreakdown = useMemo(
    () => getSessionTypeBreakdown(filteredSessions),
    [filteredSessions]
  );

  const hasAnySessions = data.sessions.length > 0;
  const hasTopicData = topicDist.some((d) => d.sessionCount > 0);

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
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onQuickLog()}>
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
          <div className="kpi-meta">Valitulla aikavälillä</div>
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
          <div className="kpi-value">
            {kpis.currentWeekStreak} {kpis.currentWeekStreak === 1 ? 'vko' : 'vko'}
          </div>
          <div className="kpi-meta">Peräkkäisiä aktiivisia viikkoja</div>
        </div>
      </div>

      <ActivityHeatmap sessions={data.sessions} />

      <div className="charts-grid">
        {/* Radar Chart */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Target size={18} color="var(--accent)" />
                Osa-alueiden tasapaino
              </h2>
              <p className="card-subtitle">Treenikerrat aihealueittain</p>
            </div>
          </div>

          {hasTopicData ? (
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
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
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={120}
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
              <p className="card-subtitle">Kesto (min) &times; RPE viimeiseltä 8 viikolta</p>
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

        {/* Session Types & Rustiness */}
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
                  Ruostumassa (&ge; 21 pv tauolla)
                </h2>
              </div>
            </div>

            {rustyTechniques.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {rustyTechniques.map((item) => (
                  <div
                    key={item.technique.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
