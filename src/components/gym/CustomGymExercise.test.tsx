import '@testing-library/jest-dom/vitest';
import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthContext';
import { TrainingProvider, useTraining } from '../../context/TrainingContext';
import { ExerciseDetailModal } from './ExerciseDetailModal';
import { GymLibraryPanel } from './GymLibraryPanel';

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

let latestTraining: ReturnType<typeof useTraining> | null = null;

const LibraryHarness: React.FC<{ onDetailClose?: () => void }> = ({ onDetailClose }) => {
  latestTraining = useTraining();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <>
      <GymLibraryPanel onOpenExerciseDetail={setSelectedId} />
      <ExerciseDetailModal
        exerciseId={selectedId}
        onClose={() => {
          setSelectedId(null);
          onDetailClose?.();
        }}
      />
      {latestTraining.toast && (
        <div role="status" aria-label="Ilmoitus">
          <span>{latestTraining.toast.text}</span>
          {latestTraining.toast.actionLabel && latestTraining.toast.onAction && (
            <button type="button" onClick={latestTraining.toast.onAction}>
              {latestTraining.toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </>
  );
};

function renderLibrary(onDetailClose = vi.fn()) {
  return render(
    <AuthProvider>
      <TrainingProvider>
        <LibraryHarness onDetailClose={onDetailClose} />
      </TrainingProvider>
    </AuthProvider>
  );
}

const DetailHarness: React.FC<{ exerciseId: string | null; onClose: () => void }> = ({
  exerciseId,
  onClose,
}) => {
  latestTraining = useTraining();
  return (
    <>
      <ExerciseDetailModal exerciseId={exerciseId} onClose={onClose} />
      {latestTraining.toast && (
        <div role="status" aria-label="Ilmoitus">
          <span>{latestTraining.toast.text}</span>
          {latestTraining.toast.actionLabel && latestTraining.toast.onAction && (
            <button type="button" onClick={latestTraining.toast.onAction}>
              {latestTraining.toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </>
  );
};

function renderDetail(exerciseId: string | null, onClose = vi.fn()) {
  return render(
    <AuthProvider>
      <TrainingProvider>
        <DetailHarness exerciseId={exerciseId} onClose={onClose} />
      </TrainingProvider>
    </AuthProvider>
  );
}

describe('Custom gym exercise editing and deletion', () => {
  beforeEach(() => {
    const ls = createMemoryStorage();
    const ss = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(window, 'sessionStorage', { value: ss, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: ss, configurable: true });
    Object.defineProperty(window, 'ResizeObserver', { value: MockResizeObserver, configurable: true });
    Object.defineProperty(globalThis, 'ResizeObserver', { value: MockResizeObserver, configurable: true });
  });

  afterEach(() => {
    cleanup();
    latestTraining = null;
  });

  it('creates and edits a custom exercise from GymLibraryPanel, syncing muscle group and session history names', () => {
    renderLibrary();

    fireEvent.click(screen.getByRole('button', { name: /Oma liike/i }));
    const createDialog = screen.getByRole('dialog', { name: 'Uusi oma liike' });
    fireEvent.change(within(createDialog).getByLabelText('Liikkeen nimi'), {
      target: { value: 'Hiekkasäkin nosto' },
    });
    fireEvent.click(within(createDialog).getByLabelText('Lihasryhmä'));
    fireEvent.click(screen.getByRole('option', { name: 'Koko keho & räjähtävyys' }));
    fireEvent.click(within(createDialog).getByLabelText('Väline'));
    fireEvent.click(screen.getByRole('option', { name: 'Muu' }));
    fireEvent.change(within(createDialog).getByLabelText('Oletuslepo (sekuntia)'), {
      target: { value: '120' },
    });
    fireEvent.click(within(createDialog).getByRole('button', { name: 'Tallenna liike' }));

    const created = latestTraining!.preferences.customGymExercises?.find(
      (ex) => ex.name === 'Hiekkasäkin nosto'
    );
    expect(created).toBeDefined();

    // Add a gym session referencing the custom exercise
    React.act(() => {
      latestTraining!.addSession({
        date: '2026-12-16',
        durationMinutes: 45,
        rpe: 8,
        sessionTypes: ['gym'],
        topicIds: [],
        techniqueIds: [],
        notes: '',
        gymWorkout: {
          name: 'Voimatreeni',
          exercises: [
            {
              id: 'gex-1',
              exerciseId: created!.id,
              exerciseName: created!.name,
              restSeconds: 120,
              sets: [{ id: 's-1', weightKg: 60, reps: 5, type: 'normal', completed: true }],
            },
          ],
        },
      });
    });

    // Edit the custom exercise via its row button
    fireEvent.click(screen.getByRole('button', { name: 'Muokkaa liikettä Hiekkasäkin nosto' }));
    const editDialog = screen.getByRole('dialog', { name: 'Muokkaa omaa liikettä' });
    fireEvent.change(within(editDialog).getByLabelText('Liikkeen nimi'), {
      target: { value: 'Hiekkasäkin rinnalleveto' },
    });
    fireEvent.click(within(editDialog).getByLabelText('Lihasryhmä'));
    fireEvent.click(screen.getByRole('option', { name: 'Jalat' }));
    fireEvent.click(within(editDialog).getByLabelText('Väline'));
    fireEvent.click(screen.getByRole('option', { name: 'Kahvakuula' }));
    fireEvent.change(within(editDialog).getByLabelText('Oletuslepo (sekuntia)'), {
      target: { value: '90' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Tallenna muutokset' }));

    const updated = latestTraining!.preferences.customGymExercises?.find((ex) => ex.id === created!.id);
    expect(updated).toMatchObject({
      id: created!.id,
      name: 'Hiekkasäkin rinnalleveto',
      muscleGroup: 'legs',
      equipment: 'kettlebell',
      defaultRestSeconds: 90,
      isCustom: true,
    });

    // Updated exercise is visible under the new muscle group ('Jalat')
    expect(screen.getByRole('button', { name: 'Hiekkasäkin rinnalleveto' })).toBeInTheDocument();

    // Historical session exerciseName and pending sync flag updated
    const updatedSession = latestTraining!.data.sessions.find(
      (s) => s.gymWorkout?.exercises.some((ex) => ex.exerciseId === created!.id)
    );
    expect(updatedSession?.gymWorkout?.exercises[0].exerciseName).toBe('Hiekkasäkin rinnalleveto');
    expect(latestTraining!.hasPendingChanges).toBe(true);
  });

  it('does not render edit or delete buttons for built-in exercises in library or detail modal', () => {
    renderLibrary();

    // Expand 'Jalat' muscle group to see built-in Back Squat
    fireEvent.click(screen.getByRole('button', { name: /Jalat/i }));
    expect(screen.getByRole('button', { name: 'Back Squat' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Muokkaa liikettä Back Squat' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Poista liike Back Squat' })).not.toBeInTheDocument();

    // Open ExerciseDetailModal for Back Squat
    fireEvent.click(screen.getByRole('button', { name: 'Back Squat' }));
    const detailDialog = screen.getByRole('dialog', { name: 'Back Squat' });
    expect(within(detailDialog).queryByRole('button', { name: 'Muokkaa liikettä' })).not.toBeInTheDocument();
    expect(within(detailDialog).queryByRole('button', { name: 'Poista liike' })).not.toBeInTheDocument();
  });

  it('deletes a custom exercise from GymLibraryPanel with impact counts, preserves sessions, and supports Undo', () => {
    renderLibrary();

    let createdId = '';
    React.act(() => {
      const created = latestTraining!.addCustomGymExercise({
        name: 'Kuulatyöntö',
        muscleGroup: 'shoulders',
        equipment: 'kettlebell',
        defaultRestSeconds: 90,
      });
      createdId = created.id;
      latestTraining!.togglePinnedGymExercise(createdId);
      latestTraining!.setGymExerciseNote(createdId, 'Pidä kyynärpää alhaalla');
      latestTraining!.saveGymRoutine({
        name: 'Kuularutiini',
        exercises: [{ exerciseId: createdId, defaultSets: 3, targetReps: 8, restSeconds: 90 }],
      });
      latestTraining!.addSession({
        date: '2026-12-15',
        durationMinutes: 30,
        rpe: 7,
        sessionTypes: ['gym'],
        topicIds: [],
        techniqueIds: [],
        notes: '',
        gymWorkout: {
          name: 'Kuulatreeni',
          exercises: [
            {
              id: 'gex-kuula',
              exerciseId: createdId,
              exerciseName: 'Kuulatyöntö',
              restSeconds: 90,
              sets: [{ id: 's-k1', weightKg: 24, reps: 8, type: 'normal', completed: true }],
            },
          ],
        },
      });
    });

    // Filter to custom exercises so the row is immediately visible
    fireEvent.click(screen.getByRole('tab', { name: /Omat/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Poista liike Kuulatyöntö' }));

    const confirmDialog = screen.getByRole('dialog', { name: 'Poistetaanko liike "Kuulatyöntö"?' });
    expect(confirmDialog).toHaveTextContent('1 rutiinista');
    expect(confirmDialog).toHaveTextContent('1 kpl');

    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Poista liike' }));

    expect(latestTraining!.preferences.customGymExercises?.some((ex) => ex.id === createdId)).toBe(
      false
    );
    expect(latestTraining!.preferences.pinnedGymExerciseIds).not.toContain(createdId);
    expect(latestTraining!.preferences.gymExerciseNotes?.[createdId]).toBeUndefined();
    const routineAfterDelete = latestTraining!.preferences.gymRoutines?.find(
      (r) => r.name === 'Kuularutiini'
    );
    expect(routineAfterDelete?.exercises).toHaveLength(0);

    // Historical session remains intact
    const sessionAfterDelete = latestTraining!.data.sessions.find((s) =>
      s.gymWorkout?.exercises.some((ex) => ex.exerciseId === createdId)
    );
    expect(sessionAfterDelete?.gymWorkout?.exercises[0].exerciseName).toBe('Kuulatyöntö');

    // Undo restores custom exercise, pin, note, and routine reference
    fireEvent.click(screen.getByRole('button', { name: 'Kumoa' }));

    expect(latestTraining!.preferences.customGymExercises?.some((ex) => ex.id === createdId)).toBe(
      true
    );
    expect(latestTraining!.preferences.pinnedGymExerciseIds).toContain(createdId);
    expect(latestTraining!.preferences.gymExerciseNotes?.[createdId]).toBe(
      'Pidä kyynärpää alhaalla'
    );
    const routineAfterUndo = latestTraining!.preferences.gymRoutines?.find(
      (r) => r.name === 'Kuularutiini'
    );
    expect(routineAfterUndo?.exercises).toHaveLength(1);
    expect(routineAfterUndo?.exercises[0].exerciseId).toBe(createdId);
  });

  it('edits and deletes a custom exercise from ExerciseDetailModal and renders read-only view for deleted history exercise', () => {
    const onClose = vi.fn();
    renderLibrary(onClose);

    let createdId = '';
    React.act(() => {
      const created = latestTraining!.addCustomGymExercise({
        name: 'Leuanveto lisäpainolla',
        muscleGroup: 'back',
        equipment: 'bodyweight',
        defaultRestSeconds: 150,
      });
      createdId = created.id;
      latestTraining!.addSession({
        date: '2026-12-14',
        durationMinutes: 40,
        rpe: 8,
        sessionTypes: ['gym'],
        topicIds: [],
        techniqueIds: [],
        notes: '',
        gymWorkout: {
          name: 'Selkäpäivä',
          exercises: [
            {
              id: 'gex-pull',
              exerciseId: createdId,
              exerciseName: 'Leuanveto lisäpainolla',
              restSeconds: 150,
              sets: [{ id: 's-p1', weightKg: 20, reps: 5, type: 'normal', completed: true }],
            },
          ],
        },
      });
    });

    fireEvent.click(screen.getByRole('tab', { name: /Omat/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Leuanveto lisäpainolla' }));

    const detailDialog = screen.getByRole('dialog', { name: 'Leuanveto lisäpainolla' });
    fireEvent.click(within(detailDialog).getByRole('button', { name: 'Muokkaa liikettä' }));

    const editDialog = screen.getByRole('dialog', { name: 'Muokkaa omaa liikettä' });
    fireEvent.change(within(editDialog).getByLabelText('Liikkeen nimi'), {
      target: { value: 'Leuanveto vyöllä' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Tallenna muutokset' }));

    // Detail modal header immediately reflects updated name
    expect(screen.getByRole('dialog', { name: 'Leuanveto vyöllä' })).toBeInTheDocument();

    // Delete from ExerciseDetailModal
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Leuanveto vyöllä' })).getByRole('button', { name: 'Poista liike' }));
    const confirmDialog = screen.getByRole('dialog', { name: 'Poistetaanko liike "Leuanveto vyöllä"?' });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Poista liike' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(latestTraining!.preferences.customGymExercises?.some((ex) => ex.id === createdId)).toBe(
      false
    );

    // Re-open the deleted exercise as if clicked from HistoryView
    cleanup();
    const onDetailClose = vi.fn();
    renderDetail(createdId, onDetailClose);

    // Populate same session directly in the fresh provider instance
    React.act(() => {
      latestTraining!.addSession({
        date: '2026-12-14',
        durationMinutes: 40,
        rpe: 8,
        sessionTypes: ['gym'],
        topicIds: [],
        techniqueIds: [],
        notes: '',
        gymWorkout: {
          name: 'Selkäpäivä',
          exercises: [
            {
              id: 'gex-pull',
              exerciseId: createdId,
              exerciseName: 'Leuanveto vyöllä',
              restSeconds: 150,
              sets: [{ id: 's-p1', weightKg: 20, reps: 5, type: 'normal', completed: true }],
            },
          ],
        },
      });
    });

    const readOnlyDialog = screen.getByRole('dialog', { name: 'Leuanveto vyöllä' });
    expect(readOnlyDialog).toHaveTextContent('Poistettu oma liike');
    expect(within(readOnlyDialog).queryByRole('button', { name: 'Muokkaa liikettä' })).not.toBeInTheDocument();
    expect(within(readOnlyDialog).queryByRole('button', { name: 'Poista liike' })).not.toBeInTheDocument();
    expect(within(readOnlyDialog).queryByRole('button', { name: /Kiinnitä/i })).not.toBeInTheDocument();
    expect(within(readOnlyDialog).queryByRole('tab', { name: 'Muistiinpano' })).not.toBeInTheDocument();
    expect(within(readOnlyDialog).getByRole('tab', { name: /Historia/i })).toBeInTheDocument();
  });
});
