import React, { useEffect, useId, useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { useTraining } from '../../context/TrainingContext';
import { DEFAULT_GYM_REST_SECONDS } from '../../data/gymExercises';
import {
  EQUIPMENT_LABELS,
  EquipmentType,
  GymExercise,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUP_ORDER,
  MuscleGroup,
} from '../../types/training';
import { ConfirmDialog } from '../ConfirmDialog';
import { Modal } from '../Modal';

interface CustomGymExerciseModalProps {
  open: boolean;
  exercise: GymExercise | null;
  onClose: () => void;
  onSaved?: (saved: { id?: string; muscleGroup: MuscleGroup }) => void;
  onRequestDelete?: (exercise: GymExercise) => void;
}

export const CustomGymExerciseModal: React.FC<CustomGymExerciseModalProps> = ({
  open,
  exercise,
  onClose,
  onSaved,
  onRequestDelete,
}) => {
  const titleId = useId();
  const nameId = useId();
  const muscleId = useId();
  const equipmentId = useId();
  const restId = useId();

  const { addCustomGymExercise, updateCustomGymExercise } = useTraining();

  const [name, setName] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup>('full_body');
  const [equipment, setEquipment] = useState<EquipmentType>('barbell');
  const [rest, setRest] = useState(String(DEFAULT_GYM_REST_SECONDS));

  useEffect(() => {
    if (!open) return;
    if (exercise) {
      setName(exercise.name);
      setMuscleGroup(exercise.muscleGroup);
      setEquipment(exercise.equipment);
      setRest(String(exercise.defaultRestSeconds ?? DEFAULT_GYM_REST_SECONDS));
    } else {
      setName('');
      setMuscleGroup('full_body');
      setEquipment('barbell');
      setRest(String(DEFAULT_GYM_REST_SECONDS));
    }
  }, [open, exercise]);

  const isEditing = Boolean(exercise);
  const trimmedName = name.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedName) return;
    const parsedRest = Math.min(600, Math.max(0, Number.parseInt(rest.trim(), 10) || 0));

    if (exercise) {
      updateCustomGymExercise(exercise.id, {
        name: trimmedName,
        muscleGroup,
        equipment,
        defaultRestSeconds: parsedRest,
      });
      onSaved?.({ id: exercise.id, muscleGroup });
    } else {
      const created = addCustomGymExercise({
        name: trimmedName,
        muscleGroup,
        equipment,
        defaultRestSeconds: parsedRest,
      });
      onSaved?.({ id: created.id, muscleGroup });
    }
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId}>
      <div className="modal-header modal-header-compact">
        <h2 id={titleId} className="card-title modal-title-reset">
          {isEditing ? 'Muokkaa omaa liikettä' : 'Uusi oma liike'}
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

      <form onSubmit={handleSubmit} className="form-stack form-stack-compact">
        <div>
          <label className="field-label" htmlFor={nameId}>
            Liikkeen nimi
          </label>
          <input
            id={nameId}
            type="text"
            className="input"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="esim. Hiekkasäkin nosto"
            required
          />
        </div>

        <div className="gym-custom-ex-row">
          <div>
            <label className="field-label" htmlFor={muscleId}>
              Lihasryhmä
            </label>
            <select
              id={muscleId}
              className="select"
              value={muscleGroup}
              onChange={(e) => setMuscleGroup(e.target.value as MuscleGroup)}
            >
              {MUSCLE_GROUP_ORDER.map((mg) => (
                <option key={mg} value={mg}>
                  {MUSCLE_GROUP_LABELS[mg]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor={equipmentId}>
              Väline
            </label>
            <select
              id={equipmentId}
              className="select"
              value={equipment}
              onChange={(e) => setEquipment(e.target.value as EquipmentType)}
            >
              {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((eq) => (
                <option key={eq} value={eq}>
                  {EQUIPMENT_LABELS[eq]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor={restId}>
            Oletuslepo (sekuntia)
          </label>
          <input
            id={restId}
            type="text"
            inputMode="numeric"
            className="input tabular-nums"
            placeholder="0"
            value={rest}
            onChange={(e) => setRest(e.target.value.replace(/\D/g, ''))}
            onBlur={() => {
              if (rest.trim() === '') return;
              const parsed = Number.parseInt(rest.trim(), 10);
              setRest(String(Math.min(600, Math.max(0, Number.isFinite(parsed) ? parsed : 0))));
            }}
          />
        </div>

        {exercise && onRequestDelete && (
          <div className="modal-danger-row">
            <button
              type="button"
              className="btn btn-ghost-danger btn-sm"
              onClick={() => {
                onClose();
                onRequestDelete(exercise);
              }}
            >
              <Trash2 size={14} />
              Poista liike
            </button>
          </div>
        )}

        <div className="confirm-dialog-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Peruuta
          </button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={!trimmedName}>
            {isEditing ? 'Tallenna muutokset' : 'Tallenna liike'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

interface DeleteCustomGymExerciseDialogProps {
  exercise: GymExercise | null;
  onClose: () => void;
  onDeleted?: () => void;
}

export const DeleteCustomGymExerciseDialog: React.FC<DeleteCustomGymExerciseDialogProps> = ({
  exercise,
  onClose,
  onDeleted,
}) => {
  const { data, preferences, deleteCustomGymExercise } = useTraining();

  const { routineCount, sessionCount } = useMemo(() => {
    if (!exercise) return { routineCount: 0, sessionCount: 0 };
    const rCount = (preferences.gymRoutines ?? []).filter((r) =>
      r.exercises.some((ex) => ex.exerciseId === exercise.id)
    ).length;
    const sCount = data.sessions.filter((s) =>
      s.gymWorkout?.exercises.some((ex) => ex.exerciseId === exercise.id)
    ).length;
    return { routineCount: rCount, sessionCount: sCount };
  }, [exercise, preferences.gymRoutines, data.sessions]);

  const description = useMemo(() => {
    const parts: string[] = [];
    if (routineCount > 0) {
      parts.push(`Oma liike poistetaan kirjastosta ja ${routineCount} rutiinista.`);
    } else {
      parts.push('Oma liike poistetaan kirjastosta.');
    }
    if (sessionCount > 0) {
      parts.push(`Aiemmin kirjatut treenit (${sessionCount} kpl) säilyvät historiassa.`);
    }
    parts.push('Voit perua poiston hetken aikaa Kumoa-napilla.');
    return parts.join(' ');
  }, [routineCount, sessionCount]);

  return (
    <ConfirmDialog
      open={Boolean(exercise)}
      title={`Poistetaanko liike "${exercise?.name ?? ''}"?`}
      description={description}
      confirmLabel="Poista liike"
      confirmVariant="danger"
      onConfirm={() => {
        if (!exercise) return;
        deleteCustomGymExercise(exercise.id);
        onClose();
        onDeleted?.();
      }}
      onCancel={onClose}
    />
  );
};
