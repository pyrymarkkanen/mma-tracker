import {
  GymExercise,
  GymSet,
  GymWorkoutData,
  TrainingSession,
} from '../types/training';
import { addDays, getWeekStartMonday, parseISODate, toISODate } from './analytics';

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

export interface ExerciseHistoryEntry {
  sessionId: string;
  date: string;
  createdAt: string;
  workoutName: string;
  sets: GymSet[];
  totalVolume: number;
  bestEstimated1RM: number;
  heaviestWeight: number;
  heaviestSet: { weightKg: number; reps: number } | null;
  bestSetVolume: number;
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

    for (const set of completedSets) {
      const vol = calculateSetVolume(set);
      totalVolume += vol;

      if (set.type === 'warmup') continue;

      const w = set.weightKg ?? 0;
      const r = set.reps ?? 0;
      if (w > 0 && r > 0) {
        const est = estimateOneRepMax(w, r);
        if (est > bestEstimated1RM) bestEstimated1RM = est;

        if (w > heaviestWeight || (w === heaviestWeight && r > (heaviestSet?.reps ?? 0))) {
          heaviestWeight = w;
          heaviestSet = { weightKg: w, reps: r };
        }
        if (vol > bestSetVolume) bestSetVolume = vol;
      }
    }

    entries.push({
      sessionId: session.id,
      date: session.date,
      createdAt: session.createdAt,
      workoutName: session.gymWorkout.name || 'Kuntosalitreeni',
      sets: completedSets,
      totalVolume: Math.round(totalVolume),
      bestEstimated1RM,
      heaviestWeight,
      heaviestSet,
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

export function getPreviousExerciseSets(
  sessions: TrainingSession[],
  exerciseId: string,
  excludeSessionId?: string
): GymSet[] {
  const sorted = [...sessions]
    .filter((s) => s.id !== excludeSessionId && Boolean(s.gymWorkout))
    .sort((a, b) =>
      b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
    );

  for (const session of sorted) {
    const match = session.gymWorkout?.exercises.find(
      (ex) => ex.exerciseId === exerciseId && ex.sets.some((s) => s.completed)
    );
    if (match) {
      return match.sets.filter((s) => s.completed);
    }
  }
  return [];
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

  for (const exercise of workout.exercises) {
    const workingSets = exercise.sets.filter(
      (s) => s.completed && s.type !== 'warmup' && (s.weightKg ?? 0) > 0 && (s.reps ?? 0) > 0
    );
    if (workingSets.length === 0) continue;

    const prevHistory = getExerciseHistory(otherSessions, exercise.exerciseId);
    if (prevHistory.length === 0) continue; // Only highlight PRs when beating an existing baseline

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
