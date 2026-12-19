import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SmoothCollapse } from './SmoothCollapse';

describe('SmoothCollapse', () => {
  afterEach(() => {
    cleanup();
  });

  it('mounts children when open and unmounts immediately when closed in test/reduced-motion mode', () => {
    const { rerender } = render(
      <SmoothCollapse open={false}>
        <button type="button">Sisältö</button>
      </SmoothCollapse>
    );

    expect(screen.queryByRole('button', { name: 'Sisältö' })).not.toBeInTheDocument();

    rerender(
      <SmoothCollapse open={true}>
        <button type="button">Sisältö</button>
      </SmoothCollapse>
    );
    expect(screen.getByRole('button', { name: 'Sisältö' })).toBeInTheDocument();

    rerender(
      <SmoothCollapse open={false}>
        <button type="button">Sisältö</button>
      </SmoothCollapse>
    );
    expect(screen.queryByRole('button', { name: 'Sisältö' })).not.toBeInTheDocument();
  });
});
