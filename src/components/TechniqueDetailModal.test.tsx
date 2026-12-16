import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { TrainingProvider } from '../context/TrainingContext';
import { Technique } from '../types/training';
import { TechniqueDetailModal } from './TechniqueDetailModal';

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

function makeTechnique(overrides: Partial<Technique> = {}): Technique {
  return {
    id: 'tech-rnc',
    name: 'RNC',
    topicId: 'topic-submissions',
    proficiency: 'sparring_ready',
    notes: 'Alkuperäinen',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('TechniqueDetailModal', () => {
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
  });

  it('preserves dirty stanceAware edits and active tab when technique object reference refreshes from background sync', () => {
    const initialTech = makeTechnique();
    const { rerender } = render(
      <AuthProvider>
        <TrainingProvider>
          <TechniqueDetailModal technique={initialTech} onClose={vi.fn()} />
        </TrainingProvider>
      </AuthProvider>
    );

    const dialog = screen.getByRole('dialog');
    const toggle = within(dialog).getByLabelText(/Huomioi asennot/i);
    expect(toggle).not.toBeChecked();

    // User enables stance awareness and switches to Gameplan tab
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    fireEvent.click(within(dialog).getByRole('tab', { name: /Gameplan/i }));
    expect(within(dialog).getByRole('tab', { name: /Gameplan/i })).toHaveAttribute(
      'aria-selected',
      'true'
    );

    // Simulate background sync completing with a fresh Technique object reference for the same ID
    const refreshedSameIdTech = makeTechnique();
    rerender(
      <AuthProvider>
        <TrainingProvider>
          <TechniqueDetailModal technique={refreshedSameIdTech} onClose={vi.fn()} />
        </TrainingProvider>
      </AuthProvider>
    );

    expect(within(dialog).getByRole('tab', { name: /Gameplan/i })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Tiedot' }));
    expect(within(dialog).getByLabelText(/Huomioi asennot/i)).toBeChecked();
  });
});
