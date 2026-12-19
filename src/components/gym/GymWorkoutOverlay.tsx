import React, { useMemo, useRef, useState } from 'react';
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
import { useTraining } from '../../context/TrainingContext';
import { buildGymExerciseMap } from '../../data/gymExercises';
import { useElasticOverscroll } from '../../hooks/useElasticOverscroll';
import {
  GYM_SET_TYPE_SHORT,
  GymExercise,
  GymSet,
  GymSetType,
} from '../../types/training';
import {
  calculateWorkoutVolume,
  countCompletedSets,
  getPreviousExerciseSetsMap,
} from '../../utils/gymAnalytics';
import { ConfirmDialog } from '../ConfirmDialog';
import { CustomSelect } from '../CustomSelect';
import { GymExercisePickerModal } from './GymExercisePickerModal';
import { GymFinishModal } from './GymFinishModal';

interface GymWorkoutOverlayProps {
  onOpenExerciseDetail: (exerciseId: string) => void;
}

const SET_TYPE_CYCLE: GymSetType[] = ['normal', 'warmup', 'drop', 'failure'];
const REST_PRESETS = [0, 60, 90, 120, 150, 180];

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
    if (!isRestRunning || !restTimer) return null;

    const restProgressPct =
      restTimer.totalSeconds > 0
        ? Math.max(0, Math.min(100, (restRemainingSeconds / restTimer.totalSeconds) * 100))
        : 0;

    return (
      <div className="gym-rest-banner" role="region" aria-label="Lepoajastin">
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
    );
  }
);
GymRestBanner.displayName = 'GymRestBanner';

interface GymWorkoutExpandedSheetProps {
  activeWorkout: ActiveGymWorkout;
  restTimer: GymRestTimer | null;
  exerciseMap: Map<string, GymExercise>;
  previousSetsByExercise: Map<string, GymSet[]>;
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
  onOpenExerciseDetail: (exerciseId: string) => void;
  onOpenPicker: () => void;
  onOpenFinish: () => void;
  onOpenDiscardConfirm: () => void;
}

const GymWorkoutExpandedSheet: React.FC<GymWorkoutExpandedSheetProps> = ({
  activeWorkout,
  restTimer,
  exerciseMap,
  previousSetsByExercise,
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
  useElasticOverscroll({
    scrollContainer: scrollRef,
    contentRef: scrollContentRef,
  });

  const isEdit = activeWorkout.mode === 'edit';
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
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture errors
    }

    if (state.lastY > 100 || state.velocityY > 450) {
      minimize();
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

  const handleCycleSetType = (workoutExId: string, set: GymSet) => {
    const idx = SET_TYPE_CYCLE.indexOf(set.type);
    const nextType = SET_TYPE_CYCLE[(idx + 1) % SET_TYPE_CYCLE.length];
    updateSet(workoutExId, set.id, { type: nextType });
  };

  return (
    <div className="gym-overlay-root">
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
                onClick={isEdit ? onOpenDiscardConfirm : minimize}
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
                  <span>{completedSets} sarjaa</span>
                  <span>&middot;</span>
                  <span>{totalVolume.toLocaleString('fi-FI')} kg</span>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm gym-overlay-finish-btn"
                onClick={onOpenFinish}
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
                  Lisää liike kirjastosta, kirjaa sarjat ja kuittaa ne — lepoajastin käynnistyy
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
                          onClick={() => onOpenExerciseDetail(ex.exerciseId)}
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
                            options={[
                              ...(!REST_PRESETS.includes(ex.restSeconds)
                                ? [{ value: String(ex.restSeconds), label: `Lepo ${ex.restSeconds}s` }]
                                : []),
                              { value: '0', label: 'Ei lepoa' },
                              { value: '60', label: '60s' },
                              { value: '90', label: '90s' },
                              { value: '120', label: '2:00' },
                              { value: '150', label: '2:30' },
                              { value: '180', label: '3:00' },
                            ]}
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

                          return (
                            <div
                              key={set.id}
                              role="row"
                              className={`gym-set-row ${set.completed ? 'is-completed' : ''} ${
                                set.type !== 'normal' ? `is-type-${set.type}` : ''
                              }`}
                            >
                              <span
                                className="gym-set-row-fill"
                                aria-hidden="true"
                              />
                              <button
                                type="button"
                                className={`gym-set-type-btn type-${set.type}`}
                                onClick={() => handleCycleSetType(ex.id, set)}
                                aria-label={`Sarjan tyyppi: ${badgeText}`}
                                title="Napauta vaihtaaksesi sarjatyyppiä (Normaali / W / D / F)"
                              >
                                {badgeText}
                              </button>

                              <span className="gym-set-prev tabular-nums">
                                {formatSetSummary(prevSet)}
                              </span>

                              <input
                                type="text"
                                inputMode="decimal"
                                className="gym-set-input tabular-nums"
                                aria-label={`Sarja ${setIdx + 1} paino kg`}
                                placeholder={
                                  prevSet?.weightKg !== null && prevSet?.weightKg !== undefined
                                    ? String(prevSet.weightKg)
                                    : '0'
                                }
                                value={set.weightKg === null ? '' : String(set.weightKg)}
                                onChange={(e) =>
                                  updateSet(ex.id, set.id, {
                                    weightKg: parseDecimalInput(e.target.value),
                                  })
                                }
                              />

                              <input
                                type="text"
                                inputMode="numeric"
                                className="gym-set-input tabular-nums"
                                aria-label={`Sarja ${setIdx + 1} toistot`}
                                placeholder={
                                  prevSet?.reps !== null && prevSet?.reps !== undefined
                                    ? String(prevSet.reps)
                                    : '0'
                                }
                                value={set.reps === null ? '' : String(set.reps)}
                                onChange={(e) =>
                                  updateSet(ex.id, set.id, {
                                    reps: parseIntInput(e.target.value),
                                  })
                                }
                              />

                              <div className="gym-set-actions-cell">
                                <button
                                  type="button"
                                  className={`gym-set-check-btn ${set.completed ? 'checked' : ''}`}
                                  onClick={() => toggleSetComplete(ex.id, set.id)}
                                  aria-pressed={set.completed}
                                  aria-label={`Kuittaa sarja ${setIdx + 1} tehdyksi`}
                                >
                                  <span className="gym-set-check-icon">
                                    <Check size={15} strokeWidth={2.6} />
                                  </span>
                                </button>
                                {ex.sets.length > 1 && (
                                  <button
                                    type="button"
                                    className="gym-set-remove-btn"
                                    onClick={() => removeSet(ex.id, set.id)}
                                    aria-label={`Poista sarja ${setIdx + 1}`}
                                  >
                                    <X size={12} />
                                  </button>
                                )}
                              </div>
                            </div>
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
  const { data, preferences } = useTraining();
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
  const [finishOpen, setFinishOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const exerciseMap = useMemo(
    () => buildGymExerciseMap(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const activeExerciseIdsKey = activeWorkout
    ? Array.from(new Set(activeWorkout.exercises.map((e) => e.exerciseId))).join('|')
    : '';
  const editingSessionId = activeWorkout?.editingSessionId;

  const previousSetsByExercise = useMemo(() => {
    if (!activeExerciseIdsKey) return new Map<string, GymSet[]>();
    return getPreviousExerciseSetsMap(
      data.sessions,
      activeExerciseIdsKey.split('|'),
      editingSessionId
    );
  }, [activeExerciseIdsKey, data.sessions, editingSessionId]);

  const isExpanded = Boolean(activeWorkout && displayMode === 'expanded');
  const isEdit = activeWorkout?.mode === 'edit';

  return (
    <>
      {isExpanded && activeWorkout && (
        <GymWorkoutExpandedSheet
          key="gym-expanded"
            activeWorkout={activeWorkout}
            restTimer={restTimer}
            exerciseMap={exerciseMap}
            previousSetsByExercise={previousSetsByExercise}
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
          <GymExercisePickerModal
            open={pickerOpen}
            onClose={() => setPickerOpen(false)}
            onSelect={addExercise}
            excludeExerciseIds={activeWorkout.exercises.map((e) => e.exerciseId)}
          />

          <GymFinishModal open={finishOpen} onClose={() => setFinishOpen(false)} />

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
