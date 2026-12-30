import React, { useEffect, useId, useMemo, useState } from 'react';
import { Award, CheckCircle2, Trash2, X } from 'lucide-react';
import { useGymWorkoutState } from '../../context/GymWorkoutContext';
import { useTraining } from '../../context/TrainingContext';
import { buildGymExerciseMap } from '../../data/gymExercises';
import { GymRoutineExercise, GymWorkoutData, RPE_LABELS } from '../../types/training';
import { toISODate } from '../../utils/analytics';
import {
  calculateWorkoutVolume,
  countCompletedSets,
  detectWorkoutPRs,
} from '../../utils/gymAnalytics';
import { ConfirmDialog } from '../ConfirmDialog';
import { Modal } from '../Modal';

interface GymFinishModalProps {
  open: boolean;
  onClose: () => void;
  onAfterClose?: () => void;
}

export const GymFinishModal: React.FC<GymFinishModalProps> = ({ open, onClose, onAfterClose }) => {
  const titleId = useId();
  const { data, preferences, addSession, updateSession, saveGymRoutine, showToast } = useTraining();
  const { activeWorkout, discardWorkout } = useGymWorkoutState();

  const [date, setDate] = useState(() => toISODate(new Date()));
  const [durationInput, setDurationInput] = useState('45');
  const [rpe, setRpe] = useState(preferences.defaultRpe ?? 7);
  const [notes, setNotes] = useState('');
  const [saveAsRoutine, setSaveAsRoutine] = useState(false);
  const [updateExistingRoutine, setUpdateExistingRoutine] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  const existingRoutine = useMemo(
    () =>
      activeWorkout?.routineId
        ? (preferences.gymRoutines ?? []).find((r) => r.id === activeWorkout.routineId) ?? null
        : null,
    [activeWorkout?.routineId, preferences.gymRoutines]
  );

  useEffect(() => {
    setCancelConfirmOpen(false);
    if (!open || !activeWorkout) return;
    if (activeWorkout.mode === 'edit') {
      setDate(activeWorkout.editingDate ?? toISODate(new Date()));
      setDurationInput(String(activeWorkout.editingDurationMinutes ?? 60));
      setRpe(activeWorkout.editingRpe ?? (preferences.defaultRpe ?? 7));
      setNotes(activeWorkout.editingNotes ?? '');
    } else {
      const elapsedSec = Math.max(0, Math.floor((Date.now() - activeWorkout.startedAtMs) / 1000));
      setDate(toISODate(new Date()));
      setDurationInput(String(Math.min(1440, Math.max(1, Math.round(elapsedSec / 60) || 1))));
      setRpe(preferences.defaultRpe ?? 7);
      setNotes('');
    }
    setSaveAsRoutine(false);
    setUpdateExistingRoutine(false);
    // Intentionally initialize only when modal opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const exerciseMap = useMemo(
    () => buildGymExerciseMap(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const workoutSnapshot: GymWorkoutData | null = useMemo(() => {
    if (!activeWorkout) return null;
    return {
      name: activeWorkout.name.trim() || 'Kuntosalitreeni',
      ...(activeWorkout.routineId ? { routineId: activeWorkout.routineId } : {}),
      exercises: activeWorkout.exercises.map((ex) => ({
        ...ex,
        exerciseName: exerciseMap.get(ex.exerciseId)?.name ?? ex.exerciseName,
      })),
    };
  }, [activeWorkout, exerciseMap]);

  const completedSets = useMemo(
    () => (workoutSnapshot ? countCompletedSets(workoutSnapshot) : 0),
    [workoutSnapshot]
  );

  const totalVolume = useMemo(
    () => (workoutSnapshot ? calculateWorkoutVolume(workoutSnapshot) : 0),
    [workoutSnapshot]
  );

  const detectedPRs = useMemo(
    () =>
      workoutSnapshot
        ? detectWorkoutPRs(workoutSnapshot, data.sessions, activeWorkout?.editingSessionId)
        : [],
    [workoutSnapshot, data.sessions, activeWorkout?.editingSessionId]
  );

  if (!activeWorkout || !workoutSnapshot) return null;

  const isEdit = activeWorkout.mode === 'edit';
  const rpeInfo = RPE_LABELS[rpe] ?? RPE_LABELS[7];

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDuration = Number(durationInput);
    const safeDuration = Math.min(
      1440,
      Math.max(1, Number.isFinite(parsedDuration) ? Math.round(parsedDuration) || 1 : 1)
    );
    const conditioningTopicId = data.topics.some((t) => t.id === 'topic-conditioning')
      ? ['topic-conditioning']
      : [];

    if (isEdit && activeWorkout.editingSessionId) {
      const existing = data.sessions.find((s) => s.id === activeWorkout.editingSessionId);
      const baseTypes = existing?.sessionTypes ?? activeWorkout.editingSessionTypes ?? ['gym'];
      const mergedTypes = baseTypes.includes('gym') ? [...baseTypes] : [...baseTypes, 'gym' as const];
      const mergedTopicIds = existing?.topicIds ?? activeWorkout.editingTopicIds ?? conditioningTopicId;
      const mergedTechniqueIds = existing?.techniqueIds ?? activeWorkout.editingTechniqueIds ?? [];
      const mergedNextFocus = existing?.nextFocus ?? activeWorkout.editingNextFocus;
      const mergedSparringRounds = existing?.sparringRounds ?? activeWorkout.editingSparringRounds;
      const mergedRoundDuration =
        existing?.roundDurationMinutes ?? activeWorkout.editingRoundDurationMinutes;

      const payload = {
        date,
        durationMinutes: safeDuration,
        rpe,
        sessionTypes: mergedTypes,
        topicIds: mergedTopicIds,
        techniqueIds: mergedTechniqueIds,
        notes: notes.trim(),
        ...(mergedNextFocus !== undefined ? { nextFocus: mergedNextFocus } : {}),
        ...(mergedSparringRounds !== undefined ? { sparringRounds: mergedSparringRounds } : {}),
        ...(mergedRoundDuration !== undefined ? { roundDurationMinutes: mergedRoundDuration } : {}),
        gymWorkout: workoutSnapshot,
      };

      if (existing) {
        updateSession(activeWorkout.editingSessionId, payload);
      } else {
        addSession(payload);
        showToast(
          'Alkuperäinen merkintä oli poistettu — tallennettu uutena salitreeninä.',
          'info'
        );
      }
    } else {
      addSession({
        date,
        durationMinutes: safeDuration,
        rpe,
        sessionTypes: ['gym' as const],
        topicIds: conditioningTopicId,
        techniqueIds: [],
        notes: notes.trim(),
        gymWorkout: workoutSnapshot,
      });

      if (workoutSnapshot.exercises.length > 0) {
        const remainingExisting = existingRoutine ? [...existingRoutine.exercises] : [];
        const routineExercises: GymRoutineExercise[] = workoutSnapshot.exercises.map((ex) => {
          const matchIdx = remainingExisting.findIndex((item) => item.exerciseId === ex.exerciseId);
          const matched = matchIdx !== -1 ? remainingExisting.splice(matchIdx, 1)[0] : undefined;
          const firstWorkingReps = ex.sets.find(
            (s) => s.completed && s.type !== 'warmup' && (s.reps ?? 0) > 0
          )?.reps;
          const targetReps = matched?.targetReps ?? firstWorkingReps ?? undefined;
          const targetWeightKg = matched?.targetWeightKg;
          return {
            exerciseId: ex.exerciseId,
            defaultSets: Math.max(1, ex.sets.length),
            restSeconds: ex.restSeconds,
            ...(targetReps !== undefined ? { targetReps } : {}),
            ...(targetWeightKg !== undefined ? { targetWeightKg } : {}),
          };
        });

        if (existingRoutine && updateExistingRoutine) {
          saveGymRoutine({
            id: existingRoutine.id,
            name: workoutSnapshot.name,
            notes: existingRoutine.notes,
            exercises: routineExercises,
          });
        } else if (!existingRoutine && saveAsRoutine) {
          saveGymRoutine({
            name: workoutSnapshot.name,
            exercises: routineExercises,
          });
        }
      }
    }

    onClose();
    discardWorkout();
  };

  const handleConfirmCancelWorkout = () => {
    setCancelConfirmOpen(false);
    onClose();
    discardWorkout();
    showToast(isEdit ? 'Muokkaus peruutettu.' : 'Salitreeni peruttu.', 'info');
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        onAfterClose={onAfterClose}
        labelledBy={titleId}
        cardClassName="modal-card-wide"
      >
      <div className="modal-header modal-header-compact">
        <div>
          <h2 id={titleId} className="card-title modal-title-reset">
            {workoutSnapshot.name}
          </h2>
          <p className="gym-finish-subtitle">{isEdit ? 'Muokkaa salitreeniä' : 'Treeni valmis'}</p>
        </div>
        <button
          type="button"
          className="btn btn-ghost modal-close-btn"
          onClick={onClose}
          aria-label="Sulje"
        >
          <X size={18} />
        </button>
      </div>

      <form onSubmit={handleConfirmSave} className="gym-finish-form">
        <div className="gym-finish-summary-grid">
          <div className="gym-finish-stat">
            <span className="gym-finish-stat-label">Sarjat</span>
            <span className="gym-finish-stat-val tabular-nums">{completedSets}</span>
          </div>
          <div className="gym-finish-stat">
            <span className="gym-finish-stat-label">Volyymi</span>
            <span className="gym-finish-stat-val tabular-nums">
              {totalVolume.toLocaleString('fi-FI')} kg
            </span>
          </div>
          <div className="gym-finish-stat">
            <span className="gym-finish-stat-label">Ennätykset</span>
            <span className="gym-finish-stat-val tabular-nums">{detectedPRs.length} PR</span>
          </div>
        </div>

        {detectedPRs.length > 0 && (
          <div className="gym-pr-banner" role="status">
            <Award size={16} />
            <div className="gym-pr-banner-list">
              {detectedPRs.map((pr, i) => (
                <span key={`${pr.exerciseId}-${i}`} className="gym-pr-chip">
                  {pr.exerciseName}: {pr.label}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="gym-finish-row">
          <div>
            <label className="field-label" htmlFor="gym-finish-date">
              Päivämäärä
            </label>
            <input
              id="gym-finish-date"
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="gym-finish-duration">
              Kesto (min)
            </label>
            <input
              id="gym-finish-duration"
              type="number"
              className="input tabular-nums"
              min={1}
              max={1440}
              value={durationInput}
              onChange={(e) => setDurationInput(e.target.value)}
              onBlur={() => {
                const parsed = Number(durationInput);
                const safe = Math.min(
                  1440,
                  Math.max(1, Number.isFinite(parsed) && durationInput.trim() ? Math.round(parsed) : 1)
                );
                setDurationInput(String(safe));
              }}
              required
            />
          </div>
        </div>

        <fieldset className="fieldset-reset">
          <div className="section-head">
            <legend className="field-label field-label-inline">Rasitus (RPE)</legend>
            <span className="rpe-readout tabular-nums" style={{ color: rpeInfo.color }}>
              {rpe}/10 &middot; {rpeInfo.label}
            </span>
          </div>
          <div className="rpe-grid" role="group" aria-label="Valitse RPE">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
              const info = RPE_LABELS[val];
              const isSelected = rpe === val;
              return (
                <button
                  key={val}
                  type="button"
                  className={`rpe-btn ${isSelected ? 'active' : ''}`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: info.color,
                          borderColor: info.color,
                          color: info.textColor,
                        }
                      : undefined
                  }
                  onClick={() => setRpe(val)}
                  aria-pressed={isSelected}
                >
                  {val}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label className="field-label" htmlFor="gym-finish-notes">
            Muistiinpanot (valinnainen)
          </label>
          <textarea
            id="gym-finish-notes"
            className="textarea"
            rows={2}
            placeholder="Fiilis, tekniikkahuomiot, seuraava tavoite…"
            maxLength={10000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {!isEdit && workoutSnapshot.exercises.length > 0 && (
          <div className="gym-finish-routine-opt">
            {existingRoutine ? (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={updateExistingRoutine}
                  onChange={(e) => setUpdateExistingRoutine(e.target.checked)}
                />
                <span>Päivitä rutiini &ldquo;{existingRoutine.name}&rdquo; näillä liikkeillä</span>
              </label>
            ) : (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={saveAsRoutine}
                  onChange={(e) => setSaveAsRoutine(e.target.checked)}
                />
                <span>Tallenna treeni uutena rutiinina</span>
              </label>
            )}
          </div>
        )}

        <div className="gym-finish-actions">
          <button
            type="button"
            className="btn btn-ghost-danger btn-sm"
            onClick={() => setCancelConfirmOpen(true)}
          >
            <Trash2 size={15} />
            {isEdit ? 'Peruuta muokkaus' : 'Peru treeni'}
          </button>
          <div className="gym-finish-primary-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Jatka treeniä
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              <CheckCircle2 size={15} />
              {isEdit ? 'Tallenna muutokset' : 'Tallenna treeni'}
            </button>
          </div>
        </div>
      </form>
      </Modal>

      <ConfirmDialog
        open={cancelConfirmOpen}
        title={isEdit ? 'Peruutetaanko muutokset?' : 'Perutaanko salitreeni?'}
        description={
          isEdit
            ? 'Tekemäsi muutokset salitreeniin menetetään.'
            : 'Oletko varma? Käynnissä oleva salitreeni lopetetaan eikä kirjaamiasi sarjoja tallenneta.'
        }
        confirmLabel={isEdit ? 'Peruuta muutokset' : 'Peru treeni'}
        cancelLabel="Takaisin"
        confirmVariant="danger"
        onConfirm={handleConfirmCancelWorkout}
        onCancel={() => setCancelConfirmOpen(false)}
      />
    </>
  );
};
