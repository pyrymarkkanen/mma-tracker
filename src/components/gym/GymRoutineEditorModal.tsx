import React, { useEffect, useId, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { useTraining } from '../../context/TrainingContext';
import { buildGymExerciseMap } from '../../data/gymExercises';
import { GymExercise, GymRoutine, GymRoutineExercise } from '../../types/training';
import { Modal } from '../Modal';
import { GymExercisePickerModal } from './GymExercisePickerModal';

interface GymRoutineEditorModalProps {
  open: boolean;
  routine: GymRoutine | null;
  onClose: () => void;
}

export const GymRoutineEditorModal: React.FC<GymRoutineEditorModalProps> = ({
  open,
  routine,
  onClose,
}) => {
  const titleId = useId();
  const { preferences, saveGymRoutine } = useTraining();

  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<GymRoutineExercise[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(routine?.name ?? '');
    setNotes(routine?.notes ?? '');
    setExercises(routine ? routine.exercises.map((ex) => ({ ...ex })) : []);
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
        defaultSets: 3,
        targetReps: 8,
        restSeconds: ex.defaultRestSeconds ?? 90,
      },
    ]);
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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    saveGymRoutine({
      ...(routine ? { id: routine.id } : {}),
      name: name.trim(),
      notes: notes.trim() || undefined,
      exercises,
    });
    onClose();
  };

  return (
    <>
      <Modal open={open} onClose={onClose} labelledBy={titleId} cardClassName="modal-card-wide">
        <div className="modal-header modal-header-compact">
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
          <div>
            <label className="field-label" htmlFor="routine-name">
              Rutiinin nimi
            </label>
            <input
              id="routine-name"
              type="text"
              className="input"
              placeholder="esim. Voima A"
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
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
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
                          type="number"
                          min={1}
                          max={20}
                          className="input tabular-nums"
                          value={item.defaultSets}
                          onChange={(e) => {
                            const val = Math.min(20, Math.max(1, Number(e.target.value) || 1));
                            setExercises((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, defaultSets: val } : x))
                            );
                          }}
                        />
                      </label>
                      <label className="gym-routine-mini-field">
                        <span>Toistot</span>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          className="input tabular-nums"
                          value={item.targetReps ?? ''}
                          placeholder="—"
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            const val = raw ? Math.min(100, Math.max(1, Number(raw) || 1)) : undefined;
                            setExercises((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, targetReps: val } : x))
                            );
                          }}
                        />
                      </label>
                      <label className="gym-routine-mini-field">
                        <span>Lepo (s)</span>
                        <input
                          type="number"
                          min={0}
                          max={600}
                          step={15}
                          className="input tabular-nums"
                          value={item.restSeconds ?? 90}
                          onChange={(e) => {
                            const val = Math.min(600, Math.max(0, Number(e.target.value) || 0));
                            setExercises((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, restSeconds: val } : x))
                            );
                          }}
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="confirm-dialog-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Peruuta
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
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
