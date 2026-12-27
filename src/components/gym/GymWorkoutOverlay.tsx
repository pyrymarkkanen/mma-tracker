import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActiveGymWorkout,
  GymRestTimer,
  useGymWorkoutClock,
  useGymWorkoutState,
} from '../../context/GymWorkoutContext';
import { formatClock } from '../../context/TimerContext';
import { useTrainingData, useTrainingPreferences } from '../../context/TrainingContext';
import { buildGymExerciseMap } from '../../data/gymExercises';
import { useElasticOverscroll } from '../../hooks/useElasticOverscroll';
import {
  GYM_SET_TYPE_SHORT,
  GymExercise,
  GymSet,
  GymSetType,
} from '../../types/training';
import { formatDecimalFi } from '../../utils/analytics';
import {
  calculateWorkoutVolume,
  countCompletedSets,
  estimateOneRepMax,
  getHistoricalBest1RmMap,
  getPreviousExerciseSetsMap,
} from '../../utils/gymAnalytics';
import { triggerHaptic } from '../../utils/haptics';
import { runViewTransition, shouldSkipMotion } from '../../utils/motion';
import { ConfirmDialog } from '../ConfirmDialog';
import { CustomSelect } from '../CustomSelect';
import {
  acquireBodyScrollLock,
  acquireShellRecess,
  hasOpenModal,
  releaseBodyScrollLock,
  releaseShellRecess,
  setShellRecessDragProgress,
} from '../Modal';
import { RollingNumber } from '../RollingNumber';
import { SmoothCollapse } from '../SmoothCollapse';
import { GymFinishModal } from './GymFinishModal';

const GymExercisePickerModal = lazy(() =>
  import('./GymExercisePickerModal').then((m) => ({ default: m.GymExercisePickerModal }))
);

interface GymWorkoutOverlayProps {
  onOpenExerciseDetail: (exerciseId: string, sourceEl?: HTMLElement | null) => void;
}

const SET_TYPE_CYCLE: GymSetType[] = ['normal', 'warmup', 'drop', 'failure'];
const REST_PRESETS = [0, 60, 90, 120, 150, 180];
const DEFAULT_REST_OPTIONS = [
  { value: '0', label: 'Ei lepoa' },
  { value: '60', label: '60s' },
  { value: '90', label: '90s' },
  { value: '120', label: '2:00' },
  { value: '150', label: '2:30' },
  { value: '180', label: '3:00' },
];

function formatSetSummary(set: GymSet | undefined): string {
  if (!set) return '—';
  const w = set.weightKg ?? 0;
  const r = set.reps ?? 0;
  if (w > 0 && r > 0) return `${w} × ${r}`;
  if (r > 0) return `BW × ${r}`;
  return '—';
}

function parseDecimalInput(raw: string): number | null {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return null;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.min(1000, Math.round(num * 10) / 10);
}

interface SetWeightInputProps {
  value: number | null;
  placeholder: string;
  ariaLabel: string;
  onChangeValue: (next: number | null) => void;
}

const SetWeightInput: React.FC<SetWeightInputProps> = ({
  value,
  placeholder,
  ariaLabel,
  onChangeValue,
}) => {
  const [draft, setDraft] = useState<string>(() => (value === null ? '' : String(value)));
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setDraft(value === null ? '' : String(value));
    }
  }, [value]);

  return (
    <input
      type="text"
      inputMode="decimal"
      className="gym-set-input tabular-nums"
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={draft}
      onFocus={() => {
        isFocusedRef.current = true;
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const normalized = raw.replace(',', '.').trim();
        if (!normalized) {
          onChangeValue(null);
          return;
        }
        if (normalized === '.' || /^[0-9]+[.,]$/.test(raw.trim())) {
          return;
        }
        const parsed = parseDecimalInput(raw);
        if (parsed !== null) {
          onChangeValue(parsed);
        }
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        const parsed = parseDecimalInput(draft);
        onChangeValue(parsed);
        setDraft(parsed === null ? '' : String(parsed));
      }}
    />
  );
};

function parseIntInput(raw: string): number | null {
  const normalized = raw.trim();
  if (!normalized) return null;
  const num = Number.parseInt(normalized, 10);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.min(500, num);
}

const GymElapsedReadout: React.FC<{ isEdit: boolean }> = React.memo(({ isEdit }) => {
  const { elapsedSeconds } = useGymWorkoutClock();
  if (isEdit) return <span>Muokkaustila</span>;
  return <span>{formatClock(elapsedSeconds)}</span>;
});
GymElapsedReadout.displayName = 'GymElapsedReadout';

interface GymRestBannerProps {
  restTimer: GymRestTimer | null;
  adjustRestTimer: (deltaSeconds: number) => void;
  skipRestTimer: () => void;
}

const GymRestBanner: React.FC<GymRestBannerProps> = React.memo(
  ({ restTimer, adjustRestTimer, skipRestTimer }) => {
    const { restRemainingSeconds, isRestRunning } = useGymWorkoutClock();
    const isActive = Boolean(isRestRunning && restTimer);
    const lastTimerRef = useRef<GymRestTimer | null>(restTimer);
    if (restTimer) {
      lastTimerRef.current = restTimer;
    }
    const displayTimer = restTimer ?? lastTimerRef.current;

    const restProgressPct =
      displayTimer && displayTimer.totalSeconds > 0
        ? Math.max(0, Math.min(100, (restRemainingSeconds / displayTimer.totalSeconds) * 100))
        : 0;

    return (
      <SmoothCollapse open={isActive} durationMs={220}>
        {displayTimer && (
          <div
            key={`${displayTimer.exerciseId ?? 'rest'}-${displayTimer.totalSeconds}-${displayTimer.endsAtMs}`}
            className="gym-rest-banner is-fresh-start"
            role="region"
            aria-label="Lepoajastin"
          >
            <div className="gym-rest-banner-progress-track" aria-hidden="true">
              <div
                className="gym-rest-banner-progress-fill"
                style={{ width: `${restProgressPct}%` }}
              />
            </div>
            <div className="gym-rest-banner-row">
              <div className="gym-rest-banner-clock-wrap">
                <Timer size={15} />
                <span className="gym-rest-banner-label">Lepo</span>
                <span className="gym-rest-banner-clock tabular-nums">
                  {formatClock(restRemainingSeconds)}
                </span>
              </div>
              <div className="gym-rest-banner-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => adjustRestTimer(-15)}
                >
                  -15s
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => adjustRestTimer(15)}
                >
                  +15s
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={skipRestTimer}
                >
                  Ohita
                </button>
              </div>
            </div>
          </div>
        )}
      </SmoothCollapse>
    );
  }
);
GymRestBanner.displayName = 'GymRestBanner';

interface GymWorkoutExpandedSheetProps {
  activeWorkout: ActiveGymWorkout;
  isClosing: boolean;
  restTimer: GymRestTimer | null;
  exerciseMap: Map<string, GymExercise>;
  previousSetsByExercise: Map<string, GymSet[]>;
  historicalBestByExercise: Map<string, number>;
  gymExerciseNotes: Record<string, string> | undefined;
  minimize: () => void;
  setWorkoutName: (name: string) => void;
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
  adjustRestTimer: (deltaSeconds: number) => void;
  skipRestTimer: () => void;
  onOpenExerciseDetail: (exerciseId: string, sourceEl?: HTMLElement | null) => void;
  onOpenPicker: () => void;
  onOpenFinish: () => void;
  onOpenDiscardConfirm: () => void;
}

interface GymSetRowProps {
  workoutExId: string;
  exerciseId: string;
  set: GymSet;
  setIdx: number;
  badgeText: string;
  prevSet: GymSet | undefined;
  isJustCompleted: boolean;
  isPrRow: boolean;
  isJustPr: boolean;
  isExiting: boolean;
  canRemove: boolean;
  onCycleSetType: (workoutExId: string, set: GymSet) => void;
  onUpdateSet: (
    workoutExerciseId: string,
    setId: string,
    patch: Partial<Pick<GymSet, 'weightKg' | 'reps' | 'type'>>
  ) => void;
  onToggleSetComplete: (workoutExId: string, exerciseId: string, set: GymSet) => void;
  onRemoveSet: (workoutExId: string, setId: string) => void;
}

const GymSetRow = React.memo<GymSetRowProps>(({
  workoutExId,
  exerciseId,
  set,
  setIdx,
  badgeText,
  prevSet,
  isJustCompleted,
  isPrRow,
  isJustPr,
  isExiting,
  canRemove,
  onCycleSetType,
  onUpdateSet,
  onToggleSetComplete,
  onRemoveSet,
}) => {
  const handleWeightChange = useCallback(
    (nextWeight: number | null) => {
      onUpdateSet(workoutExId, set.id, { weightKg: nextWeight });
    },
    [onUpdateSet, workoutExId, set.id]
  );

  return (
    <div
      role="row"
      className={`gym-set-row ${set.completed ? 'is-completed' : ''} ${
        isJustCompleted ? 'is-just-completed' : ''
      } ${isPrRow ? 'is-pr-row' : ''} ${isJustPr ? 'is-just-pr' : ''} ${
        isExiting ? 'is-exiting' : ''
      } ${set.type !== 'normal' ? `is-type-${set.type}` : ''}`}
    >
      <span className="gym-set-row-fill" aria-hidden="true" />
      <button
        type="button"
        className={`gym-set-type-btn type-${set.type}`}
        onClick={() => onCycleSetType(workoutExId, set)}
        aria-label={`Sarjan tyyppi: ${badgeText}`}
        title="Napauta vaihtaaksesi sarjatyyppiä (Normaali / W / D / F)"
      >
        {badgeText}
      </button>

      <span className="gym-set-prev tabular-nums">
        {isPrRow ? (
          <span className="gym-live-pr-badge is-sheen">PR</span>
        ) : (
          formatSetSummary(prevSet)
        )}
      </span>

      <SetWeightInput
        value={set.weightKg}
        ariaLabel={`Sarja ${setIdx + 1} paino kg`}
        placeholder={
          prevSet?.weightKg !== null && prevSet?.weightKg !== undefined
            ? String(prevSet.weightKg)
            : '0'
        }
        onChangeValue={handleWeightChange}
      />

      <input
        type="text"
        inputMode="numeric"
        className="gym-set-input tabular-nums"
        aria-label={`Sarja ${setIdx + 1} toistot`}
        placeholder={
          prevSet?.reps !== null && prevSet?.reps !== undefined ? String(prevSet.reps) : '0'
        }
        value={set.reps === null ? '' : String(set.reps)}
        onChange={(e) =>
          onUpdateSet(workoutExId, set.id, {
            reps: parseIntInput(e.target.value),
          })
        }
      />

      <div className="gym-set-actions-cell">
        <button
          type="button"
          className={`gym-set-check-btn ${set.completed ? 'checked' : ''} ${
            isJustCompleted ? 'is-just-completed' : ''
          }`}
          onClick={() => onToggleSetComplete(workoutExId, exerciseId, set)}
          aria-pressed={set.completed}
          aria-label={`Kuittaa sarja ${setIdx + 1} tehdyksi`}
        >
          <span className="gym-set-check-icon">
            <Check size={15} strokeWidth={2.6} />
          </span>
        </button>
        {canRemove && (
          <button
            type="button"
            className="gym-set-remove-btn"
            onClick={() => onRemoveSet(workoutExId, set.id)}
            aria-label={`Poista sarja ${setIdx + 1}`}
          >
            <X size={12} />
          </button>
        )}
      </div>
    </div>
  );
});

const GymWorkoutExpandedSheet: React.FC<GymWorkoutExpandedSheetProps> = ({
  activeWorkout,
  isClosing,
  restTimer,
  exerciseMap,
  previousSetsByExercise,
  historicalBestByExercise,
  gymExerciseNotes,
  minimize,
  setWorkoutName,
  removeExercise,
  moveExercise,
  setExerciseRestSeconds,
  addSet,
  updateSet,
  removeSet,
  toggleSetComplete,
  adjustRestTimer,
  skipRestTimer,
  onOpenExerciseDetail,
  onOpenPicker,
  onOpenFinish,
  onOpenDiscardConfirm,
}) => {
  const sheetRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startY: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    dragging: boolean;
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);
  const isEdit = activeWorkout.mode === 'edit';

  const handleMinimize = useCallback(() => {
    runViewTransition(minimize);
  }, [minimize]);

  const handleTopPullRelease = useCallback(
    (pullPx: number): boolean => {
      if (!isEdit && !isClosing && pullPx >= 72) {
        triggerHaptic('tap');
        handleMinimize();
        return true;
      }
      return false;
    },
    [isEdit, isClosing, handleMinimize]
  );

  useElasticOverscroll({
    scrollContainer: scrollRef,
    contentRef: scrollContentRef,
    onTopPullRelease: handleTopPullRelease,
  });

  const [justCompletedSetId, setJustCompletedSetId] = useState<string | null>(null);
  const [justPrSetId, setJustPrSetId] = useState<string | null>(null);
  const [livePrBanner, setLivePrBanner] = useState<{
    workoutExId: string;
    e1rmKg: number;
    key: number;
  } | null>(null);
  const [exitingSetIds, setExitingSetIds] = useState<Set<string>>(() => new Set());
  const completedTimerRef = useRef<number | null>(null);
  const prTimerRef = useRef<number | null>(null);
  const prBannerTimerRef = useRef<number | null>(null);
  const removeTimersRef = useRef<
    Map<string, { tid: number; workoutExId: string; setId: string }>
  >(new Map());
  const removeSetRef = useRef(removeSet);
  removeSetRef.current = removeSet;

  const flushPendingSetRemovals = useCallback(() => {
    const removeTimers = removeTimersRef.current;
    if (removeTimers.size === 0) return;
    const entries = Array.from(removeTimers.values());
    removeTimers.clear();
    for (const entry of entries) {
      window.clearTimeout(entry.tid);
      removeSetRef.current(entry.workoutExId, entry.setId);
    }
    setExitingSetIds(new Set());
  }, []);

  const prSetIds = useMemo(() => {
    const result = new Set<string>();
    const bestByExercise = new Map<string, { score: number; setId: string }>();

    for (const ex of activeWorkout.exercises) {
      const historicalBest = historicalBestByExercise.get(ex.exerciseId) ?? 0;
      if (historicalBest <= 0) continue;
      for (const s of ex.sets) {
        if (!s.completed || s.type === 'warmup') continue;
        if ((s.weightKg ?? 0) <= 0 || (s.reps ?? 0) <= 0) continue;
        const candidate = estimateOneRepMax(s.weightKg ?? 0, s.reps ?? 0);
        if (candidate <= historicalBest) continue;
        const prevBest = bestByExercise.get(ex.exerciseId);
        if (!prevBest || candidate > prevBest.score) {
          bestByExercise.set(ex.exerciseId, { score: candidate, setId: s.id });
        }
      }
    }

    bestByExercise.forEach(({ setId }) => result.add(setId));
    return result;
  }, [activeWorkout.exercises, historicalBestByExercise]);

  useEffect(() => {
    if (isClosing) return;
    if (sheetRef.current) {
      sheetRef.current.style.transition = '';
      sheetRef.current.style.transform = '';
      sheetRef.current.style.borderTopLeftRadius = '';
      sheetRef.current.style.borderTopRightRadius = '';
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = '';
      backdropRef.current.style.opacity = '';
    }
  }, [isClosing]);

  useEffect(() => {
    return () => {
      if (completedTimerRef.current !== null) window.clearTimeout(completedTimerRef.current);
      if (prTimerRef.current !== null) window.clearTimeout(prTimerRef.current);
      if (prBannerTimerRef.current !== null) window.clearTimeout(prBannerTimerRef.current);
      flushPendingSetRemovals();
    };
  }, [flushPendingSetRemovals]);

  const exercisesRef = useRef(activeWorkout.exercises);
  exercisesRef.current = activeWorkout.exercises;
  const historicalBestRef = useRef(historicalBestByExercise);
  historicalBestRef.current = historicalBestByExercise;

  const handleToggleSetComplete = useCallback(
    (workoutExId: string, exerciseId: string, set: GymSet) => {
      const willComplete = !set.completed;
      toggleSetComplete(workoutExId, set.id);

      if (!willComplete) {
        return;
      }

      let isLivePr = false;
      let prCandidate = 0;
      if (set.type !== 'warmup' && (set.weightKg ?? 0) > 0 && (set.reps ?? 0) > 0) {
        const candidate = estimateOneRepMax(set.weightKg ?? 0, set.reps ?? 0);
        const historicalBest = historicalBestRef.current.get(exerciseId) ?? 0;
        if (historicalBest > 0 && candidate > historicalBest) {
          let bestInCurrentWorkout = 0;
          for (const ex of exercisesRef.current) {
            if (ex.exerciseId !== exerciseId) continue;
            for (const other of ex.sets) {
              if (other.id === set.id || !other.completed || other.type === 'warmup') continue;
              if ((other.weightKg ?? 0) > 0 && (other.reps ?? 0) > 0) {
                bestInCurrentWorkout = Math.max(
                  bestInCurrentWorkout,
                  estimateOneRepMax(other.weightKg ?? 0, other.reps ?? 0)
                );
              }
            }
          }
          if (candidate > bestInCurrentWorkout) {
            isLivePr = true;
            prCandidate = candidate;
          }
        }
      }

      if (isLivePr) {
        triggerHaptic('pr');
        setLivePrBanner({
          workoutExId,
          e1rmKg: prCandidate,
          key: Date.now(),
        });
        if (prBannerTimerRef.current !== null) window.clearTimeout(prBannerTimerRef.current);
        prBannerTimerRef.current = window.setTimeout(() => {
          setLivePrBanner(null);
          prBannerTimerRef.current = null;
        }, 1800);
        if (!shouldSkipMotion()) {
          setJustPrSetId(set.id);
          if (prTimerRef.current !== null) window.clearTimeout(prTimerRef.current);
          prTimerRef.current = window.setTimeout(() => {
            setJustPrSetId(null);
            prTimerRef.current = null;
          }, 900);
        }
      } else {
        triggerHaptic('tap');
      }

      if (!shouldSkipMotion()) {
        setJustCompletedSetId(set.id);
        if (completedTimerRef.current !== null) window.clearTimeout(completedTimerRef.current);
        completedTimerRef.current = window.setTimeout(() => {
          setJustCompletedSetId(null);
          completedTimerRef.current = null;
        }, 520);
      }
    },
    [toggleSetComplete]
  );

  const handleRemoveSet = useCallback(
    (workoutExId: string, setId: string) => {
      if (shouldSkipMotion()) {
        removeSet(workoutExId, setId);
        return;
      }
      if (removeTimersRef.current.has(setId)) return;
      setExitingSetIds((prev) => new Set(prev).add(setId));
      const tid = window.setTimeout(() => {
        removeTimersRef.current.delete(setId);
        removeSet(workoutExId, setId);
        setExitingSetIds((prev) => {
          const next = new Set(prev);
          next.delete(setId);
          return next;
        });
      }, 180);
      removeTimersRef.current.set(setId, { tid, workoutExId, setId });
    },
    [removeSet]
  );
  const completedSets = countCompletedSets({
    name: activeWorkout.name,
    exercises: activeWorkout.exercises,
  });
  const totalVolume = calculateWorkoutVolume({
    name: activeWorkout.name,
    exercises: activeWorkout.exercises,
  });

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isEdit) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button, input, select, textarea, a')) {
      return;
    }
    const now = performance.now();
    dragStateRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: 0,
      lastTime: now,
      velocityY: 0,
      dragging: true,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors in synthetic test environments
    }
    if (sheetRef.current) sheetRef.current.style.transition = 'none';
    if (backdropRef.current) backdropRef.current.style.transition = 'none';
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || !state.dragging || state.pointerId !== e.pointerId) return;
    const rawDy = e.clientY - state.startY;
    const dy = rawDy < 0 ? rawDy * 0.05 : rawDy;
    const now = performance.now();
    const dt = now - state.lastTime;
    if (dt > 0) {
      state.velocityY = ((dy - state.lastY) / dt) * 1000;
      state.lastTime = now;
    }
    state.lastY = dy;

    const progress = Math.min(1, Math.max(0, dy / 360));
    setShellRecessDragProgress(progress);
    const scale = 1 - progress * 0.08;
    const radius = Math.min(24, Math.max(0, (dy / 48) * 24));
    const backdropOpacity = 1 - progress * 0.85;

    if (sheetRef.current) {
      sheetRef.current.style.transform = `translate3d(0px, ${dy}px, 0px) scale(${scale})`;
      sheetRef.current.style.borderTopLeftRadius = `${radius}px`;
      sheetRef.current.style.borderTopRightRadius = `${radius}px`;
    }
    if (backdropRef.current) {
      backdropRef.current.style.opacity = String(backdropOpacity);
    }
  };

  const finishHeaderDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    setShellRecessDragProgress(null);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture errors
    }

    if (state.lastY > 100 || state.velocityY > 450) {
      handleMinimize();
      return;
    }

    if (sheetRef.current) {
      sheetRef.current.style.transition =
        'transform 0.24s var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)), border-radius 0.24s ease-out';
      sheetRef.current.style.transform = '';
      sheetRef.current.style.borderTopLeftRadius = '';
      sheetRef.current.style.borderTopRightRadius = '';
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = 'opacity 0.24s ease-out';
      backdropRef.current.style.opacity = '';
    }
  };

  const handleCycleSetType = useCallback(
    (workoutExId: string, set: GymSet) => {
      const idx = SET_TYPE_CYCLE.indexOf(set.type);
      const nextType = SET_TYPE_CYCLE[(idx + 1) % SET_TYPE_CYCLE.length];
      updateSet(workoutExId, set.id, { type: nextType });
    },
    [updateSet]
  );

  return (
    <div
      className={`gym-overlay-root${isClosing ? ' is-closing' : ''}`}
      aria-hidden={isClosing || undefined}
    >
      <div className="gym-overlay-backdrop-wrap" aria-hidden="true">
        <div ref={backdropRef} className="gym-overlay-backdrop" />
      </div>

      <div className="gym-overlay-stage">
        <section
          ref={sheetRef}
          aria-label={isEdit ? 'Muokkaa salitreeniä' : 'Aktiivinen salitreeni'}
          className="gym-overlay-expanded"
        >
          {/* Drag-to-minimize handle & sticky header */}
          <div
            className={`gym-overlay-top${!isEdit ? ' is-draggable' : ''}`}
            onPointerDown={handleHeaderPointerDown}
            onPointerMove={handleHeaderPointerMove}
            onPointerUp={finishHeaderDrag}
            onPointerCancel={finishHeaderDrag}
          >
            {!isEdit && <div className="gym-overlay-drag-pill" aria-hidden="true" />}

            <div className="gym-overlay-header">
              <button
                type="button"
                className="btn btn-ghost btn-sm gym-overlay-minimize-btn"
                onClick={isEdit ? onOpenDiscardConfirm : handleMinimize}
                aria-label={isEdit ? 'Peruuta muokkaus' : 'Pienennä salitreeni'}
              >
                {isEdit ? <X size={18} /> : <ChevronDown size={20} />}
              </button>

              <div className="gym-overlay-title-wrap">
                <input
                  type="text"
                  className="gym-overlay-name-input"
                  aria-label="Treenin nimi"
                  value={activeWorkout.name}
                  onChange={(e) => setWorkoutName(e.target.value)}
                  maxLength={60}
                />
                <div className="gym-overlay-subline tabular-nums">
                  <GymElapsedReadout isEdit={isEdit} />
                  <span>&middot;</span>
                  <span>
                    <RollingNumber value={String(completedSets)} /> sarjaa
                  </span>
                  <span>&middot;</span>
                  <span>
                    <RollingNumber value={totalVolume.toLocaleString('fi-FI')} /> kg
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm gym-overlay-finish-btn"
                onClick={() => {
                  flushPendingSetRemovals();
                  onOpenFinish();
                }}
              >
                {isEdit ? 'Tallenna' : 'Lopeta'}
              </button>
            </div>

            <GymRestBanner
              restTimer={restTimer}
              adjustRestTimer={adjustRestTimer}
              skipRestTimer={skipRestTimer}
            />
          </div>

          <div ref={scrollRef} className="gym-overlay-scroll">
            <div ref={scrollContentRef} className="elastic-scroll-inner">
            {activeWorkout.exercises.length === 0 ? (
              <div className="card empty-state gym-empty-workout">
                <p className="gym-empty-title">Aloita lisäämällä ensimmäinen liike</p>
                <p className="gym-empty-desc">
                  Lisää liike kirjastosta, kirjaa sarjat ja kuittaa ne. Lepoajastin käynnistyy
                  automaattisesti.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onOpenPicker}
                >
                  <Plus size={16} />
                  Lisää liike
                </button>
              </div>
            ) : (
              <div className="gym-workout-exercise-list">
                {activeWorkout.exercises.map((ex, exIdx) => {
                  const prevSets = previousSetsByExercise.get(ex.exerciseId) ?? [];
                  const persistentNote = gymExerciseNotes?.[ex.exerciseId];
                  const meta = exerciseMap.get(ex.exerciseId);
                  let normalSetCounter = 0;

                  return (
                    <div key={ex.id} className="card gym-exercise-card">
                      <div className="gym-exercise-card-header">
                        <button
                          type="button"
                          className="gym-exercise-title-btn"
                          onClick={(e) =>
                            onOpenExerciseDetail(
                              ex.exerciseId,
                              e.currentTarget.closest('.gym-exercise-card') as HTMLElement | null
                            )
                          }
                          title="Avaa liikkeen kortti, käyrät ja ennätykset"
                        >
                          <span>{meta?.name ?? ex.exerciseName}</span>
                          <ChevronRight size={15} className="gym-exercise-title-chevron" />
                        </button>

                        <div className="gym-exercise-header-controls">
                          <label className="sr-only" htmlFor={`rest-${ex.id}`}>
                            Lepoaika liikkeelle {ex.exerciseName}
                          </label>
                          <CustomSelect
                            id={`rest-${ex.id}`}
                            variant="inline-pill"
                            sheetTitle="Lepoaika"
                            title="Lepoaika sarjojen välillä"
                            value={String(ex.restSeconds)}
                            onChange={(val) => setExerciseRestSeconds(ex.id, Number(val))}
                            options={
                              REST_PRESETS.includes(ex.restSeconds)
                                ? DEFAULT_REST_OPTIONS
                                : [
                                    { value: String(ex.restSeconds), label: `Lepo ${ex.restSeconds}s` },
                                    ...DEFAULT_REST_OPTIONS,
                                  ]
                            }
                          />

                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => moveExercise(ex.id, 'up')}
                            disabled={exIdx === 0}
                            aria-label={`Siirrä ${ex.exerciseName} ylös`}
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => moveExercise(ex.id, 'down')}
                            disabled={exIdx === activeWorkout.exercises.length - 1}
                            aria-label={`Siirrä ${ex.exerciseName} alas`}
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost-danger btn-sm"
                            onClick={() => removeExercise(ex.id)}
                            aria-label={`Poista ${ex.exerciseName}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {livePrBanner?.workoutExId === ex.id && (
                        <div
                          key={livePrBanner.key}
                          className="gym-card-pr-stamp is-sheen"
                          role="status"
                        >
                          UUSI ENNÄTYS &middot; e1RM {formatDecimalFi(livePrBanner.e1rmKg, 1)} kg
                        </div>
                      )}

                      {persistentNote && (
                        <div className="gym-exercise-note-banner">{persistentNote}</div>
                      )}

                      <div className="gym-set-table" role="table" aria-label={`${ex.exerciseName} sarjat`}>
                        <div className="gym-set-head" role="row">
                          <span role="columnheader" aria-label="Sarja" />
                          <span role="columnheader">Edellinen</span>
                          <span role="columnheader">kg</span>
                          <span role="columnheader">Toistot</span>
                          <span role="columnheader" className="gym-set-head-check">
                            ✓
                          </span>
                        </div>

                        {ex.sets.map((set, setIdx) => {
                          if (set.type !== 'warmup') normalSetCounter += 1;
                          const badgeText =
                            set.type === 'normal'
                              ? String(normalSetCounter)
                              : GYM_SET_TYPE_SHORT[set.type];
                          const prevSet = prevSets[setIdx];
                          const isJustCompleted = justCompletedSetId === set.id;
                          const isPrRow = set.completed && prSetIds.has(set.id);
                          const isJustPr = justPrSetId === set.id;
                          const isExiting = exitingSetIds.has(set.id);

                          return (
                            <GymSetRow
                              key={set.id}
                              workoutExId={ex.id}
                              exerciseId={ex.exerciseId}
                              set={set}
                              setIdx={setIdx}
                              badgeText={badgeText}
                              prevSet={prevSet}
                              isJustCompleted={isJustCompleted}
                              isPrRow={isPrRow}
                              isJustPr={isJustPr}
                              isExiting={isExiting}
                              canRemove={ex.sets.length > 1}
                              onCycleSetType={handleCycleSetType}
                              onUpdateSet={updateSet}
                              onToggleSetComplete={handleToggleSetComplete}
                              onRemoveSet={handleRemoveSet}
                            />
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        className="btn btn-ghost btn-sm full-width gym-add-set-btn"
                        onClick={() => addSet(ex.id)}
                      >
                        <Plus size={14} />
                        Lisää sarja
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="gym-overlay-footer-actions">
              {activeWorkout.exercises.length > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary full-width"
                  onClick={onOpenPicker}
                >
                  <Plus size={16} />
                  Lisää liike
                </button>
              )}

              <button
                type="button"
                className="btn btn-ghost-danger full-width"
                onClick={onOpenDiscardConfirm}
              >
                {isEdit ? 'Peruuta muokkaus' : 'Hylkää treeni'}
              </button>
            </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export const GymWorkoutOverlay: React.FC<GymWorkoutOverlayProps> = ({
  onOpenExerciseDetail,
}) => {
  const { data } = useTrainingData();
  const preferences = useTrainingPreferences();
  const {
    activeWorkout,
    displayMode,
    restTimer,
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
    adjustRestTimer,
    skipRestTimer,
  } = useGymWorkoutState();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerMounted, setPickerMounted] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [finishMounted, setFinishMounted] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  useEffect(() => {
    if (pickerOpen) setPickerMounted(true);
  }, [pickerOpen]);

  useEffect(() => {
    if (finishOpen) setFinishMounted(true);
  }, [finishOpen]);

  const exerciseMap = useMemo(
    () => buildGymExerciseMap(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const activeExerciseIdsRef = useRef<string[]>([]);
  const activeExerciseIds = useMemo(() => {
    const next = activeWorkout
      ? Array.from(new Set(activeWorkout.exercises.map((e) => e.exerciseId)))
      : [];
    const prev = activeExerciseIdsRef.current;
    if (prev.length === next.length && prev.every((id, idx) => id === next[idx])) {
      return prev;
    }
    activeExerciseIdsRef.current = next;
    return next;
  }, [activeWorkout]);
  const editingSessionId = activeWorkout?.editingSessionId;

  const previousSetsByExercise = useMemo(() => {
    if (activeExerciseIds.length === 0) return new Map<string, GymSet[]>();
    return getPreviousExerciseSetsMap(
      data.sessions,
      activeExerciseIds,
      editingSessionId
    );
  }, [activeExerciseIds, data.sessions, editingSessionId]);

  const historicalBestByExercise = useMemo(() => {
    if (activeExerciseIds.length === 0) return new Map<string, number>();
    return getHistoricalBest1RmMap(
      data.sessions,
      activeExerciseIds,
      editingSessionId
    );
  }, [activeExerciseIds, data.sessions, editingSessionId]);

  const isExpanded = Boolean(activeWorkout && displayMode === 'expanded');
  const isEdit = activeWorkout?.mode === 'edit';

  const [renderExpanded, setRenderExpanded] = useState(isExpanded);
  const [isClosingOverlay, setIsClosingOverlay] = useState(false);
  const prevExpandedRef = useRef(isExpanded);
  const closeOverlayTimerRef = useRef<number | null>(null);
  const lastExpandedWorkoutRef = useRef<ActiveGymWorkout | null>(isExpanded ? activeWorkout : null);
  if (isExpanded && activeWorkout) {
    lastExpandedWorkoutRef.current = activeWorkout;
  }

  useEffect(() => {
    if (closeOverlayTimerRef.current !== null) {
      window.clearTimeout(closeOverlayTimerRef.current);
      closeOverlayTimerRef.current = null;
    }

    const wasExpanded = prevExpandedRef.current;
    prevExpandedRef.current = isExpanded;

    if (isExpanded) {
      setRenderExpanded(true);
      setIsClosingOverlay(false);
      return;
    }

    if (!wasExpanded || shouldSkipMotion()) {
      setRenderExpanded(false);
      setIsClosingOverlay(false);
      return;
    }

    setIsClosingOverlay(true);
    closeOverlayTimerRef.current = window.setTimeout(() => {
      closeOverlayTimerRef.current = null;
      setRenderExpanded(false);
      setIsClosingOverlay(false);
    }, 220);
  }, [isExpanded]);

  useEffect(() => {
    return () => {
      if (closeOverlayTimerRef.current !== null) {
        window.clearTimeout(closeOverlayTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isExpanded) {
      setPickerOpen(false);
      setFinishOpen(false);
      setDiscardConfirmOpen(false);
      return;
    }
    acquireBodyScrollLock('gym-workout-overlay');
    acquireShellRecess('gym-workout-overlay');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (hasOpenModal()) return;
      e.preventDefault();
      if (isEdit) {
        setDiscardConfirmOpen(true);
      } else {
        minimize();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      releaseBodyScrollLock('gym-workout-overlay');
      releaseShellRecess('gym-workout-overlay');
    };
  }, [isExpanded, isEdit, minimize]);

  const sheetWorkout = isExpanded ? activeWorkout : lastExpandedWorkoutRef.current;

  return (
    <>
      {renderExpanded && sheetWorkout && (
        <GymWorkoutExpandedSheet
          key="gym-expanded"
          activeWorkout={sheetWorkout}
          isClosing={isClosingOverlay}
          restTimer={restTimer}
          exerciseMap={exerciseMap}
          previousSetsByExercise={previousSetsByExercise}
          historicalBestByExercise={historicalBestByExercise}
          gymExerciseNotes={preferences.gymExerciseNotes}
          minimize={minimize}
          setWorkoutName={setWorkoutName}
          removeExercise={removeExercise}
          moveExercise={moveExercise}
          setExerciseRestSeconds={setExerciseRestSeconds}
          addSet={addSet}
          updateSet={updateSet}
          removeSet={removeSet}
          toggleSetComplete={toggleSetComplete}
          adjustRestTimer={adjustRestTimer}
          skipRestTimer={skipRestTimer}
          onOpenExerciseDetail={onOpenExerciseDetail}
          onOpenPicker={() => setPickerOpen(true)}
          onOpenFinish={() => setFinishOpen(true)}
          onOpenDiscardConfirm={() => setDiscardConfirmOpen(true)}
        />
      )}

      {isExpanded && activeWorkout && (
        <>
          {pickerMounted && (
            <Suspense fallback={null}>
              <GymExercisePickerModal
                open={pickerOpen}
                onClose={() => setPickerOpen(false)}
                onSelect={addExercise}
                excludeExerciseIds={activeWorkout.exercises.map((e) => e.exerciseId)}
              />
            </Suspense>
          )}

          {finishMounted && (
            <GymFinishModal
              open={finishOpen}
              onClose={() => setFinishOpen(false)}
              onAfterClose={() => setFinishMounted(false)}
            />
          )}

          <ConfirmDialog
            open={discardConfirmOpen}
            title={isEdit ? 'Peruutetaanko muutokset?' : 'Hylätäänkö käynnissä oleva treeni?'}
            description={
              isEdit
                ? 'Tekemäsi muutokset salitreeniin menetetään.'
                : 'Kirjaamiasi sarjoja ei tallenneta treenihistoriaan.'
            }
            confirmLabel={isEdit ? 'Peruuta muutokset' : 'Hylkää treeni'}
            cancelLabel="Jatka treeniä"
            onConfirm={() => {
              setDiscardConfirmOpen(false);
              discardWorkout();
            }}
            onCancel={() => setDiscardConfirmOpen(false)}
          />
        </>
      )}
    </>
  );
};
