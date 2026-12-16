import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthContext';
import { GymWorkoutProvider, useGymWorkout } from '../../context/GymWorkoutContext';
import { TrainingProvider } from '../../context/TrainingContext';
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
});
