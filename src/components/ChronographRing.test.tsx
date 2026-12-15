import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChronographRing } from './ChronographRing';

describe('ChronographRing', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders 60 radial bezel ticks with countdown depletion', () => {
    const { container, rerender } = render(
      <ChronographRing
        progress={1}
        tone="idle"
        ariaLabel="Eräajastimen edistyminen"
        valueNow={100}
        valueText="Valmis, 05:00"
      >
        <span>05:00</span>
      </ChronographRing>
    );

    const meter = screen.getByRole('meter', { name: 'Eräajastimen edistyminen' });
    expect(meter).toHaveAttribute('aria-valuenow', '100');
    expect(meter).toHaveAttribute('aria-valuetext', 'Valmis, 05:00');
    expect(container.querySelectorAll('.chronograph-tick')).toHaveLength(60);
    expect(container.querySelectorAll('.chronograph-tick.is-lit')).toHaveLength(60);
    expect(container.querySelectorAll('.chronograph-tick.is-cardinal')).toHaveLength(4);

    rerender(<ChronographRing progress={0.5} tone="work" />);
    expect(container.querySelectorAll('.chronograph-tick.is-lit')).toHaveLength(30);
    expect(container.querySelectorAll('.chronograph-tick.is-dim')).toHaveLength(30);

    rerender(<ChronographRing progress={Number.NaN} tone="warning" pulse />);
    expect(container.querySelectorAll('.chronograph-tick.is-lit')).toHaveLength(0);
    expect(container.firstElementChild).toHaveClass('chronograph-tone-warning', 'chronograph-pulse');
  });
});
