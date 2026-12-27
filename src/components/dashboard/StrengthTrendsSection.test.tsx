import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthContext';
import { TrainingProvider } from '../../context/TrainingContext';
import { DEFAULT_TOPICS } from '../../data/defaultSeed';
import { TrainingSession } from '../../types/training';
import { createDefaultPreferences } from '../../utils/preferences';
import { saveAppData } from '../../utils/storage';
import { StrengthTrendsSection } from './StrengthTrendsSection';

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

function renderStrengthSection(
  sessions: TrainingSession[],
  range: '7d' | '30d' | '90d' | 'all' = '30d',
  onOpenExerciseDetail = vi.fn()
) {
  saveAppData({
    version: 1,
    topics: DEFAULT_TOPICS,
    techniques: [],
    sessions,
    preferences: createDefaultPreferences(),
  });

  return {
    onOpenExerciseDetail,
    ...render(
      <AuthProvider>
        <TrainingProvider>
          <StrengthTrendsSection
            sessions={sessions}
            range={range}
            todayKey="2026-12-17"
            onOpenExerciseDetail={onOpenExerciseDetail}
          />
        </TrainingProvider>
      </AuthProvider>
    ),
  };
}

describe('StrengthTrendsSection', () => {
  beforeEach(() => {
    const ls = createMemoryStorage();
    const ss = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(window, 'sessionStorage', { value: ss, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: ss, configurable: true });
    (globalThis as unknown as { ResizeObserver: typeof MockResizeObserver }).ResizeObserver =
      MockResizeObserver;
  });

  afterEach(() => {
    cleanup();
  });

  it('renders clean empty states when there are no gym sessions', () => {
    renderStrengthSection([], '30d');
    const strip = screen.getByRole('region', { name: 'Voimaharjoittelun tunnusluvut' });
    expect(within(strip).getByText('Salitreenit')).toBeInTheDocument();
    expect(within(strip).getByText('Kovat sarjat')).toBeInTheDocument();
    expect(within(strip).getByText('Keskim. RPE')).toBeInTheDocument();
    expect(within(strip).getByText('PR:t jaksolla')).toBeInTheDocument();
    expect(
      screen.getByText('Kirjaa ensimmäinen salitreeni nähdäksesi liikkeiden kehityksen.')
    ).toBeInTheDocument();
    expect(screen.getByText('Ei kovia työsarjoja valitulla jaksolla.')).toBeInTheDocument();
  });

  it('suppresses misleading red drop deltas when fewer than 2 gym sessions exist and handles missing RPE + first log Uusi', () => {
    const singleSession: TrainingSession[] = [
      {
        id: 'g-single',
        date: '2026-12-15',
        durationMinutes: 60,
        rpe: 0,
        sessionTypes: ['gym'],
        topicIds: ['topic-conditioning'],
        techniqueIds: [],
        notes: '',
        createdAt: '2026-12-15T18:00:00.000Z',
        gymWorkout: {
          name: 'Voima A',
          exercises: [
            {
              id: 'e1',
              exerciseId: 'ex-back-squat',
              exerciseName: 'Back Squat',
              restSeconds: 180,
              sets: [
                { id: 's1', weightKg: 100, reps: 5, type: 'normal', completed: true },
                { id: 's2', weightKg: 100, reps: 5, type: 'normal', completed: true },
              ],
            },
          ],
        },
      },
      {
        id: 'g-prev-1',
        date: '2026-11-05',
        durationMinutes: 60,
        rpe: 8,
        sessionTypes: ['gym'],
        topicIds: ['topic-conditioning'],
        techniqueIds: [],
        notes: '',
        createdAt: '2026-11-05T18:00:00.000Z',
        gymWorkout: {
          name: 'Voima A',
          exercises: [
            {
              id: 'e0',
              exerciseId: 'ex-bench-press',
              exerciseName: 'Bench Press',
              restSeconds: 150,
              sets: [{ id: 's0', weightKg: 80, reps: 5, type: 'normal', completed: true }],
            },
          ],
        },
      },
    ];

    const { onOpenExerciseDetail } = renderStrengthSection(singleSession, '30d');
    const strip = screen.getByRole('region', { name: 'Voimaharjoittelun tunnusluvut' });
    expect(within(strip).queryByText(/−\d+\s*%/)).not.toBeInTheDocument();
    expect(within(strip).getByText('Ei RPE-merkintöjä')).toBeInTheDocument();

    const overloadRegion = screen.getByRole('region', { name: 'Progressive Overload -lista' });
    expect(within(overloadRegion).getByText('Back Squat')).toBeInTheDocument();
    expect(within(overloadRegion).getByText('100 kg × 5')).toBeInTheDocument();
    expect(within(overloadRegion).getAllByText('Uusi').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(within(overloadRegion).getByRole('button', { name: /Back Squat/i }));
    expect(onOpenExerciseDetail).toHaveBeenCalledWith('ex-back-squat', expect.any(HTMLElement));
  });

  it('switches Viikkokuormitus between Sarjat and Tonnit, opens pin picker, and shows movement pattern balance', () => {
    const sessions: TrainingSession[] = [
      {
        id: 'g1',
        date: '2026-12-10',
        durationMinutes: 60,
        rpe: 8,
        sessionTypes: ['gym'],
        topicIds: ['topic-conditioning'],
        techniqueIds: [],
        notes: '',
        createdAt: '2026-12-10T18:00:00.000Z',
        gymWorkout: {
          name: 'Voima A',
          exercises: [
            {
              id: 'e1',
              exerciseId: 'ex-back-squat',
              exerciseName: 'Back Squat',
              restSeconds: 180,
              sets: [{ id: '1', weightKg: 100, reps: 5, type: 'normal', completed: true }],
            },
            {
              id: 'e2',
              exerciseId: 'ex-bench-press',
              exerciseName: 'Bench Press',
              restSeconds: 150,
              sets: [{ id: '2', weightKg: 80, reps: 5, type: 'normal', completed: true }],
            },
            {
              id: 'e3',
              exerciseId: 'ex-barbell-row',
              exerciseName: 'Barbell Row',
              restSeconds: 120,
              sets: [{ id: '3', weightKg: 70, reps: 8, type: 'normal', completed: true }],
            },
          ],
        },
      },
      {
        id: 'g2',
        date: '2026-12-14',
        durationMinutes: 60,
        rpe: 8,
        sessionTypes: ['gym'],
        topicIds: ['topic-conditioning'],
        techniqueIds: [],
        notes: '',
        createdAt: '2026-12-14T18:00:00.000Z',
        gymWorkout: {
          name: 'Voima A',
          exercises: [
            {
              id: 'e4',
              exerciseId: 'ex-back-squat',
              exerciseName: 'Back Squat',
              restSeconds: 180,
              sets: [{ id: '4', weightKg: 105, reps: 5, type: 'normal', completed: true }],
            },
          ],
        },
      },
    ];

    renderStrengthSection(sessions, '30d');

    const loadCard = screen.getByRole('region', { name: 'Viikkokuormitus' });
    const setsBtn = within(loadCard).getByRole('button', { name: 'Sarjat' });
    const tonnageBtn = within(loadCard).getByRole('button', { name: 'Tonnit' });
    expect(setsBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(tonnageBtn);
    expect(tonnageBtn).toHaveAttribute('aria-pressed', 'true');

    const balanceCard = screen.getByRole('region', { name: 'Liikesuuntien tasapaino' });
    expect(within(balanceCard).getByText('Alakroppa')).toBeInTheDocument();
    expect(within(balanceCard).getByText('Työntävät')).toBeInTheDocument();
    expect(within(balanceCard).getByText('Vetävät')).toBeInTheDocument();
    expect(within(balanceCard).getByText('1 : 1,0')).toBeInTheDocument();
    expect(within(balanceCard).getByText('Tasapainossa')).toBeInTheDocument();

    // Multi-session lift renders sparkline; single-session lift omits it
    const overloadRegion = screen.getByRole('region', { name: 'Progressive Overload -lista' });
    const squatRow = within(overloadRegion).getByRole('button', { name: /Back Squat/i });
    const benchRow = within(overloadRegion).getByRole('button', { name: /Bench Press/i });
    expect(squatRow.querySelector('.strength-overload-sparkline polyline')).toBeInTheDocument();
    expect(squatRow.querySelector('.strength-overload-sparkline circle')).toBeInTheDocument();
    expect(benchRow.querySelector('.strength-overload-sparkline')).not.toBeInTheDocument();

    // Open Valitse liikkeet modal and pin an exercise
    fireEvent.click(screen.getByRole('button', { name: /Valitse liikkeet/i }));
    const modal = screen.getByRole('dialog');
    expect(within(modal).getByRole('heading', { name: 'Valitse pääliikkeet' })).toBeInTheDocument();
    fireEvent.click(within(modal).getByRole('button', { name: /^Deadlift\s+Selkä/i }));
    expect(within(modal).getByText(/Kiinnitä enintään 5 liikettä \(1\/5\)/)).toBeInTheDocument();
    fireEvent.click(within(modal).getByRole('button', { name: 'Sulje' }));
    expect(
      within(screen.getByRole('region', { name: 'Progressive Overload -lista' })).getByText('Deadlift')
    ).toBeInTheDocument();
  });
});
