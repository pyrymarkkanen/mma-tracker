import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AcwrCalibratedGauge } from './AcwrCalibratedGauge';

describe('AcwrCalibratedGauge', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders calibrated zone meter, optimal brackets, and needle when ratio is present', () => {
    const { container } = render(
      <AcwrCalibratedGauge
        acwr={{
          ratio: 1.08,
          acuteLoad: 1200,
          chronicWeeklyLoad: 1110,
          status: 'optimal',
        }}
      />
    );

    const meter = screen.getByRole('meter', { name: 'Kuormitustasapaino ACWR' });
    expect(meter).toHaveAttribute('aria-valuenow', '108');
    expect(meter).toHaveAttribute('aria-valuetext', '1,08 (Optimaalinen)');
    expect(screen.getByText('Optimaalinen')).toBeInTheDocument();
    expect(screen.getByText('1,08')).toBeInTheDocument();
    expect(container.querySelector('.acwr-needle-stem')).toBeInTheDocument();
    expect(container.querySelector('.acwr-needle-head')).toBeInTheDocument();
    expect(container.querySelector('.acwr-needle-glow')).not.toBeInTheDocument();
  });

  it('renders insufficient state without needle when ratio is null', () => {
    const { container } = render(
      <AcwrCalibratedGauge
        acwr={{
          ratio: null,
          acuteLoad: 300,
          chronicWeeklyLoad: 75,
          status: 'insufficient',
        }}
      />
    );

    const meter = screen.getByRole('meter', { name: 'Kuormitustasapaino ACWR' });
    expect(meter).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText('Kerää 2 vko dataa')).toBeInTheDocument();
    expect(container.querySelector('.acwr-needle-stem')).not.toBeInTheDocument();
    expect(container.querySelector('.acwr-needle-glow')).not.toBeInTheDocument();
  });
});
