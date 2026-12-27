import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UserPreferences } from '../../types/training';
import { WeekDayActivity } from '../../utils/analytics';
import { TodayHero } from './TodayHero';
import { WeekRhythmStrip } from './WeekRhythmStrip';

const BASE_PREFS: UserPreferences = {
  weeklyGoalMode: 'sessions',
  weeklyGoalSessions: 3,
  weeklyGoalMinutes: 180,
  templates: [],
  focusTechniqueIds: [],
  customTimerPresets: [],
  dismissedProficiencyNudges: {},
};

const SAMPLE_WEEK_DAYS: WeekDayActivity[] = [
  {
    date: '2026-12-14',
    shortLabel: 'Ma',
    sessionCount: 1,
    minutes: 64,
    load: 450,
    maxRpe: 7,
    isToday: false,
    isFuture: false,
  },
  {
    date: '2026-12-15',
    shortLabel: 'Ti',
    sessionCount: 1,
    minutes: 90,
    load: 782,
    maxRpe: 8,
    isToday: false,
    isFuture: false,
  },
  {
    date: '2026-12-16',
    shortLabel: 'Ke',
    sessionCount: 0,
    minutes: 0,
    load: 0,
    maxRpe: 0,
    isToday: false,
    isFuture: false,
  },
  {
    date: '2026-12-17',
    shortLabel: 'To',
    sessionCount: 0,
    minutes: 0,
    load: 0,
    maxRpe: 0,
    isToday: true,
    isFuture: false,
  },
  {
    date: '2026-12-18',
    shortLabel: 'Pe',
    sessionCount: 0,
    minutes: 0,
    load: 0,
    maxRpe: 0,
    isToday: false,
    isFuture: true,
  },
  {
    date: '2026-12-19',
    shortLabel: 'La',
    sessionCount: 0,
    minutes: 0,
    load: 0,
    maxRpe: 0,
    isToday: false,
    isFuture: true,
  },
  {
    date: '2026-12-20',
    shortLabel: 'Su',
    sessionCount: 0,
    minutes: 0,
    load: 0,
    maxRpe: 0,
    isToday: false,
    isFuture: true,
  },
];

describe('TodayHero & WeekRhythmStrip', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders honest segmented bar without ticks or duplicate session count in sessions mode', () => {
    const { container } = render(
      <TodayHero
        preferences={BASE_PREFS}
        weekProgress={{ weekStart: '2026-12-14', sessions: 2, minutes: 154, load: 1232 }}
        weekDays={SAMPLE_WEEK_DAYS}
        acwr={{
          ratio: 0.87,
          acuteLoad: 1232,
          chronicWeeklyLoad: 1416,
          status: 'optimal',
        }}
        onSavePreferences={vi.fn()}
        onNotify={vi.fn()}
      />
    );

    const segments = container.querySelectorAll('.today-goal-segment');
    expect(segments).toHaveLength(3);
    expect(container.querySelectorAll('.today-goal-segment.is-filled')).toHaveLength(2);
    expect(container.querySelectorAll('.today-goal-tick')).toHaveLength(0);

    const stats = container.querySelector('.today-goal-stats');
    expect(stats).toHaveTextContent('2 h 34 min · Kuorma 1 232');
    expect(stats?.textContent).not.toContain('treeniä');
    expect(screen.getByText('3 pv jäljellä')).toBeInTheDocument();
  });

  it('renders clean continuous bar without ticks or duplicate minutes in minutes mode', () => {
    const { container } = render(
      <TodayHero
        preferences={{ ...BASE_PREFS, weeklyGoalMode: 'minutes', weeklyGoalMinutes: 180 }}
        weekProgress={{ weekStart: '2026-12-14', sessions: 2, minutes: 154, load: 1232 }}
        weekDays={SAMPLE_WEEK_DAYS}
        acwr={{
          ratio: 0.87,
          acuteLoad: 1232,
          chronicWeeklyLoad: 1416,
          status: 'optimal',
        }}
        onSavePreferences={vi.fn()}
        onNotify={vi.fn()}
      />
    );

    expect(container.querySelectorAll('.today-goal-segment')).toHaveLength(0);
    expect(container.querySelectorAll('.today-goal-tick')).toHaveLength(0);
    expect(container.querySelector('.today-goal-scale-fill')).toBeInTheDocument();

    const stats = container.querySelector('.today-goal-stats');
    expect(stats).toHaveTextContent('2 treeniä · Kuorma 1 232');
    expect(stats?.textContent).not.toContain('2 h 34 min');
  });

  it('renders compact WeekRhythmStrip with proportional minute bars, + on today, and – on past rest day', () => {
    const onQuickLog = vi.fn();
    const { container } = render(
      <WeekRhythmStrip
        weekDays={SAMPLE_WEEK_DAYS}
        currentWeekStreak={12}
        sessionsThisWeek={2}
        onQuickLog={onQuickLog}
      />
    );

    expect(screen.getByText('12 vko')).toBeInTheDocument();
    expect(screen.queryByText(/paina päivää kirjataksesi treenin/i)).not.toBeInTheDocument();

    const fills = container.querySelectorAll('.week-rhythm-bar-fill');
    expect(fills).toHaveLength(2);
    expect(fills[0]).toHaveStyle({ height: '71%' });
    expect(fills[1]).toHaveStyle({ height: '100%' });

    const todayBtn = screen.getByRole('button', { name: /To 17\.12\./i });
    expect(todayBtn.querySelector('.week-rhythm-today-plus')).toBeInTheDocument();

    const wedBtn = screen.getByRole('button', { name: /Ke 16\.12\./i });
    expect(wedBtn).toHaveTextContent('–');

    const friBtn = screen.getByRole('button', { name: /Pe 18\.12\./i });
    expect(friBtn).toBeDisabled();
    expect(friBtn.querySelector('.week-rhythm-empty')).toBeInTheDocument();

    fireEvent.click(todayBtn);
    expect(onQuickLog).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Kirjaa treeni/i }));
    expect(onQuickLog).toHaveBeenCalledWith({ date: '2026-12-17' });
  });

  it('does not show goal reached at 299/300 min and clamps aria-valuenow when exceeding goal', () => {
    const { rerender } = render(
      <TodayHero
        preferences={{ ...BASE_PREFS, weeklyGoalMode: 'minutes', weeklyGoalMinutes: 300 }}
        weekProgress={{ weekStart: '2026-12-14', sessions: 3, minutes: 299, load: 1800 }}
        weekDays={SAMPLE_WEEK_DAYS}
        acwr={{ ratio: 1, acuteLoad: 1800, chronicWeeklyLoad: 1800, status: 'optimal' }}
        onSavePreferences={vi.fn()}
        onNotify={vi.fn()}
      />
    );

    expect(screen.queryByText(/Viikkotavoite täynnä/i)).not.toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Viikkotavoite' })).toHaveAttribute(
      'aria-valuenow',
      '99'
    );

    rerender(
      <TodayHero
        preferences={{ ...BASE_PREFS, weeklyGoalMode: 'sessions', weeklyGoalSessions: 3 }}
        weekProgress={{ weekStart: '2026-12-14', sessions: 4, minutes: 240, load: 1800 }}
        weekDays={SAMPLE_WEEK_DAYS}
        acwr={{ ratio: 1, acuteLoad: 1800, chronicWeeklyLoad: 1800, status: 'optimal' }}
        onSavePreferences={vi.fn()}
        onNotify={vi.fn()}
      />
    );
    expect(screen.getByRole('meter', { name: 'Viikkotavoite' })).toHaveAttribute(
      'aria-valuenow',
      '100'
    );
  });
});
