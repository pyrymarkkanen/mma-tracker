import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthContext';
import { GymWorkoutProvider, useGymWorkout } from '../../context/GymWorkoutContext';
import { TrainingProvider } from '../../context/TrainingContext';
import * as haptics from '../../utils/haptics';
import * as motion from '../../utils/motion';
import { computeSwipeOffset, GymWorkoutOverlay } from './GymWorkoutOverlay';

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

  function mockRowRect(el: Element) {
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      width: 320,
      height: 48,
      right: 320,
      bottom: 48,
      toJSON: () => ({}),
    });
  }

  function dispatchPointer(
    el: Element,
    type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel',
    coords: { clientX: number; clientY: number; pointerType?: string; pointerId?: number }
  ) {
    const eventName = type.toLowerCase();
    const event = new MouseEvent(eventName, {
      bubbles: true,
      cancelable: true,
      clientX: coords.clientX,
      clientY: coords.clientY,
      button: 0,
    });
    Object.defineProperty(event, 'pointerId', { value: coords.pointerId ?? 1 });
    Object.defineProperty(event, 'pointerType', { value: coords.pointerType ?? 'touch' });
    fireEvent(el, event);
  }

  it('computes rubber-band swipe offset with expected trigger threshold and damping', () => {
    expect(computeSwipeOffset(-20)).toBe(0);
    expect(computeSwipeOffset(0)).toBe(0);
    expect(computeSwipeOffset(76)).toBeCloseTo(70, 5);
    const slightlyPast = computeSwipeOffset(100);
    const farPast = computeSwipeOffset(300);
    expect(slightlyPast).toBeGreaterThan(70);
    expect(farPast).toBeGreaterThan(slightlyPast);
    expect(farPast).toBeLessThan(118);
  });

  it('deletes a set on full-width touch swipe past threshold and triggers haptic cue', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(true);
    const hapticSpy = vi.spyOn(haptics, 'triggerHaptic').mockImplementation(() => {});
    const { container } = renderOverlay();

    act(() => {
      latestCtx!.startEmptyWorkout('Pyyhkäisytesti');
      latestCtx!.addExercise({
        id: 'ex-bench-press',
        name: 'Bench Press',
        muscleGroup: 'chest',
        equipment: 'barbell',
        defaultRestSeconds: 150,
      });
    });

    const rows = container.querySelectorAll('.gym-set-row');
    expect(rows).toHaveLength(2);
    mockRowRect(rows[1]);

    // Swipe starting from the right half also works (full-width swipe zone)
    dispatchPointer(rows[1], 'pointerDown', { clientX: 220, clientY: 20 });
    dispatchPointer(rows[1], 'pointerMove', { clientX: 310, clientY: 22 });
    dispatchPointer(rows[1], 'pointerUp', { clientX: 310, clientY: 22 });

    expect(hapticSpy).toHaveBeenCalledWith('swipeAction');
    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(1);
  });

  it('does not delete a set when swiped below threshold, with mouse, or vertically', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(true);
    const { container } = renderOverlay();

    act(() => {
      latestCtx!.startEmptyWorkout('Suojatestit');
      latestCtx!.addExercise({
        id: 'ex-bench-press',
        name: 'Bench Press',
        muscleGroup: 'chest',
        equipment: 'barbell',
        defaultRestSeconds: 150,
      });
    });

    const row = container.querySelectorAll('.gym-set-row')[0];
    mockRowRect(row);

    // Below threshold
    dispatchPointer(row, 'pointerDown', { clientX: 20, clientY: 20 });
    dispatchPointer(row, 'pointerMove', { clientX: 60, clientY: 20 });
    dispatchPointer(row, 'pointerUp', { clientX: 60, clientY: 20 });
    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(2);

    // Mouse drag from left half
    dispatchPointer(row, 'pointerDown', { clientX: 20, clientY: 20, pointerType: 'mouse' });
    dispatchPointer(row, 'pointerMove', { clientX: 140, clientY: 20, pointerType: 'mouse' });
    dispatchPointer(row, 'pointerUp', { clientX: 140, clientY: 20, pointerType: 'mouse' });
    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(2);

    // Vertical drag from left half
    dispatchPointer(row, 'pointerDown', { clientX: 20, clientY: 20 });
    dispatchPointer(row, 'pointerMove', { clientX: 32, clientY: 100 });
    dispatchPointer(row, 'pointerUp', { clientX: 32, clientY: 100 });
    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(2);
  });

  it('sweeps row off-screen to the right and collapses cleanly on animated swipe delete, flushing on Lopeta', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(false);
    const { container } = renderOverlay();

    act(() => {
      latestCtx!.startEmptyWorkout('Animaatiotesti');
      latestCtx!.addExercise({
        id: 'ex-bench-press',
        name: 'Bench Press',
        muscleGroup: 'chest',
        equipment: 'barbell',
        defaultRestSeconds: 150,
      });
    });

    const row = container.querySelectorAll('.gym-set-row')[1] as HTMLElement;
    mockRowRect(row);

    dispatchPointer(row, 'pointerDown', { clientX: 40, clientY: 20 });
    dispatchPointer(row, 'pointerMove', { clientX: 140, clientY: 20 });
    dispatchPointer(row, 'pointerUp', { clientX: 140, clientY: 20 });

    // Row sweeps fully to the right while opaque (no fade/ghosting)
    expect(row.classList.contains('is-committing-delete')).toBe(true);
    expect(row.style.transform).toBe('translate3d(102%, 0, 0)');
    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(2);

    // Clicking Lopeta immediately flushes both pending timers and deletes the set
    fireEvent.click(screen.getByRole('button', { name: 'Lopeta' }));
    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(1);
  });

  it('asks for confirmation before removing exercise when deleting the last remaining set via swipe or remove button', async () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(true);
    const { container } = renderOverlay();

    act(() => {
      latestCtx!.startEmptyWorkout('Viimeinen sarja');
      latestCtx!.addExercise({
        id: 'ex-bench-press',
        name: 'Bench Press',
        muscleGroup: 'chest',
        equipment: 'barbell',
        defaultRestSeconds: 150,
      });
    });

    // Remove second set so only 1 remains
    fireEvent.click(screen.getByRole('button', { name: 'Poista sarja 2' }));
    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(1);

    // Swipe the only remaining set -> opens confirmation dialog
    const row = container.querySelector('.gym-set-row')!;
    mockRowRect(row);
    dispatchPointer(row, 'pointerDown', { clientX: 30, clientY: 20 });
    dispatchPointer(row, 'pointerMove', { clientX: 130, clientY: 20 });
    dispatchPointer(row, 'pointerUp', { clientX: 130, clientY: 20 });

    expect(screen.getByText('Poistetaanko liike?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Peruuta' }));
    expect(latestCtx!.activeWorkout!.exercises).toHaveLength(1);
    expect(latestCtx!.activeWorkout!.exercises[0].sets).toHaveLength(1);

    // Wait a macrotask so post-swipe synthetic-click suppression clears
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });

    // Desktop × button on the only remaining set -> opens confirmation dialog and deletes exercise
    fireEvent.click(screen.getByRole('button', { name: 'Poista sarja 1' }));
    expect(screen.getByText('Poistetaanko liike?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Poista liike' }));
    expect(latestCtx!.activeWorkout!.exercises).toHaveLength(0);
  });

  it('replaces weight and reps on type, restores on unedited blur, and clears on Backspace', () => {
    renderOverlay();

    act(() => {
      latestCtx!.startEmptyWorkout('Korvaustesti');
      latestCtx!.addExercise({
        id: 'ex-bench-press',
        name: 'Bench Press',
        muscleGroup: 'chest',
        equipment: 'barbell',
        defaultRestSeconds: 150,
      });
    });

    const weightInput = screen.getByLabelText('Sarja 1 paino kg') as HTMLInputElement;
    const repsInput = screen.getByLabelText('Sarja 1 toistot') as HTMLInputElement;

    // Seed initial values
    fireEvent.focus(weightInput);
    fireEvent.change(weightInput, { target: { value: '60' } });
    fireEvent.blur(weightInput);
    expect(weightInput.value).toBe('60');

    fireEvent.focus(repsInput);
    fireEvent.change(repsInput, { target: { value: '10' } });
    fireEvent.blur(repsInput);
    expect(repsInput.value).toBe('10');

    // Focusing clears to placeholder and preserves state; blurring without editing restores
    fireEvent.focus(weightInput);
    expect(weightInput.value).toBe('');
    expect(weightInput.placeholder).toBe('60');
    expect(latestCtx!.activeWorkout!.exercises[0].sets[0].weightKg).toBe(60);
    fireEvent.blur(weightInput);
    expect(weightInput.value).toBe('60');
    expect(latestCtx!.activeWorkout!.exercises[0].sets[0].weightKg).toBe(60);

    fireEvent.focus(repsInput);
    expect(repsInput.value).toBe('');
    expect(repsInput.placeholder).toBe('10');
    expect(latestCtx!.activeWorkout!.exercises[0].sets[0].reps).toBe(10);
    fireEvent.blur(repsInput);
    expect(repsInput.value).toBe('10');
    expect(latestCtx!.activeWorkout!.exercises[0].sets[0].reps).toBe(10);

    // Typing after focus replaces instead of appending (60 -> 70, not 6070; 10 -> 12, not 1012)
    fireEvent.focus(weightInput);
    fireEvent.change(weightInput, { target: { value: '70' } });
    fireEvent.blur(weightInput);
    expect(weightInput.value).toBe('70');
    expect(latestCtx!.activeWorkout!.exercises[0].sets[0].weightKg).toBe(70);

    fireEvent.focus(repsInput);
    fireEvent.change(repsInput, { target: { value: '12' } });
    fireEvent.blur(repsInput);
    expect(repsInput.value).toBe('12');
    expect(latestCtx!.activeWorkout!.exercises[0].sets[0].reps).toBe(12);

    // Pressing Backspace on empty focused field clears the value to null
    fireEvent.focus(weightInput);
    fireEvent.keyDown(weightInput, { key: 'Backspace' });
    expect(weightInput.placeholder).toBe('0');
    expect(latestCtx!.activeWorkout!.exercises[0].sets[0].weightKg).toBeNull();
    fireEvent.blur(weightInput);
    expect(weightInput.value).toBe('');

    fireEvent.focus(repsInput);
    fireEvent.keyDown(repsInput, { key: 'Backspace' });
    expect(repsInput.placeholder).toBe('0');
    expect(latestCtx!.activeWorkout!.exercises[0].sets[0].reps).toBeNull();
    fireEvent.blur(repsInput);
    expect(repsInput.value).toBe('');
  });

  function dispatchTouch(
    el: Element,
    type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
    coords?: { clientX: number; clientY: number }
  ) {
    const touchPoint = coords
      ? { clientX: coords.clientX, clientY: coords.clientY, identifier: 1 }
      : null;
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'touches', {
      value: type === 'touchend' || type === 'touchcancel' ? [] : touchPoint ? [touchPoint] : [],
    });
    fireEvent(el, event);
  }

  it('minimizes overlay when dragging down from the workout name input past threshold', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(true);
    renderOverlay();

    act(() => {
      latestCtx!.startEmptyWorkout('Vetotesti');
    });

    const nameInput = screen.getByLabelText('Treenin nimi') as HTMLInputElement;
    // Drag down from name input: first move activates (>8px), next moves past 90px
    dispatchPointer(nameInput, 'pointerDown', { clientX: 120, clientY: 30 });
    dispatchPointer(nameInput, 'pointerMove', { clientX: 120, clientY: 45 });
    dispatchPointer(nameInput, 'pointerMove', { clientX: 120, clientY: 160 });
    dispatchPointer(nameInput, 'pointerUp', { clientX: 120, clientY: 160 });

    expect(screen.getByTestId('display-mode')).toHaveTextContent('minimized');
  });

  it('minimizes overlay on top-of-scroll pull-down, but ignores scrolled or horizontal touch drags', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(true);
    const { container } = renderOverlay();

    act(() => {
      latestCtx!.startEmptyWorkout('Listavetotesti');
      latestCtx!.addExercise({
        id: 'ex-bench-press',
        name: 'Bench Press',
        muscleGroup: 'chest',
        equipment: 'barbell',
        defaultRestSeconds: 150,
      });
    });

    const scrollEl = container.querySelector('.gym-overlay-scroll') as HTMLDivElement;
    expect(scrollEl).toBeInTheDocument();

    // Scrolled down -> does NOT minimize
    Object.defineProperty(scrollEl, 'scrollTop', { value: 120, configurable: true, writable: true });
    dispatchTouch(scrollEl, 'touchstart', { clientX: 100, clientY: 100 });
    dispatchTouch(scrollEl, 'touchmove', { clientX: 100, clientY: 120 });
    dispatchTouch(scrollEl, 'touchmove', { clientX: 100, clientY: 260 });
    dispatchTouch(scrollEl, 'touchend');
    expect(screen.getByTestId('display-mode')).toHaveTextContent('expanded');

    // Horizontal swipe at scrollTop 0 -> does NOT minimize
    scrollEl.scrollTop = 0;
    dispatchTouch(scrollEl, 'touchstart', { clientX: 100, clientY: 100 });
    dispatchTouch(scrollEl, 'touchmove', { clientX: 180, clientY: 112 });
    dispatchTouch(scrollEl, 'touchmove', { clientX: 220, clientY: 260 });
    dispatchTouch(scrollEl, 'touchend');
    expect(screen.getByTestId('display-mode')).toHaveTextContent('expanded');

    // Vertical pull-down at scrollTop 0 past 90px -> minimizes overlay
    dispatchTouch(scrollEl, 'touchstart', { clientX: 100, clientY: 100 });
    dispatchTouch(scrollEl, 'touchmove', { clientX: 100, clientY: 115 });
    dispatchTouch(scrollEl, 'touchmove', { clientX: 100, clientY: 230 });
    dispatchTouch(scrollEl, 'touchend');
    expect(screen.getByTestId('display-mode')).toHaveTextContent('minimized');
  });

  it('glides overlay smoothly off the bottom on animated drag-to-minimize without double close animation', () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(false);
      const { container } = renderOverlay();

      act(() => {
        latestCtx!.startEmptyWorkout('Liukuvetotesti');
      });

      const topBar = container.querySelector('.gym-overlay-top.is-draggable') as HTMLElement;
      const sheet = container.querySelector('.gym-overlay-expanded') as HTMLElement;
      const backdrop = container.querySelector('.gym-overlay-backdrop') as HTMLElement;

      dispatchPointer(topBar, 'pointerDown', { clientX: 120, clientY: 20 });
      dispatchPointer(topBar, 'pointerMove', { clientX: 120, clientY: 36 });
      dispatchPointer(topBar, 'pointerMove', { clientX: 120, clientY: 160 });
      dispatchPointer(topBar, 'pointerUp', { clientX: 120, clientY: 160 });

      expect(sheet.style.transform).toBe('translate3d(0px, 100%, 0px) scale(0.94)');
      expect(backdrop.style.opacity).toBe('0');
      expect(screen.getByTestId('display-mode')).toHaveTextContent('expanded');

      act(() => {
        vi.advanceTimersByTime(220);
      });

      expect(screen.getByTestId('display-mode')).toHaveTextContent('minimized');
      expect(container.querySelector('.gym-overlay-root')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
