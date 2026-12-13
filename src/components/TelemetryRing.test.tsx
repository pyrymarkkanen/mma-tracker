import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TelemetryRing } from './TelemetryRing';

describe('TelemetryRing', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders SVG arc geometry, center content, and style modifiers', () => {
    const { container } = render(
      <TelemetryRing
        progress={0.75}
        tone="gold"
        size={144}
        strokeWidth={10}
        glow
        pulse
        className="custom-ring"
      >
        <span>75%</span>
      </TelemetryRing>
    );

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveClass(
      'telemetry-ring',
      'telemetry-tone-gold',
      'telemetry-ring-glow',
      'telemetry-ring-pulse',
      'custom-ring'
    );
    expect(root).toHaveStyle({ width: '144px', height: '144px' });
    expect(root).not.toHaveAttribute('role');

    const center = root.querySelector('.telemetry-ring-center');
    expect(center).toHaveTextContent('75%');

    const arc = root.querySelector('.telemetry-ring-arc') as SVGCircleElement;
    expect(arc).not.toHaveClass('telemetry-ring-arc-empty');
    const radius = (120 - 10) / 2;
    const circumference = 2 * Math.PI * radius;
    expect(Number(arc.getAttribute('stroke-dasharray'))).toBeCloseTo(circumference, 4);
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(circumference * 0.25, 4);
  });

  it('exposes accessible meter attributes only when ariaLabel is supplied', () => {
    render(
      <TelemetryRing
        progress={0.5}
        ariaLabel="Viikon tavoite"
        valueMin={0}
        valueMax={4}
        valueNow={2}
        valueText="2 / 4 treeniä"
      />
    );

    const meter = screen.getByRole('meter', { name: 'Viikon tavoite' });
    expect(meter).toHaveAttribute('aria-valuemin', '0');
    expect(meter).toHaveAttribute('aria-valuemax', '4');
    expect(meter).toHaveAttribute('aria-valuenow', '2');
    expect(meter).toHaveAttribute('aria-valuetext', '2 / 4 treeniä');
  });

  it('clamps progress bounds, treats non-finite values as 0, and hides zero-length arc dot', () => {
    const { container, rerender } = render(<TelemetryRing progress={-0.5} strokeWidth={8} />);
    let arc = container.querySelector('.telemetry-ring-arc') as SVGCircleElement;
    const radius = (120 - 8) / 2;
    const circumference = 2 * Math.PI * radius;

    expect(arc).toHaveClass('telemetry-ring-arc-empty');
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(circumference, 4);

    rerender(<TelemetryRing progress={Number.NaN} strokeWidth={8} />);
    arc = container.querySelector('.telemetry-ring-arc') as SVGCircleElement;
    expect(arc).toHaveClass('telemetry-ring-arc-empty');
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(circumference, 4);

    rerender(<TelemetryRing progress={1.6} strokeWidth={8} />);
    arc = container.querySelector('.telemetry-ring-arc') as SVGCircleElement;
    expect(arc).not.toHaveClass('telemetry-ring-arc-empty');
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(0, 4);
  });
});
