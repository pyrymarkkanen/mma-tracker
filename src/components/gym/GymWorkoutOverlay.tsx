import React, { useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  PanInfo,
  animate,
  motion,
  useDragControls,
  useMotionValue,
  useTransform,
} from 'framer-motion';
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
  useGymWorkout,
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
import { calculateWorkoutVolume, countCompletedSets, getPreviousExerciseSets } from '../../utils/gymAnalytics';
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

interface GymWorkoutExpandedSheetProps {
  activeWorkout: ActiveGymWorkout;
  restTimer: GymRestTimer | null;
  elapsedSeconds: number;
  restRemainingSeconds: number;
  isRestRunning: boolean;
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
  elapsedSeconds,
  restRemainingSeconds,
  isRestRunning,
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
  const dragControls = useDragControls();
  const dragY = useMotionValue(0);
  const sheetScale = useTransform(dragY, [0, 360], [1, 0.92]);
  const sheetRadius = useTransform(dragY, [0, 48], [0, 24]);
  const backdropDragOpacity = useTransform(dragY, [0, 360], [1, 0.15]);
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

  const restProgressPct =
    restTimer && restTimer.totalSeconds > 0
      ? Math.max(0, Math.min(100, (restRemainingSeconds / restTimer.totalSeconds) * 100))
      : 0;

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isEdit) return;
    if ((e.target as HTMLElement | null)?.closest('button, input, select, textarea, a')) {
      return;
    }
    dragControls.start(e);
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (isEdit) return;
    if (info.offset.y > 100 || info.velocity.y > 450) {
      minimize();
      return;
    }
    animate(dragY, 0, { type: 'spring', stiffness: 420, damping: 36 });
  };

  const handleCycleSetType = (workoutExId: string, set: GymSet) => {
    const idx = SET_TYPE_CYCLE.indexOf(set.type);
    const nextType = SET_TYPE_CYCLE[(idx + 1) % SET_TYPE_CYCLE.length];
    updateSet(workoutExId, set.id, { type: nextType });
  };

  return (
    <motion.div
      className="gym-overlay-root"
      initial="hidden"
      animate="visible"
      exit="hidden"
    >
      <motion.div
        className="gym-overlay-backdrop-wrap"
        variants={{
          hidden: { opacity: 0, transition: { duration: 0.2 } },
          visible: { opacity: 1, transition: { duration: 0.22 } },
        }}
        aria-hidden="true"
      >
        <motion.div
          className="gym-overlay-backdrop"
          style={{ opacity: backdropDragOpacity }}
        />
      </motion.div>

      <motion.div
        className="gym-overlay-stage"
        variants={{
          hidden: {
            y: '100%',
            transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] },
          },
          visible: {
            y: 0,
            transition: { type: 'spring', stiffness: 360, damping: 36, mass: 0.85 },
          },
        }}
      >
        <motion.section
          aria-label={isEdit ? 'Muokkaa salitreeniä' : 'Aktiivinen salitreeni'}
          className="gym-overlay-expanded"
          drag={!isEdit ? 'y' : false}
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0 }}
          dragElastic={{ top: 0.05, bottom: 0 }}
          dragMomentum={false}
          onDragEnd={handleDragEnd}
          style={{
            y: dragY,
            scale: sheetScale,
            borderTopLeftRadius: sheetRadius,
            borderTopRightRadius: sheetRadius,
          }}
        >
          {/* Drag-to-minimize handle & sticky header */}
          <div
            className={`gym-overlay-top${!isEdit ? ' is-draggable' : ''}`}
            onPointerDown={handleHeaderPointerDown}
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
                  {isEdit ? (
                    <span>Muokkaustila</span>
                  ) : (
                    <span>{formatClock(elapsedSeconds)}</span>
                  )}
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

            {isRestRunning && restTimer && (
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
            )}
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
                              <motion.span
                                className="gym-set-row-fill"
                                aria-hidden="true"
                                initial={false}
                                animate={{
                                  scaleX: set.completed ? 1 : 0,
                                  opacity: set.completed ? 1 : 0,
                                }}
                                transition={
                                  set.completed
                                    ? { duration: 0.36, ease: [0.22, 1, 0.36, 1] }
                                    : { duration: 0.22, ease: 'easeOut' }
                                }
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
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.9 }}
                                  className={`gym-set-check-btn ${set.completed ? 'checked' : ''}`}
                                  onClick={() => toggleSetComplete(ex.id, set.id)}
                                  aria-pressed={set.completed}
                                  aria-label={`Kuittaa sarja ${setIdx + 1} tehdyksi`}
                                >
                                  <motion.span
                                    className="gym-set-check-icon"
                                    initial={false}
                                    animate={{
                                      scale: set.completed ? 1 : 0.85,
                                      opacity: set.completed ? 1 : 0.65,
                                    }}
                                    transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                                  >
                                    <Check size={15} strokeWidth={2.6} />
                                  </motion.span>
                                </motion.button>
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
        </motion.section>
      </motion.div>
    </motion.div>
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
    elapsedSeconds,
    restRemainingSeconds,
    isRestRunning,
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
  } = useGymWorkout();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const exerciseMap = useMemo(
    () => buildGymExerciseMap(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const previousSetsByExercise = useMemo(() => {
    const map = new Map<string, GymSet[]>();
    if (!activeWorkout) return map;
    for (const ex of activeWorkout.exercises) {
      if (!map.has(ex.exerciseId)) {
        map.set(
          ex.exerciseId,
          getPreviousExerciseSets(data.sessions, ex.exerciseId, activeWorkout.editingSessionId)
        );
      }
    }
    return map;
  }, [activeWorkout, data.sessions]);

  const isExpanded = Boolean(activeWorkout && displayMode === 'expanded');
  const isEdit = activeWorkout?.mode === 'edit';

  return (
    <>
      <AnimatePresence>
        {isExpanded && activeWorkout && (
          <GymWorkoutExpandedSheet
            key="gym-expanded"
            activeWorkout={activeWorkout}
            restTimer={restTimer}
            elapsedSeconds={elapsedSeconds}
            restRemainingSeconds={restRemainingSeconds}
            isRestRunning={isRestRunning}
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
      </AnimatePresence>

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
