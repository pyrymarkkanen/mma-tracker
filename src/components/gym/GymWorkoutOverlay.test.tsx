import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthContext';
import { GymWorkoutProvider, useGymWorkout } from '../../context/GymWorkoutContext';
import { TrainingProvider } from '../../context/TrainingContext';
import * as motion from '../../utils/motion';
import { GymWorkoutOverlay } from './GymWorkoutOverlay';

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

let latestCtx: ReturnType<typeof useGymWorkout> | null = null;

const Harness: React.FC = () => {
  latestCtx = useGymWorkout();
  return (
    <div>
      <span data-testid="display-mode">{latestCtx.displayMode}</span>
      <GymWorkoutOverlay onOpenExerciseDetail={vi.fn()} />
    </div>
  );
};

function renderOverlay() {
  return render(
    <AuthProvider>
      <TrainingProvider>
        <GymWorkoutProvider>
          <Harness />
        </GymWorkoutProvider>
      </TrainingProvider>
    </AuthProvider>
  );
}

describe('GymWorkoutOverlay', () => {
  beforeEach(() => {
    const ls = createMemoryStorage();
    const ss = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(window, 'sessionStorage', { value: ss, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: ss, configurable: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    latestCtx = null;
  });

  it('renders backdrop and whole-sheet draggable top handle inside .gym-overlay-expanded, and supports minimize and renaming', () => {
    const { container } = renderOverlay();

    act(() => {
      latestCtx!.startEmptyWorkout('Kuntosalitreeni');
    });

    const backdrop = container.querySelector('.gym-overlay-backdrop');
    const expandedSheet = container.querySelector('.gym-overlay-expanded');
    const topBar = container.querySelector('.gym-overlay-top.is-draggable');

    expect(backdrop).toBeInTheDocument();
    expect(expandedSheet).toBeInTheDocument();
    expect(topBar).toBeInTheDocument();
    expect(expandedSheet?.contains(topBar ?? null)).toBe(true);
    expect(topBar?.getAttribute('style')).toBeNull();
    expect(screen.getByTestId('display-mode')).toHaveTextContent('expanded');

    const nameInput = screen.getByLabelText('Treenin nimi') as HTMLInputElement;
    fireEvent.pointerDown(nameInput);
    fireEvent.change(nameInput, { target: { value: 'Yläkroppa A' } });
    expect(nameInput.value).toBe('Yläkroppa A');
    expect(screen.getByTestId('display-mode')).toHaveTextContent('expanded');

    const minimizeBtn = screen.getByRole('button', { name: 'Pienennä salitreeni' });
    fireEvent.pointerDown(minimizeBtn);
    fireEvent.click(minimizeBtn);
    expect(screen.getByTestId('display-mode')).toHaveTextContent('minimized');
  });

  it('supports typing decimal weights (dot and comma) without stripping separator', () => {
    renderOverlay();

    act(() => {
      latestCtx!.startEmptyWorkout('Penkkitreeni');
      latestCtx!.addExercise({
        id: 'ex-bench-press',
        name: 'Bench Press',
        muscleGroup: 'chest',
        equipment: 'barbell',
        defaultRestSeconds: 150,
      });
    });

    const weightInput = screen.getByLabelText('Sarja 1 paino kg') as HTMLInputElement;
    fireEvent.focus(weightInput);
    fireEvent.change(weightInput, { target: { value: '72.' } });
    expect(weightInput.value).toBe('72.');
    fireEvent.change(weightInput, { target: { value: '72.5' } });
    expect(weightInput.value).toBe('72.5');
    fireEvent.blur(weightInput);
    expect(weightInput.value).toBe('72.5');

    fireEvent.focus(weightInput);
    fireEvent.change(weightInput, { target: { value: '82,' } });
    expect(weightInput.value).toBe('82,');
    fireEvent.change(weightInput, { target: { value: '82,5' } });
    fireEvent.blur(weightInput);
    expect(weightInput.value).toBe('82.5');
  });

  it('updates live PR badge immediately when lowering weight or switching set to warmup', () => {
    window.localStorage.setItem(
      'reflexion_data_v1',
      JSON.stringify({
        version: 1,
        topics: [],
        techniques: [],
        sessions: [
          {
            id: 'prev-gym-1',
            date: '2026-12-10',
            durationMinutes: 45,
            rpe: 7,
            sessionTypes: ['gym'],
            topicIds: [],
            techniqueIds: [],
            notes: '',
            createdAt: '2026-12-10T10:00:00.000Z',
            gymWorkout: {
              name: 'A',
              exercises: [
                {
                  id: 'ex-prev',
                  exerciseId: 'ex-bench-press',
                  exerciseName: 'Bench Press',
                  restSeconds: 150,
                  sets: [
                    { id: 'ps1', weightKg: 80, reps: 5, type: 'normal', completed: true },
                  ],
                },
              ],
            },
          },
        ],
      })
    );

    renderOverlay();
    act(() => {
      latestCtx!.startEmptyWorkout('Penkki PR-testi');
      latestCtx!.addExercise({
        id: 'ex-bench-press',
        name: 'Bench Press',
        muscleGroup: 'chest',
        equipment: 'barbell',
        defaultRestSeconds: 150,
      });
    });

    const weightInput = screen.getByLabelText('Sarja 1 paino kg');
    const repsInput = screen.getByLabelText('Sarja 1 toistot');
    const checkBtn = screen.getByLabelText('Kuittaa sarja 1 tehdyksi');

    fireEvent.change(weightInput, { target: { value: '100' } });
    fireEvent.change(repsInput, { target: { value: '5' } });
    fireEvent.click(checkBtn);
    expect(screen.getByText('PR')).toBeInTheDocument();

    // Lowering weight below historical best clears live PR immediately
    fireEvent.change(weightInput, { target: { value: '60' } });
    expect(screen.queryByText('PR')).not.toBeInTheDocument();

    // Raising back restores PR, then switching set type to warmup clears PR again
    fireEvent.change(weightInput, { target: { value: '100' } });
    expect(screen.getByText('PR')).toBeInTheDocument();

    const typeBtn = screen.getByLabelText('Sarjan tyyppi: 1');
    fireEvent.click(typeBtn); // normal -> warmup
    expect(screen.queryByText('PR')).not.toBeInTheDocument();
  });

  it('flushes pending animated set removal immediately when opening finish modal', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(false);
    renderOverlay();

    act(() => {
      latestCtx!.startEmptyWorkout('Poistotesti');
      latestCtx!.addExercise({
        id: 'ex-bench-press',
        name: 'Bench Press',
        muscleGroup: 'chest',
        equipment: 'barbell',
        defaultRestSeconds: 150,
      });
    });

    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Poista sarja 2' }));
    // Still pending during 180ms animation window
    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(2);

    // Clicking Lopeta immediately flushes the pending deletion before finish modal snapshots
    fireEvent.click(screen.getByRole('button', { name: 'Lopeta' }));
    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(1);
  });

  it('resolves previous sets correctly when exerciseId contains a pipe character', () => {
    const pipedId = 'custom|barbell|row';
    window.localStorage.setItem(
      'reflexion_data_v1',
      JSON.stringify({
        version: 1,
        topics: [],
        techniques: [],
        sessions: [
          {
            id: 'prev-pipe-1',
            date: '2026-12-10',
            durationMinutes: 45,
            rpe: 7,
            sessionTypes: ['gym'],
            topicIds: [],
            techniqueIds: [],
            notes: '',
            createdAt: '2026-12-10T10:00:00.000Z',
            gymWorkout: {
              name: 'Pipe Test',
              exercises: [
                {
                  id: 'ex-prev-pipe',
                  exerciseId: pipedId,
                  exerciseName: 'Barbell Row',
                  restSeconds: 120,
                  sets: [
                    { id: 'ps1', weightKg: 80, reps: 5, type: 'normal', completed: true },
                  ],
                },
              ],
            },
          },
        ],
      })
    );

    renderOverlay();
    act(() => {
      latestCtx!.startEmptyWorkout('Soututreeni');
      latestCtx!.addExercise({
        id: pipedId,
        name: 'Barbell Row',
        muscleGroup: 'back',
        equipment: 'barbell',
        defaultRestSeconds: 120,
      });
    });

    expect(screen.getByText('80 × 5')).toBeInTheDocument();
  });
});
