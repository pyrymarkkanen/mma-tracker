import React, { Suspense, lazy, useId, useMemo, useState } from 'react';
import { Clock, Dumbbell, Edit3, Play, Plus, Trash2, X } from 'lucide-react';
import { useGymWorkoutState } from '../../context/GymWorkoutContext';
import { useTraining } from '../../context/TrainingContext';
import { buildGymExerciseMap } from '../../data/gymExercises';
import { GymRoutine } from '../../types/training';
import {
  formatRoutineLastPerformed,
  getRoutineLastPerformedMap,
} from '../../utils/gymAnalytics';
import { Modal } from '../Modal';

const GymRoutineEditorModal = lazy(() =>
  import('./GymRoutineEditorModal').then((m) => ({ default: m.GymRoutineEditorModal }))
);

interface GymStartSheetProps {
  open: boolean;
  onClose: () => void;
  onAfterClose?: () => void;
}

export const GymStartSheet: React.FC<GymStartSheetProps> = ({ open, onClose, onAfterClose }) => {
  const titleId = useId();
  const { data, preferences, deleteGymRoutine } = useTraining();
  const { startEmptyWorkout, startFromRoutine } = useGymWorkoutState();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMounted, setEditorMounted] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<GymRoutine | null>(null);

  const exerciseMap = useMemo(
    () => buildGymExerciseMap(preferences.customGymExercises),
    [preferences.customGymExercises]
  );

  const routines = preferences.gymRoutines ?? [];
  const routineLastDateMap = useMemo(
    () => getRoutineLastPerformedMap(data.sessions, routines),
    [data.sessions, routines]
  );

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        onAfterClose={onAfterClose}
        labelledBy={titleId}
        backdropClassName="modal-backdrop-sheet"
        cardClassName="modal-card-sheet gym-start-sheet"
        autoFocusDesktopOnly
      >
        <div className="gym-start-sheet-content">
          <div className="modal-header modal-header-compact">
            <div>
              <h2 id={titleId} className="card-title modal-title-reset">
                Aloita salitreeni
              </h2>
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

          <button
            type="button"
            className="btn btn-primary full-width gym-start-empty-btn"
            onClick={() => {
              onClose();
              startEmptyWorkout();
            }}
          >
            <Dumbbell size={17} />
            Aloita tyhjä treeni
          </button>

          <div className="gym-routines-section-header">
            <h3 className="gym-routines-section-title">Omat rutiinit</h3>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setEditingRoutine(null);
                setEditorMounted(true);
                setEditorOpen(true);
              }}
            >
              <Plus size={14} />
              Uusi rutiini
            </button>
          </div>

          {routines.length === 0 ? (
            <div className="empty-state-compact">
              Ei vielä rutiineja. Voit luoda rutiinin nyt tai tallentaa treenin pohjaksi lopetuksessa.
            </div>
          ) : (
            <div className="gym-routine-list">
              {routines.map((routine) => {
                const exNames = routine.exercises
                  .map((item) => exerciseMap.get(item.exerciseId)?.name ?? item.exerciseId)
                  .join(', ');
                return (
                  <div key={routine.id} className="gym-routine-card">
                    <div className="gym-routine-card-body">
                      <div className="gym-routine-card-title">{routine.name}</div>
                      <div className="gym-routine-card-meta">
                        {routine.exercises.length} liikettä
                        {exNames ? ` · ${exNames}` : ''}
                      </div>
                      <div className="gym-routine-card-last-used">
                        <Clock size={12} aria-hidden="true" />
                        <span>{formatRoutineLastPerformed(routineLastDateMap.get(routine.id))}</span>
                      </div>
                    </div>
                    <div className="gym-routine-card-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Muokkaa rutiinia ${routine.name}`}
                        onClick={() => {
                          setEditingRoutine(routine);
                          setEditorMounted(true);
                          setEditorOpen(true);
                        }}
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost-danger btn-sm"
                        aria-label={`Poista rutiini ${routine.name}`}
                        onClick={() => deleteGymRoutine(routine.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          onClose();
                          startFromRoutine(routine);
                        }}
                      >
                        <Play size={13} />
                        Aloita
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {editorMounted && (
        <Suspense fallback={null}>
          <GymRoutineEditorModal
            open={editorOpen}
            routine={editingRoutine}
            onClose={() => setEditorOpen(false)}
            onAfterClose={() => {
              setEditorMounted(false);
              setEditingRoutine(null);
            }}
          />
        </Suspense>
      )}
    </>
  );
};
