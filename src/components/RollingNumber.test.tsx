import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as motion from '../utils/motion';
import { RollingNumber } from './RollingNumber';

describe('RollingNumber', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('renders plain single-text-node output when motion is skipped', () => {
    const { rerender } = render(<RollingNumber value="1,08" />);
    expect(screen.getByText('1,08')).toBeInTheDocument();

    rerender(<RollingNumber value="1,12" />);
    expect(screen.getByText('1,12')).toBeInTheDocument();
  });

  it('splits digits and animates changed digits when motion is enabled', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(false);
    const { container, rerender } = render(<RollingNumber value="1,08" />);
    expect(container.querySelector('.rolling-number')?.textContent).toBe('1,08');
    expect(container.querySelectorAll('.rolling-digit')).toHaveLength(3);
    expect(container.querySelectorAll('.rolling-char-static')).toHaveLength(1);

    rerender(<RollingNumber value="1,12" />);
    expect(container.querySelector('.rolling-number')?.textContent).toBe('1,12');
    const rollingDigits = container.querySelectorAll('.rolling-digit.is-rolling-up, .rolling-digit.is-rolling-down');
    expect(rollingDigits).toHaveLength(2);
    expect(rollingDigits[0]).toHaveAttribute('data-prev', '0');
    expect(rollingDigits[1]).toHaveAttribute('data-prev', '8');
  });

  it('handles spaced numeric strings cleanly', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(false);
    const { container } = render(<RollingNumber value="1 250" />);
    expect(container.querySelector('.rolling-number')?.textContent).toBe('1 250');
    expect(container.querySelectorAll('.rolling-digit')).toHaveLength(4);
  });

  it('aligns digits segment-by-segment across / separators without cross-rolling', () => {
    vi.spyOn(motion, 'shouldSkipMotion').mockReturnValue(false);
    const { container, rerender } = render(<RollingNumber value="9/10" />);
    expect(container.querySelector('.rolling-number')?.textContent).toBe('9/10');

    rerender(<RollingNumber value="10/10" />);
    expect(container.querySelector('.rolling-number')?.textContent).toBe('10/10');
    const rollingDigits = container.querySelectorAll(
      '.rolling-digit.is-rolling-up, .rolling-digit.is-rolling-down'
    );
    // Only the '0' in '10' (replacing '9') rolls; the denominator '10' must not roll
    expect(rollingDigits).toHaveLength(1);
    expect(rollingDigits[0].textContent).toBe('0');
    expect(rollingDigits[0]).toHaveAttribute('data-prev', '9');
  });
});
