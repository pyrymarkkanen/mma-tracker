import { render, act, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal, releaseShellRecess, setShellRecessDragProgress } from './Modal';
import {
  closeSharedDetailTransition,
  DETAIL_MORPH_NAME,
  openSharedDetailTransition,
} from '../utils/motion';
import * as motionUtils from '../utils/motion';

describe('Phase 1 — Spatial Depth & Shared-Element Morphs', () => {
  afterEach(() => {
    cleanup();
    releaseShellRecess('test-1');
    releaseShellRecess('test-2');
    delete document.documentElement.dataset.shellRecessed;
    delete document.documentElement.dataset.shellRecessDragging;
    delete document.documentElement.dataset.vtDetail;
    document.documentElement.style.removeProperty('--shell-recess-drag');
    vi.restoreAllMocks();
  });

  it('toggles data-shell-recessed for sheet/wide modals and ignores compact dialogs', () => {
    const { rerender } = render(
      <Modal
        open
        onClose={vi.fn()}
        labelledBy="compact-title"
        cardClassName="modal-card-compact"
      >
        <h2 id="compact-title">Vahvista</h2>
      </Modal>
    );

    expect(document.documentElement.dataset.shellRecessed).toBeUndefined();

    rerender(
      <Modal
        open
        onClose={vi.fn()}
        labelledBy="sheet-title"
        cardClassName="modal-card-sheet"
      >
        <h2 id="sheet-title">Kirjaa treeni</h2>
      </Modal>
    );

    expect(document.documentElement.dataset.shellRecessed).toBe('true');

    setShellRecessDragProgress(0.42);
    expect(document.documentElement.dataset.shellRecessDragging).toBe('true');
    expect(document.documentElement.style.getPropertyValue('--shell-recess-drag')).toBe('0.4200');

    setShellRecessDragProgress(null);
    expect(document.documentElement.dataset.shellRecessDragging).toBeUndefined();

    rerender(
      <Modal
        open={false}
        onClose={vi.fn()}
        labelledBy="sheet-title"
        cardClassName="modal-card-sheet"
      >
        <h2 id="sheet-title">Kirjaa treeni</h2>
      </Modal>
    );

    expect(document.documentElement.dataset.shellRecessed).toBeUndefined();
  });

  it('falls back cleanly in open/close shared detail transitions when View Transitions are unavailable', () => {
    const sourceEl = document.createElement('button');
    document.body.appendChild(sourceEl);

    const openSpy = vi.fn();
    const closeSpy = vi.fn();

    openSharedDetailTransition('exercise:bench', sourceEl, openSpy);
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(sourceEl.style.viewTransitionName).toBe('');
    expect(document.documentElement.dataset.vtDetail).toBeUndefined();

    const usedVt = closeSharedDetailTransition('exercise:bench', closeSpy);
    expect(usedVt).toBe(false);
    expect(closeSpy).toHaveBeenCalledTimes(1);

    sourceEl.remove();
  });

  it('tags source element without duplicating viewTransitionName when startViewTransition is available', async () => {
    vi.spyOn(motionUtils, 'shouldSkipMotion').mockReturnValue(false);

    const originalUserAgent = navigator.userAgent;
    Object.defineProperty(window.navigator, 'userAgent', {
      value: 'Mozilla/5.0 Chrome/126.0',
      configurable: true,
    });

    const sourceEl = document.createElement('button');
    sourceEl.getBoundingClientRect = () => ({
      width: 240,
      height: 52,
      top: 120,
      bottom: 172,
      left: 16,
      right: 256,
      x: 16,
      y: 120,
      toJSON: () => ({}),
    });
    document.body.appendChild(sourceEl);

    let resolveFinished!: () => void;
    const mockStartViewTransition = vi.fn((cb: () => void) => {
      // During open callback, sourceEl initially carries DETAIL_MORPH_NAME, then clears before flushSync
      cb();
      return {
        finished: new Promise<void>((resolve) => {
          resolveFinished = resolve;
        }),
      };
    });

    Object.defineProperty(document, 'startViewTransition', {
      value: mockStartViewTransition,
      configurable: true,
      writable: true,
    });

    try {
      const opened: string[] = [];
      openSharedDetailTransition('exercise:squat', sourceEl, () => {
        opened.push(sourceEl.style.viewTransitionName);
      });

      expect(mockStartViewTransition).toHaveBeenCalledTimes(1);
      // Cleared before openUpdate mounts modal so there is never a duplicate name
      expect(opened).toEqual(['']);
      expect(document.documentElement.dataset.vtDetail).toBe('open');

      await act(async () => {
        resolveFinished();
        await Promise.resolve();
      });

      expect(document.documentElement.dataset.vtDetail).toBeUndefined();

      let nameAfterCloseUpdate = '';
      const usedVt = closeSharedDetailTransition('exercise:squat', () => {
        nameAfterCloseUpdate = sourceEl.style.viewTransitionName;
      });
      expect(usedVt).toBe(true);
      expect(nameAfterCloseUpdate).toBe('');
      expect(sourceEl.style.viewTransitionName).toBe(DETAIL_MORPH_NAME);
      expect(document.documentElement.dataset.vtDetail).toBe('close');

      await act(async () => {
        resolveFinished();
        await Promise.resolve();
      });

      expect(sourceEl.style.viewTransitionName).toBe('');
      expect(document.documentElement.dataset.vtDetail).toBeUndefined();
    } finally {
      Object.defineProperty(window.navigator, 'userAgent', {
        value: originalUserAgent,
        configurable: true,
      });
      delete (document as unknown as Record<string, unknown>).startViewTransition;
      sourceEl.remove();
    }
  });
});
