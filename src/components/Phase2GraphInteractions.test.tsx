import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SvgAreaChart, SvgBarChart } from './charts/SvgCharts';
import { HeroTrendCard } from './dashboard/HeroTrendCard';
import type { AcwrResult, AcwrTrendPoint, WeeklyTrendPoint } from '../utils/analytics';
import type { TrainingSession } from '../types/training';

function dispatchPointer(
  el: Element,
  type: 'pointerenter' | 'pointerdown' | 'pointermove' | 'pointerup',
  opts: {
    clientX: number;
    clientY?: number;
    pointerType?: string;
    pointerId?: number;
    shiftKey?: boolean;
    buttons?: number;
  }
) {
  const ev = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: opts.clientX,
    clientY: opts.clientY ?? 80,
    shiftKey: opts.shiftKey ?? false,
    buttons: opts.buttons ?? 0,
  });
  Object.defineProperty(ev, 'pointerType', { value: opts.pointerType ?? 'mouse' });
  Object.defineProperty(ev, 'pointerId', { value: opts.pointerId ?? 1 });
  el.dispatchEvent(ev);
}

function mockSvgRect(svg: SVGSVGElement, width = 520, height = 220) {
  svg.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  });
}

describe('Phase 2 — Liquid Graphs, Range Compare & Bar Drill-Down', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('rerenders SvgAreaChart and SvgBarChart cleanly across length changes (14 -> 28 -> 60 and 8 -> 13)', () => {
    const makeArea = (len: number) =>
      Array.from({ length: len }, (_, i) => ({ label: `P${i + 1}`, value: 80 + i * 2 }));

    const { container, rerender } = render(
      <SvgAreaChart
        data={makeArea(14)}
        height={200}
        getLabel={(d) => d.label}
        getValue={(d) => d.value}
      />
    );
    expect(container.querySelector('svg')).toBeTruthy();

    rerender(
      <SvgAreaChart
        data={makeArea(28)}
        height={200}
        getLabel={(d) => d.label}
        getValue={(d) => d.value}
      />
    );
    rerender(
      <SvgAreaChart
        data={makeArea(60)}
        height={200}
        getLabel={(d) => d.label}
        getValue={(d) => d.value}
      />
    );
    expect(container.querySelector('path')).toBeTruthy();

    const makeBars = (len: number) =>
      Array.from({ length: len }, (_, i) => ({ label: `W${i + 1}`, value: 100 + i * 25 }));
    const barRender = render(
      <SvgBarChart
        data={makeBars(8)}
        height={200}
        getLabel={(d) => d.label}
        getValue={(d) => d.value}
      />
    );
    barRender.rerender(
      <SvgBarChart
        data={makeBars(13)}
        height={200}
        getLabel={(d) => d.label}
        getValue={(d) => d.value}
      />
    );
    expect(barRender.container.querySelectorAll('.svg-chart-bar-slot').length).toBe(13);
  });

  it('shows two-point range compare tooltip on Shift+Drag and clears on click', () => {
    const points = [
      { label: '1.12.', value: 100 },
      { label: '8.12.', value: 105 },
      { label: '15.12.', value: 110 },
      { label: '22.12.', value: 120 },
    ];

    const { container } = render(
      <SvgAreaChart
        data={points}
        height={200}
        getLabel={(d) => d.label}
        getValue={(d) => d.value}
        enableRangeCompare
        renderRangeTooltip={(start, end) => (
          <div data-testid="range-tip">
            {start.label} → {end.label} (+{end.value - start.value} kg)
          </div>
        )}
      />
    );

    const svg = container.querySelector('svg') as SVGSVGElement;
    mockSvgRect(svg, 520, 200);

    act(() => {
      dispatchPointer(svg, 'pointerdown', { clientX: 60, buttons: 1 });
      dispatchPointer(svg, 'pointermove', { clientX: 460, shiftKey: true, buttons: 1 });
      dispatchPointer(svg, 'pointerup', { clientX: 460 });
    });

    expect(screen.getByTestId('range-tip').textContent).toContain('+20 kg');

    act(() => {
      dispatchPointer(svg, 'pointerdown', { clientX: 200, buttons: 1 });
      dispatchPointer(svg, 'pointerup', { clientX: 200 });
    });

    expect(screen.queryByTestId('range-tip')).toBeNull();
  });

  it('opens inline week drill-down drawer when clicking a weekly bar in HeroTrendCard', () => {
    const weeklyTrend: WeeklyTrendPoint[] = [
      {
        weekStart: '2026-12-14',
        weekLabel: '14.12.',
        sessions: 1,
        minutes: 60,
        load: 480,
        avgRpe: 8,
        technique: 0,
        drill: 0,
        sparring: 60,
        conditioning: 0,
        gym: 0,
        other: 0,
      },
      {
        weekStart: '2026-12-21',
        weekLabel: '21.12.',
        sessions: 1,
        minutes: 75,
        load: 525,
        avgRpe: 7,
        technique: 75,
        drill: 0,
        sparring: 0,
        conditioning: 0,
        gym: 0,
        other: 0,
      },
    ];
    const acwr: AcwrResult = {
      ratio: 1.05,
      acuteLoad: 525,
      chronicWeeklyLoad: 500,
      status: 'optimal',
    };
    const acwrTrend: AcwrTrendPoint[] = [
      { date: '2026-12-20', label: '20.12.', acuteLoad: 480, chronicLoad: 490, ratio: 0.98 },
      { date: '2026-12-27', label: '27.12.', acuteLoad: 525, chronicLoad: 500, ratio: 1.05 },
    ];
    const sessions: TrainingSession[] = [
      {
        id: 's1',
        date: '2026-12-15',
        durationMinutes: 60,
        rpe: 8,
        sessionTypes: ['sparring'],
        topicIds: [],
        techniqueIds: [],
        notes: 'Kova sparri',
        createdAt: '2026-12-15T18:00:00Z',
      },
    ];

    const onEditSession = vi.fn();
    const { container } = render(
      <HeroTrendCard
        weeklyTrend={weeklyTrend}
        trendWeeks={2}
        acwr={acwr}
        acwrTrend={acwrTrend}
        acwrDays={14}
        sessions={sessions}
        onEditSession={onEditSession}
      />
    );

    const svg = container.querySelector('svg') as SVGSVGElement;
    mockSvgRect(svg, 520, 250);

    // Click first bar slot (padLeft=48, plotW=462 -> slot 0 center around 160)
    act(() => {
      dispatchPointer(svg, 'pointerdown', { clientX: 140, buttons: 1 });
      dispatchPointer(svg, 'pointerup', { clientX: 140 });
    });

    expect(screen.getByLabelText('Viikkoerittely vko 14.12.')).toBeTruthy();
    expect(screen.getByText('Sparri')).toBeTruthy();

    act(() => {
      screen.getByText('Sparri').click();
    });
    expect(onEditSession).toHaveBeenCalledWith(sessions[0]);
  });
});
