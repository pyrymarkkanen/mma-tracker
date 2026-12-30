import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as motion from '../../utils/motion';
import {
  SvgAreaChart,
  SvgBarChart,
  SvgComposedBarLineChart,
  SvgRadarChart,
  SvgStackedBarChart,
} from './SvgCharts';

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function mockSvgRect(svg: SVGSVGElement, width = 520, height = 240) {
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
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

function dispatchPointer(
  target: Element,
  type: string,
  init: { pointerType?: string; clientX?: number; clientY?: number }
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  });
  Object.defineProperty(event, 'pointerType', {
    value: init.pointerType ?? 'mouse',
    configurable: true,
  });
  act(() => {
    target.dispatchEvent(event);
  });
}

describe('SvgCharts', () => {
  beforeEach(() => {
    (globalThis as unknown as { ResizeObserver: typeof MockResizeObserver }).ResizeObserver =
      MockResizeObserver;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('scrubs SvgBarChart via SVG pointer events with focus-dimming and peak marker', () => {
    const data = [
      { label: 'Vko 1', value: 100 },
      { label: 'Vko 2', value: 250 },
      { label: 'Vko 3', value: 150 },
    ];

    const { container } = render(
      <SvgBarChart
        data={data}
        height={240}
        getLabel={(d) => d.label}
        getValue={(d) => d.value}
        highlightPeak
        renderTooltip={(item) => <div>{`Tip: ${item.label} = ${item.value}`}</div>}
      />
    );

    const svg = container.querySelector('svg.svg-chart-canvas') as SVGSVGElement;
    mockSvgRect(svg);

    expect(svg.querySelectorAll('.svg-chart-peak-ring')).toHaveLength(1);
    expect(svg).not.toHaveClass('has-hover');

    // Move mouse over middle slot (padLeft=48, plotW=462, slotW=154 -> center ~ 279)
    dispatchPointer(svg, 'pointerover', { pointerType: 'mouse', clientX: 279, clientY: 120 });
    dispatchPointer(svg, 'pointermove', { pointerType: 'mouse', clientX: 279, clientY: 120 });
    expect(svg).toHaveClass('has-hover');
    expect(screen.getByText('Tip: Vko 2 = 250')).toBeInTheDocument();

    const slots = svg.querySelectorAll('.svg-chart-bar-slot');
    expect(slots).toHaveLength(3);
    expect(slots[0]).not.toHaveClass('is-hovered');
    expect(slots[1]).toHaveClass('is-hovered');
    expect(slots[2]).not.toHaveClass('is-hovered');

    // Move to last slot
    dispatchPointer(svg, 'pointermove', { pointerType: 'mouse', clientX: 460, clientY: 120 });
    expect(screen.getByText('Tip: Vko 3 = 150')).toBeInTheDocument();
    expect(slots[2]).toHaveClass('is-hovered');

    // Leave dismisses mouse hover
    dispatchPointer(container.querySelector('.svg-chart-root') as HTMLDivElement, 'pointerout', {
      pointerType: 'mouse',
    });
    expect(svg).not.toHaveClass('has-hover');
    expect(screen.queryByText(/Tip:/)).not.toBeInTheDocument();
  });

  it('supports touch scrubbing, selection haptic tick, pin-on-release, and outside-tap dismissal', () => {
    const vibrateMock = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrateMock, configurable: true });
    vi.spyOn(motion, 'prefersReducedMotion').mockReturnValue(false);

    let nowMs = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const data = [
      { label: 'W1', value: 10 },
      { label: 'W2', value: 20 },
      { label: 'W3', value: 30 },
    ];

    const { container } = render(
      <div>
        <button type="button">Outside</button>
        <SvgBarChart
          data={data}
          height={240}
          getLabel={(d) => d.label}
          getValue={(d) => d.value}
          renderTooltip={(item) => <div>{`Bar: ${item.label}`}</div>}
        />
      </div>
    );

    const svg = container.querySelector('svg.svg-chart-canvas') as SVGSVGElement;
    mockSvgRect(svg);

    dispatchPointer(svg, 'pointerdown', { pointerType: 'touch', clientX: 120, clientY: 120 });
    expect(screen.getByText('Bar: W1')).toBeInTheDocument();

    nowMs = 1100;
    dispatchPointer(svg, 'pointermove', { pointerType: 'touch', clientX: 280, clientY: 122 });
    expect(screen.getByText('Bar: W2')).toBeInTheDocument();
    expect(vibrateMock).toHaveBeenCalledWith(5);

    // Finger release keeps tooltip pinned
    dispatchPointer(svg, 'pointerup', { pointerType: 'touch', clientX: 280, clientY: 122 });
    expect(screen.getByText('Bar: W2')).toBeInTheDocument();

    // Tapping outside dismisses pinned tooltip
    dispatchPointer(screen.getByRole('button', { name: 'Outside' }), 'pointerdown', {
      pointerType: 'touch',
    });
    expect(screen.queryByText(/Bar:/)).not.toBeInTheDocument();
  });

  it('renders zone-aware active marker color and persistent peak reticle on SvgAreaChart', () => {
    const data = [
      { label: 'P1', ratio: 0.9 },
      { label: 'P2', ratio: 1.7 },
      { label: 'P3', ratio: 1.1 },
    ];

    const { container } = render(
      <SvgAreaChart
        data={data}
        height={240}
        getLabel={(d) => d.label}
        getValue={(d) => d.ratio}
        getPointTone={(d) => (d.ratio > 1.5 ? '#F43F5E' : '#34D399')}
        highlightPeak
        renderTooltip={(item) => <div>{`ACWR: ${item.ratio}`}</div>}
      />
    );

    const svg = container.querySelector('svg.svg-chart-canvas') as SVGSVGElement;
    mockSvgRect(svg);

    expect(svg.querySelectorAll('.svg-chart-peak-ring')).toHaveLength(1);

    // Hover middle peak (high zone -> #F43F5E)
    dispatchPointer(svg, 'pointermove', { pointerType: 'mouse', clientX: 275, clientY: 100 });
    expect(screen.getByText('ACWR: 1.7')).toBeInTheDocument();
    const activeCircles = svg.querySelectorAll('.svg-chart-active-marker circle');
    expect(activeCircles).toHaveLength(2);
    expect(activeCircles[0]).toHaveAttribute('fill', '#F43F5E');
    expect(activeCircles[1]).toHaveAttribute('stroke', '#F43F5E');
  });

  it('scrubs SvgComposedBarLineChart and SvgStackedBarChart smoothly across slots', () => {
    const composedData = [
      { label: 'V1', minutes: 120, rpe: 6 },
      { label: 'V2', minutes: 180, rpe: 8 },
    ];

    const { container, unmount } = render(
      <SvgComposedBarLineChart
        data={composedData}
        height={240}
        getLabel={(d) => d.label}
        getBarValue={(d) => d.minutes}
        getLineValue={(d) => d.rpe}
        renderTooltip={(item) => <div>{`Comp: ${item.label}`}</div>}
      />
    );

    const compSvg = container.querySelector('svg.svg-chart-canvas') as SVGSVGElement;
    mockSvgRect(compSvg);
    dispatchPointer(compSvg, 'pointermove', { pointerType: 'mouse', clientX: 400, clientY: 100 });
    expect(screen.getByText('Comp: V2')).toBeInTheDocument();
    expect(compSvg.querySelector('.svg-chart-active-marker')).toBeInTheDocument();
    unmount();

    const stackedData = [
      { label: 'V1', push: 4, pull: 4 },
      { label: 'V2', push: 6, pull: 5 },
    ];
    const stackedRender = render(
      <SvgStackedBarChart
        data={stackedData}
        series={[
          { key: 'push', color: '#E6392E', getValue: (d) => d.push },
          { key: 'pull', color: '#34D399', getValue: (d) => d.pull },
        ]}
        height={216}
        getLabel={(d) => d.label}
        referenceLineY={9}
        referenceLineLabel="ka. 9"
        renderTooltip={(item) => <div>{`Stack: ${item.label}`}</div>}
      />
    );
    const stackSvg = stackedRender.container.querySelector('svg.svg-chart-canvas') as SVGSVGElement;
    mockSvgRect(stackSvg);
    dispatchPointer(stackSvg, 'pointermove', { pointerType: 'mouse', clientX: 120, clientY: 100 });
    expect(screen.getByText('Stack: V1')).toBeInTheDocument();
    expect(stackSvg.querySelector('.svg-chart-ref-group')).toBeInTheDocument();
  });

  it('morphs SvgRadarChart vertices via requestAnimationFrame on same-length metric updates', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(false);

    let nowMs = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const dataA = [
      { label: 'A', v: 10 },
      { label: 'B', v: 2 },
      { label: 'C', v: 5 },
    ];
    const dataB = [
      { label: 'A', v: 2 },
      { label: 'B', v: 10 },
      { label: 'C', v: 5 },
    ];

    const { container, rerender } = render(
      <SvgRadarChart
        data={dataA}
        height={260}
        getLabel={(d) => d.label}
        getValue={(d) => d.v}
      />
    );

    const getPoints = () =>
      container.querySelector('g.svg-chart-radar-enter polygon')?.getAttribute('points') ?? '';
    const pointsBefore = getPoints();

    rerender(
      <SvgRadarChart
        data={dataB}
        height={260}
        getLabel={(d) => d.label}
        getValue={(d) => d.v}
      />
    );

    expect(rafQueue.length).toBeGreaterThan(0);

    // Mid-transition frame (120ms / 240ms)
    act(() => {
      nowMs = 120;
      const cb = rafQueue.shift();
      cb?.(nowMs);
    });
    const pointsMid = getPoints();
    expect(pointsMid).not.toBe(pointsBefore);

    // Final frame (300ms >= 240ms)
    act(() => {
      nowMs = 300;
      const cb = rafQueue.shift();
      cb?.(nowMs);
    });
    const pointsAfter = getPoints();
    expect(pointsAfter).not.toBe(pointsMid);
    expect(pointsAfter).not.toBe(pointsBefore);
  });

  it('dismisses touch-pinned tooltip on pointercancel and renders single-point dot in SvgAreaChart', () => {
    const data = [
      { label: 'W1', value: 10 },
      { label: 'W2', value: 20 },
    ];
    const { container, unmount } = render(
      <SvgBarChart
        data={data}
        height={240}
        getLabel={(d) => d.label}
        getValue={(d) => d.value}
        renderTooltip={(item) => <div>{`CancelTip: ${item.label}`}</div>}
      />
    );
    const svg = container.querySelector('svg.svg-chart-canvas') as SVGSVGElement;
    mockSvgRect(svg);

    dispatchPointer(svg, 'pointerdown', { pointerType: 'touch', clientX: 150, clientY: 120 });
    expect(screen.getByText('CancelTip: W1')).toBeInTheDocument();

    dispatchPointer(svg, 'pointercancel', { pointerType: 'touch', clientX: 150, clientY: 160 });
    expect(screen.queryByText(/CancelTip:/)).not.toBeInTheDocument();
    expect(svg).not.toHaveClass('has-hover');
    unmount();

    const singlePoint = render(
      <SvgAreaChart
        data={[{ label: 'Only', value: 42 }]}
        height={200}
        showDots={false}
        getLabel={(d) => d.label}
        getValue={(d) => d.value}
      />
    );
    expect(singlePoint.container.querySelectorAll('.svg-chart-dot-pop')).toHaveLength(1);
  });
});
