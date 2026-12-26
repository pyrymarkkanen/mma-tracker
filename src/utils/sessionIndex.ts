import { GymSet, TrainingSession } from '../types/training';

export interface SessionMeta {
  dayIndex: number;
  weekStartIso: string;
  load: number;
  isGym: boolean;
  workoutVolume: number;
  completedSets: number;
}

export interface SessionIndex {
  sessionsDesc: TrainingSession[];
  gymSessionsDesc: TrainingSession[];
  gymSessionsAsc: TrainingSession[];
  metaById: Map<string, SessionMeta>;
}

export interface IndexedTopSetSummary {
  weightKg: number;
  reps: number;
  rpe: number | null;
  estimated1RM: number;
}

export interface IndexedExerciseHistoryEntry {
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
  topSet: IndexedTopSetSummary | null;
  bestSetVolume: number;
}

export interface SessionPrEvent {
  exerciseId: string;
  name: string;
}

export interface GymHistoryIndex {
  historyByExerciseId: Map<string, IndexedExerciseHistoryEntry[]>;
  prEventsBySessionId: Map<string, SessionPrEvent[]>;
  latestSetsByExerciseId: Map<string, GymSet[]>;
  best1RmByExerciseId: Map<string, number>;
  gymSessionsAsc: TrainingSession[];
}

interface ExercisePrBaseline {
  best1RM: number;
  heaviestWeight: number;
  bestRepsAtWeight: Map<number, number>;
}

const MAX_WEEK_START_CACHE = 4000;
const weekStartCache = new Map<string, string>();
const sessionIndexCache = new WeakMap<TrainingSession[], SessionIndex>();
const gymHistoryIndexCache = new WeakMap<TrainingSession[], GymHistoryIndex>();

/** Fast ASCII comparator for YYYY-MM-DD + ISO createdAt descending order. */
export function compareSessionsDesc(a: TrainingSession, b: TrainingSession): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return 0;
}

/** Fast ASCII comparator for YYYY-MM-DD + ISO createdAt ascending order. */
export function compareSessionsAsc(a: TrainingSession, b: TrainingSession): number {
  if (a.date !== b.date) return a.date > b.date ? 1 : -1;
  if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt ? 1 : -1;
  return 0;
}

function parseIsoParts(dateStr: string): { year: number; month: number; day: number } {
  if (dateStr.length >= 10 && dateStr.charCodeAt(4) === 45 && dateStr.charCodeAt(7) === 45) {
    const year =
      (dateStr.charCodeAt(0) - 48) * 1000 +
      (dateStr.charCodeAt(1) - 48) * 100 +
      (dateStr.charCodeAt(2) - 48) * 10 +
      (dateStr.charCodeAt(3) - 48);
    const month = (dateStr.charCodeAt(5) - 48) * 10 + (dateStr.charCodeAt(6) - 48);
    const day = (dateStr.charCodeAt(8) - 48) * 10 + (dateStr.charCodeAt(9) - 48);
    if (year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year: year || 1970, month: month || 1, day: day || 1 };
}

function formatIsoParts(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isoDateToDayIndexFast(dateStr: string): number {
  const { year, month, day } = parseIsoParts(dateStr);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

/** Cached mapping from local YYYY-MM-DD to its Monday YYYY-MM-DD key. */
export function getCachedWeekStartIso(dateStr: string): string {
  const cached = weekStartCache.get(dateStr);
  if (cached !== undefined) return cached;

  const { year, month, day } = parseIsoParts(dateStr);
  const d = new Date(year, month - 1, day);
  const dayOfWeek = d.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  d.setDate(d.getDate() + diffToMonday);
  const mondayIso = formatIsoParts(d);

  if (weekStartCache.size >= MAX_WEEK_START_CACHE) {
    weekStartCache.clear();
  }
  weekStartCache.set(dateStr, mondayIso);
  return mondayIso;
}

function computeOneRepMax(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) {
    return 0;
  }
  if (reps === 1) {
    return Math.round(weightKg * 10) / 10;
  }
  const cappedReps = Math.min(reps, 30);
  return Math.round(weightKg * (1 + cappedReps / 30) * 10) / 10;
}

function computeSetVolume(set: GymSet): number {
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

function getEffectiveRpe(set: GymSet, sessionRpe?: number | null): number | null {
  if (typeof set.rpe === 'number' && Number.isFinite(set.rpe) && set.rpe > 0) {
    return Math.round(set.rpe * 10) / 10;
  }
  if (typeof sessionRpe === 'number' && Number.isFinite(sessionRpe) && sessionRpe > 0) {
    return Math.round(sessionRpe * 10) / 10;
  }
  return null;
}

function isGym(session: TrainingSession): boolean {
  return Boolean(session.gymWorkout) || session.sessionTypes.includes('gym');
}

/**
 * Returns a WeakMap-cached canonical index for a `TrainingSession[]` array reference.
 * Never mutates the caller's array.
 */
export function getSessionIndex(sessions: TrainingSession[]): SessionIndex {
  const cached = sessionIndexCache.get(sessions);
  if (cached) return cached;

  let isAlreadyDesc = true;
  for (let i = 1; i < sessions.length; i += 1) {
    if (compareSessionsDesc(sessions[i - 1], sessions[i]) > 0) {
      isAlreadyDesc = false;
      break;
    }
  }

  const sessionsDesc = isAlreadyDesc ? sessions : [...sessions].sort(compareSessionsDesc);
  const gymSessionsDesc: TrainingSession[] = [];
  const metaById = new Map<string, SessionMeta>();

  for (let i = 0; i < sessionsDesc.length; i += 1) {
    const s = sessionsDesc[i];
    const gymFlag = isGym(s);
    let workoutVolume = 0;
    let completedSets = 0;

    if (s.gymWorkout) {
      let volAcc = 0;
      for (const ex of s.gymWorkout.exercises) {
        for (const set of ex.sets) {
          if (set.completed) {
            completedSets += 1;
            volAcc += computeSetVolume(set);
          }
        }
      }
      workoutVolume = Math.round(volAcc);
    }

    if (gymFlag) {
      gymSessionsDesc.push(s);
    }

    metaById.set(s.id, {
      dayIndex: isoDateToDayIndexFast(s.date),
      weekStartIso: getCachedWeekStartIso(s.date),
      load: s.durationMinutes * s.rpe,
      isGym: gymFlag,
      workoutVolume,
      completedSets,
    });
  }

  const gymSessionsAsc = gymSessionsDesc.slice().reverse();
  const index: SessionIndex = {
    sessionsDesc,
    gymSessionsDesc,
    gymSessionsAsc,
    metaById,
  };
  sessionIndexCache.set(sessions, index);
  return index;
}

/**
 * Single-pass WeakMap-cached gym history, PR event, latest completed sets, and best-1RM index.
 * Matches `getExerciseHistory` and `summarizeStrengthPeriod` semantics exactly.
 */
export function getGymHistoryIndex(sessions: TrainingSession[]): GymHistoryIndex {
  const cached = gymHistoryIndexCache.get(sessions);
  if (cached) return cached;

  const { gymSessionsAsc } = getSessionIndex(sessions);
  const historyByExerciseId = new Map<string, IndexedExerciseHistoryEntry[]>();
  const prEventsBySessionId = new Map<string, SessionPrEvent[]>();
  const latestSetsByExerciseId = new Map<string, GymSet[]>();
  const best1RmByExerciseId = new Map<string, number>();
  const baselines = new Map<string, ExercisePrBaseline>();

  for (let sIdx = 0; sIdx < gymSessionsAsc.length; sIdx += 1) {
    const session = gymSessionsAsc[sIdx];
    const workout = session.gymWorkout;
    if (!workout) continue;

    // Group sets by exerciseId within this session so duplicate blocks evaluate together
    const groupedHistory = new Map<string, { completedSets: GymSet[] }>();
    const groupedWorking = new Map<string, { name: string; sets: GymSet[] }>();

    for (const ex of workout.exercises) {
      const completed = ex.sets.filter((s) => s.completed);
      if (completed.length > 0) {
        const prevHist = groupedHistory.get(ex.exerciseId);
        if (prevHist) {
          prevHist.completedSets.push(...completed);
        } else {
          groupedHistory.set(ex.exerciseId, { completedSets: [...completed] });
        }
      }

      const working = ex.sets.filter(
        (s) => s.completed && s.type !== 'warmup' && (s.reps ?? 0) > 0
      );
      if (working.length > 0) {
        const prevWork = groupedWorking.get(ex.exerciseId);
        if (prevWork) {
          prevWork.sets.push(...working);
        } else {
          groupedWorking.set(ex.exerciseId, { name: ex.exerciseName, sets: [...working] });
        }
      }
    }

    // In chronological ascending order, later sessions overwrite earlier ones -> combined latest sets
    for (const [exerciseId, { completedSets }] of groupedHistory.entries()) {
      latestSetsByExerciseId.set(exerciseId, completedSets);
    }

    // Build ExerciseHistoryEntry for each exercise with completed sets
    for (const [exerciseId, { completedSets }] of groupedHistory.entries()) {
      let totalVolume = 0;
      let bestEstimated1RM = 0;
      let heaviestWeight = 0;
      let heaviestSet: { weightKg: number; reps: number } | null = null;
      let bestSetVolume = 0;
      let topSet: IndexedTopSetSummary | null = null;
      let bodyweightBestSet: IndexedTopSetSummary | null = null;

      for (const set of completedSets) {
        const vol = computeSetVolume(set);
        totalVolume += vol;

        if (set.type === 'warmup') continue;

        const w = set.weightKg ?? 0;
        const r = set.reps ?? 0;
        const setRpe = getEffectiveRpe(set, session.rpe);

        if (w > 0 && r > 0) {
          const est = computeOneRepMax(w, r);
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

      const entry: IndexedExerciseHistoryEntry = {
        sessionId: session.id,
        date: session.date,
        createdAt: session.createdAt,
        workoutName: workout.name || 'Kuntosalitreeni',
        sessionRpe: session.rpe,
        sets: completedSets,
        totalVolume: Math.round(totalVolume),
        bestEstimated1RM,
        heaviestWeight,
        heaviestSet,
        topSet: topSet ?? bodyweightBestSet,
        bestSetVolume: Math.round(bestSetVolume),
      };

      const list = historyByExerciseId.get(exerciseId);
      if (list) list.push(entry);
      else historyByExerciseId.set(exerciseId, [entry]);

      const prevBest = best1RmByExerciseId.get(exerciseId) ?? 0;
      if (bestEstimated1RM > prevBest) {
        best1RmByExerciseId.set(exerciseId, bestEstimated1RM);
      }
    }

    // Chronological PR detection (matches summarizeStrengthPeriod baseline rules)
    if (groupedWorking.size > 0) {
      let prEvents: SessionPrEvent[] | undefined;
      for (const [exerciseId, group] of groupedWorking.entries()) {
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
            const est = computeOneRepMax(w, r);
            if (est > best1RM) best1RM = est;
            if (w > heaviestWeight) heaviestWeight = w;
          }
        }

        const base = baselines.get(exerciseId);
        if (!base) {
          baselines.set(exerciseId, {
            best1RM,
            heaviestWeight,
            bestRepsAtWeight: sessionRepsAtWeight,
          });
          continue;
        }

        const beat1RM = best1RM > base.best1RM;
        const beatWeight = heaviestWeight > base.heaviestWeight;
        let beatRepsAtSameWeight = false;
        for (const [w, r] of sessionRepsAtWeight.entries()) {
          const prevMaxReps = base.bestRepsAtWeight.get(w);
          if (prevMaxReps !== undefined && r > prevMaxReps) {
            beatRepsAtSameWeight = true;
          }
        }

        if (beat1RM || beatWeight || beatRepsAtSameWeight) {
          if (!prEvents) prEvents = [];
          prEvents.push({ exerciseId, name: group.name });
        }

        if (best1RM > base.best1RM) base.best1RM = best1RM;
        if (heaviestWeight > base.heaviestWeight) base.heaviestWeight = heaviestWeight;
        for (const [w, r] of sessionRepsAtWeight.entries()) {
          const prevMaxReps = base.bestRepsAtWeight.get(w) ?? 0;
          if (r > prevMaxReps) base.bestRepsAtWeight.set(w, r);
        }
      }
      if (prEvents) {
        prEventsBySessionId.set(session.id, prEvents);
      }
    }
  }

  const index: GymHistoryIndex = {
    historyByExerciseId,
    prEventsBySessionId,
    latestSetsByExerciseId,
    best1RmByExerciseId,
    gymSessionsAsc,
  };
  gymHistoryIndexCache.set(sessions, index);
  return index;
}
