import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as motion from '../../utils/motion';
import { AcwrCalibratedGauge } from './AcwrCalibratedGauge';

describe('AcwrCalibratedGauge', () => {
  afterEach(() => {
    vi.restoreAllMocks();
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

  it('calibrates needle from 0,0 to target position under React StrictMode', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(false);
    const rafQueue: FrameRequestCallback[] = [];
    let nextId = 1;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextId++;
      rafQueue.push(cb);
      return id;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const { container } = render(
      <React.StrictMode>
        <AcwrCalibratedGauge
          acwr={{
            ratio: 0.77,
            acuteLoad: 1757,
            chronicWeeklyLoad: 2286,
            status: 'low',
          }}
        />
      </React.StrictMode>
    );

    const needle = container.querySelector('.acwr-needle-group');
    expect(needle).toBeInTheDocument();
    expect(needle).toHaveStyle({ transform: 'translateX(12px)' });

    act(() => {
      const batch1 = rafQueue.splice(0, rafQueue.length);
      batch1.forEach((cb) => cb(16));
    });
    act(() => {
      const batch2 = rafQueue.splice(0, rafQueue.length);
      batch2.forEach((cb) => cb(32));
    });

    const expectedX = 12 + (0.77 / 2) * (360 - 24);
    expect(needle).toHaveStyle({ transform: `translateX(${expectedX}px)` });
  });
});
