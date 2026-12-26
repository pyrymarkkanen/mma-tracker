import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './AuthContext';
import {
  ACTIVE_GYM_STORAGE_KEY,
  GymWorkoutProvider,
  useGymWorkout,
} from './GymWorkoutContext';
import { TrainingProvider } from './TrainingContext';
import { BUILTIN_GYM_EXERCISES, DEFAULT_GYM_ROUTINES } from '../data/gymExercises';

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
      <span data-testid="mode">{latestCtx.displayMode}</span>
      <span data-testid="name">{latestCtx.activeWorkout?.name ?? 'none'}</span>
      <span data-testid="rest">{latestCtx.restRemainingSeconds}</span>
    </div>
  );
};

function renderGymContext() {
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

describe('GymWorkoutContext', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T12:00:00.000Z'));
    const ls = createMemoryStorage();
    const ss = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(window, 'sessionStorage', { value: ss, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: ss, configurable: true });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    latestCtx = null;
  });

  it('starts from routine, runs rest timer on set check, supports +/-15s & skip, and restores across remount', () => {
    const view = renderGymContext();

    act(() => {
      latestCtx!.startFromRoutine(DEFAULT_GYM_ROUTINES[0]);
    });

    expect(screen.getByTestId('name')).toHaveTextContent('Voima A — Perusvoima');
    expect(screen.getByTestId('mode')).toHaveTextContent('expanded');

    const firstEx = latestCtx!.activeWorkout!.exercises[0];
    const firstSet = firstEx.sets[0];

    act(() => {
      latestCtx!.updateSet(firstEx.id, firstSet.id, { weightKg: 100, reps: 5 });
      latestCtx!.toggleSetComplete(firstEx.id, firstSet.id);
    });

    expect(latestCtx!.isRestRunning).toBe(true);
    expect(Number(screen.getByTestId('rest').textContent)).toBe(180);

    act(() => {
      latestCtx!.adjustRestTimer(-15);
    });
    expect(Number(screen.getByTestId('rest').textContent)).toBe(165);

    act(() => {
      latestCtx!.minimize();
    });
    expect(screen.getByTestId('mode')).toHaveTextContent('minimized');

    // Verify localStorage persistence & restoration across remount
    expect(window.localStorage.getItem(ACTIVE_GYM_STORAGE_KEY)).toBeTruthy();
    view.unmount();

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    renderGymContext();
    expect(screen.getByTestId('name')).toHaveTextContent('Voima A — Perusvoima');
    expect(screen.getByTestId('mode')).toHaveTextContent('minimized');
    expect(Number(screen.getByTestId('rest').textContent)).toBe(155);

    act(() => {
      latestCtx!.skipRestTimer();
      latestCtx!.expand();
    });
    expect(latestCtx!.isRestRunning).toBe(false);
    expect(screen.getByTestId('mode')).toHaveTextContent('expanded');
  });

  it('defaults builtin exercises to 180s rest and addExercise to 2 sets / 180s rest', () => {
    expect(BUILTIN_GYM_EXERCISES.every((ex) => ex.defaultRestSeconds === 180)).toBe(true);

    renderGymContext();

    act(() => {
      latestCtx!.startEmptyWorkout('Testi');
      latestCtx!.addExercise(BUILTIN_GYM_EXERCISES[0]);
    });

    const added = latestCtx!.activeWorkout!.exercises[0];
    expect(added.sets).toHaveLength(2);
    expect(added.restSeconds).toBe(180);
  });

  it('preserves non-gym session fields when starting edit mode for a mixed session', () => {
    renderGymContext();

    act(() => {
      latestCtx!.startEditSession({
        id: 'mixed-1',
        date: '2026-12-15',
        durationMinutes: 90,
        rpe: 8,
        sessionTypes: ['sparring', 'gym'],
        topicIds: ['topic-boxing', 'topic-conditioning'],
        techniqueIds: ['tech-jab'],
        notes: 'Sparri + puntti',
        nextFocus: 'Pidä kädet ylhäällä',
        sparringRounds: 5,
        roundDurationMinutes: 5,
        createdAt: '2026-12-15T18:00:00.000Z',
        gymWorkout: {
          name: 'Voima A',
          exercises: [
            {
              id: 'gex-1',
              exerciseId: 'ex-back-squat',
              exerciseName: 'Back Squat',
              restSeconds: 180,
              sets: [{ id: 's-1', weightKg: 100, reps: 5, type: 'normal', completed: true }],
            },
          ],
        },
      });
    });

    const aw = latestCtx!.activeWorkout!;
    expect(aw.mode).toBe('edit');
    expect(aw.editingSessionTypes).toEqual(['sparring', 'gym']);
    expect(aw.editingTopicIds).toEqual(['topic-boxing', 'topic-conditioning']);
    expect(aw.editingTechniqueIds).toEqual(['tech-jab']);
    expect(aw.editingNextFocus).toBe('Pidä kädet ylhäällä');
    expect(aw.editingSparringRounds).toBe(5);
    expect(aw.editingRoundDurationMinutes).toBe(5);
  });

  it('restores edit-mode session metadata from localStorage on reload', () => {
    const persisted = {
      activeWorkout: {
        mode: 'edit',
        editingSessionId: 'mixed-2',
        editingDate: '2026-12-15',
        editingRpe: 8,
        editingNotes: 'Sparri + sali',
        editingDurationMinutes: 90,
        editingSessionTypes: ['sparring', 'gym'],
        editingTopicIds: ['topic-boxing'],
        editingTechniqueIds: ['tech-jab'],
        editingNextFocus: 'Etukäsi',
        editingSparringRounds: 4,
        editingRoundDurationMinutes: 5,
        name: 'Voima B',
        startedAtMs: Date.now() - 60000,
        exercises: [
          {
            id: 'gex-1',
            exerciseId: 'ex-back-squat',
            exerciseName: 'Back Squat',
            restSeconds: 180,
            sets: [{ id: 's-1', weightKg: 100, reps: 5, type: 'normal', completed: true }],
          },
        ],
      },
      displayMode: 'expanded',
      restTimer: null,
    };
    window.localStorage.setItem('reflexion_active_gym_v1', JSON.stringify(persisted));

    renderGymContext();

    const aw = latestCtx!.activeWorkout!;
    expect(aw.mode).toBe('edit');
    expect(aw.editingSessionTypes).toEqual(['sparring', 'gym']);
    expect(aw.editingTopicIds).toEqual(['topic-boxing']);
    expect(aw.editingTechniqueIds).toEqual(['tech-jab']);
    expect(aw.editingNextFocus).toBe('Etukäsi');
    expect(aw.editingSparringRounds).toBe(4);
    expect(aw.editingRoundDurationMinutes).toBe(5);
  });

  it('resets immediatePersistRef after debounced text edits so structural changes persist immediately', () => {
    renderGymContext();

    act(() => {
      latestCtx!.startEmptyWorkout('Alku');
      latestCtx!.addExercise(BUILTIN_GYM_EXERCISES[0]);
    });

    // Trigger a debounced name edit
    act(() => {
      latestCtx!.setWorkoutName('Uusi nimi');
    });

    // Immediately trigger a structural change (minimize) before 250ms debounce elapses
    act(() => {
      latestCtx!.minimize();
    });

    const raw = window.localStorage.getItem('reflexion_active_gym_v1');
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed.displayMode).toBe('minimized');
    expect(parsed.activeWorkout.name).toBe('Uusi nimi');
  });
});
