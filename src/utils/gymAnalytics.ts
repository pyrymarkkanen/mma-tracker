import {
  GymExercise,
  GymSet,
  GymWorkoutData,
  MOVEMENT_PATTERN_ORDER,
  MovementPattern,
  TimeRange,
  TrainingSession,
} from '../types/training';
import { addDays, diffDays, formatDecimalFi, getWeekStartMonday, parseISODate, toISODate } from './analytics';

export const MAX_PINNED_GYM_EXERCISES = 5;

export function isGymSession(session: TrainingSession): boolean {
  return Boolean(session.gymWorkout) || session.sessionTypes.includes('gym');
}

export function isMmaSession(session: TrainingSession): boolean {
  return !isGymSession(session);
}

export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) {
    return 0;
  }
  if (reps === 1) {
    return Math.round(weightKg * 10) / 10;
  }
  const cappedReps = Math.min(reps, 30);
  return Math.round(weightKg * (1 + cappedReps / 30) * 10) / 10;
}

export function calculateSetVolume(set: GymSet): number {
  if (
    !set.completed ||
    set.weightKg === null ||
    set.reps === null ||
    !Number.isFinite(set.weightKg) ||
    !Number.isFinite(set.reps) ||
    set.weightKg <= 0 ||
    set.reps <= 0
  ) {
    return 0;
  }
  return Math.round(set.weightKg * set.reps * 10) / 10;
}

export function calculateWorkoutVolume(workout: GymWorkoutData): number {
  let total = 0;
  for (const exercise of workout.exercises) {
    for (const set of exercise.sets) {
      total += calculateSetVolume(set);
    }
  }
  return Math.round(total);
}

export function countCompletedSets(workout: GymWorkoutData): number {
  let count = 0;
  for (const exercise of workout.exercises) {
    for (const set of exercise.sets) {
      if (set.completed) count += 1;
    }
  }
  return count;
}

export interface TopSetSummary {
  weightKg: number;
  reps: number;
  rpe: number | null;
  estimated1RM: number;
}

export interface ExerciseHistoryEntry {
  sessionId: string;
  date: string;
  createdAt: string;
  workoutName: string;
  sessionRpe: number;
  sets: GymSet[];
  totalVolume: number;
  bestEstimated1RM: number;
  heaviestWeight: number;
  heaviestSet: { weightKg: number; reps: number } | null;
  topSet: TopSetSummary | null;
  bestSetVolume: number;
}

export function getEffectiveSetRpe(set: GymSet, sessionRpe?: number | null): number | null {
  if (typeof set.rpe === 'number' && Number.isFinite(set.rpe) && set.rpe > 0) {
    return Math.round(set.rpe * 10) / 10;
  }
  if (typeof sessionRpe === 'number' && Number.isFinite(sessionRpe) && sessionRpe > 0) {
    return Math.round(sessionRpe * 10) / 10;
  }
  return null;
}

export function isHardWorkingSet(set: GymSet, sessionRpe?: number | null): boolean {
  if (!set.completed || set.type === 'warmup') return false;
  if (set.type === 'failure') return true;
  const effectiveRpe = getEffectiveSetRpe(set, sessionRpe);
  if (effectiveRpe === null) return true;
  return effectiveRpe >= 7;
}

export function getExerciseHistory(
  sessions: TrainingSession[],
  exerciseId: string
): ExerciseHistoryEntry[] {
  const entries: ExerciseHistoryEntry[] = [];

  for (const session of sessions) {
    if (!session.gymWorkout) continue;
    const matchingExercises = session.gymWorkout.exercises.filter(
      (ex) => ex.exerciseId === exerciseId
    );
    if (matchingExercises.length === 0) continue;

    const completedSets = matchingExercises.flatMap((ex) => ex.sets.filter((s) => s.completed));
    if (completedSets.length === 0) continue;

    let totalVolume = 0;
    let bestEstimated1RM = 0;
    let heaviestWeight = 0;
    let heaviestSet: { weightKg: number; reps: number } | null = null;
    let bestSetVolume = 0;
    let topSet: TopSetSummary | null = null;
    let bodyweightBestSet: TopSetSummary | null = null;

    for (const set of completedSets) {
      const vol = calculateSetVolume(set);
      totalVolume += vol;

      if (set.type === 'warmup') continue;

      const w = set.weightKg ?? 0;
      const r = set.reps ?? 0;
      const setRpe = getEffectiveSetRpe(set, session.rpe);

      if (w > 0 && r > 0) {
        const est = estimateOneRepMax(w, r);
        if (est > bestEstimated1RM) bestEstimated1RM = est;

        if (w > heaviestWeight || (w === heaviestWeight && r > (heaviestSet?.reps ?? 0))) {
          heaviestWeight = w;
          heaviestSet = { weightKg: w, reps: r };
        }
        if (vol > bestSetVolume) bestSetVolume = vol;

        if (
          !topSet ||
          est > topSet.estimated1RM ||
          (est === topSet.estimated1RM && w > topSet.weightKg) ||
          (est === topSet.estimated1RM && w === topSet.weightKg && r > topSet.reps)
        ) {
          topSet = {
            weightKg: w,
            reps: r,
            rpe: setRpe,
            estimated1RM: est,
          };
        }
      } else if (w === 0 && r > 0) {
        if (!bodyweightBestSet || r > bodyweightBestSet.reps) {
          bodyweightBestSet = {
            weightKg: 0,
            reps: r,
            rpe: setRpe,
            estimated1RM: 0,
          };
        }
      }
    }

    entries.push({
      sessionId: session.id,
      date: session.date,
      createdAt: session.createdAt,
      workoutName: session.gymWorkout.name || 'Kuntosalitreeni',
      sessionRpe: session.rpe,
      sets: completedSets,
      totalVolume: Math.round(totalVolume),
      bestEstimated1RM,
      heaviestWeight,
      heaviestSet,
      topSet: topSet ?? bodyweightBestSet,
      bestSetVolume: Math.round(bestSetVolume),
    });
  }

  // Chronological ascending order (oldest -> newest) for charts
  return entries.sort((a, b) =>
    a.date !== b.date ? a.date.localeCompare(b.date) : a.createdAt.localeCompare(b.createdAt)
  );
}

export interface ExerciseRecords {
  bestEstimated1RM: { value: number; date: string; weightKg: number; reps: number } | null;
  heaviestSet: { weightKg: number; reps: number; date: string } | null;
  bestSetVolume: { volume: number; weightKg: number; reps: number; date: string } | null;
  bestSessionVolume: { volume: number; date: string } | null;
  totalSessions: number;
  totalSets: number;
}

export function getExerciseRecords(history: ExerciseHistoryEntry[]): ExerciseRecords {
  let bestEstimated1RM: ExerciseRecords['bestEstimated1RM'] = null;
  let heaviestSet: ExerciseRecords['heaviestSet'] = null;
  let bestSetVolume: ExerciseRecords['bestSetVolume'] = null;
  let bestSessionVolume: ExerciseRecords['bestSessionVolume'] = null;
  let totalSets = 0;

  for (const entry of history) {
    totalSets += entry.sets.length;

    if (entry.totalVolume > 0 && (!bestSessionVolume || entry.totalVolume > bestSessionVolume.volume)) {
      bestSessionVolume = { volume: entry.totalVolume, date: entry.date };
    }

    for (const set of entry.sets) {
      if (set.type === 'warmup') continue;
      const w = set.weightKg ?? 0;
      const r = set.reps ?? 0;
      if (w <= 0 || r <= 0) continue;

      const est = estimateOneRepMax(w, r);
      if (!bestEstimated1RM || est > bestEstimated1RM.value) {
        bestEstimated1RM = { value: est, date: entry.date, weightKg: w, reps: r };
      }

      if (
        !heaviestSet ||
        w > heaviestSet.weightKg ||
        (w === heaviestSet.weightKg && r > heaviestSet.reps)
      ) {
        heaviestSet = { weightKg: w, reps: r, date: entry.date };
      }

      const setVol = Math.round(w * r * 10) / 10;
      if (!bestSetVolume || setVol > bestSetVolume.volume) {
        bestSetVolume = { volume: setVol, weightKg: w, reps: r, date: entry.date };
      }
    }
  }

  return {
    bestEstimated1RM,
    heaviestSet,
    bestSetVolume,
    bestSessionVolume,
    totalSessions: history.length,
    totalSets,
  };
}

export interface GymExerciseSummary {
  sessions: number;
  best1RM: number;
}

/**
 * Single O(S) pass over all sessions to compute `{ sessions, best1RM }` for every exercise ID.
 */
export function getGymExerciseSummaries(
  sessions: TrainingSession[]
): Map<string, GymExerciseSummary> {
  const summaryMap = new Map<string, GymExerciseSummary>();

  for (const session of sessions) {
    if (!session.gymWorkout) continue;
    const seenWithCompleted = new Set<string>();

    for (const ex of session.gymWorkout.exercises) {
      let hasCompleted = false;
      let sessionBest1RM = 0;

      for (const set of ex.sets) {
        if (!set.completed) continue;
        hasCompleted = true;
        if (set.type === 'warmup') continue;
        const w = set.weightKg ?? 0;
        const r = set.reps ?? 0;
        if (w > 0 && r > 0) {
          const est = estimateOneRepMax(w, r);
          if (est > sessionBest1RM) sessionBest1RM = est;
        }
      }

      if (!hasCompleted) continue;

      let entry = summaryMap.get(ex.exerciseId);
      if (!entry) {
        entry = { sessions: 0, best1RM: 0 };
        summaryMap.set(ex.exerciseId, entry);
      }
      if (!seenWithCompleted.has(ex.exerciseId)) {
        seenWithCompleted.add(ex.exerciseId);
        entry.sessions += 1;
      }
      if (sessionBest1RM > entry.best1RM) {
        entry.best1RM = sessionBest1RM;
      }
    }
  }

  return summaryMap;
}

/**
 * Sorts gym sessions at most once and finds the most recent completed sets for each requested exercise ID.
 */
export function getPreviousExerciseSetsMap(
  sessions: TrainingSession[],
  exerciseIds: Iterable<string>,
  excludeSessionId?: string
): Map<string, GymSet[]> {
  const result = new Map<string, GymSet[]>();
  const pending = new Set<string>();
  for (const id of exerciseIds) {
    if (id) pending.add(id);
  }
  if (pending.size === 0) return result;

  const sorted = sessions
    .filter((s) => s.id !== excludeSessionId && Boolean(s.gymWorkout))
    .sort((a, b) =>
      b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
    );

  for (const session of sorted) {
    if (pending.size === 0) break;
    const exercises = session.gymWorkout?.exercises;
    if (!exercises) continue;
    for (const ex of exercises) {
      if (!pending.has(ex.exerciseId)) continue;
      const completed = ex.sets.filter((s) => s.completed);
      if (completed.length > 0) {
        result.set(ex.exerciseId, completed);
        pending.delete(ex.exerciseId);
      }
    }
  }

  return result;
}

export function getPreviousExerciseSets(
  sessions: TrainingSession[],
  exerciseId: string,
  excludeSessionId?: string
): GymSet[] {
  return getPreviousExerciseSetsMap(sessions, [exerciseId], excludeSessionId).get(exerciseId) ?? [];
}

export interface WorkoutPR {
  exerciseId: string;
  exerciseName: string;
  kind: '1rm' | 'weight' | 'volume';
  value: number;
  label: string;
}

export function detectWorkoutPRs(
  workout: GymWorkoutData,
  sessions: TrainingSession[],
  excludeSessionId?: string
): WorkoutPR[] {
  const prs: WorkoutPR[] = [];
  const otherSessions = sessions.filter((s) => s.id !== excludeSessionId);

  // Group duplicate exercise blocks within the same workout by exerciseId
  const grouped = new Map<string, { exerciseId: string; exerciseName: string; sets: GymSet[] }>();
  for (const exercise of workout.exercises) {
    const existing = grouped.get(exercise.exerciseId);
    if (existing) {
      existing.sets.push(...exercise.sets);
    } else {
      grouped.set(exercise.exerciseId, {
        exerciseId: exercise.exerciseId,
        exerciseName: exercise.exerciseName,
        sets: [...exercise.sets],
      });
    }
  }

  for (const exercise of grouped.values()) {
    const workingSets = exercise.sets.filter(
      (s) => s.completed && s.type !== 'warmup' && (s.weightKg ?? 0) > 0 && (s.reps ?? 0) > 0
    );
    if (workingSets.length === 0) continue;

    const prevHistory = getExerciseHistory(otherSessions, exercise.exerciseId).filter(
      (entry) => entry.topSet !== null
    );
    if (prevHistory.length === 0) continue; // Only highlight PRs when beating an existing working-set baseline

    const prevRecords = getExerciseRecords(prevHistory);

    let currentBest1RM = 0;
    let currentHeaviest = 0;
    let currentVolume = 0;
    for (const s of exercise.sets) {
      currentVolume += calculateSetVolume(s);
      if (s.completed && s.type !== 'warmup' && (s.weightKg ?? 0) > 0 && (s.reps ?? 0) > 0) {
        const est = estimateOneRepMax(s.weightKg!, s.reps!);
        if (est > currentBest1RM) currentBest1RM = est;
        if (s.weightKg! > currentHeaviest) currentHeaviest = s.weightKg!;
      }
    }

    if (prevRecords.bestEstimated1RM && currentBest1RM > prevRecords.bestEstimated1RM.value) {
      prs.push({
        exerciseId: exercise.exerciseId,
        exerciseName: exercise.exerciseName,
        kind: '1rm',
        value: currentBest1RM,
        label: `1RM ${currentBest1RM} kg`,
      });
    } else if (prevRecords.heaviestSet && currentHeaviest > prevRecords.heaviestSet.weightKg) {
      prs.push({
        exerciseId: exercise.exerciseId,
        exerciseName: exercise.exerciseName,
        kind: 'weight',
        value: currentHeaviest,
        label: `Ennätyspaino ${currentHeaviest} kg`,
      });
    } else if (
      prevRecords.bestSessionVolume &&
      Math.round(currentVolume) > prevRecords.bestSessionVolume.volume
    ) {
      prs.push({
        exerciseId: exercise.exerciseId,
        exerciseName: exercise.exerciseName,
        kind: 'volume',
        value: Math.round(currentVolume),
        label: `Volyymi ${Math.round(currentVolume).toLocaleString('fi-FI')} kg`,
      });
    }
  }

  return prs;
}

export interface WeeklyGymVolumePoint {
  weekStart: string;
  label: string;
  totalVolumeKg: number;
  sessions: number;
  completedSets: number;
}

export function getWeeklyGymVolumeTrend(
  sessions: TrainingSession[],
  weeks: number = 8,
  now: Date = new Date()
): WeeklyGymVolumePoint[] {
  const currentMonday = getWeekStartMonday(now);
  const startMonday = addDays(currentMonday, -(weeks - 1) * 7);

  const buckets = new Map<string, WeeklyGymVolumePoint>();
  for (let i = 0; i < weeks; i += 1) {
    const monday = addDays(startMonday, i * 7);
    const key = toISODate(monday);
    buckets.set(key, {
      weekStart: key,
      label: `${monday.getDate()}.${monday.getMonth() + 1}.`,
      totalVolumeKg: 0,
      sessions: 0,
      completedSets: 0,
    });
  }

  for (const session of sessions) {
    if (!isGymSession(session) || !session.gymWorkout) continue;
    const mondayKey = toISODate(getWeekStartMonday(parseISODate(session.date)));
    const bucket = buckets.get(mondayKey);
    if (!bucket) continue;
    bucket.sessions += 1;
    bucket.totalVolumeKg += calculateWorkoutVolume(session.gymWorkout);
    bucket.completedSets += countCompletedSets(session.gymWorkout);
  }

  return Array.from(buckets.values());
}

export function getPinnedOrTopGymExercises(
  sessions: TrainingSession[],
  pinnedIds: string[] | undefined,
  allExercises: GymExercise[],
  fallbackCount: number = 3
): GymExercise[] {
  const byId = new Map(allExercises.map((ex) => [ex.id, ex]));
  if (pinnedIds && pinnedIds.length > 0) {
    const resolved = pinnedIds
      .map((id) => byId.get(id))
      .filter((ex): ex is GymExercise => Boolean(ex));
    if (resolved.length > 0) {
      return resolved.slice(0, MAX_PINNED_GYM_EXERCISES);
    }
  }

  const frequency = new Map<string, number>();
  for (const session of sessions) {
    if (!session.gymWorkout) continue;
    for (const ex of session.gymWorkout.exercises) {
      if (ex.sets.some((s) => s.completed)) {
        frequency.set(ex.exerciseId, (frequency.get(ex.exerciseId) ?? 0) + 1);
      }
    }
  }

  const sortedIds = Array.from(frequency.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);

  const result: GymExercise[] = [];
  for (const id of sortedIds) {
    const found = byId.get(id);
    if (found) {
      result.push(found);
      if (result.length >= fallbackCount) break;
    }
  }
  return result;
}

const BUILTIN_MOVEMENT_PATTERNS: Record<string, MovementPattern> = {
  // Alakroppa
  'ex-back-squat': 'lower',
  'ex-front-squat': 'lower',
  'ex-zercher-squat': 'lower',
  'ex-rdl': 'lower',
  'ex-bulgarian-split-squat': 'lower',
  'ex-leg-press': 'lower',
  'ex-hip-thrust': 'lower',
  'ex-leg-curl': 'lower',
  'ex-leg-extension': 'lower',
  'ex-calf-raise': 'lower',
  'ex-deadlift': 'lower',
  'ex-trap-bar-deadlift': 'lower',
  'ex-kb-swing': 'lower',
  'ex-box-jump': 'lower',
  'ex-sled-push': 'lower',
  // Työntävät
  'ex-bench-press': 'push',
  'ex-incline-bench': 'push',
  'ex-incline-db-press': 'push',
  'ex-dips': 'push',
  'ex-push-up': 'push',
  'ex-cable-fly': 'push',
  'ex-ohp': 'push',
  'ex-db-shoulder-press': 'push',
  'ex-landmine-press': 'push',
  'ex-lateral-raise': 'push',
  'ex-triceps-pushdown': 'push',
  'ex-skullcrusher': 'push',
  'ex-clean-and-press': 'push',
  // Vetävät
  'ex-pull-up': 'pull',
  'ex-weighted-pull-up': 'pull',
  'ex-barbell-row': 'pull',
  'ex-db-row': 'pull',
  'ex-chest-supported-row': 'pull',
  'ex-t-bar-row': 'pull',
  'ex-lat-pulldown': 'pull',
  'ex-seated-cable-row': 'pull',
  'ex-face-pull': 'pull',
  'ex-rear-delt-fly': 'pull',
  'ex-barbell-curl': 'pull',
  'ex-hammer-curl': 'pull',
  // Keskivartalo
  'ex-hanging-leg-raise': 'core',
  'ex-pallof-press': 'core',
  'ex-ab-wheel': 'core',
  'ex-cable-crunch': 'core',
  'ex-russian-twist': 'core',
  'ex-plank': 'core',
  'ex-turkish-getup': 'core',
  // Muu
  'ex-farmers-walk': 'other',
};

const LOWER_NAME_RE =
  /squat|kyykky|deadlift|maastaveto|mave|\brdl\b|lunge|askelkyykky|hip thrust|lantionnosto|leg press|jalkapr[äa]ssi|leg curl|reisikoukistus|leg extension|reiden ojennus|calf|pohje|sled|kelkka|box jump|swing|heilautus/i;
const PUSH_NAME_RE =
  /bench|penkki|press|punnerrus|\bohp\b|dip|push-?up|etunojapunnerrus|\bfly\b|tricep|ojentaja|skullcrusher|ranskalainen|lateral raise|vipunosto/i;
const PULL_NAME_RE =
  /row|soutu|pull-?up|chin-?up|leuanveto|pulldown|yl[äa]talja|alatalja|face pull|rear delt|takaolkap[äa]{2}|curl|hauis|shrug/i;
const CORE_NAME_RE =
  /plank|lankku|crunch|rutistus|vatsa|\bab\b|core|keskivartalo|pallof|leg raise|jalkojen nosto|russian twist|rollout|voimapy[öo]r[äa]|get-?up/i;

export function classifyMovementPattern(
  exerciseId: string,
  exerciseName: string,
  exerciseMap?: Map<string, GymExercise>
): MovementPattern {
  const builtin = BUILTIN_MOVEMENT_PATTERNS[exerciseId];
  if (builtin) return builtin;

  const trimmedName = exerciseName.trim();
  if (LOWER_NAME_RE.test(trimmedName)) return 'lower';
  if (CORE_NAME_RE.test(trimmedName)) return 'core';
  if (PULL_NAME_RE.test(trimmedName)) return 'pull';
  if (PUSH_NAME_RE.test(trimmedName)) return 'push';

  const mg = exerciseMap?.get(exerciseId)?.muscleGroup;
  if (mg === 'legs') return 'lower';
  if (mg === 'chest' || mg === 'shoulders') return 'push';
  if (mg === 'back') return 'pull';
  if (mg === 'core') return 'core';

  return 'other';
}

export interface StrengthPeriodSummary {
  sessions: number;
  hardSets: number;
  completedWorkingSets: number;
  totalVolumeKg: number;
  avgRpe: number | null;
  rpeSessionCount: number;
  weeksInRange: number;
  sessionsPerWeek: number;
  hardSetsPerWeek: number;
  prCount: number;
  prExerciseCount: number;
  latestPrExerciseName: string | null;
}

interface ExercisePrBaseline {
  hasBaseline: boolean;
  best1RM: number;
  heaviestWeight: number;
  bestRepsAtWeight: Map<number, number>;
}

function getWeeksInRange(
  filteredGymSessions: TrainingSession[],
  range: TimeRange,
  now: Date
): number {
  if (range === '7d') return 1;
  if (range === '30d') return 30 / 7;
  if (range === '90d') return 90 / 7;
  if (filteredGymSessions.length === 0) return 1;

  let earliest = filteredGymSessions[0].date;
  for (const s of filteredGymSessions) {
    if (s.date < earliest) earliest = s.date;
  }
  const spanDays = Math.max(0, diffDays(earliest, now)) + 1;
  return Math.max(1, spanDays / 7);
}

export function summarizeStrengthPeriod(
  allGymSessions: TrainingSession[],
  filteredGymSessions: TrainingSession[],
  range: TimeRange,
  now: Date = new Date()
): StrengthPeriodSummary {
  let hardSets = 0;
  let completedWorkingSets = 0;
  let totalVolumeKg = 0;
  let rpeSum = 0;
  let rpeSessionCount = 0;

  const filteredIds = new Set(filteredGymSessions.map((s) => s.id));

  for (const session of filteredGymSessions) {
    if (typeof session.rpe === 'number' && Number.isFinite(session.rpe) && session.rpe > 0) {
      rpeSum += session.rpe;
      rpeSessionCount += 1;
    }
    if (!session.gymWorkout) continue;

    totalVolumeKg += calculateWorkoutVolume(session.gymWorkout);
    for (const exercise of session.gymWorkout.exercises) {
      for (const set of exercise.sets) {
        if (!set.completed || set.type === 'warmup') continue;
        completedWorkingSets += 1;
        if (isHardWorkingSet(set, session.rpe)) {
          hardSets += 1;
        }
      }
    }
  }

  // Chronological PR detection across all gym history (requires existing baseline)
  const chronological = [...allGymSessions].sort((a, b) =>
    a.date !== b.date ? a.date.localeCompare(b.date) : a.createdAt.localeCompare(b.createdAt)
  );
  const baselines = new Map<string, ExercisePrBaseline>();
  let prCount = 0;
  const prExerciseIds = new Set<string>();
  let latestPrExerciseName: string | null = null;

  for (const session of chronological) {
    if (!session.gymWorkout) continue;
    const isTargetSession = filteredIds.has(session.id);

    // Group sets by exerciseId within this session so duplicate exercises are evaluated together
    const byExercise = new Map<string, { name: string; sets: GymSet[] }>();
    for (const ex of session.gymWorkout.exercises) {
      const working = ex.sets.filter(
        (s) => s.completed && s.type !== 'warmup' && (s.reps ?? 0) > 0
      );
      if (working.length === 0) continue;
      const existing = byExercise.get(ex.exerciseId);
      if (existing) {
        existing.sets.push(...working);
      } else {
        byExercise.set(ex.exerciseId, { name: ex.exerciseName, sets: [...working] });
      }
    }

    for (const [exerciseId, group] of byExercise.entries()) {
      let best1RM = 0;
      let heaviestWeight = 0;
      const sessionRepsAtWeight = new Map<number, number>();

      for (const s of group.sets) {
        const w = s.weightKg ?? 0;
        const r = s.reps ?? 0;
        if (r <= 0) continue;

        const prevAtW = sessionRepsAtWeight.get(w) ?? 0;
        if (r > prevAtW) sessionRepsAtWeight.set(w, r);

        if (w > 0) {
          const est = estimateOneRepMax(w, r);
          if (est > best1RM) best1RM = est;
          if (w > heaviestWeight) heaviestWeight = w;
        }
      }

      const base = baselines.get(exerciseId);
      if (!base) {
        baselines.set(exerciseId, {
          hasBaseline: true,
          best1RM,
          heaviestWeight,
          bestRepsAtWeight: sessionRepsAtWeight,
        });
        continue;
      }

      let beat1RM = best1RM > base.best1RM;
      let beatWeight = heaviestWeight > base.heaviestWeight;
      let beatRepsAtSameWeight = false;
      for (const [w, r] of sessionRepsAtWeight.entries()) {
        const prevMaxReps = base.bestRepsAtWeight.get(w);
        if (prevMaxReps !== undefined && r > prevMaxReps) {
          beatRepsAtSameWeight = true;
        }
      }

      if ((beat1RM || beatWeight || beatRepsAtSameWeight) && isTargetSession) {
        prCount += 1;
        prExerciseIds.add(exerciseId);
        latestPrExerciseName = group.name;
      }

      if (best1RM > base.best1RM) base.best1RM = best1RM;
      if (heaviestWeight > base.heaviestWeight) base.heaviestWeight = heaviestWeight;
      for (const [w, r] of sessionRepsAtWeight.entries()) {
        const prevMaxReps = base.bestRepsAtWeight.get(w) ?? 0;
        if (r > prevMaxReps) base.bestRepsAtWeight.set(w, r);
      }
    }
  }

  const weeksInRange = getWeeksInRange(filteredGymSessions, range, now);
  const avgRpe =
    rpeSessionCount > 0 ? Math.round((rpeSum / rpeSessionCount) * 10) / 10 : null;

  return {
    sessions: filteredGymSessions.length,
    hardSets,
    completedWorkingSets,
    totalVolumeKg,
    avgRpe,
    rpeSessionCount,
    weeksInRange,
    sessionsPerWeek: Math.round((filteredGymSessions.length / weeksInRange) * 10) / 10,
    hardSetsPerWeek: Math.round((hardSets / weeksInRange) * 10) / 10,
    prCount,
    prExerciseCount: prExerciseIds.size,
    latestPrExerciseName,
  };
}

export interface StrengthFatigueInterpretation {
  label: string;
  tone: 'neutral' | 'positive' | 'warn' | 'danger';
  isFatigueWarning: boolean;
}

export interface StrengthComparison {
  hasEnoughData: boolean;
  sessionsPct: number | null;
  hardSetsPct: number | null;
  avgRpeDiff: number | null;
  prDiff: number | null;
  fatigueInterpretation: StrengthFatigueInterpretation;
}

export function calculateStrengthComparison(
  current: StrengthPeriodSummary,
  previous: StrengthPeriodSummary | null,
  range: TimeRange
): StrengthComparison {
  const avgRpeDiff =
    current.avgRpe !== null && previous !== null && previous.avgRpe !== null
      ? Math.round((current.avgRpe - previous.avgRpe) * 10) / 10
      : null;

  let fatigueInterpretation: StrengthFatigueInterpretation;
  if (current.avgRpe === null) {
    fatigueInterpretation = {
      label: 'Ei RPE-merkintöjä',
      tone: 'neutral',
      isFatigueWarning: false,
    };
  } else if (
    current.sessions >= 2 &&
    previous !== null &&
    previous.sessions >= 2 &&
    avgRpeDiff !== null &&
    avgRpeDiff >= 0.4 &&
    (current.totalVolumeKg <= previous.totalVolumeKg * 1.05 ||
      current.hardSets <= previous.hardSets)
  ) {
    fatigueInterpretation = {
      label: 'Väsymysmerkki · RPE nousee',
      tone: 'danger',
      isFatigueWarning: true,
    };
  } else if (
    current.sessions >= 2 &&
    previous !== null &&
    previous.sessions >= 2 &&
    avgRpeDiff !== null &&
    avgRpeDiff <= 0.1 &&
    (current.totalVolumeKg > previous.totalVolumeKg * 1.05 ||
      current.hardSets > previous.hardSets)
  ) {
    fatigueInterpretation = {
      label: 'Hyvä vaste · Hallittu',
      tone: 'positive',
      isFatigueWarning: false,
    };
  } else if (current.avgRpe < 6.5) {
    fatigueInterpretation = {
      label: 'Kevyt · Palauttava',
      tone: 'neutral',
      isFatigueWarning: false,
    };
  } else if (current.avgRpe < 8.0) {
    fatigueInterpretation = {
      label: 'Hallittu stimulus',
      tone: 'neutral',
      isFatigueWarning: false,
    };
  } else if (current.avgRpe < 9.0) {
    fatigueInterpretation = {
      label: 'Kova kuormitus',
      tone: 'warn',
      isFatigueWarning: false,
    };
  } else {
    fatigueInterpretation = {
      label: 'Maksimaalinen · Seuraa',
      tone: 'danger',
      isFatigueWarning: false,
    };
  }

  const hasEnoughData =
    range !== 'all' &&
    current.sessions >= 2 &&
    previous !== null &&
    previous.sessions >= 1;

  if (!hasEnoughData || !previous) {
    return {
      hasEnoughData: false,
      sessionsPct: null,
      hardSetsPct: null,
      avgRpeDiff: null,
      prDiff: null,
      fatigueInterpretation,
    };
  }

  const sessionsPct =
    previous.sessions > 0
      ? Math.round(((current.sessions - previous.sessions) / previous.sessions) * 100)
      : null;
  const hardSetsPct =
    previous.hardSets > 0
      ? Math.round(((current.hardSets - previous.hardSets) / previous.hardSets) * 100)
      : null;
  const prDiff = current.prCount - previous.prCount;

  return {
    hasEnoughData: true,
    sessionsPct,
    hardSetsPct,
    avgRpeDiff,
    prDiff,
    fatigueInterpretation,
  };
}

export interface ExerciseOverloadRow {
  exercise: GymExercise;
  historyCount: number;
  latestDate: string | null;
  daysSince: number | null;
  relativeDateLabel: string;
  topSet: TopSetSummary | null;
  delta: {
    label: string;
    tone: 'up' | 'neutral' | 'warn';
  } | null;
  status: {
    kind: 'pr' | 'rising' | 'plateau' | 'none';
    label: string;
  };
}

function formatWeightCompact(weightKg: number): string {
  const rounded = Math.round(weightKg * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : formatDecimalFi(rounded, 1);
}

function formatRpeCompact(rpe: number): string {
  const rounded = Math.round(rpe * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : formatDecimalFi(rounded, 1);
}

function isImprovedEntry(curr: ExerciseHistoryEntry, prev: ExerciseHistoryEntry): boolean {
  if (curr.bestEstimated1RM > prev.bestEstimated1RM) return true;
  if (curr.heaviestWeight > prev.heaviestWeight) return true;
  const cTop = curr.topSet;
  const pTop = prev.topSet;
  if (!cTop || !pTop) return false;
  if (cTop.weightKg === pTop.weightKg && cTop.reps > pTop.reps) return true;
  if (
    cTop.weightKg === pTop.weightKg &&
    cTop.reps === pTop.reps &&
    cTop.rpe !== null &&
    pTop.rpe !== null &&
    cTop.rpe < pTop.rpe
  ) {
    return true;
  }
  return false;
}

function didBeatPriorAllTime(
  latest: ExerciseHistoryEntry,
  priorEntries: ExerciseHistoryEntry[]
): boolean {
  const workingPrior = priorEntries.filter((entry) => entry.topSet !== null);
  if (workingPrior.length === 0) return false;

  let priorBest1RM = 0;
  let priorHeaviest = 0;
  const priorRepsAtWeight = new Map<number, number>();

  for (const entry of workingPrior) {
    if (entry.bestEstimated1RM > priorBest1RM) priorBest1RM = entry.bestEstimated1RM;
    if (entry.heaviestWeight > priorHeaviest) priorHeaviest = entry.heaviestWeight;
    for (const set of entry.sets) {
      if (!set.completed || set.type === 'warmup') continue;
      const w = set.weightKg ?? 0;
      const r = set.reps ?? 0;
      if (r <= 0) continue;
      const prevR = priorRepsAtWeight.get(w) ?? 0;
      if (r > prevR) priorRepsAtWeight.set(w, r);
    }
  }

  if (latest.bestEstimated1RM > priorBest1RM) return true;
  if (latest.heaviestWeight > priorHeaviest) return true;

  for (const set of latest.sets) {
    if (!set.completed || set.type === 'warmup') continue;
    const w = set.weightKg ?? 0;
    const r = set.reps ?? 0;
    if (r <= 0) continue;
    const prevR = priorRepsAtWeight.get(w);
    if (prevR !== undefined && r > prevR) return true;
  }

  return false;
}

export function getExerciseOverloadRow(
  allGymSessions: TrainingSession[],
  exercise: GymExercise,
  now: Date = new Date()
): ExerciseOverloadRow {
  const allHistory = getExerciseHistory(allGymSessions, exercise.id);
  const history = allHistory.filter((entry) => entry.topSet !== null);
  if (history.length === 0) {
    if (allHistory.length === 0) {
      return {
        exercise,
        historyCount: 0,
        latestDate: null,
        daysSince: null,
        relativeDateLabel: 'Ei kirjauksia',
        topSet: null,
        delta: null,
        status: { kind: 'none', label: '' },
      };
    }
    const latestWarmup = allHistory[allHistory.length - 1];
    const warmupDaysSince = Math.max(0, diffDays(latestWarmup.date, now));
    const warmupRelDate =
      warmupDaysSince === 0
        ? 'Tänään'
        : warmupDaysSince === 1
          ? 'Eilen'
          : warmupDaysSince <= 29
            ? `${warmupDaysSince} pv sitten`
            : `${parseISODate(latestWarmup.date).getDate()}.${parseISODate(latestWarmup.date).getMonth() + 1}.`;
    return {
      exercise,
      historyCount: allHistory.length,
      latestDate: latestWarmup.date,
      daysSince: warmupDaysSince,
      relativeDateLabel: warmupRelDate,
      topSet: null,
      delta: null,
      status: { kind: 'none', label: '' },
    };
  }

  const latest = history[history.length - 1];
  const prev = history.length >= 2 ? history[history.length - 2] : null;
  const daysSince = Math.max(0, diffDays(latest.date, now));

  let relativeDateLabel: string;
  if (daysSince === 0) {
    relativeDateLabel = 'Tänään';
  } else if (daysSince === 1) {
    relativeDateLabel = 'Eilen';
  } else if (daysSince <= 29) {
    relativeDateLabel = `${daysSince} pv sitten`;
  } else {
    const d = parseISODate(latest.date);
    relativeDateLabel = `${d.getDate()}.${d.getMonth() + 1}.`;
  }

  let delta: ExerciseOverloadRow['delta'] = null;
  if (!prev) {
    delta = { label: 'Uusi', tone: 'neutral' };
  } else if (latest.topSet && prev.topSet) {
    const wDiff = Math.round((latest.topSet.weightKg - prev.topSet.weightKg) * 10) / 10;
    const rDiff = latest.topSet.reps - prev.topSet.reps;
    const rpeDiff =
      latest.topSet.rpe !== null && prev.topSet.rpe !== null
        ? Math.round((latest.topSet.rpe - prev.topSet.rpe) * 10) / 10
        : null;

    if (wDiff > 0) {
      delta = { label: `+${formatWeightCompact(wDiff)} kg`, tone: 'up' };
    } else if (wDiff < 0) {
      delta = { label: `−${formatWeightCompact(Math.abs(wDiff))} kg`, tone: 'warn' };
    } else if (rDiff > 0) {
      delta = {
        label: `+${rDiff} ${rDiff === 1 ? 'toisto' : 'toistoa'}`,
        tone: 'up',
      };
    } else if (rDiff < 0) {
      delta = {
        label: `−${Math.abs(rDiff)} ${Math.abs(rDiff) === 1 ? 'toisto' : 'toistoa'}`,
        tone: 'warn',
      };
    } else if (rpeDiff !== null && rpeDiff < 0) {
      delta = { label: `−${formatRpeCompact(Math.abs(rpeDiff))} RPE`, tone: 'up' };
    } else if (rpeDiff !== null && rpeDiff > 0) {
      delta = { label: `+${formatRpeCompact(rpeDiff)} RPE`, tone: 'warn' };
    } else {
      delta = { label: '±0', tone: 'neutral' };
    }
  } else {
    delta = { label: '±0', tone: 'neutral' };
  }

  let status: ExerciseOverloadRow['status'] = { kind: 'none', label: '' };
  if (prev) {
    if (didBeatPriorAllTime(latest, history.slice(0, -1))) {
      status = { kind: 'pr', label: 'PR' };
    } else if (isImprovedEntry(latest, prev)) {
      status = { kind: 'rising', label: 'Nousussa' };
    } else {
      let streak = 1;
      for (let i = history.length - 1; i >= 1; i -= 1) {
        if (!isImprovedEntry(history[i], history[i - 1])) {
          streak += 1;
        } else {
          break;
        }
      }
      if (streak >= 2) {
        status = { kind: 'plateau', label: `Tasanne · ${streak} krt` };
      }
    }
  }

  return {
    exercise,
    historyCount: history.length,
    latestDate: latest.date,
    daysSince,
    relativeDateLabel,
    topSet: latest.topSet,
    delta,
    status,
  };
}

export interface WeeklyGymLoadPoint {
  weekStart: string;
  label: string;
  isCurrentWeek: boolean;
  sessions: number;
  totalVolumeKg: number;
  totalHardSets: number;
  lower: number;
  push: number;
  pull: number;
  core: number;
  other: number;
}

export interface WeeklyGymLoadTrend {
  points: WeeklyGymLoadPoint[];
  avgHardSets: number;
  avgVolumeKg: number;
}

export function getWeeklyGymLoadTrend(
  sessions: TrainingSession[],
  exerciseMap: Map<string, GymExercise>,
  weeks: number = 8,
  now: Date = new Date()
): WeeklyGymLoadTrend {
  const currentMonday = getWeekStartMonday(now);
  const currentMondayKey = toISODate(currentMonday);
  const startMonday = addDays(currentMonday, -(weeks - 1) * 7);

  const buckets = new Map<string, WeeklyGymLoadPoint>();
  for (let i = 0; i < weeks; i += 1) {
    const monday = addDays(startMonday, i * 7);
    const key = toISODate(monday);
    buckets.set(key, {
      weekStart: key,
      label: `${monday.getDate()}.${monday.getMonth() + 1}.`,
      isCurrentWeek: key === currentMondayKey,
      sessions: 0,
      totalVolumeKg: 0,
      totalHardSets: 0,
      lower: 0,
      push: 0,
      pull: 0,
      core: 0,
      other: 0,
    });
  }

  for (const session of sessions) {
    if (!isGymSession(session) || !session.gymWorkout) continue;
    const mondayKey = toISODate(getWeekStartMonday(parseISODate(session.date)));
    const bucket = buckets.get(mondayKey);
    if (!bucket) continue;

    bucket.sessions += 1;
    bucket.totalVolumeKg += calculateWorkoutVolume(session.gymWorkout);

    for (const ex of session.gymWorkout.exercises) {
      const pattern = classifyMovementPattern(ex.exerciseId, ex.exerciseName, exerciseMap);
      for (const set of ex.sets) {
        if (isHardWorkingSet(set, session.rpe)) {
          bucket[pattern] += 1;
          bucket.totalHardSets += 1;
        }
      }
    }
  }

  const points = Array.from(buckets.values());
  const completedWeeks = points.filter((p) => !p.isCurrentWeek);
  const avgDivisor = Math.max(1, completedWeeks.length);
  const avgHardSets =
    completedWeeks.length > 0
      ? Math.round((completedWeeks.reduce((acc, p) => acc + p.totalHardSets, 0) / avgDivisor) * 10) /
        10
      : 0;
  const avgVolumeKg =
    completedWeeks.length > 0
      ? Math.round(completedWeeks.reduce((acc, p) => acc + p.totalVolumeKg, 0) / avgDivisor)
      : 0;

  return { points, avgHardSets, avgVolumeKg };
}

export interface MovementPatternBalanceItem {
  pattern: MovementPattern;
  hardSets: number;
  percentage: number;
}

export type PushPullBalanceStatus =
  | 'balanced'
  | 'push_heavy'
  | 'pull_heavy'
  | 'missing_push'
  | 'missing_pull'
  | 'empty';

export interface MovementPatternBalance {
  items: MovementPatternBalanceItem[];
  totalHardSets: number;
  pushSets: number;
  pullSets: number;
  pushPullRatio: number | null;
  status: PushPullBalanceStatus;
}

export function getMovementPatternBalance(
  filteredGymSessions: TrainingSession[],
  exerciseMap: Map<string, GymExercise>
): MovementPatternBalance {
  const counts: Record<MovementPattern, number> = {
    lower: 0,
    push: 0,
    pull: 0,
    core: 0,
    other: 0,
  };

  let totalHardSets = 0;

  for (const session of filteredGymSessions) {
    if (!session.gymWorkout) continue;
    for (const ex of session.gymWorkout.exercises) {
      const pattern = classifyMovementPattern(ex.exerciseId, ex.exerciseName, exerciseMap);
      for (const set of ex.sets) {
        if (isHardWorkingSet(set, session.rpe)) {
          counts[pattern] += 1;
          totalHardSets += 1;
        }
      }
    }
  }

  const items: MovementPatternBalanceItem[] = MOVEMENT_PATTERN_ORDER.map((pattern) => ({
    pattern,
    hardSets: counts[pattern],
    percentage: totalHardSets > 0 ? Math.round((counts[pattern] / totalHardSets) * 100) : 0,
  }));

  const pushSets = counts.push;
  const pullSets = counts.pull;
  let pushPullRatio: number | null = null;
  let status: PushPullBalanceStatus = 'empty';

  if (pushSets === 0 && pullSets === 0) {
    status = 'empty';
  } else if (pushSets > 0 && pullSets === 0) {
    status = 'missing_pull';
  } else if (pullSets > 0 && pushSets === 0) {
    status = 'missing_push';
  } else {
    pushPullRatio = Math.round((pullSets / pushSets) * 10) / 10;
    if (pushPullRatio >= 0.8 && pushPullRatio <= 1.3) {
      status = 'balanced';
    } else if (pushPullRatio < 0.8) {
      status = 'push_heavy';
    } else {
      status = 'pull_heavy';
    }
  }

  return {
    items,
    totalHardSets,
    pushSets,
    pullSets,
    pushPullRatio,
    status,
  };
}
