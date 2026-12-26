import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  buildGymExerciseMap,
  DEFAULT_GYM_REST_SECONDS,
  DEFAULT_GYM_SETS,
} from '../data/gymExercises';
import {
  GymExercise,
  GymRoutine,
  GymSet,
  GymWorkoutExercise,
  SessionType,
  TrainingSession,
} from '../types/training';
import { triggerHaptic } from '../utils/haptics';
import {
  ACTIVE_GYM_DRAFT_STORAGE_KEY,
  LOCAL_CACHE_CLEARED_EVENT,
  sanitizeGymWorkout,
} from '../utils/storage';
import { playRestCompleteCue, unlockAudio } from '../utils/timerAudio';
import { useTrainingActions, useTrainingPreferences } from './TrainingContext';

export const ACTIVE_GYM_STORAGE_KEY = ACTIVE_GYM_DRAFT_STORAGE_KEY;

export type GymWorkoutMode = 'live' | 'edit';
export type GymDisplayMode = 'expanded' | 'minimized';

export interface ActiveGymWorkout {
  mode: GymWorkoutMode;
  editingSessionId?: string;
  editingDate?: string;
  editingRpe?: number;
  editingNotes?: string;
  editingDurationMinutes?: number;
  editingSessionTypes?: SessionType[];
  editingTopicIds?: string[];
  editingTechniqueIds?: string[];
  editingNextFocus?: string;
  editingSparringRounds?: number;
  editingRoundDurationMinutes?: number;
  name: string;
  routineId?: string;
  startedAtMs: number;
  exercises: GymWorkoutExercise[];
}

export interface GymRestTimer {
  endsAtMs: number;
  totalSeconds: number;
  exerciseId?: string;
}

interface PersistedGymState {
  activeWorkout: ActiveGymWorkout;
  displayMode: GymDisplayMode;
  restTimer: GymRestTimer | null;
}

export interface GymWorkoutStateContextValue {
  activeWorkout: ActiveGymWorkout | null;
  displayMode: GymDisplayMode;
  restTimer: GymRestTimer | null;
  startEmptyWorkout: (name?: string) => void;
  startFromRoutine: (routine: GymRoutine) => void;
  startCopyFromSession: (session: TrainingSession) => void;
  startEditSession: (session: TrainingSession) => void;
  expand: () => void;
  minimize: () => void;
  discardWorkout: () => void;
  setWorkoutName: (name: string) => void;
  addExercise: (exercise: GymExercise) => void;
  removeExercise: (workoutExerciseId: string) => void;
  moveExercise: (workoutExerciseId: string, direction: 'up' | 'down') => void;
  setExerciseRestSeconds: (workoutExerciseId: string, seconds: number) => void;
  addSet: (workoutExerciseId: string) => void;
  updateSet: (
    workoutExerciseId: string,
    setId: string,
    patch: Partial<Pick<GymSet, 'weightKg' | 'reps' | 'type'>>
  ) => void;
  removeSet: (workoutExerciseId: string, setId: string) => void;
  toggleSetComplete: (workoutExerciseId: string, setId: string) => void;
  startManualRestTimer: (seconds: number, exerciseId?: string) => void;
  adjustRestTimer: (deltaSeconds: number) => void;
  skipRestTimer: () => void;
}

export interface GymWorkoutClockContextValue {
  elapsedSeconds: number;
  restRemainingSeconds: number;
  isRestRunning: boolean;
}

type GymWorkoutContextValue = GymWorkoutStateContextValue & GymWorkoutClockContextValue;

const GymWorkoutStateContext = createContext<GymWorkoutStateContextValue | null>(null);
const GymWorkoutClockContext = createContext<GymWorkoutClockContextValue | null>(null);

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeEmptySet(
  weightKg: number | null = null,
  reps: number | null = null
): GymSet {
  return {
    id: makeId('set'),
    weightKg,
    reps,
    type: 'normal',
    completed: false,
  };
}

function loadPersistedGymState(): PersistedGymState | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(ACTIVE_GYM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedGymState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.activeWorkout) return null;

    const aw = parsed.activeWorkout;
    if (typeof aw.startedAtMs !== 'number' || !Number.isFinite(aw.startedAtMs)) return null;
    const sanitizedWorkout = sanitizeGymWorkout({
      name: aw.name,
      routineId: aw.routineId,
      exercises: aw.exercises,
    });
    if (!sanitizedWorkout) return null;

    const restTimer =
      parsed.restTimer &&
      typeof parsed.restTimer.endsAtMs === 'number' &&
      typeof parsed.restTimer.totalSeconds === 'number' &&
      parsed.restTimer.endsAtMs > Date.now()
        ? {
            endsAtMs: parsed.restTimer.endsAtMs,
            totalSeconds: Math.max(1, Math.round(parsed.restTimer.totalSeconds)),
            ...(typeof parsed.restTimer.exerciseId === 'string'
              ? { exerciseId: parsed.restTimer.exerciseId }
              : {}),
          }
        : null;

    return {
      activeWorkout: {
        mode: aw.mode === 'edit' ? 'edit' : 'live',
        ...(typeof aw.editingSessionId === 'string'
          ? { editingSessionId: aw.editingSessionId }
          : {}),
        ...(typeof aw.editingDate === 'string' ? { editingDate: aw.editingDate } : {}),
        ...(typeof aw.editingRpe === 'number' ? { editingRpe: aw.editingRpe } : {}),
        ...(typeof aw.editingNotes === 'string' ? { editingNotes: aw.editingNotes } : {}),
        ...(typeof aw.editingDurationMinutes === 'number'
          ? { editingDurationMinutes: aw.editingDurationMinutes }
          : {}),
        ...(Array.isArray(aw.editingSessionTypes)
          ? {
              editingSessionTypes: aw.editingSessionTypes.filter(
                (t): t is SessionType => typeof t === 'string'
              ),
            }
          : {}),
        ...(Array.isArray(aw.editingTopicIds)
          ? {
              editingTopicIds: aw.editingTopicIds.filter(
                (id): id is string => typeof id === 'string'
              ),
            }
          : {}),
        ...(Array.isArray(aw.editingTechniqueIds)
          ? {
              editingTechniqueIds: aw.editingTechniqueIds.filter(
                (id): id is string => typeof id === 'string'
              ),
            }
          : {}),
        ...(typeof aw.editingNextFocus === 'string'
          ? { editingNextFocus: aw.editingNextFocus }
          : {}),
        ...(typeof aw.editingSparringRounds === 'number' &&
        Number.isFinite(aw.editingSparringRounds)
          ? { editingSparringRounds: aw.editingSparringRounds }
          : {}),
        ...(typeof aw.editingRoundDurationMinutes === 'number' &&
        Number.isFinite(aw.editingRoundDurationMinutes)
          ? { editingRoundDurationMinutes: aw.editingRoundDurationMinutes }
          : {}),
        name: sanitizedWorkout.name,
        ...(sanitizedWorkout.routineId ? { routineId: sanitizedWorkout.routineId } : {}),
        startedAtMs: aw.startedAtMs,
        exercises: sanitizedWorkout.exercises,
      },
      displayMode: parsed.displayMode === 'minimized' ? 'minimized' : 'expanded',
      restTimer,
    };
  } catch {
    return null;
  }
}

function savePersistedGymState(state: PersistedGymState | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (!state) {
      window.localStorage.removeItem(ACTIVE_GYM_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(ACTIVE_GYM_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function cloneExercises(exercises: GymWorkoutExercise[]): GymWorkoutExercise[] {
  return exercises.map((ex) => ({
    ...ex,
    sets: ex.sets.map((s) => ({ ...s })),
  }));
}

function computeElapsedSeconds(workout: ActiveGymWorkout | null, nowMs: number): number {
  if (!workout) return 0;
  if (workout.mode === 'edit' && workout.editingDurationMinutes) {
    return workout.editingDurationMinutes * 60;
  }
  return Math.max(0, Math.floor((nowMs - workout.startedAtMs) / 1000));
}

function computeRestRemainingSeconds(rest: GymRestTimer | null, nowMs: number): number {
  if (!rest) return 0;
  return Math.max(0, Math.ceil((rest.endsAtMs - nowMs) / 1000));
}

export const GymWorkoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const preferences = useTrainingPreferences();
  const { showToast } = useTrainingActions();

  const initial = useMemo(() => loadPersistedGymState(), []);
  const [activeWorkout, setActiveWorkout] = useState<ActiveGymWorkout | null>(
    () => initial?.activeWorkout ?? null
  );
  const [displayMode, setDisplayMode] = useState<GymDisplayMode>(
    () => initial?.displayMode ?? 'expanded'
  );
  const [restTimer, setRestTimer] = useState<GymRestTimer | null>(
    () => initial?.restTimer ?? null
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() =>
    computeElapsedSeconds(initial?.activeWorkout ?? null, Date.now())
  );
  const [restRemainingSeconds, setRestRemainingSeconds] = useState<number>(() =>
    computeRestRemainingSeconds(initial?.restTimer ?? null, Date.now())
  );

  const activeWorkoutRef = useRef(activeWorkout);
  activeWorkoutRef.current = activeWorkout;
  const displayModeRef = useRef(displayMode);
  displayModeRef.current = displayMode;
  const restTimerRef = useRef(restTimer);
  restTimerRef.current = restTimer;

  const didMountRef = useRef(false);
  const immediatePersistRef = useRef(true);
  const persistTimerRef = useRef<number | null>(null);
  const pendingPersistRef = useRef<PersistedGymState | null | undefined>(undefined);

  const flushPersist = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (pendingPersistRef.current !== undefined) {
      const payload = pendingPersistRef.current;
      pendingPersistRef.current = undefined;
      savePersistedGymState(payload);
    }
  }, []);

  // Persist active gym workout state: immediate for structural changes, 250ms debounced for typing
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      if (!activeWorkout) return;
    }
    const payload: PersistedGymState | null = activeWorkout
      ? { activeWorkout, displayMode, restTimer }
      : null;

    if (immediatePersistRef.current || payload === null) {
      immediatePersistRef.current = true;
      pendingPersistRef.current = undefined;
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      savePersistedGymState(payload);
      return;
    }

    immediatePersistRef.current = true;
    pendingPersistRef.current = payload;
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      if (pendingPersistRef.current !== undefined) {
        const latest = pendingPersistRef.current;
        pendingPersistRef.current = undefined;
        savePersistedGymState(latest);
      }
    }, 250);
  }, [activeWorkout, displayMode, restTimer]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPersist();
      }
    };
    window.addEventListener('pagehide', flushPersist);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPersist);
      document.removeEventListener('visibilitychange', handleVisibility);
      flushPersist();
    };
  }, [flushPersist]);

  const needsClockInterval = Boolean(
    activeWorkout && (activeWorkout.mode !== 'edit' || restTimer)
  );

  // Tick integer seconds aligned to second boundaries & detect rest timer completion
  useEffect(() => {
    if (!needsClockInterval) return;

    let timerId: number | null = null;
    let active = true;

    const clearScheduled = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleNext = (nowMs: number) => {
      clearScheduled();
      if (!active) return;
      const workout = activeWorkoutRef.current;
      const activeRest = restTimerRef.current;
      let nextDelay = 1000;

      if (workout && workout.mode !== 'edit') {
        const elapsedRem = 1000 - ((nowMs - workout.startedAtMs) % 1000);
        nextDelay = Math.min(nextDelay, elapsedRem <= 0 ? 1000 : elapsedRem);
      }
      if (activeRest) {
        const msLeft = activeRest.endsAtMs - nowMs;
        if (msLeft <= 0) {
          nextDelay = 16;
        } else {
          const restRem = msLeft % 1000;
          nextDelay = Math.min(nextDelay, restRem === 0 ? 1000 : restRem);
        }
      }

      timerId = window.setTimeout(syncClock, Math.max(16, nextDelay + 2));
    };

    const syncClock = () => {
      const current = Date.now();
      const workout = activeWorkoutRef.current;
      const nextElapsed = computeElapsedSeconds(workout, current);
      setElapsedSeconds((prev) => (prev === nextElapsed ? prev : nextElapsed));

      const activeRest = restTimerRef.current;
      if (activeRest && current >= activeRest.endsAtMs) {
        restTimerRef.current = null;
        setRestTimer(null);
        setRestRemainingSeconds(0);
        playRestCompleteCue();
        triggerHaptic('success');
        if (displayModeRef.current === 'minimized') {
          showToast('Lepo päättyi — seuraava sarja', 'info');
        }
      } else {
        const nextRest = computeRestRemainingSeconds(activeRest, current);
        setRestRemainingSeconds((prev) => (prev === nextRest ? prev : nextRest));
      }

      scheduleNext(current);
    };

    syncClock();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncClock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      clearScheduled();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [needsClockInterval, showToast]);

  const startEmptyWorkout = useCallback((name: string = 'Kuntosalitreeni') => {
    const now = Date.now();
    setElapsedSeconds(0);
    setRestRemainingSeconds(0);
    setRestTimer(null);
    setDisplayMode('expanded');
    setActiveWorkout({
      mode: 'live',
      name: name.trim() || 'Kuntosalitreeni',
      startedAtMs: now,
      exercises: [],
    });
  }, []);

  const startFromRoutine = useCallback(
    (routine: GymRoutine) => {
      const now = Date.now();
      const exMap = buildGymExerciseMap(preferences.customGymExercises);
      const exercises: GymWorkoutExercise[] = routine.exercises.map((item) => {
        const meta = exMap.get(item.exerciseId);
        const restSeconds = item.restSeconds ?? meta?.defaultRestSeconds ?? DEFAULT_GYM_REST_SECONDS;
        const setCount = Math.max(1, item.defaultSets || DEFAULT_GYM_SETS);
        const sets: GymSet[] = Array.from({ length: setCount }, () =>
          makeEmptySet(item.targetWeightKg ?? null, item.targetReps ?? null)
        );
        return {
          id: makeId('gex'),
          exerciseId: item.exerciseId,
          exerciseName: meta?.name ?? item.exerciseId,
          restSeconds,
          sets,
        };
      });

      setElapsedSeconds(0);
      setRestRemainingSeconds(0);
      setRestTimer(null);
      setDisplayMode('expanded');
      setActiveWorkout({
        mode: 'live',
        name: routine.name,
        routineId: routine.id,
        startedAtMs: now,
        exercises,
      });
    },
    [preferences.customGymExercises]
  );

  const startCopyFromSession = useCallback((session: TrainingSession) => {
    if (!session.gymWorkout) return;
    const now = Date.now();
    const exercises: GymWorkoutExercise[] = session.gymWorkout.exercises.map((ex) => ({
      id: makeId('gex'),
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      restSeconds: ex.restSeconds,
      sets:
        ex.sets.length > 0
          ? ex.sets.map((s) => ({
              id: makeId('set'),
              weightKg: s.weightKg,
              reps: s.reps,
              type: s.type,
              completed: false,
            }))
          : [makeEmptySet()],
    }));

    setElapsedSeconds(0);
    setRestRemainingSeconds(0);
    setRestTimer(null);
    setDisplayMode('expanded');
    setActiveWorkout({
      mode: 'live',
      name: session.gymWorkout.name,
      ...(session.gymWorkout.routineId ? { routineId: session.gymWorkout.routineId } : {}),
      startedAtMs: now,
      exercises,
    });
  }, []);

  const startEditSession = useCallback((session: TrainingSession) => {
    if (!session.gymWorkout) return;
    const now = Date.now();
    setElapsedSeconds(session.durationMinutes ? session.durationMinutes * 60 : 0);
    setRestRemainingSeconds(0);
    setRestTimer(null);
    setDisplayMode('expanded');
    setActiveWorkout({
      mode: 'edit',
      editingSessionId: session.id,
      editingDate: session.date,
      editingRpe: session.rpe,
      editingNotes: session.notes,
      editingDurationMinutes: session.durationMinutes,
      editingSessionTypes: [...session.sessionTypes],
      editingTopicIds: [...session.topicIds],
      editingTechniqueIds: [...session.techniqueIds],
      ...(session.nextFocus !== undefined ? { editingNextFocus: session.nextFocus } : {}),
      ...(session.sparringRounds !== undefined
        ? { editingSparringRounds: session.sparringRounds }
        : {}),
      ...(session.roundDurationMinutes !== undefined
        ? { editingRoundDurationMinutes: session.roundDurationMinutes }
        : {}),
      name: session.gymWorkout.name,
      ...(session.gymWorkout.routineId ? { routineId: session.gymWorkout.routineId } : {}),
      startedAtMs: now,
      exercises: cloneExercises(session.gymWorkout.exercises),
    });
  }, []);

  const expand = useCallback(() => {
    setDisplayMode('expanded');
  }, []);

  const minimize = useCallback(() => {
    setDisplayMode('minimized');
  }, []);

  const discardWorkout = useCallback(() => {
    setRestTimer(null);
    setRestRemainingSeconds(0);
    setElapsedSeconds(0);
    setActiveWorkout(null);
    setDisplayMode('expanded');
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleCacheCleared = () => {
      discardWorkout();
    };
    window.addEventListener(LOCAL_CACHE_CLEARED_EVENT, handleCacheCleared);
    return () => window.removeEventListener(LOCAL_CACHE_CLEARED_EVENT, handleCacheCleared);
  }, [discardWorkout]);

  const setWorkoutName = useCallback((name: string) => {
    immediatePersistRef.current = false;
    setActiveWorkout((prev) => (prev ? { ...prev, name } : prev));
  }, []);

  const addExercise = useCallback((exercise: GymExercise) => {
    setActiveWorkout((prev) => {
      if (!prev) return prev;
      const newEx: GymWorkoutExercise = {
        id: makeId('gex'),
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        restSeconds: exercise.defaultRestSeconds ?? DEFAULT_GYM_REST_SECONDS,
        sets: Array.from({ length: DEFAULT_GYM_SETS }, () => makeEmptySet()),
      };
      return {
        ...prev,
        exercises: [...prev.exercises, newEx],
      };
    });
  }, []);

  const removeExercise = useCallback((workoutExerciseId: string) => {
    setActiveWorkout((prev) =>
      prev
        ? {
            ...prev,
            exercises: prev.exercises.filter((ex) => ex.id !== workoutExerciseId),
          }
        : prev
    );
  }, []);

  const moveExercise = useCallback((workoutExerciseId: string, direction: 'up' | 'down') => {
    setActiveWorkout((prev) => {
      if (!prev) return prev;
      const idx = prev.exercises.findIndex((ex) => ex.id === workoutExerciseId);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.exercises.length) return prev;
      const next = [...prev.exercises];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return { ...prev, exercises: next };
    });
  }, []);

  const setExerciseRestSeconds = useCallback((workoutExerciseId: string, seconds: number) => {
    const clamped = Math.min(600, Math.max(0, Math.round(seconds)));
    setActiveWorkout((prev) =>
      prev
        ? {
            ...prev,
            exercises: prev.exercises.map((ex) =>
              ex.id === workoutExerciseId ? { ...ex, restSeconds: clamped } : ex
            ),
          }
        : prev
    );
  }, []);

  const addSet = useCallback((workoutExerciseId: string) => {
    setActiveWorkout((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.id !== workoutExerciseId) return ex;
          const last = ex.sets[ex.sets.length - 1];
          return {
            ...ex,
            sets: [...ex.sets, makeEmptySet(last?.weightKg ?? null, last?.reps ?? null)],
          };
        }),
      };
    });
  }, []);

  const updateSet = useCallback(
    (
      workoutExerciseId: string,
      setId: string,
      patch: Partial<Pick<GymSet, 'weightKg' | 'reps' | 'type'>>
    ) => {
      immediatePersistRef.current = patch.type !== undefined;
      setActiveWorkout((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          exercises: prev.exercises.map((ex) => {
            if (ex.id !== workoutExerciseId) return ex;
            return {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
            };
          }),
        };
      });
    },
    []
  );

  const removeSet = useCallback((workoutExerciseId: string, setId: string) => {
    setActiveWorkout((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.id !== workoutExerciseId) return ex;
          if (ex.sets.length <= 1) return ex;
          return {
            ...ex,
            sets: ex.sets.filter((s) => s.id !== setId),
          };
        }),
      };
    });
  }, []);

  const startManualRestTimer = useCallback((seconds: number, exerciseId?: string) => {
    const total = Math.min(600, Math.max(1, Math.round(seconds)));
    const now = Date.now();
    setRestRemainingSeconds(total);
    setRestTimer({
      endsAtMs: now + total * 1000,
      totalSeconds: total,
      ...(exerciseId ? { exerciseId } : {}),
    });
  }, []);

  const toggleSetComplete = useCallback(
    (workoutExerciseId: string, setId: string) => {
      unlockAudio();
      triggerHaptic('tap');

      const current = activeWorkoutRef.current;
      if (!current) return;

      const targetEx = current.exercises.find((ex) => ex.id === workoutExerciseId);
      const targetSet = targetEx?.sets.find((s) => s.id === setId);
      const willComplete = Boolean(targetSet && !targetSet.completed);

      setActiveWorkout((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          exercises: prev.exercises.map((ex) => {
            if (ex.id !== workoutExerciseId) return ex;
            return {
              ...ex,
              sets: ex.sets.map((s) =>
                s.id === setId ? { ...s, completed: !s.completed } : s
              ),
            };
          }),
        };
      });

      if (willComplete && current.mode === 'live' && targetEx && targetEx.restSeconds > 0) {
        const now = Date.now();
        setRestRemainingSeconds(targetEx.restSeconds);
        setRestTimer({
          endsAtMs: now + targetEx.restSeconds * 1000,
          totalSeconds: targetEx.restSeconds,
          exerciseId: targetEx.exerciseId,
        });
      }
    },
    []
  );

  const adjustRestTimer = useCallback((deltaSeconds: number) => {
    const prev = restTimerRef.current;
    if (!prev) return;
    const now = Date.now();
    const nextEnds = prev.endsAtMs + deltaSeconds * 1000;
    if (nextEnds <= now) {
      restTimerRef.current = null;
      setRestTimer(null);
      setRestRemainingSeconds(0);
      return;
    }
    const nextRemaining = Math.ceil((nextEnds - now) / 1000);
    const nextTimer: GymRestTimer = {
      ...prev,
      endsAtMs: nextEnds,
      totalSeconds: Math.max(prev.totalSeconds, nextRemaining),
    };
    restTimerRef.current = nextTimer;
    setRestTimer(nextTimer);
    setRestRemainingSeconds(nextRemaining);
  }, []);

  const skipRestTimer = useCallback(() => {
    setRestTimer(null);
    setRestRemainingSeconds(0);
  }, []);

  const stateValue = useMemo<GymWorkoutStateContextValue>(
    () => ({
      activeWorkout,
      displayMode,
      restTimer,
      startEmptyWorkout,
      startFromRoutine,
      startCopyFromSession,
      startEditSession,
      expand,
      minimize,
      discardWorkout,
      setWorkoutName,
      addExercise,
      removeExercise,
      moveExercise,
      setExerciseRestSeconds,
      addSet,
      updateSet,
      removeSet,
      toggleSetComplete,
      startManualRestTimer,
      adjustRestTimer,
      skipRestTimer,
    }),
    [
      activeWorkout,
      displayMode,
      restTimer,
      startEmptyWorkout,
      startFromRoutine,
      startCopyFromSession,
      startEditSession,
      expand,
      minimize,
      discardWorkout,
      setWorkoutName,
      addExercise,
      removeExercise,
      moveExercise,
      setExerciseRestSeconds,
      addSet,
      updateSet,
      removeSet,
      toggleSetComplete,
      startManualRestTimer,
      adjustRestTimer,
      skipRestTimer,
    ]
  );

  const clockValue = useMemo<GymWorkoutClockContextValue>(
    () => ({
      elapsedSeconds,
      restRemainingSeconds,
      isRestRunning: Boolean(restTimer && restRemainingSeconds > 0),
    }),
    [elapsedSeconds, restRemainingSeconds, restTimer]
  );

  return (
    <GymWorkoutStateContext.Provider value={stateValue}>
      <GymWorkoutClockContext.Provider value={clockValue}>
        {children}
      </GymWorkoutClockContext.Provider>
    </GymWorkoutStateContext.Provider>
  );
};

export function useGymWorkoutState(): GymWorkoutStateContextValue {
  const ctx = useContext(GymWorkoutStateContext);
  if (!ctx) {
    throw new Error('useGymWorkoutState must be used within GymWorkoutProvider');
  }
  return ctx;
}

export function useOptionalGymWorkoutState(): GymWorkoutStateContextValue | null {
  return useContext(GymWorkoutStateContext);
}

export function useGymWorkoutClock(): GymWorkoutClockContextValue {
  const ctx = useContext(GymWorkoutClockContext);
  if (!ctx) {
    throw new Error('useGymWorkoutClock must be used within GymWorkoutProvider');
  }
  return ctx;
}

export function useGymWorkout(): GymWorkoutContextValue {
  const state = useGymWorkoutState();
  const clock = useGymWorkoutClock();
  return useMemo(() => ({ ...state, ...clock }), [state, clock]);
}
