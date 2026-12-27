import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChronographRing } from './ChronographRing';
import { TodayHero } from './dashboard/TodayHero';
import { WeekRhythmStrip } from './dashboard/WeekRhythmStrip';
import { SessionCard } from './SessionCard';
import * as motionUtils from '../utils/motion';
import { triggerHaptic } from '../utils/haptics';
import type { TrainingSession, UserPreferences } from '../types/training';
import type { AcwrResult, WeekDayActivity, WeekProgress } from '../utils/analytics';

function dispatchPointer(
  el: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  opts: { clientX: number; clientY?: number; pointerType?: string; pointerId?: number }
) {
  const ev = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: opts.clientX,
    clientY: opts.clientY ?? 20,
    button: 0,
  });
  Object.defineProperty(ev, 'pointerType', { value: opts.pointerType ?? 'touch' });
  Object.defineProperty(ev, 'pointerId', { value: opts.pointerId ?? 1 });
  el.dispatchEvent(ev);
}

const DEFAULT_PREFS: UserPreferences = {
  weeklyGoalMode: 'sessions',
  weeklyGoalSessions: 4,
  weeklyGoalMinutes: 240,
  focusTechniqueIds: [],
  dismissedProficiencyNudges: {},
  templates: [],
  customTimerPresets: [],
};

describe('Phase 3 — Timer Aura, PR Haptic, Delayed Release, SessionCard Swipe & WeekRhythmStrip', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders ChronographRing shockwave on active sweepKey change and cardinal clapper ticks during 3-2-1', () => {
    vi.spyOn(motionUtils, 'shouldSkipMotion').mockReturnValue(false);
    const { container, rerender } = render(
      <ChronographRing progress={0.5} tone="idle" sweepKey="idle-1" />
    );
    expect(container.querySelector('.chronograph-shockwave')).toBeNull();
    expect(container.querySelectorAll('.is-clapper-cardinal').length).toBe(0);

    rerender(
      <ChronographRing
        progress={1}
        tone="work"
        sweepKey="work-1"
        finalCountdownSecond={3}
      />
    );
    expect(container.querySelector('.chronograph-shockwave')).toBeTruthy();
    expect(container.querySelectorAll('.is-clapper-cardinal').length).toBe(4);
  });

  it('fires pr haptic triple-pulse pattern via navigator.vibrate', () => {
    const vibrateSpy = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', {
      value: vibrateSpy,
      configurable: true,
      writable: true,
    });

    triggerHaptic('pr');
    expect(vibrateSpy).toHaveBeenCalledWith([15, 40, 25]);
  });

  it('defers TodayHero goal/ACWR update while overlay covers screen and releases 180ms after closing', () => {
    vi.useFakeTimers();
    vi.spyOn(motionUtils, 'shouldSkipMotion').mockReturnValue(false);

    const initialProgress: WeekProgress = {
      weekStart: '2026-12-21',
      sessions: 2,
      minutes: 120,
      load: 900,
    };
    const updatedProgress: WeekProgress = {
      weekStart: '2026-12-21',
      sessions: 3,
      minutes: 180,
      load: 1400,
    };
    const acwr: AcwrResult = {
      ratio: 1.0,
      acuteLoad: 900,
      chronicWeeklyLoad: 900,
      status: 'optimal',
    };
    const weekDays: WeekDayActivity[] = [
      {
        date: '2026-12-21',
        shortLabel: 'Ma',
        sessionCount: 1,
        minutes: 60,
        load: 450,
        maxRpe: 7,
        isToday: false,
        isFuture: false,
      },
    ];

    const { rerender } = render(
      <TodayHero
        preferences={DEFAULT_PREFS}
        weekProgress={initialProgress}
        weekDays={weekDays}
        acwr={acwr}
        isOverlayCovering={true}
        onSavePreferences={vi.fn()}
        onNotify={vi.fn()}
      />
    );

    rerender(
      <TodayHero
        preferences={DEFAULT_PREFS}
        weekProgress={updatedProgress}
        weekDays={weekDays}
        acwr={acwr}
        isOverlayCovering={true}
        onSavePreferences={vi.fn()}
        onNotify={vi.fn()}
      />
    );

    const goalMeter = screen.getByRole('meter', { name: 'Viikkotavoite' });
    expect(goalMeter.getAttribute('aria-valuenow')).toBe('50');

    rerender(
      <TodayHero
        preferences={DEFAULT_PREFS}
        weekProgress={updatedProgress}
        weekDays={weekDays}
        acwr={acwr}
        isOverlayCovering={false}
        onSavePreferences={vi.fn()}
        onNotify={vi.fn()}
      />
    );
    expect(goalMeter.getAttribute('aria-valuenow')).toBe('50');

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole('meter', { name: 'Viikkotavoite' }).getAttribute('aria-valuenow')).toBe(
      '75'
    );
  });

  it('handles SessionCard horizontal swipe right (repeat) and left (edit) without expanding', () => {
    const session: TrainingSession = {
      id: 'sess-1',
      date: '2026-12-26',
      durationMinutes: 60,
      rpe: 8,
      sessionTypes: ['sparring'],
      topicIds: [],
      techniqueIds: [],
      notes: 'Sparritreeni',
      createdAt: '2026-12-26T18:00:00Z',
    };
    const onToggleExpand = vi.fn();
    const onRepeat = vi.fn();
    const onEdit = vi.fn();

    const { container } = render(
      <SessionCard
        session={session}
        topicMap={new Map()}
        techMap={new Map()}
        isExpanded={false}
        todayStr="2026-12-27"
        yesterdayStr="2026-12-26"
        currentYear={2026}
        onToggleExpand={onToggleExpand}
        onRepeat={onRepeat}
        onEdit={onEdit}
        onDelete={vi.fn()}
      />
    );

    const card = container.querySelector('.session-card-mono') as HTMLElement;

    // Swipe right -> Kopioi (onRepeat)
    act(() => {
      dispatchPointer(card, 'pointerdown', { clientX: 100 });
      dispatchPointer(card, 'pointermove', { clientX: 185 });
      dispatchPointer(card, 'pointerup', { clientX: 185 });
    });
    expect(onRepeat).toHaveBeenCalledWith(session);
    expect(onToggleExpand).not.toHaveBeenCalled();

    // Swipe left -> Muokkaa (onEdit)
    act(() => {
      dispatchPointer(card, 'pointerdown', { clientX: 200 });
      dispatchPointer(card, 'pointermove', { clientX: 115 });
      dispatchPointer(card, 'pointerup', { clientX: 115 });
    });
    expect(onEdit).toHaveBeenCalledWith(session);
  });

  it('toggles WeekRhythmStrip inline day drawer on tap and launches onQuickLog from its CTA', () => {
    const weekDays: WeekDayActivity[] = [
      {
        date: '2026-12-21',
        shortLabel: 'Ma',
        sessionCount: 1,
        minutes: 60,
        load: 480,
        maxRpe: 8,
        isToday: false,
        isFuture: false,
      },
      {
        date: '2026-12-22',
        shortLabel: 'Ti',
        sessionCount: 0,
        minutes: 0,
        load: 0,
        maxRpe: 0,
        isToday: true,
        isFuture: false,
      },
    ];
    const weekSessions: TrainingSession[] = [
      {
        id: 'ws1',
        date: '2026-12-21',
        durationMinutes: 60,
        rpe: 8,
        sessionTypes: ['technique'],
        topicIds: [],
        techniqueIds: [],
        notes: '',
        createdAt: '2026-12-21T18:00:00Z',
      },
    ];
    const onQuickLog = vi.fn();
    const onEditSession = vi.fn();

    render(
      <WeekRhythmStrip
        weekDays={weekDays}
        weekSessions={weekSessions}
        currentWeekStreak={3}
        sessionsThisWeek={1}
        onQuickLog={onQuickLog}
        onEditSession={onEditSession}
      />
    );

    const mondayBtn = screen.getByRole('button', { name: /Ma 21\.12\./i });
    fireEvent.click(mondayBtn);
    expect(onQuickLog).not.toHaveBeenCalled();
    expect(screen.getByText('Tekniikka')).toBeTruthy();

    fireEvent.click(screen.getByText('Tekniikka'));
    expect(onEditSession).toHaveBeenCalledWith(weekSessions[0]);

    fireEvent.click(screen.getByRole('button', { name: /Kirjaa treeni/i }));
    expect(onQuickLog).toHaveBeenCalledWith({ date: '2026-12-21' });
  });
});
