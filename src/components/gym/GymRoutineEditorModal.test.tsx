import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthContext';
import { TrainingProvider, useTraining } from '../../context/TrainingContext';
import { GymRoutineEditorModal } from './GymRoutineEditorModal';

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

const Harness: React.FC<{ onClose?: () => void }> = ({ onClose = vi.fn() }) => {
  latestTraining = useTraining();
  return <GymRoutineEditorModal open routine={null} onClose={onClose} />;
};

function renderRoutineEditor(onClose = vi.fn()) {
  return render(
    <AuthProvider>
      <TrainingProvider>
        <Harness onClose={onClose} />
      </TrainingProvider>
    </AuthProvider>
  );
}

describe('GymRoutineEditorModal', () => {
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
    latestTraining = null;
  });

  it('defaults added exercise to 2 sets / 180s rest, allows full clearing, and defaults empty fields on save', () => {
    const onClose = vi.fn();
    renderRoutineEditor(onClose);

    const nameInput = screen.getByLabelText('Rutiinin nimi') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Testirutiini' } });

    fireEvent.click(screen.getByRole('button', { name: /Lisää liike/i }));
    fireEvent.click(screen.getByRole('button', { name: /Back Squat/i }));

    const setsInput = screen.getByLabelText('Sarjat') as HTMLInputElement;
    const repsInput = screen.getByLabelText('Toistot') as HTMLInputElement;
    const restInput = screen.getByLabelText('Lepo (s)') as HTMLInputElement;

    expect(setsInput.value).toBe('2');
    expect(repsInput.value).toBe('8');
    expect(restInput.value).toBe('180');

    // Clearing fields completely leaves them empty without forcing 0 or 1
    fireEvent.change(setsInput, { target: { value: '' } });
    fireEvent.change(repsInput, { target: { value: '' } });
    fireEvent.change(restInput, { target: { value: '' } });

    expect(setsInput.value).toBe('');
    expect(repsInput.value).toBe('');
    expect(restInput.value).toBe('');

    // Blur does not overwrite empty values
    fireEvent.blur(setsInput);
    fireEvent.blur(repsInput);
    fireEvent.blur(restInput);
    expect(setsInput.value).toBe('');
    expect(repsInput.value).toBe('');
    expect(restInput.value).toBe('');

    // Typing 180 after clearing rest produces '180', not '0180'
    fireEvent.change(restInput, { target: { value: '180' } });
    expect(restInput.value).toBe('180');

    // Clear again and save -> defaults to sets=1, rest=0, optional targetReps omitted
    fireEvent.change(restInput, { target: { value: '' } });
    expect(restInput.value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Tallenna rutiini' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    const saved = latestTraining!.preferences.gymRoutines?.find((r) => r.name === 'Testirutiini');
    expect(saved).toBeDefined();
    expect(saved!.exercises).toHaveLength(1);
    expect(saved!.exercises[0]).toEqual({
      exerciseId: 'ex-back-squat',
      defaultSets: 1,
      restSeconds: 0,
    });
    expect(saved!.exercises[0].targetReps).toBeUndefined();
  });

  it('renders multiple exercises inside the unified fullscreen scroll container with sticky footer', () => {
    renderRoutineEditor();

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('gym-routine-editor-modal');

    const scrollContainer = dialog.querySelector('.gym-routine-editor-scroll');
    const footer = dialog.querySelector('.gym-routine-editor-footer');
    expect(scrollContainer).toBeInTheDocument();
    expect(footer).toBeInTheDocument();

    const exerciseNames = ['Back Squat', 'Bench Press', 'Barbell Row', 'Pull-Up'];
    for (const exName of exerciseNames) {
      fireEvent.click(screen.getByRole('button', { name: /Lisää liike/i }));
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${exName}`, 'i') }));
    }

    expect(screen.getByText('Liikkeet (4)')).toBeInTheDocument();
    const list = scrollContainer!.querySelector('.gym-routine-exercises-list');
    expect(list).toBeInTheDocument();
    expect(list!.querySelectorAll('.gym-routine-ex-row')).toHaveLength(4);
    expect(footer).toContainElement(screen.getByRole('button', { name: 'Tallenna rutiini' }));
    expect(footer).toContainElement(screen.getByRole('button', { name: 'Peruuta' }));
  });
});
