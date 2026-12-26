import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { GymWorkoutProvider } from '../context/GymWorkoutContext';
import * as TimerContext from '../context/TimerContext';
import { TrainingProvider } from '../context/TrainingContext';
import { DEFAULT_TOPICS } from '../data/defaultSeed';
import { Technique, TrainingSession } from '../types/training';
import * as haptics from '../utils/haptics';
import * as motion from '../utils/motion';
import { createDefaultPreferences } from '../utils/preferences';
import { saveAppData } from '../utils/storage';
import { ActivityHeatmap } from './ActivityHeatmap';
import { HeroTrendCard } from './dashboard/HeroTrendCard';
import { TechniqueOverviewCard } from './dashboard/TechniqueOverviewCard';
import { TrainingDistributionCard } from './dashboard/TrainingDistributionCard';
import { Layout } from './Layout';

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

function seedAndWrap(ui: React.ReactElement, sessions: TrainingSession[] = []) {
  saveAppData({
    version: 1,
    topics: DEFAULT_TOPICS,
    techniques: [],
    sessions,
    preferences: createDefaultPreferences(),
  });

  return render(
    <AuthProvider>
      <TrainingProvider>
        <TimerContext.TimerProvider>
          <GymWorkoutProvider>{ui}</GymWorkoutProvider>
        </TimerContext.TimerProvider>
      </TrainingProvider>
    </AuthProvider>
  );
}

describe('Slice 2 motion & spatial continuity', () => {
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
    vi.restoreAllMocks();
    cleanup();
  });

  it('applies directional .subpanel-slide classes in HeroTrendCard and keeps ACWR legend in meta row', () => {
    const { container } = render(
      <HeroTrendCard
        trendWeeks={2}
        acwrDays={2}
        weeklyTrend={[
          {
            weekStart: '2026-12-14',
            weekLabel: '14.12.',
            load: 400,
            minutes: 60,
            avgRpe: 7,
            sessions: 1,
            technique: 1,
            drill: 0,
            sparring: 0,
            conditioning: 0,
            gym: 0,
            other: 0,
          },
          {
            weekStart: '2026-12-21',
            weekLabel: '21.12.',
            load: 520,
            minutes: 75,
            avgRpe: 8,
            sessions: 2,
            technique: 1,
            drill: 1,
            sparring: 0,
            conditioning: 0,
            gym: 0,
            other: 0,
          },
        ]}
        acwr={{
          acuteLoad: 520,
          chronicWeeklyLoad: 460,
          ratio: 1.13,
          status: 'optimal',
        }}
        acwrTrend={[
          { date: '2026-12-25', label: '25.12.', acuteLoad: 460, chronicLoad: 460, ratio: 1.0 },
          { date: '2026-12-26', label: '26.12.', acuteLoad: 520, chronicLoad: 460, ratio: 1.13 },
        ]}
      />
    );

    const acwrTab = screen.getByRole('tab', { name: 'ACWR' });
    const loadTab = screen.getByRole('tab', { name: 'Kuorma' });

    fireEvent.click(acwrTab);
    const acwrStage = container.querySelector('.hero-trend-stage');
    expect(acwrStage).toHaveClass('subpanel-slide', 'is-dir-right');
    expect(container.querySelector('.hero-acwr-zone-footer')).not.toBeInTheDocument();
    const metaRow = container.querySelector('.hero-trend-meta-row') as HTMLElement;
    expect(within(metaRow).getByText('Optimaalinen 0,8–1,3')).toBeInTheDocument();

    fireEvent.click(loadTab);
    expect(container.querySelector('.hero-trend-stage')).toHaveClass('subpanel-slide', 'is-dir-left');
  });

  it('applies directional .subpanel-slide classes in TrainingDistributionCard and TechniqueOverviewCard', () => {
    const sampleTech: Technique = {
      id: 't1',
      name: 'Jab',
      topicId: 'topic-boxing',
      proficiency: 'drilling',
      notes: '',
      createdAt: '2026-12-01T10:00:00.000Z',
    };

    const { container: distContainer } = render(
      <TrainingDistributionCard
        topicDist={[]}
        topicMetric="sessions"
        onChangeMetric={vi.fn()}
        typeBreakdown={[]}
      />
    );
    fireEvent.click(within(distContainer).getByRole('tab', { name: 'Treenityypit' }));
    expect(distContainer.querySelector('[role="tabpanel"]')).toHaveClass('subpanel-slide', 'is-dir-right');
    fireEvent.click(within(distContainer).getByRole('tab', { name: 'Aihealueet' }));
    expect(distContainer.querySelector('[role="tabpanel"]')).toHaveClass('subpanel-slide', 'is-dir-left');

    const { container: techContainer } = render(
      <TechniqueOverviewCard
        topTechniques={[]}
        allRustyTechniques={[]}
        allUnpracticedTechniques={[
          {
            technique: sampleTech,
            topic: DEFAULT_TOPICS[0],
            countInRange: 0,
            totalCount: 0,
            lastPracticedDate: null,
            daysSinceLastPracticed: null,
            isRusty: false,
            proficiencyScore: 1,
          },
        ]}
        onQuickLog={vi.fn()}
      />
    );
    fireEvent.click(within(techContainer).getByRole('tab', { name: /Kokeilematta/i }));
    expect(techContainer.querySelector('[role="tabpanel"]')).toHaveClass('subpanel-slide', 'is-dir-right');
    fireEvent.click(within(techContainer).getByRole('tab', { name: 'Eniten harjoitellut' }));
    expect(techContainer.querySelector('[role="tabpanel"]')).toHaveClass('subpanel-slide', 'is-dir-left');
  });

  it('triggers selection haptic and swaps .heatmap-day-preview-stage across day taps', () => {
    const hapticSpy = vi.spyOn(haptics, 'triggerHaptic').mockImplementation(() => {});
    const { container } = seedAndWrap(<ActivityHeatmap sessions={[]} />);

    const cells = container.querySelectorAll<HTMLButtonElement>(
      '.heatmap-grid .heatmap-cell:not(.heatmap-future)'
    );
    expect(cells.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(cells[cells.length - 1]);
    expect(hapticSpy).toHaveBeenCalledWith('selection');
    const firstStage = container.querySelector('.heatmap-day-preview-stage');
    expect(firstStage).toBeInTheDocument();

    fireEvent.click(cells[cells.length - 2]);
    const secondStage = container.querySelector('.heatmap-day-preview-stage');
    expect(secondStage).toBeInTheDocument();
    expect(secondStage).not.toBe(firstStage);
  });

  it('triggers runViewTransition from TimerMiniBar and toggles .has-live-timer-mini accurately', () => {
    vi.spyOn(TimerContext, 'useTimerSessionActive').mockReturnValue(true);
    vi.spyOn(TimerContext, 'useTimer').mockReturnValue({
      phase: 'work',
      currentRound: 1,
      rounds: 5,
      remainingSeconds: 180,
      running: true,
      isSessionInProgress: true,
      startOrPause: vi.fn(),
    } as unknown as ReturnType<typeof TimerContext.useTimer>);
    const vtSpy = vi.spyOn(motion, 'runViewTransition').mockImplementation((cb) => cb());
    const onTabChange = vi.fn();

    const { container, rerender } = seedAndWrap(
      <Layout activeTab="today" quickLogOpen={false} onTabChange={onTabChange} onOpenQuickLog={vi.fn()}>
        <div>Sisältö</div>
      </Layout>
    );

    expect(container.querySelector('.app-shell')).toHaveClass('has-live-timer-mini');
    fireEvent.click(screen.getByRole('button', { name: 'Avaa ajastinnäkymä' }));
    expect(vtSpy).toHaveBeenCalledTimes(1);
    expect(onTabChange).toHaveBeenCalledWith('timer');

    // On timer tab with no modal open, mini-bar hides and .has-live-timer-mini clears
    rerender(
      <AuthProvider>
        <TrainingProvider>
          <TimerContext.TimerProvider>
            <GymWorkoutProvider>
              <Layout activeTab="timer" quickLogOpen={false} onTabChange={onTabChange} onOpenQuickLog={vi.fn()}>
                <div>Ajastin</div>
              </Layout>
            </GymWorkoutProvider>
          </TimerContext.TimerProvider>
        </TrainingProvider>
      </AuthProvider>
    );
    expect(container.querySelector('.app-shell')).not.toHaveClass('has-live-timer-mini');

    // On timer tab WITH quickLogOpen, mini-bar mounts and .has-live-timer-mini protects exclusive timer-surface ownership
    rerender(
      <AuthProvider>
        <TrainingProvider>
          <TimerContext.TimerProvider>
            <GymWorkoutProvider>
              <Layout activeTab="timer" quickLogOpen={true} onTabChange={onTabChange} onOpenQuickLog={vi.fn()}>
                <div>Ajastin</div>
              </Layout>
            </GymWorkoutProvider>
          </TimerContext.TimerProvider>
        </TrainingProvider>
      </AuthProvider>
    );
    expect(container.querySelector('.app-shell')).toHaveClass('has-live-timer-mini');
  });
});
