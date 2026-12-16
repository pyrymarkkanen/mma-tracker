import React, { useMemo, useState } from 'react';
import { Award, Check, ChevronRight, Dumbbell, SlidersHorizontal, Star, X } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTraining } from '../../context/TrainingContext';
import { getAllGymExercises } from '../../data/gymExercises';
import {
  EQUIPMENT_LABELS,
  MUSCLE_GROUP_LABELS,
  TimeRange,
  TrainingSession,
} from '../../types/training';
import {
  filterSessionsByPreviousRange,
  filterSessionsByRange,
  formatDecimalFi,
} from '../../utils/analytics';
import { CHART_AXIS_TICK, CHART_COLORS } from '../../utils/chartTheme';
import {
  calculateWorkoutVolume,
  countCompletedSets,
  getExerciseHistory,
  getExerciseRecords,
  getPinnedOrTopGymExercises,
  getWeeklyGymVolumeTrend,
  isGymSession,
  MAX_PINNED_GYM_EXERCISES,
} from '../../utils/gymAnalytics';
import { Modal } from '../Modal';

interface StrengthTrendsSectionProps {
  sessions: TrainingSession[];
  range: TimeRange;
  todayKey: string;
  onOpenExerciseDetail: (exerciseId: string) => void;
}

const RANGE_COMPARE_TEXT: Record<TimeRange, string> = {
  '7d': 'edelliseen 7 pv jaksoon',
  '30d': 'edelliseen 30 pv jaksoon',
  '90d': 'edelliseen 90 pv jaksoon',
  all: 'edelliseen jaksoon',
};

function summarizeGymSessions(list: TrainingSession[]) {
  let totalVolumeKg = 0;
  let totalSets = 0;
  let rpeSum = 0;
  for (const s of list) {
    rpeSum += s.rpe;
    if (s.gymWorkout) {
      totalVolumeKg += calculateWorkoutVolume(s.gymWorkout);
      totalSets += countCompletedSets(s.gymWorkout);
    }
  }
  return {
    sessions: list.length,
    totalVolumeKg,
    totalSets,
    avgRpe: list.length > 0 ? rpeSum / list.length : null,
  };
}

function getAvgRpeLabel(avgRpe: number): string {
  if (avgRpe <= 0) return 'Ei arvioita';
  if (avgRpe < 4.5) return 'Kevyt';
  if (avgRpe < 6.5) return 'Kohtalainen';
  if (avgRpe < 8.0) return 'Reipas';
  if (avgRpe < 9.0) return 'Kova';
  return 'Maksimaalinen';
}

const StrengthDeltaBadge: React.FC<{
  value: number | null | undefined;
  suffix: string;
  compareLabel: string;
  neutralTone?: boolean;
}> = ({ value, suffix, compareLabel, neutralTone = false }) => {
  if (value === null || value === undefined) return null;

  const formatted =
    suffix === '' ? formatDecimalFi(Math.abs(value), 1) : String(Math.abs(value));
  const arrow = value > 0 ? '↗ ' : value < 0 ? '↘ ' : '';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  const signedText = `${sign}${formatted}${suffix}`;
  const toneClass =
    neutralTone || value === 0
      ? 'telemetry-delta-neutral'
      : value > 0
        ? 'telemetry-delta-up'
        : 'telemetry-delta-down';

  return (
    <span
      className={`telemetry-delta tabular-nums ${toneClass}`}
      title={`Muutos verrattuna ${compareLabel}`}
      aria-label={`Muutos ${signedText} verrattuna ${compareLabel}`}
    >
      {arrow}
      {signedText}
    </span>
  );
};

export const StrengthTrendsSection: React.FC<StrengthTrendsSectionProps> = ({
  sessions,
  range,
  todayKey,
  onOpenExerciseDetail,
}) => {
  const { preferences, togglePinnedGymExercise } = useTraining();
  const [pinPickerOpen, setPinPickerOpen] = useState(false);

  const allExercises = useMemo(
    () => getAllGymExercises(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const gymSessions = useMemo(
    () => sessions.filter(isGymSession),
    [sessions]
  );

  const filteredGymSessions = useMemo(
    () => filterSessionsByRange(gymSessions, range),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gymSessions, range, todayKey]
  );

  const previousGymSessions = useMemo(
    () => filterSessionsByPreviousRange(gymSessions, range),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gymSessions, range, todayKey]
  );

  const summary = useMemo(
    () => summarizeGymSessions(filteredGymSessions),
    [filteredGymSessions]
  );

  const previousSummary = useMemo(
    () => (previousGymSessions ? summarizeGymSessions(previousGymSessions) : null),
    [previousGymSessions]
  );

  const deltas = useMemo(() => {
    if (!previousSummary || previousSummary.sessions === 0) return null;
    const sessionsPct = Math.round(
      ((summary.sessions - previousSummary.sessions) / previousSummary.sessions) * 100
    );
    const setsPct =
      previousSummary.totalSets > 0
        ? Math.round(((summary.totalSets - previousSummary.totalSets) / previousSummary.totalSets) * 100)
        : null;
    const volumePct =
      previousSummary.totalVolumeKg > 0
        ? Math.round(
            ((summary.totalVolumeKg - previousSummary.totalVolumeKg) /
              previousSummary.totalVolumeKg) *
              100
          )
        : null;
    const avgRpeDiff =
      summary.avgRpe !== null &&
      previousSummary.avgRpe !== null &&
      summary.avgRpe > 0 &&
      previousSummary.avgRpe > 0
        ? Math.round((summary.avgRpe - previousSummary.avgRpe) * 10) / 10
        : null;

    return { sessionsPct, setsPct, volumePct, avgRpeDiff };
  }, [summary, previousSummary]);

  const compareLabel = RANGE_COMPARE_TEXT[range];
  const avgSets = summary.sessions > 0 ? Math.round(summary.totalSets / summary.sessions) : 0;
  const avgVolumeKg =
    summary.sessions > 0 ? Math.round(summary.totalVolumeKg / summary.sessions) : 0;

  const pinnedIds = preferences.pinnedGymExerciseIds ?? [];
  const featuredExercises = useMemo(
    () => getPinnedOrTopGymExercises(gymSessions, pinnedIds, allExercises, 3),
    [gymSessions, pinnedIds, allExercises]
  );

  const trendWeeks = range === 'all' ? 16 : range === '90d' ? 13 : 8;
  const weeklyVolumeTrend = useMemo(
    () => getWeeklyGymVolumeTrend(gymSessions, trendWeeks),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gymSessions, trendWeeks, todayKey]
  );
  const hasVolumeData = weeklyVolumeTrend.some((w) => w.totalVolumeKg > 0);

  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  return (
    <div className="strength-trends-section">
      {/* Unified Telemetry Strip */}
      <section className="card telemetry-strip" aria-label="Voimaharjoittelun tunnusluvut">
        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Salitreenit</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">{summary.sessions}</div>
            <StrengthDeltaBadge
              value={deltas?.sessionsPct}
              suffix=" %"
              compareLabel={compareLabel}
            />
          </div>
          <div className="telemetry-cell-sub">Valittu jakso</div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Tehdyt sarjat</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">{summary.totalSets}</div>
            <StrengthDeltaBadge
              value={deltas?.setsPct}
              suffix=" %"
              compareLabel={compareLabel}
            />
          </div>
          <div className="telemetry-cell-sub tabular-nums">
            {avgSets > 0 ? `ka. ${avgSets} sarjaa / treeni` : 'Ei treenejä'}
          </div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Volyymi</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">
              {summary.totalVolumeKg.toLocaleString('fi-FI')}
              <span className="telemetry-cell-unit"> kg</span>
            </div>
            <StrengthDeltaBadge
              value={deltas?.volumePct}
              suffix=" %"
              compareLabel={compareLabel}
            />
          </div>
          <div className="telemetry-cell-sub tabular-nums">
            {avgVolumeKg > 0
              ? `ka. ${avgVolumeKg.toLocaleString('fi-FI')} kg / treeni`
              : 'Paino × toistot'}
          </div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Keskim. RPE</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">
              {summary.avgRpe !== null ? formatDecimalFi(summary.avgRpe, 1) : '—'}
            </div>
            <StrengthDeltaBadge
              value={deltas?.avgRpeDiff}
              suffix=""
              compareLabel={compareLabel}
              neutralTone
            />
          </div>
          <div className="telemetry-cell-sub">{getAvgRpeLabel(summary.avgRpe ?? 0)}</div>
        </div>
      </section>

      {/* Pinned / featured exercises mini trend cards */}
      <section className="card strength-featured-card" aria-label="Kiinnitetyt pääliikkeet">
        <div className="strength-section-header">
          <div>
            <div className="eyebrow">
              {pinnedIds.length > 0 ? 'KIINNITETYT PÄÄLIIKKEET' : 'ENITEN TEHDYT LIIKKEET'}
            </div>
            <h2 className="card-title">Voimakehitys</h2>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPinPickerOpen(true)}
          >
            <SlidersHorizontal size={14} />
            Valitse liikkeet
          </button>
        </div>

        {featuredExercises.length === 0 ? (
          <div className="empty-state-compact">
            <Dumbbell size={20} />
            <p>Kirjaa ensimmäinen salitreeni nähdäksesi pääliikkeiden 1RM-trendit.</p>
          </div>
        ) : (
          <div className="strength-pin-grid">
            {featuredExercises.map((ex) => {
              const history = getExerciseHistory(gymSessions, ex.id);
              const records = getExerciseRecords(history);
              const latest = history[history.length - 1];
              const prev = history.length >= 2 ? history[history.length - 2] : null;
              const delta1RM =
                latest && prev && latest.bestEstimated1RM > 0 && prev.bestEstimated1RM > 0
                  ? Math.round((latest.bestEstimated1RM - prev.bestEstimated1RM) * 10) / 10
                  : null;
              const sparkData = history.slice(-8).map((entry) => ({
                date: entry.date,
                val: entry.bestEstimated1RM || entry.heaviestWeight,
              }));
              const sparkGradId = `strengthSpark-${ex.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

              return (
                <button
                  key={ex.id}
                  type="button"
                  className="strength-pin-card"
                  onClick={() => onOpenExerciseDetail(ex.id)}
                >
                  <div className="strength-pin-card-top">
                    <div>
                      <div className="strength-pin-card-title">{ex.name}</div>
                      <div className="strength-pin-card-sub">
                        {latest?.heaviestSet
                          ? `Viimeisin: ${latest.heaviestSet.weightKg} kg × ${latest.heaviestSet.reps}`
                          : MUSCLE_GROUP_LABELS[ex.muscleGroup]}
                      </div>
                    </div>
                    <ChevronRight size={15} className="strength-pin-chevron" />
                  </div>

                  <div className="strength-pin-card-metrics">
                    <div className="strength-pin-1rm tabular-nums">
                      <Award size={13} />
                      <span>
                        {records.bestEstimated1RM
                          ? `${formatDecimalFi(records.bestEstimated1RM.value, 1)} kg 1RM`
                          : 'Ei tulosta'}
                      </span>
                    </div>
                    {delta1RM !== null && delta1RM !== 0 && (
                      <span
                        className={`strength-pin-delta tabular-nums ${
                          delta1RM > 0 ? 'is-up' : 'is-down'
                        }`}
                      >
                        {delta1RM > 0
                          ? `+${formatDecimalFi(delta1RM, 1)}`
                          : `−${formatDecimalFi(Math.abs(delta1RM), 1)}`}{' '}
                        kg
                      </span>
                    )}
                  </div>

                  {sparkData.length >= 2 && (
                    <div className="strength-pin-sparkline" aria-hidden="true">
                      <ResponsiveContainer width="100%" height={48}>
                        <AreaChart data={sparkData} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
                          <defs>
                            <linearGradient id={sparkGradId} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={CHART_COLORS.accent} stopOpacity={0.2} />
                              <stop offset="95%" stopColor={CHART_COLORS.accent} stopOpacity={0.01} />
                            </linearGradient>
                          </defs>
                          <Area
                            type="monotone"
                            dataKey="val"
                            stroke={CHART_COLORS.accent}
                            strokeWidth={2}
                            fill={`url(#${sparkGradId})`}
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Weekly Gym Volume bar chart */}
      <section className="card" aria-label="Salin viikkovolyymi">
        <div className="strength-section-header">
          <div>
            <div className="eyebrow">KUORMITUS ({trendWeeks} VKO)</div>
            <h2 className="card-title">Salin viikkovolyymi (kg)</h2>
          </div>
        </div>

        {hasVolumeData ? (
          <div className="strength-volume-chart-wrap">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={weeklyVolumeTrend} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="strengthVolBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CHART_COLORS.accent} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={CHART_COLORS.accent} stopOpacity={0.28} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={CHART_COLORS.gridStroke}
                  vertical={false}
                />
                <XAxis dataKey="label" tick={CHART_AXIS_TICK} minTickGap={24} />
                <YAxis
                  width={52}
                  tick={CHART_AXIS_TICK}
                  tickFormatter={(v: number) => Number(v).toLocaleString('fi-FI')}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const pt = payload[0]?.payload as (typeof weeklyVolumeTrend)[number] | undefined;
                    if (!pt) return null;
                    return (
                      <div className="trends-tooltip">
                        <div className="trends-tooltip-label">Vko {pt.label}</div>
                        <div className="trends-tooltip-row tabular-nums">
                          <span className="trends-tooltip-key">Volyymi</span>
                          <span className="trends-tooltip-val">
                            {pt.totalVolumeKg.toLocaleString('fi-FI')} kg
                          </span>
                        </div>
                        <div className="trends-tooltip-sub tabular-nums">
                          {pt.sessions} {pt.sessions === 1 ? 'treeni' : 'treeniä'} &middot;{' '}
                          {pt.completedSets} sarjaa
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="totalVolumeKg"
                  fill="url(#strengthVolBarGrad)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={38}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="empty-state-compact">
            <p>Ei vielä salivolyymiä tältä jaksolta.</p>
          </div>
        )}
      </section>

      {/* Pin picker modal */}
      <Modal
        open={pinPickerOpen}
        onClose={() => setPinPickerOpen(false)}
        labelledBy="strength-pin-picker-title"
        cardClassName="modal-card-wide"
      >
        <div className="modal-header modal-header-compact">
          <div>
            <div className="eyebrow">
              KIINNITÄ ENINTÄÄN {MAX_PINNED_GYM_EXERCISES} LIIKETTÄ ({pinnedIds.length}/
              {MAX_PINNED_GYM_EXERCISES})
            </div>
            <h2 id="strength-pin-picker-title" className="card-title modal-title-reset">
              Valitse pääliikkeet
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost modal-close-btn"
            onClick={() => setPinPickerOpen(false)}
            aria-label="Sulje"
          >
            <X size={18} />
          </button>
        </div>

        <div className="gym-picker-list">
          {allExercises.map((ex) => {
            const isPinned = pinnedSet.has(ex.id);
            return (
              <button
                key={ex.id}
                type="button"
                className={`gym-picker-item ${isPinned ? 'is-added' : ''}`}
                onClick={() => togglePinnedGymExercise(ex.id)}
              >
                <div className="gym-picker-item-main">
                  <span className="gym-picker-item-name">{ex.name}</span>
                  <span className="gym-picker-item-meta">
                    {MUSCLE_GROUP_LABELS[ex.muscleGroup]} &middot;{' '}
                    {EQUIPMENT_LABELS[ex.equipment]}
                  </span>
                </div>
                <span className="gym-pin-picker-status">
                  {isPinned ? (
                    <Check size={16} />
                  ) : (
                    <Star size={15} />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </Modal>
    </div>
  );
};
