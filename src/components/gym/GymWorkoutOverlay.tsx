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
import { rubberBandDistance, useElasticOverscroll } from '../../hooks/useElasticOverscroll';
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

interface SetNumberInputProps {
  mode: 'decimal' | 'integer';
  value: number | null;
  placeholder: string;
  ariaLabel: string;
  onChangeValue: (next: number | null) => void;
}

const SetNumberInput: React.FC<SetNumberInputProps> = ({
  mode,
  value,
  placeholder,
  ariaLabel,
  onChangeValue,
}) => {
  const [draft, setDraft] = useState<string>(() => (value === null ? '' : String(value)));
  const [focusPlaceholder, setFocusPlaceholder] = useState<string | null>(null);
  const isFocusedRef = useRef(false);
  const didEditRef = useRef(false);
  const focusValueRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setDraft(value === null ? '' : String(value));
    }
  }, [value]);

  return (
    <input
      type="text"
      inputMode={mode === 'decimal' ? 'decimal' : 'numeric'}
      className="gym-set-input tabular-nums"
      aria-label={ariaLabel}
      placeholder={focusPlaceholder ?? placeholder}
      value={draft}
      onFocus={() => {
        isFocusedRef.current = true;
        didEditRef.current = false;
        focusValueRef.current = value;
        setFocusPlaceholder(value === null ? null : String(value));
        setDraft('');
      }}
      onKeyDown={(e) => {
        if (
          (e.key === 'Backspace' || e.key === 'Delete') &&
          draft === '' &&
          !didEditRef.current &&
          focusValueRef.current !== null
        ) {
          didEditRef.current = true;
          focusValueRef.current = null;
          setFocusPlaceholder(null);
          onChangeValue(null);
        }
      }}
      onChange={(e) => {
        const raw = e.target.value;
        didEditRef.current = true;
        setDraft(raw);
        if (mode === 'decimal') {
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
        } else {
          const normalized = raw.trim();
          if (!normalized) {
            onChangeValue(null);
            return;
          }
          const parsed = parseIntInput(raw);
          if (parsed !== null) {
            onChangeValue(parsed);
          }
        }
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        setFocusPlaceholder(null);
        if (!didEditRef.current && draft === '') {
          const restored = focusValueRef.current;
          setDraft(restored === null ? '' : String(restored));
          return;
        }
        const parsed =
          mode === 'decimal' ? parseDecimalInput(draft) : parseIntInput(draft);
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
  minimizeAfterDrag: () => void;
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
  onRequestRemoveLastSet: (workoutExId: string, exerciseName: string) => void;
}

const SWIPE_LOCK_PX = 8;
const SWIPE_RAW_TRIGGER_PX = 76;
const SWIPE_ARM_OFFSET_PX = 70;
const SWIPE_DISARM_OFFSET_PX = 62;
const SWIPE_MAX_EXTRA_PX = 48;
const SWIPE_EXTRA_RESISTANCE = 0.35;

export function computeSwipeOffset(rawDx: number): number {
  if (!Number.isFinite(rawDx) || rawDx <= 0) return 0;
  if (rawDx <= SWIPE_RAW_TRIGGER_PX) {
    return (rawDx / SWIPE_RAW_TRIGGER_PX) * SWIPE_ARM_OFFSET_PX;
  }
  return (
    SWIPE_ARM_OFFSET_PX +
    rubberBandDistance(
      rawDx - SWIPE_RAW_TRIGGER_PX,
      SWIPE_MAX_EXTRA_PX,
      SWIPE_EXTRA_RESISTANCE
    )
  );
}

interface GymSetRowProps {
  workoutExId: string;
  exerciseId: string;
  exerciseName: string;
  set: GymSet;
  setIdx: number;
  badgeText: string;
  prevSet: GymSet | undefined;
  isJustCompleted: boolean;
  isPrRow: boolean;
  isJustPr: boolean;
  isExiting: boolean;
  isSwipeExiting: boolean;
  isLastSet: boolean;
  onCycleSetType: (workoutExId: string, set: GymSet) => void;
  onUpdateSet: (
    workoutExerciseId: string,
    setId: string,
    patch: Partial<Pick<GymSet, 'weightKg' | 'reps' | 'type'>>
  ) => void;
  onToggleSetComplete: (workoutExId: string, exerciseId: string, set: GymSet) => void;
  onRemoveSet: (workoutExId: string, setId: string, fromSwipe?: boolean) => boolean;
  onRequestRemoveLastSet: (workoutExId: string, exerciseName: string) => void;
}

const GymSetRow = React.memo<GymSetRowProps>(({
  workoutExId,
  exerciseId,
  exerciseName,
  set,
  setIdx,
  badgeText,
  prevSet,
  isJustCompleted,
  isPrRow,
  isJustPr,
  isExiting,
  isSwipeExiting,
  isLastSet,
  onCycleSetType,
  onUpdateSet,
  onToggleSetComplete,
  onRemoveSet,
  onRequestRemoveLastSet,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLSpanElement>(null);
  const swipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    axis: 'undecided' | 'horizontal';
    offset: number;
    armed: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const snapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
    };
  }, []);

  const handleWeightChange = useCallback(
    (nextWeight: number | null) => {
      onUpdateSet(workoutExId, set.id, { weightKg: nextWeight });
    },
    [onUpdateSet, workoutExId, set.id]
  );

  const handleRepsChange = useCallback(
    (nextReps: number | null) => {
      onUpdateSet(workoutExId, set.id, { reps: nextReps });
    },
    [onUpdateSet, workoutExId, set.id]
  );

  const snapBack = useCallback(() => {
    const wrap = wrapRef.current;
    const row = rowRef.current;
    if (wrap) {
      wrap.classList.remove('is-armed');
    }
    if (!row) return;
    row.classList.remove('is-committing-delete');
    if (shouldSkipMotion()) {
      row.classList.remove('is-snapping');
      row.style.transform = '';
      if (wrap) {
        wrap.classList.remove('is-swiping');
        wrap.style.removeProperty('--swipe-progress');
      }
      return;
    }
    row.classList.add('is-snapping');
    row.style.transform = 'translate3d(0px, 0, 0)';
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
    }
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      row.classList.remove('is-snapping');
      row.style.transform = '';
      if (wrap) {
        wrap.classList.remove('is-swiping');
        wrap.style.removeProperty('--swipe-progress');
      }
    }, 320);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isExiting || isSwipeExiting || e.pointerType !== 'touch') return;
    if ((e.target as HTMLElement | null)?.closest('input, textarea, select')) {
      return;
    }
    const row = rowRef.current;
    if (!row) return;

    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    row.classList.remove('is-snapping');
    suppressClickRef.current = false;
    swipeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      axis: 'undecided',
      offset: 0,
      armed: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = swipeRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (state.axis === 'undecided') {
      if (Math.abs(dx) < SWIPE_LOCK_PX && Math.abs(dy) < SWIPE_LOCK_PX) {
        return;
      }
      if (dx <= 0 || Math.abs(dx) <= Math.abs(dy) * 1.15) {
        swipeRef.current = null;
        return;
      }
      state.axis = 'horizontal';
      suppressClickRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors in synthetic test environments
      }
      wrapRef.current?.classList.add('is-swiping');
    }

    const offset = computeSwipeOffset(dx);
    state.offset = offset;

    if (rowRef.current) {
      rowRef.current.style.transform = `translate3d(${offset.toFixed(2)}px, 0, 0)`;
    }
    if (wrapRef.current) {
      const progress = Math.min(1, offset / SWIPE_ARM_OFFSET_PX);
      wrapRef.current.style.setProperty('--swipe-progress', progress.toFixed(3));
    }

    if (!state.armed && offset >= SWIPE_ARM_OFFSET_PX) {
      state.armed = true;
      wrapRef.current?.classList.add('is-armed');
      triggerHaptic('swipeAction');
    } else if (state.armed && offset < SWIPE_DISARM_OFFSET_PX) {
      state.armed = false;
      wrapRef.current?.classList.remove('is-armed');
      triggerHaptic('selection');
    }
  };

  const finishSwipe = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const state = swipeRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    swipeRef.current = null;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture errors
    }

    if (state.axis !== 'horizontal') return;

    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = window.setTimeout(() => {
      suppressTimerRef.current = null;
      suppressClickRef.current = false;
    }, 0);

    if (!cancelled && state.armed) {
      if (isLastSet) {
        snapBack();
        onRequestRemoveLastSet(workoutExId, exerciseName);
      } else {
        const accepted = onRemoveSet(workoutExId, set.id, true);
        if (accepted) {
          if (!shouldSkipMotion() && rowRef.current) {
            rowRef.current.classList.add('is-committing-delete');
            rowRef.current.style.transform = 'translate3d(102%, 0, 0)';
          }
        } else {
          snapBack();
          onRequestRemoveLastSet(workoutExId, exerciseName);
        }
      }
    } else {
      snapBack();
    }
  };

  useEffect(() => {
    if (!isExiting && !isSwipeExiting && !swipeRef.current && rowRef.current) {
      rowRef.current.classList.remove('is-committing-delete');
      rowRef.current.style.transform = '';
      wrapRef.current?.classList.remove('is-armed', 'is-swiping');
      wrapRef.current?.style.removeProperty('--swipe-progress');
    }
  }, [isExiting, isSwipeExiting]);

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  return (
    <div
      ref={wrapRef}
      className={`gym-set-swipe-wrap${isExiting ? ' is-exiting' : ''}${
        isSwipeExiting ? ' is-swipe-exiting' : ''
      }`}
    >
      <div className="gym-set-swipe-action" aria-hidden="true">
        <span ref={iconRef} className="gym-set-swipe-icon">
          <Trash2 size={16} />
        </span>
      </div>
      <div
        ref={rowRef}
        role="row"
        className={`gym-set-row ${set.completed ? 'is-completed' : ''} ${
          isJustCompleted ? 'is-just-completed' : ''
        } ${isPrRow ? 'is-pr-row' : ''} ${isJustPr ? 'is-just-pr' : ''} ${
          set.type !== 'normal' ? `is-type-${set.type}` : ''
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishSwipe(e, false)}
        onPointerCancel={(e) => finishSwipe(e, true)}
        onClickCapture={handleClickCapture}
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

        <SetNumberInput
          mode="decimal"
          value={set.weightKg}
          ariaLabel={`Sarja ${setIdx + 1} paino kg`}
          placeholder={
            prevSet?.weightKg !== null && prevSet?.weightKg !== undefined
              ? String(prevSet.weightKg)
              : '0'
          }
          onChangeValue={handleWeightChange}
        />

        <SetNumberInput
          mode="integer"
          value={set.reps}
          ariaLabel={`Sarja ${setIdx + 1} toistot`}
          placeholder={
            prevSet?.reps !== null && prevSet?.reps !== undefined ? String(prevSet.reps) : '0'
          }
          onChangeValue={handleRepsChange}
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
          <button
            type="button"
            className="gym-set-remove-btn"
            onClick={() =>
              isLastSet
                ? onRequestRemoveLastSet(workoutExId, exerciseName)
                : onRemoveSet(workoutExId, set.id)
            }
            aria-label={`Poista sarja ${setIdx + 1}`}
          >
            <X size={12} />
          </button>
        </div>
      </div>
    </div>
  );
});

const SHEET_DRAG_ACTIVATE_PX = 8;
const SHEET_DISMISS_DISTANCE_PX = 90;
const SHEET_DISMISS_VELOCITY_PX_S = 450;

const GymWorkoutExpandedSheet: React.FC<GymWorkoutExpandedSheetProps> = ({
  activeWorkout,
  isClosing,
  restTimer,
  exerciseMap,
  previousSetsByExercise,
  historicalBestByExercise,
  gymExerciseNotes,
  minimize,
  minimizeAfterDrag,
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
  onRequestRemoveLastSet,
}) => {
  const sheetRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    dragging: boolean;
    startedOnInput: boolean;
  } | null>(null);
  const suppressHeaderClickRef = useRef(false);
  const suppressHeaderClickTimerRef = useRef<number | null>(null);
  const dragDismissTimerRef = useRef<number | null>(null);
  const isDragDismissingRef = useRef(false);
  const isClosingRef = useRef(isClosing);
  isClosingRef.current = isClosing;
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);
  const isEdit = activeWorkout.mode === 'edit';

  const handleMinimize = useCallback(() => {
    runViewTransition(minimize);
  }, [minimize]);

  const commitDragMinimize = useCallback(() => {
    if (isDragDismissingRef.current) return;
    triggerHaptic('tap');
    if (shouldSkipMotion()) {
      setShellRecessDragProgress(null);
      minimizeAfterDrag();
      return;
    }
    isDragDismissingRef.current = true;
    setShellRecessDragProgress(null);
    if (sheetRef.current) {
      sheetRef.current.style.pointerEvents = 'none';
      sheetRef.current.style.transition =
        'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 220ms ease-out';
      sheetRef.current.style.transform = 'translate3d(0px, 100%, 0px) scale(0.94)';
      sheetRef.current.style.borderTopLeftRadius = '24px';
      sheetRef.current.style.borderTopRightRadius = '24px';
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = 'opacity 200ms ease-out';
      backdropRef.current.style.opacity = '0';
    }
    dragDismissTimerRef.current = window.setTimeout(() => {
      dragDismissTimerRef.current = null;
      isDragDismissingRef.current = false;
      minimizeAfterDrag();
    }, 220);
  }, [minimizeAfterDrag]);

  const applySheetDragVisual = useCallback((rawDy: number) => {
    const dy = rawDy < 0 ? rawDy * 0.05 : rawDy;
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
  }, []);

  const resetSheetDragVisual = useCallback(() => {
    setShellRecessDragProgress(null);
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
  }, []);

  useElasticOverscroll({
    scrollContainer: scrollRef,
    contentRef: scrollContentRef,
    disabled: !isEdit,
  });

  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || isEdit) return;

    let state: {
      startX: number;
      startY: number;
      lastY: number;
      lastTime: number;
      velocityY: number;
      axis: 'undecided' | 'sheet-drag' | 'ignored';
    } | null = null;

    const handleTouchStart = (e: TouchEvent) => {
      if (
        isClosingRef.current ||
        isDragDismissingRef.current ||
        e.touches.length !== 1 ||
        scrollEl.scrollTop > 1
      ) {
        state = null;
        return;
      }
      if ((e.target as Element | null)?.closest('input, textarea, select')) {
        state = null;
        return;
      }
      const touch = e.touches[0];
      state = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastY: 0,
        lastTime: performance.now(),
        velocityY: 0,
        axis: 'undecided',
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!state) return;
      if (e.touches.length !== 1) {
        if (state.axis === 'sheet-drag') {
          resetSheetDragVisual();
        }
        state = null;
        return;
      }
      if (state.axis === 'ignored') return;

      const touch = e.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;

      if (state.axis === 'undecided') {
        if (
          Math.abs(dx) < SHEET_DRAG_ACTIVATE_PX &&
          Math.abs(dy) < SHEET_DRAG_ACTIVATE_PX
        ) {
          return;
        }
        if (dy <= 0 || Math.abs(dy) <= Math.abs(dx) * 1.15 || scrollEl.scrollTop > 1) {
          state.axis = 'ignored';
          return;
        }
        state.axis = 'sheet-drag';
        state.startY = touch.clientY;
        state.lastY = 0;
        state.lastTime = performance.now();
        if (sheetRef.current) sheetRef.current.style.transition = 'none';
        if (backdropRef.current) backdropRef.current.style.transition = 'none';
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      const rawDy = touch.clientY - state.startY;
      const nextDy = rawDy < 0 ? rawDy * 0.05 : rawDy;
      const now = performance.now();
      const dt = now - state.lastTime;
      if (dt > 0) {
        state.velocityY = ((nextDy - state.lastY) / dt) * 1000;
        state.lastTime = now;
      }
      state.lastY = nextDy;
      applySheetDragVisual(rawDy);
    };

    const finishTouch = (cancelled: boolean) => {
      if (!state) return;
      const current = state;
      state = null;
      if (current.axis !== 'sheet-drag') return;
      if (
        !cancelled &&
        !isClosingRef.current &&
        (current.lastY > SHEET_DISMISS_DISTANCE_PX ||
          current.velocityY > SHEET_DISMISS_VELOCITY_PX_S)
      ) {
        commitDragMinimize();
      } else {
        resetSheetDragVisual();
      }
    };

    const handleTouchEnd = () => finishTouch(false);
    const handleTouchCancel = () => finishTouch(true);

    scrollEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    scrollEl.addEventListener('touchmove', handleTouchMove, { passive: false });
    scrollEl.addEventListener('touchend', handleTouchEnd, { passive: true });
    scrollEl.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      scrollEl.removeEventListener('touchstart', handleTouchStart);
      scrollEl.removeEventListener('touchmove', handleTouchMove);
      scrollEl.removeEventListener('touchend', handleTouchEnd);
      scrollEl.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [isEdit, applySheetDragVisual, resetSheetDragVisual, commitDragMinimize]);

  const [justCompletedSetId, setJustCompletedSetId] = useState<string | null>(null);
  const [justPrSetId, setJustPrSetId] = useState<string | null>(null);
  const [livePrBanner, setLivePrBanner] = useState<{
    workoutExId: string;
    e1rmKg: number;
    key: number;
  } | null>(null);
  const [exitingSets, setExitingSets] = useState<Map<string, 'button' | 'swipe'>>(
    () => new Map()
  );
  const completedTimerRef = useRef<number | null>(null);
  const prTimerRef = useRef<number | null>(null);
  const prBannerTimerRef = useRef<number | null>(null);
  const removeTimersRef = useRef<
    Map<string, { tid: number; collapseTid?: number; workoutExId: string; setId: string }>
  >(new Map());
  const removeSetRef = useRef(removeSet);
  removeSetRef.current = removeSet;

  const flushPendingSetRemovals = useCallback(() => {
    const removeTimers = removeTimersRef.current;
    if (removeTimers.size === 0) return;
    const entries = Array.from(removeTimers.values());
    removeTimers.clear();
    for (const entry of entries) {
      if (entry.collapseTid !== undefined) {
        window.clearTimeout(entry.collapseTid);
      }
      window.clearTimeout(entry.tid);
      removeSetRef.current(entry.workoutExId, entry.setId);
    }
    setExitingSets(new Map());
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
    isDragDismissingRef.current = false;
    if (sheetRef.current) {
      sheetRef.current.style.pointerEvents = '';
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
      if (suppressHeaderClickTimerRef.current !== null) {
        window.clearTimeout(suppressHeaderClickTimerRef.current);
      }
      if (dragDismissTimerRef.current !== null) {
        window.clearTimeout(dragDismissTimerRef.current);
      }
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
    (workoutExId: string, setId: string, fromSwipe = false): boolean => {
      const targetEx = activeWorkout.exercises.find((e) => e.id === workoutExId);
      if (targetEx) {
        let pendingOther = 0;
        for (const pending of removeTimersRef.current.values()) {
          if (pending.workoutExId === workoutExId && pending.setId !== setId) {
            pendingOther += 1;
          }
        }
        if (targetEx.sets.length - pendingOther <= 1) {
          return false;
        }
      }
      if (shouldSkipMotion()) {
        removeSet(workoutExId, setId);
        return true;
      }
      if (removeTimersRef.current.has(setId)) return true;

      if (fromSwipe) {
        const collapseTid = window.setTimeout(() => {
          setExitingSets((prev) => {
            const next = new Map(prev);
            next.set(setId, 'swipe');
            return next;
          });
        }, 180);
        const tid = window.setTimeout(() => {
          removeTimersRef.current.delete(setId);
          removeSet(workoutExId, setId);
          setExitingSets((prev) => {
            const next = new Map(prev);
            next.delete(setId);
            return next;
          });
        }, 350);
        removeTimersRef.current.set(setId, { tid, collapseTid, workoutExId, setId });
        return true;
      }

      setExitingSets((prev) => {
        const next = new Map(prev);
        next.set(setId, 'button');
        return next;
      });
      const tid = window.setTimeout(() => {
        removeTimersRef.current.delete(setId);
        removeSet(workoutExId, setId);
        setExitingSets((prev) => {
          const next = new Map(prev);
          next.delete(setId);
          return next;
        });
      }, 180);
      removeTimersRef.current.set(setId, { tid, workoutExId, setId });
      return true;
    },
    [activeWorkout.exercises, removeSet]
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
    if (isEdit || isClosing || isDragDismissingRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, select, textarea, a')) {
      return;
    }
    if (target?.closest('input') && document.activeElement === target) {
      return;
    }
    suppressHeaderClickRef.current = false;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastY: 0,
      lastTime: performance.now(),
      velocityY: 0,
      dragging: false,
      startedOnInput: Boolean(target?.closest('input')),
    };
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const rawDy = e.clientY - state.startY;

    if (!state.dragging) {
      if (
        Math.abs(rawDy) < SHEET_DRAG_ACTIVATE_PX &&
        Math.abs(dx) < SHEET_DRAG_ACTIVATE_PX
      ) {
        return;
      }
      if (rawDy <= 0 || Math.abs(rawDy) <= Math.abs(dx)) {
        dragStateRef.current = null;
        return;
      }
      state.dragging = true;
      state.startY = e.clientY;
      state.lastY = 0;
      state.lastTime = performance.now();
      suppressHeaderClickRef.current = true;
      if (state.startedOnInput && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors in synthetic test environments
      }
      if (sheetRef.current) sheetRef.current.style.transition = 'none';
      if (backdropRef.current) backdropRef.current.style.transition = 'none';
      return;
    }

    const dy = rawDy < 0 ? rawDy * 0.05 : rawDy;
    const now = performance.now();
    const dt = now - state.lastTime;
    if (dt > 0) {
      state.velocityY = ((dy - state.lastY) / dt) * 1000;
      state.lastTime = now;
    }
    state.lastY = dy;
    applySheetDragVisual(rawDy);
  };

  const finishHeaderDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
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

    if (!state.dragging) return;

    if (suppressHeaderClickTimerRef.current !== null) {
      window.clearTimeout(suppressHeaderClickTimerRef.current);
    }
    suppressHeaderClickTimerRef.current = window.setTimeout(() => {
      suppressHeaderClickTimerRef.current = null;
      suppressHeaderClickRef.current = false;
    }, 0);

    if (
      !cancelled &&
      (state.lastY > SHEET_DISMISS_DISTANCE_PX ||
        state.velocityY > SHEET_DISMISS_VELOCITY_PX_S)
    ) {
      commitDragMinimize();
      return;
    }

    resetSheetDragVisual();
  };

  const handleHeaderClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressHeaderClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressHeaderClickRef.current = false;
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
            onPointerUp={(e) => finishHeaderDrag(e, false)}
            onPointerCancel={(e) => finishHeaderDrag(e, true)}
            onClickCapture={handleHeaderClickCapture}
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
                          const exitMode = exitingSets.get(set.id);
                          const isExiting = exitMode !== undefined;
                          const isSwipeExiting = exitMode === 'swipe';
                          let pendingRemoveForExercise = 0;
                          for (const pending of removeTimersRef.current.values()) {
                            if (pending.workoutExId === ex.id && pending.setId !== set.id) {
                              pendingRemoveForExercise += 1;
                            }
                          }
                          const isLastRemainingSet = ex.sets.length - pendingRemoveForExercise <= 1;

                          return (
                            <GymSetRow
                              key={set.id}
                              workoutExId={ex.id}
                              exerciseId={ex.exerciseId}
                              exerciseName={meta?.name ?? ex.exerciseName}
                              set={set}
                              setIdx={setIdx}
                              badgeText={badgeText}
                              prevSet={prevSet}
                              isJustCompleted={isJustCompleted}
                              isPrRow={isPrRow}
                              isJustPr={isJustPr}
                              isExiting={isExiting}
                              isSwipeExiting={isSwipeExiting}
                              isLastSet={isLastRemainingSet}
                              onCycleSetType={handleCycleSetType}
                              onUpdateSet={updateSet}
                              onToggleSetComplete={handleToggleSetComplete}
                              onRemoveSet={handleRemoveSet}
                              onRequestRemoveLastSet={onRequestRemoveLastSet}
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
  const [pendingDeleteExercise, setPendingDeleteExercise] = useState<{
    workoutExerciseId: string;
    exerciseName: string;
  } | null>(null);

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
  const skipCloseAnimRef = useRef(false);
  const lastExpandedWorkoutRef = useRef<ActiveGymWorkout | null>(isExpanded ? activeWorkout : null);
  if (isExpanded && activeWorkout) {
    lastExpandedWorkoutRef.current = activeWorkout;
  }

  const handleMinimizeAfterDrag = useCallback(() => {
    skipCloseAnimRef.current = true;
    minimize();
  }, [minimize]);

  useEffect(() => {
    if (closeOverlayTimerRef.current !== null) {
      window.clearTimeout(closeOverlayTimerRef.current);
      closeOverlayTimerRef.current = null;
    }

    const wasExpanded = prevExpandedRef.current;
    prevExpandedRef.current = isExpanded;

    if (isExpanded) {
      skipCloseAnimRef.current = false;
      setRenderExpanded(true);
      setIsClosingOverlay(false);
      return;
    }

    if (!wasExpanded || shouldSkipMotion() || skipCloseAnimRef.current) {
      skipCloseAnimRef.current = false;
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
      setPendingDeleteExercise(null);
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
          minimizeAfterDrag={handleMinimizeAfterDrag}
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
          onRequestRemoveLastSet={(workoutExerciseId, exerciseName) =>
            setPendingDeleteExercise({ workoutExerciseId, exerciseName })
          }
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

          <ConfirmDialog
            open={pendingDeleteExercise !== null}
            title="Poistetaanko liike?"
            description={
              pendingDeleteExercise
                ? `Tämä on liikkeen ${pendingDeleteExercise.exerciseName} ainoa sarja. Haluatko poistaa koko liikkeen treenistä?`
                : ''
            }
            confirmLabel="Poista liike"
            cancelLabel="Peruuta"
            onConfirm={() => {
              if (pendingDeleteExercise) {
                removeExercise(pendingDeleteExercise.workoutExerciseId);
              }
              setPendingDeleteExercise(null);
            }}
            onCancel={() => setPendingDeleteExercise(null)}
          />
        </>
      )}
    </>
  );
};
