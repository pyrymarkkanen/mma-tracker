import React, { useMemo, useState } from 'react';
import { Award, Check, ChevronRight, Dumbbell, SlidersHorizontal, Star, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTraining } from '../../context/TrainingContext';
import { buildGymExerciseMap, getAllGymExercises } from '../../data/gymExercises';
import {
  EQUIPMENT_LABELS,
  MOVEMENT_PATTERN_LABELS,
  MovementPattern,
  MUSCLE_GROUP_LABELS,
  TimeRange,
  TrainingSession,
} from '../../types/training';
import {
  filterSessionsByPreviousRange,
  filterSessionsByRange,
  formatDecimalFi,
  parseISODate,
} from '../../utils/analytics';
import {
  CHART_AXIS_TICK,
  CHART_COLORS,
  STRENGTH_PATTERN_COLORS,
} from '../../utils/chartTheme';
import {
  calculateStrengthComparison,
  getExerciseOverloadRow,
  getMovementPatternBalance,
  getPinnedOrTopGymExercises,
  getWeeklyGymLoadTrend,
  isGymSession,
  MAX_PINNED_GYM_EXERCISES,
  summarizeStrengthPeriod,
  WeeklyGymLoadPoint,
} from '../../utils/gymAnalytics';
import { Modal } from '../Modal';
import { SegmentedControl } from '../SegmentedControl';

interface StrengthTrendsSectionProps {
  sessions: TrainingSession[];
  range: TimeRange;
  todayKey: string;
  onOpenExerciseDetail: (exerciseId: string) => void;
}

type WeeklyLoadMetric = 'sets' | 'tonnage';

const STACKED_PATTERNS_BASE: MovementPattern[] = ['lower', 'push', 'pull', 'core'];

const RANGE_COMPARE_TEXT: Record<TimeRange, string> = {
  '7d': 'edelliseen 7 pv jaksoon',
  '30d': 'edelliseen 30 pv jaksoon',
  '90d': 'edelliseen 90 pv jaksoon',
  all: 'edelliseen jaksoon',
};

const RANGE_SHORT_LABEL: Record<TimeRange, string> = {
  '7d': '7 PV',
  '30d': '30 PV',
  '90d': '90 PV',
  all: 'KOKO HISTORIA',
};

function formatCompactNum(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : formatDecimalFi(rounded, 1);
}

function formatWeightSet(weightKg: number, reps: number, rpe: number | null): string {
  const base =
    weightKg > 0 ? `${formatCompactNum(weightKg)} kg × ${reps}` : `${reps} toistoa`;
  if (rpe !== null && rpe > 0) {
    return `${base} @ RPE ${formatCompactNum(rpe)}`;
  }
  return base;
}

function formatTonnesAxis(kg: number): string {
  if (kg >= 1000) {
    const t = kg / 1000;
    return `${formatDecimalFi(t, t >= 10 ? 0 : 1)} t`;
  }
  return String(Math.round(kg));
}

function buildRoundedTopRectPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): string {
  const r = Math.min(radius, width / 2, height);
  if (r <= 0) {
    return `M${x},${y} h${width} v${height} h${-width} Z`;
  }
  return [
    `M${x},${y + r}`,
    `Q${x},${y} ${x + r},${y}`,
    `L${x + width - r},${y}`,
    `Q${x + width},${y} ${x + width},${y + r}`,
    `L${x + width},${y + height}`,
    `L${x},${y + height}`,
    'Z',
  ].join(' ');
}

interface PrecisionBarShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  payload?: WeeklyGymLoadPoint;
  pattern?: MovementPattern;
  activePatterns?: MovementPattern[];
}

const PrecisionBarShape: React.FC<PrecisionBarShapeProps> = ({
  x,
  y,
  width,
  height,
  fill = CHART_COLORS.accent,
  payload,
  pattern,
  activePatterns,
}) => {
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }

  const isCurrentWeek = Boolean(payload?.isCurrentWeek);

  let isTopSegment = true;
  if (pattern && activePatterns && payload) {
    const idx = activePatterns.indexOf(pattern);
    if (idx >= 0) {
      for (let i = idx + 1; i < activePatterns.length; i += 1) {
        if ((payload[activePatterns[i]] ?? 0) > 0) {
          isTopSegment = false;
          break;
        }
      }
    }
  }

  const path = buildRoundedTopRectPath(x, y, width, height, isTopSegment ? 3 : 0);

  if (isCurrentWeek) {
    return (
      <g>
        <path
          d={path}
          fill={fill}
          fillOpacity={0.28}
          stroke={fill}
          strokeOpacity={0.78}
          strokeWidth={1}
          strokeDasharray="3 2"
        />
      </g>
    );
  }

  return (
    <g>
      <path d={path} fill={fill} fillOpacity={0.86} />
      {isTopSegment && (
        <line
          x1={x + 0.5}
          x2={x + width - 0.5}
          y1={y + 0.5}
          y2={y + 0.5}
          stroke="rgba(255, 255, 255, 0.28)"
          strokeWidth={1}
        />
      )}
    </g>
  );
};

interface WeeklyLoadTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: WeeklyGymLoadPoint }>;
  metric: WeeklyLoadMetric;
  activePatterns: MovementPattern[];
}

const WeeklyLoadTooltip: React.FC<WeeklyLoadTooltipProps> = ({
  active,
  payload,
  metric,
  activePatterns,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="trends-tooltip">
      <div className="strength-tooltip-head">
        <span className="trends-tooltip-label">Vko {pt.label}</span>
        {pt.isCurrentWeek && <span className="strength-tooltip-pill">Kuluva vko</span>}
      </div>

      {metric === 'sets' ? (
        <>
          <div className="trends-tooltip-row tabular-nums">
            <span className="trends-tooltip-key">Kovat sarjat</span>
            <span className="trends-tooltip-val">{pt.totalHardSets}</span>
          </div>
          {activePatterns.map((pattern) => {
            const count = pt[pattern];
            if (count <= 0) return null;
            return (
              <div key={pattern} className="trends-tooltip-row tabular-nums">
                <span className="strength-tooltip-pattern">
                  <span
                    className="strength-legend-dot"
                    style={{ backgroundColor: STRENGTH_PATTERN_COLORS[pattern] }}
                    aria-hidden="true"
                  />
                  {MOVEMENT_PATTERN_LABELS[pattern]}
                </span>
                <span className="trends-tooltip-val">{count}</span>
              </div>
            );
          })}
          <div className="trends-tooltip-sub tabular-nums">
            {pt.sessions} {pt.sessions === 1 ? 'treeni' : 'treeniä'} &middot;{' '}
            {pt.totalVolumeKg.toLocaleString('fi-FI')} kg
          </div>
        </>
      ) : (
        <>
          <div className="trends-tooltip-row tabular-nums">
            <span className="trends-tooltip-key">Volyymi</span>
            <span className="trends-tooltip-val">
              {pt.totalVolumeKg.toLocaleString('fi-FI')} kg
            </span>
          </div>
          <div className="trends-tooltip-sub tabular-nums">
            {pt.sessions} {pt.sessions === 1 ? 'treeni' : 'treeniä'} &middot; {pt.totalHardSets}{' '}
            {pt.totalHardSets === 1 ? 'kova sarja' : 'kovaa sarjaa'}
          </div>
        </>
      )}
    </div>
  );
};

interface KpiDeltaPillProps {
  hasEnoughData: boolean;
  showInsufficientPlaceholder: boolean;
  value: number | null;
  suffix: string;
  compareLabel: string;
  toneMode: 'standard' | 'rpe' | 'pr';
  isFatigueWarning?: boolean;
  decimals?: number;
}

const KpiDeltaPill: React.FC<KpiDeltaPillProps> = ({
  hasEnoughData,
  showInsufficientPlaceholder,
  value,
  suffix,
  compareLabel,
  toneMode,
  isFatigueWarning = false,
  decimals = 0,
}) => {
  if (!hasEnoughData || value === null) {
    if (!showInsufficientPlaceholder) return null;
    return (
      <span
        className="telemetry-delta tabular-nums telemetry-delta-neutral"
        title="Liian vähän dataa luotettavaan vertailuun (alle 2 salitreeniä tai ei vertailujaksoa)"
        aria-label="Liian vähän dataa vertailuun"
      >
        –
      </span>
    );
  }

  const absVal = Math.abs(value);
  const formatted = decimals > 0 ? formatDecimalFi(absVal, decimals) : String(absVal);
  const arrow = value > 0 ? '↗ ' : value < 0 ? '↘ ' : '';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '±';
  const signedText = value === 0 ? `±${formatted}${suffix}` : `${sign}${formatted}${suffix}`;

  let toneClass = 'telemetry-delta-neutral';
  if (toneMode === 'rpe') {
    if (isFatigueWarning) {
      toneClass = 'telemetry-delta-down';
    }
  } else if (toneMode === 'pr') {
    if (value > 0) {
      toneClass = 'telemetry-delta-gold';
    }
  } else if (value > 0) {
    toneClass = 'telemetry-delta-up';
  }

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
  const [loadMetric, setLoadMetric] = useState<WeeklyLoadMetric>('sets');

  const todayDate = useMemo(() => parseISODate(todayKey), [todayKey]);

  const allExercises = useMemo(
    () => getAllGymExercises(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const exerciseMap = useMemo(
    () => buildGymExerciseMap(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const gymSessions = useMemo(() => sessions.filter(isGymSession), [sessions]);

  const filteredGymSessions = useMemo(
    () => filterSessionsByRange(gymSessions, range, todayDate),
    [gymSessions, range, todayDate]
  );

  const previousGymSessions = useMemo(
    () => filterSessionsByPreviousRange(gymSessions, range, todayDate),
    [gymSessions, range, todayDate]
  );

  const summary = useMemo(
    () => summarizeStrengthPeriod(gymSessions, filteredGymSessions, range, todayDate),
    [gymSessions, filteredGymSessions, range, todayDate]
  );

  const previousSummary = useMemo(
    () =>
      previousGymSessions
        ? summarizeStrengthPeriod(gymSessions, previousGymSessions, range, todayDate)
        : null,
    [gymSessions, previousGymSessions, range, todayDate]
  );

  const comparison = useMemo(
    () => calculateStrengthComparison(summary, previousSummary, range),
    [summary, previousSummary, range]
  );

  const pinnedIds = preferences.pinnedGymExerciseIds ?? [];
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const featuredExercises = useMemo(
    () => getPinnedOrTopGymExercises(gymSessions, pinnedIds, allExercises, 5),
    [gymSessions, pinnedIds, allExercises]
  );

  const overloadRows = useMemo(
    () => featuredExercises.map((ex) => getExerciseOverloadRow(gymSessions, ex, todayDate)),
    [featuredExercises, gymSessions, todayDate]
  );

  const weeklyLoadTrend = useMemo(
    () => getWeeklyGymLoadTrend(gymSessions, exerciseMap, 8, todayDate),
    [gymSessions, exerciseMap, todayDate]
  );

  const balance = useMemo(
    () => getMovementPatternBalance(filteredGymSessions, exerciseMap),
    [filteredGymSessions, exerciseMap]
  );

  const hasOtherInWeekly = weeklyLoadTrend.points.some((p) => p.other > 0);
  const activeStackPatterns = useMemo<MovementPattern[]>(
    () => (hasOtherInWeekly ? [...STACKED_PATTERNS_BASE, 'other'] : STACKED_PATTERNS_BASE),
    [hasOtherInWeekly]
  );

  const hasAnyLoadData = weeklyLoadTrend.points.some((p) =>
    loadMetric === 'sets' ? p.totalHardSets > 0 : p.totalVolumeKg > 0
  );

  const balanceRows = useMemo(
    () => balance.items.filter((item) => item.pattern !== 'other' || item.hardSets > 0),
    [balance.items]
  );
  const maxBalanceSets = Math.max(1, ...balanceRows.map((item) => item.hardSets));

  const compareLabel = RANGE_COMPARE_TEXT[range];
  const showInsufficientBadge = range !== 'all' && summary.sessions > 0 && !comparison.hasEnoughData;

  const sessionsSub =
    summary.sessions === 0
      ? 'Ei salitreenejä'
      : range === '7d'
        ? 'Valittu 7 pv jakso'
        : `ka. ${formatDecimalFi(summary.sessionsPerWeek, 1)} / vko`;

  const hardSetsSub =
    summary.sessions === 0 || range === '7d'
      ? summary.rpeSessionCount > 0 || summary.sessions === 0
        ? 'RPE ≥ 7 työsarjat'
        : 'Kaikki työsarjat'
      : `ka. ${formatDecimalFi(summary.hardSetsPerWeek, 1)} / vko`;

  const prSub =
    summary.sessions === 0
      ? 'Ei salitreenejä'
      : summary.prCount === 0
        ? 'Ei uusia ennätyksiä'
        : summary.prExerciseCount === 1 && summary.latestPrExerciseName
          ? summary.latestPrExerciseName
          : `${summary.prExerciseCount} liikkeessä`;

  const pushPullPillText =
    balance.status === 'balanced'
      ? 'Tasapainossa'
      : balance.status === 'push_heavy'
        ? 'Työntöpainotteinen'
        : balance.status === 'pull_heavy'
          ? 'Vetopainotteinen'
          : balance.status === 'missing_pull'
            ? 'Lisää vetäviä'
            : balance.status === 'missing_push'
              ? 'Lisää työntäviä'
              : null;

  return (
    <div className="strength-trends-section">
      {/* 1. Unified Precision Telemetry KPI Strip */}
      <section className="card telemetry-strip" aria-label="Voimaharjoittelun tunnusluvut">
        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Salitreenit</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">{summary.sessions}</div>
            <KpiDeltaPill
              hasEnoughData={comparison.hasEnoughData}
              showInsufficientPlaceholder={showInsufficientBadge}
              value={comparison.sessionsPct}
              suffix=" %"
              compareLabel={compareLabel}
              toneMode="standard"
            />
          </div>
          <div className="telemetry-cell-sub tabular-nums">{sessionsSub}</div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Kovat sarjat</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">{summary.hardSets}</div>
            <KpiDeltaPill
              hasEnoughData={comparison.hasEnoughData}
              showInsufficientPlaceholder={showInsufficientBadge}
              value={comparison.hardSetsPct}
              suffix=" %"
              compareLabel={compareLabel}
              toneMode="standard"
            />
          </div>
          <div className="telemetry-cell-sub tabular-nums">{hardSetsSub}</div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>Keskim. RPE</span>
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">
              {summary.avgRpe !== null ? formatDecimalFi(summary.avgRpe, 1) : '—'}
            </div>
            <KpiDeltaPill
              hasEnoughData={comparison.hasEnoughData}
              showInsufficientPlaceholder={showInsufficientBadge && summary.avgRpe !== null}
              value={comparison.avgRpeDiff}
              suffix=""
              compareLabel={compareLabel}
              toneMode="rpe"
              isFatigueWarning={comparison.fatigueInterpretation.isFatigueWarning}
              decimals={1}
            />
          </div>
          <div
            className={`telemetry-cell-sub ${
              summary.sessions > 0 ? `is-${comparison.fatigueInterpretation.tone}` : ''
            }`}
          >
            {summary.sessions > 0 ? comparison.fatigueInterpretation.label : 'Ei salitreenejä'}
          </div>
        </div>

        <div className="telemetry-strip-cell">
          <div className="telemetry-cell-label">
            <span>PR:t jaksolla</span>
            {summary.prCount > 0 && (
              <Award size={13} className="strength-kpi-pr-icon" aria-hidden="true" />
            )}
          </div>
          <div className="telemetry-cell-value-row">
            <div className="telemetry-cell-value tabular-nums">{summary.prCount}</div>
            <KpiDeltaPill
              hasEnoughData={comparison.hasEnoughData}
              showInsufficientPlaceholder={showInsufficientBadge && summary.prCount > 0}
              value={
                comparison.prDiff !== null &&
                (summary.prCount > 0 || (previousSummary?.prCount ?? 0) > 0)
                  ? comparison.prDiff
                  : null
              }
              suffix=""
              compareLabel={compareLabel}
              toneMode="pr"
            />
          </div>
          <div className="telemetry-cell-sub">{prSub}</div>
        </div>
      </section>

      {/* 2. Compact Progressive Overload List */}
      <section className="card strength-overload-card" aria-label="Progressive Overload -lista">
        <div className="strength-section-header">
          <div>
            <div className="eyebrow">
              {pinnedIds.length > 0
                ? 'PROGRESSIVE OVERLOAD · KIINNITETYT'
                : 'PROGRESSIVE OVERLOAD · PÄÄLIIKKEET'}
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

        {overloadRows.length === 0 ? (
          <div className="empty-state-compact">
            <Dumbbell size={20} />
            <p>Kirjaa ensimmäinen salitreeni nähdäksesi liikkeiden kehityksen.</p>
          </div>
        ) : (
          <div className="strength-overload-list">
            {overloadRows.map((row) => (
              <button
                key={row.exercise.id}
                type="button"
                className="strength-overload-row"
                onClick={() => onOpenExerciseDetail(row.exercise.id)}
              >
                <div className="strength-overload-identity">
                  <span className="strength-overload-name">{row.exercise.name}</span>
                  <span className="strength-overload-date">{row.relativeDateLabel}</span>
                </div>

                <div className="strength-overload-set">
                  {row.topSet ? (
                    <>
                      <span className="strength-overload-set-main tabular-nums">
                        {formatWeightSet(row.topSet.weightKg, row.topSet.reps, row.topSet.rpe)}
                      </span>
                      {row.topSet.estimated1RM > 0 && (
                        <span className="strength-overload-e1rm tabular-nums">
                          e1RM {formatDecimalFi(row.topSet.estimated1RM, 1)} kg
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="strength-overload-set-empty">Ei työsarjoja</span>
                  )}
                </div>

                <div className="strength-overload-delta-col">
                  {row.delta && (
                    <span className={`strength-overload-delta tabular-nums is-${row.delta.tone}`}>
                      {row.delta.label}
                    </span>
                  )}
                </div>

                <div className="strength-overload-status-col">
                  {row.status.kind !== 'none' && (
                    <span className={`strength-overload-badge is-${row.status.kind}`}>
                      {row.status.label}
                    </span>
                  )}
                </div>

                <ChevronRight
                  size={15}
                  className="strength-overload-chevron"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 3. Bottom 65% / 35% Row: Weekly Load (8 wks) + Movement Pattern Balance */}
      <div className="strength-bottom-grid">
        <section className="card strength-load-card" aria-label="Viikkokuormitus">
          <div className="strength-section-header">
            <div>
              <div className="eyebrow">VIIMEISET 8 VKO &middot; KIINTEÄ IKKUNA</div>
              <h2 className="card-title">Viikkokuormitus</h2>
            </div>

            <SegmentedControl<WeeklyLoadMetric>
              role="group"
              ariaLabel="Viikkokuormituksen mittari"
              size="sm"
              layoutGroupId="strength-load-metric"
              value={loadMetric}
              onChange={setLoadMetric}
              options={[
                { value: 'sets', label: 'Sarjat' },
                { value: 'tonnage', label: 'Tonnit' },
              ]}
            />
          </div>

          {hasAnyLoadData ? (
            <>
              <div className="strength-load-chart-wrap">
                <ResponsiveContainer width="100%" height={216}>
                  <BarChart
                    data={weeklyLoadTrend.points}
                    margin={{ top: 14, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={CHART_COLORS.gridStroke}
                      vertical={false}
                    />
                    <XAxis dataKey="label" tick={CHART_AXIS_TICK} minTickGap={16} />
                    <YAxis
                      width={44}
                      tick={CHART_AXIS_TICK}
                      allowDecimals={false}
                      tickFormatter={(v: number) =>
                        loadMetric === 'tonnage' ? formatTonnesAxis(Number(v)) : String(v)
                      }
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                      content={
                        <WeeklyLoadTooltip
                          metric={loadMetric}
                          activePatterns={activeStackPatterns}
                        />
                      }
                    />

                    {loadMetric === 'sets' && weeklyLoadTrend.avgHardSets > 0 && (
                      <ReferenceLine
                        y={weeklyLoadTrend.avgHardSets}
                        stroke="rgba(244, 244, 242, 0.34)"
                        strokeDasharray="4 4"
                        strokeWidth={1.25}
                        label={{
                          value: `ka. ${formatDecimalFi(weeklyLoadTrend.avgHardSets, 1)}`,
                          position: 'insideTopRight',
                          fill: 'rgba(244, 244, 242, 0.62)',
                          fontSize: 10,
                          fontFamily: "'Inter Tight', 'Inter', sans-serif",
                        }}
                      />
                    )}

                    {loadMetric === 'tonnage' && weeklyLoadTrend.avgVolumeKg > 0 && (
                      <ReferenceLine
                        y={weeklyLoadTrend.avgVolumeKg}
                        stroke="rgba(244, 244, 242, 0.34)"
                        strokeDasharray="4 4"
                        strokeWidth={1.25}
                        label={{
                          value: `ka. ${formatTonnesAxis(weeklyLoadTrend.avgVolumeKg)}`,
                          position: 'insideTopRight',
                          fill: 'rgba(244, 244, 242, 0.62)',
                          fontSize: 10,
                          fontFamily: "'Inter Tight', 'Inter', sans-serif",
                        }}
                      />
                    )}

                    {loadMetric === 'sets' ? (
                      activeStackPatterns.map((pattern) => (
                        <Bar
                          key={pattern}
                          dataKey={pattern}
                          stackId="hardSets"
                          fill={STRENGTH_PATTERN_COLORS[pattern]}
                          maxBarSize={34}
                          isAnimationActive={false}
                          shape={
                            <PrecisionBarShape
                              pattern={pattern}
                              activePatterns={activeStackPatterns}
                            />
                          }
                        />
                      ))
                    ) : (
                      <Bar
                        dataKey="totalVolumeKg"
                        fill={CHART_COLORS.accent}
                        maxBarSize={34}
                        isAnimationActive={false}
                        shape={<PrecisionBarShape />}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="strength-chart-legend tabular-nums">
                {loadMetric === 'sets' &&
                  activeStackPatterns.map((pattern) => (
                    <span key={pattern} className="strength-legend-item">
                      <span
                        className="strength-legend-dot"
                        style={{ backgroundColor: STRENGTH_PATTERN_COLORS[pattern] }}
                        aria-hidden="true"
                      />
                      {MOVEMENT_PATTERN_LABELS[pattern]}
                    </span>
                  ))}
                <span className="strength-legend-item">
                  <span className="strength-legend-dashed-box" aria-hidden="true" />
                  Kuluva vko
                </span>
              </div>
            </>
          ) : (
            <div className="empty-state-compact">
              <p>
                {loadMetric === 'sets'
                  ? 'Ei vielä kovia työsarjoja viimeiseltä 8 viikolta.'
                  : 'Ei vielä salivolyymiä viimeiseltä 8 viikolta.'}
              </p>
            </div>
          )}
        </section>

        <section className="card strength-balance-card" aria-label="Liikesuuntien tasapaino">
          <div className="strength-section-header">
            <div>
              <div className="eyebrow">TASAPAINO &middot; {RANGE_SHORT_LABEL[range]}</div>
              <h2 className="card-title">Liikesuuntien tasapaino</h2>
            </div>
          </div>

          {balance.totalHardSets === 0 ? (
            <div className="empty-state-compact">
              <p>Ei kovia työsarjoja valitulla jaksolla.</p>
            </div>
          ) : (
            <>
              <div className="strength-balance-list">
                {balanceRows.map((item) => {
                  const widthPct =
                    item.hardSets > 0
                      ? Math.max(4, Math.round((item.hardSets / maxBalanceSets) * 100))
                      : 0;
                  return (
                    <div key={item.pattern} className="strength-balance-row">
                      <div className="strength-balance-head">
                        <span className="strength-balance-name">
                          <span
                            className="strength-legend-dot"
                            style={{ backgroundColor: STRENGTH_PATTERN_COLORS[item.pattern] }}
                            aria-hidden="true"
                          />
                          {MOVEMENT_PATTERN_LABELS[item.pattern]}
                        </span>
                        <span className="strength-balance-stats tabular-nums">
                          {item.hardSets} {item.hardSets === 1 ? 'sarja' : 'sarjaa'} &middot;{' '}
                          {item.percentage} %
                        </span>
                      </div>
                      <div className="strength-balance-track" aria-hidden="true">
                        <div
                          className="strength-balance-fill"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: STRENGTH_PATTERN_COLORS[item.pattern],
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="strength-balance-footer tabular-nums">
                <span className="strength-balance-ratio">
                  Työntö / Veto{' '}
                  <strong>
                    {balance.pushPullRatio !== null
                      ? `1 : ${formatDecimalFi(balance.pushPullRatio, 1)}`
                      : '—'}
                  </strong>
                </span>
                {pushPullPillText && (
                  <span
                    className={`strength-balance-pill ${
                      balance.status === 'balanced' ? 'is-balanced' : 'is-skewed'
                    }`}
                  >
                    {pushPullPillText}
                  </span>
                )}
              </div>
            </>
          )}
        </section>
      </div>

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
                  {isPinned ? <Check size={16} /> : <Star size={15} />}
                </span>
              </button>
            );
          })}
        </div>
      </Modal>
    </div>
  );
};
