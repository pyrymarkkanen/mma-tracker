import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { useTraining } from '../../context/TrainingContext';
import {
  buildGymExerciseMap,
  DEFAULT_GYM_REST_SECONDS,
  DEFAULT_GYM_SETS,
} from '../../data/gymExercises';
import { GymExercise, GymRoutine, GymRoutineExercise } from '../../types/training';
import { Modal } from '../Modal';
import { GymExercisePickerModal } from './GymExercisePickerModal';

interface GymRoutineEditorModalProps {
  open: boolean;
  routine: GymRoutine | null;
  onClose: () => void;
  onAfterClose?: () => void;
}

interface RoutineExerciseDraft {
  exerciseId: string;
  defaultSets: string;
  targetReps: string;
  targetWeightKg?: number;
  restSeconds: string;
}

function sanitizeDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

function parseClampedInt(raw: string, emptyFallback: number, min: number, max: number): number {
  const trimmed = raw.trim();
  if (!trimmed) return emptyFallback;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed)) return emptyFallback;
  return Math.min(max, Math.max(min, parsed));
}

export const GymRoutineEditorModal: React.FC<GymRoutineEditorModalProps> = ({
  open,
  routine,
  onClose,
  onAfterClose,
}) => {
  const titleId = useId();
  const { preferences, saveGymRoutine } = useTraining();

  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<RoutineExerciseDraft[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const scrollBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(routine?.name ?? '');
    setNotes(routine?.notes ?? '');
    setExercises(
      routine
        ? routine.exercises.map((ex) => ({
            exerciseId: ex.exerciseId,
            defaultSets: String(ex.defaultSets),
            targetReps: ex.targetReps !== undefined ? String(ex.targetReps) : '',
            ...(ex.targetWeightKg !== undefined ? { targetWeightKg: ex.targetWeightKg } : {}),
            restSeconds: String(ex.restSeconds ?? DEFAULT_GYM_REST_SECONDS),
          }))
        : []
    );
  }, [open, routine]);

  const exerciseMap = useMemo(
    () => buildGymExerciseMap(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const handleAddExercise = (ex: GymExercise) => {
    setExercises((prev) => [
      ...prev,
      {
        exerciseId: ex.id,
        defaultSets: String(DEFAULT_GYM_SETS),
        targetReps: '8',
        restSeconds: String(ex.defaultRestSeconds ?? DEFAULT_GYM_REST_SECONDS),
      },
    ]);
    requestAnimationFrame(() => {
      const el = scrollBodyRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= exercises.length) return;
    setExercises((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const updateExerciseDraft = (index: number, patch: Partial<RoutineExerciseDraft>) => {
    setExercises((prev) => prev.map((x, i) => (i === index ? { ...x, ...patch } : x)));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const normalizedExercises: GymRoutineExercise[] = exercises.map((item) => {
      const trimmedReps = item.targetReps.trim();
      const targetReps = trimmedReps ? parseClampedInt(trimmedReps, 1, 1, 100) : undefined;
      return {
        exerciseId: item.exerciseId,
        defaultSets: parseClampedInt(item.defaultSets, 1, 1, 20),
        ...(targetReps !== undefined ? { targetReps } : {}),
        ...(item.targetWeightKg !== undefined ? { targetWeightKg: item.targetWeightKg } : {}),
        restSeconds: parseClampedInt(item.restSeconds, 0, 0, 600),
      };
    });
    saveGymRoutine({
      ...(routine ? { id: routine.id } : {}),
      name: name.trim(),
      notes: notes.trim() || undefined,
      exercises: normalizedExercises,
    });
    onClose();
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        onAfterClose={onAfterClose}
        labelledBy={titleId}
        cardClassName="modal-card-wide gym-routine-editor-modal"
      >
        <div className="modal-header gym-modal-header">
          <h2 id={titleId} className="card-title modal-title-reset">
            {routine ? 'Muokkaa rutiinia' : 'Uusi rutiini'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost modal-close-btn"
            onClick={onClose}
            aria-label="Sulje"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} className="gym-routine-editor-form">
          <div ref={scrollBodyRef} className="gym-routine-editor-scroll">
            <div className="gym-routine-meta-fields">
              <div>
                <label className="field-label" htmlFor="routine-name">
                  Rutiinin nimi
                </label>
                <input
                  id="routine-name"
                  type="text"
                  className="input"
                  placeholder="esim. Voima A"
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="field-label" htmlFor="routine-notes">
                  Kuvaus (valinnainen)
                </label>
                <input
                  id="routine-notes"
                  type="text"
                  className="input"
                  placeholder="esim. Koko kehon perusvoima"
                  maxLength={280}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="gym-routine-exercises-header">
              <span>Liikkeet ({exercises.length})</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPickerOpen(true)}
              >
                <Plus size={14} />
                Lisää liike
              </button>
            </div>

            {exercises.length === 0 ? (
              <div className="empty-state-compact">
                Lisää vähintään yksi liike rutiiniin.
              </div>
            ) : (
              <div className="gym-routine-exercises-list">
                {exercises.map((item, idx) => {
                  const exMeta = exerciseMap.get(item.exerciseId);
                  return (
                    <div key={`${item.exerciseId}-${idx}`} className="gym-routine-ex-row">
                      <div className="gym-routine-ex-top">
                        <span className="gym-routine-ex-name">
                          {exMeta?.name ?? item.exerciseId}
                        </span>
                        <div className="gym-routine-ex-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleMove(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Siirrä ylös"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleMove(idx, 1)}
                            disabled={idx === exercises.length - 1}
                            aria-label="Siirrä alas"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost-danger btn-sm"
                            onClick={() =>
                              setExercises((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Poista liike rutiinista"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="gym-routine-ex-fields">
                        <label className="gym-routine-mini-field">
                          <span>Sarjat</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            className="input tabular-nums"
                            value={item.defaultSets}
                            placeholder="1"
                            onChange={(e) => {
                              updateExerciseDraft(idx, {
                                defaultSets: sanitizeDigits(e.target.value),
                              });
                            }}
                            onBlur={() => {
                              if (item.defaultSets.trim() === '') return;
                              updateExerciseDraft(idx, {
                                defaultSets: String(parseClampedInt(item.defaultSets, 1, 1, 20)),
                              });
                            }}
                          />
                        </label>
                        <label className="gym-routine-mini-field">
                          <span>Toistot</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            className="input tabular-nums"
                            value={item.targetReps}
                            placeholder="1"
                            onChange={(e) => {
                              updateExerciseDraft(idx, {
                                targetReps: sanitizeDigits(e.target.value),
                              });
                            }}
                            onBlur={() => {
                              if (item.targetReps.trim() === '') return;
                              updateExerciseDraft(idx, {
                                targetReps: String(parseClampedInt(item.targetReps, 1, 1, 100)),
                              });
                            }}
                          />
                        </label>
                        <label className="gym-routine-mini-field">
                          <span>Lepo (s)</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            className="input tabular-nums"
                            value={item.restSeconds}
                            placeholder="0"
                            onChange={(e) => {
                              updateExerciseDraft(idx, {
                                restSeconds: sanitizeDigits(e.target.value),
                              });
                            }}
                            onBlur={() => {
                              if (item.restSeconds.trim() === '') return;
                              updateExerciseDraft(idx, {
                                restSeconds: String(parseClampedInt(item.restSeconds, 0, 0, 600)),
                              });
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="gym-routine-editor-footer">
            <button
              type="button"
              className="btn btn-secondary btn-sm gym-routine-cancel-btn"
              onClick={onClose}
            >
              Peruuta
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm gym-routine-save-btn"
              disabled={!name.trim() || exercises.length === 0}
            >
              Tallenna rutiini
            </button>
          </div>
        </form>
      </Modal>

      <GymExercisePickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handleAddExercise}
        title="Lisää liike rutiiniin"
        excludeExerciseIds={exercises.map((e) => e.exerciseId)}
      />
    </>
  );
};
