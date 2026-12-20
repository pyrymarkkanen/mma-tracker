import '@testing-library/jest-dom/vitest';
import React, { useRef } from 'react';
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  inverseRubberBandDistance,
  rubberBandDistance,
  useElasticOverscroll,
} from './useElasticOverscroll';

interface WindowHarnessProps {
  disabled?: boolean;
  resetKey?: string;
}

const WindowHarness: React.FC<WindowHarnessProps> = ({ disabled = false, resetKey = 'today' }) => {
  const contentRef = useRef<HTMLDivElement>(null);
  useElasticOverscroll({
    scrollContainer: 'window',
    contentRef,
    disabled,
    resetKey,
  });

  return (
    <div>
      <div ref={contentRef} data-testid="content">
        <div className="recharts-wrapper" data-testid="chart">
          Chart
        </div>
        <div className="plain-child" data-testid="plain">
          Content
        </div>
      </div>
      <div role="dialog" data-testid="dialog">
        Dialog
      </div>
      <nav className="bottom-nav" data-testid="bottom-nav">
        Nav
      </nav>
    </div>
  );
};

const ElementHarness: React.FC = () => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  useElasticOverscroll({
    scrollContainer: scrollRef,
    contentRef,
  });

  return (
    <div ref={scrollRef} data-testid="scroll-container">
      <div ref={contentRef} data-testid="scroll-content">
        Inner Content
      </div>
    </div>
  );
};

function setViewportWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  });
}

function setDocumentScroll(
  scrollY: number,
  scrollHeight: number,
  clientHeight: number,
  innerHeight = clientHeight
): void {
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    writable: true,
    value: scrollY,
  });
  Object.defineProperty(window, 'pageYOffset', {
    configurable: true,
    writable: true,
    value: scrollY,
  });
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    writable: true,
    value: innerHeight,
  });
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: scrollHeight,
  });
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    value: clientHeight,
  });
}

function setElementScroll(
  el: HTMLElement,
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number
): void {
  Object.defineProperty(el, 'scrollTop', {
    configurable: true,
    writable: true,
    value: scrollTop,
  });
  Object.defineProperty(el, 'scrollHeight', {
    configurable: true,
    value: scrollHeight,
  });
  Object.defineProperty(el, 'clientHeight', {
    configurable: true,
    value: clientHeight,
  });
}

function mockReducedMotion(matches: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function parseTranslateY(el: HTMLElement): number {
  const match = el.style.transform.match(/translate3d\(0(?:px)?,\s*([-\d.]+)px,\s*0(?:px)?\)/);
  return match ? Number(match[1]) : 0;
}

describe('rubberBandDistance & inverseRubberBandDistance', () => {
  it('returns 0 at 0 and preserves odd symmetry', () => {
    expect(rubberBandDistance(0)).toBe(0);
    expect(rubberBandDistance(60)).toBeCloseTo(-rubberBandDistance(-60), 6);
  });

  it('increases monotonically and stays strictly below maxPull', () => {
    const a = rubberBandDistance(20, 92, 0.48);
    const b = rubberBandDistance(80, 92, 0.48);
    const c = rubberBandDistance(10000, 92, 0.48);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(c).toBeLessThan(92);
  });

  it('inverts rubberBandDistance accurately', () => {
    for (const delta of [-180, -45, -10, 10, 45, 180]) {
      const offset = rubberBandDistance(delta, 92, 0.48);
      const recovered = inverseRubberBandDistance(offset, 92, 0.48);
      expect(recovered).toBeCloseTo(delta, 4);
    }
  });
});

describe('useElasticOverscroll', () => {
  let rafCallbacks: Map<number, FrameRequestCallback>;
  let nextRafId: number;
  let nowMs: number;

  beforeEach(() => {
    setViewportWidth(390);
    setDocumentScroll(0, 1600, 800);
    mockReducedMotion(false);
    document.body.style.overflow = '';

    rafCallbacks = new Map();
    nextRafId = 1;
    nowMs = 1000;

    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId;
      nextRafId += 1;
      rafCallbacks.set(id, cb);
      return id;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafCallbacks.delete(id);
    });
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  function flushSpringFrames(maxFrames = 120, stepMs = 16): void {
    for (let i = 0; i < maxFrames && rafCallbacks.size > 0; i += 1) {
      nowMs += stepMs;
      const pending = Array.from(rafCallbacks.entries());
      rafCallbacks.clear();
      for (const [, cb] of pending) {
        cb(nowMs);
      }
    }
  }

  it('pulls down at top of window and springs back to clean style on release', () => {
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 180 }] });

    const pulledY = parseTranslateY(content);
    expect(pulledY).toBeGreaterThan(20);
    expect(pulledY).toBeLessThan(92);
    expect(content.style.willChange).toBe('transform');

    fireEvent.touchEnd(target);
    flushSpringFrames();

    expect(content.style.transform).toBe('');
    expect(content.style.willChange).toBe('');
  });

  it('pulls up at bottom of window and springs back on release', () => {
    setDocumentScroll(800, 1600, 800);
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 300 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 210 }] });

    const pulledY = parseTranslateY(content);
    expect(pulledY).toBeLessThan(-20);
    expect(pulledY).toBeGreaterThan(-92);

    fireEvent.touchEnd(target);
    flushSpringFrames();

    expect(content.style.transform).toBe('');
    expect(content.style.willChange).toBe('');
  });

  it('supports bidirectional elastic pull on short views without overflow', () => {
    setDocumentScroll(0, 700, 800);
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    // Pull up from bottom on a short view
    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 300 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 230 }] });
    expect(parseTranslateY(content)).toBeLessThan(-15);

    // Reverse past 0 into downward pull seamlessly
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 360 }] });
    expect(parseTranslateY(content)).toBeGreaterThan(10);

    fireEvent.touchEnd(target);
    flushSpringFrames();
    expect(content.style.transform).toBe('');
  });

  it('does not activate on desktop viewports', () => {
    setViewportWidth(1024);
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 200 }] });

    expect(content.style.transform).toBe('');
  });

  it('does not activate when prefers-reduced-motion is enabled', () => {
    mockReducedMotion(true);
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 200 }] });

    expect(content.style.transform).toBe('');
  });

  it('locks horizontal gestures and ignores vertical elastic pull', () => {
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 140, clientY: 105 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 160, clientY: 180 }] });

    expect(content.style.transform).toBe('');
  });

  it('ignores touches on dialogs, bottom-nav, charts, and locked modal body', () => {
    render(<WindowHarness />);
    const content = screen.getByTestId('content');

    for (const testId of ['dialog', 'bottom-nav', 'chart']) {
      const target = screen.getByTestId(testId);
      fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 100 }] });
      fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 180 }] });
      expect(content.style.transform).toBe('');
      fireEvent.touchEnd(target);
    }

    document.body.style.overflow = 'hidden';
    const plain = screen.getByTestId('plain');
    fireEvent.touchStart(plain, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(plain, { touches: [{ clientX: 100, clientY: 180 }] });
    expect(content.style.transform).toBe('');
  });

  it('works with an inner scrollable container and ignores mid-scroll drags', () => {
    render(<ElementHarness />);
    const container = screen.getByTestId('scroll-container');
    const content = screen.getByTestId('scroll-content');

    // Mid-scroll: should NOT pull
    setElementScroll(container, 120, 900, 400);
    fireEvent.touchStart(content, { touches: [{ clientX: 80, clientY: 100 }] });
    fireEvent.touchMove(content, { touches: [{ clientX: 80, clientY: 180 }] });
    expect(content.style.transform).toBe('');
    fireEvent.touchEnd(content);

    // At top boundary: pulls down
    setElementScroll(container, 0, 900, 400);
    fireEvent.touchStart(content, { touches: [{ clientX: 80, clientY: 100 }] });
    fireEvent.touchMove(content, { touches: [{ clientX: 80, clientY: 180 }] });
    expect(parseTranslateY(content)).toBeGreaterThan(20);
    fireEvent.touchEnd(content);
    flushSpringFrames();
    expect(content.style.transform).toBe('');

    // At bottom boundary: pulls up
    setElementScroll(container, 500, 900, 400);
    fireEvent.touchStart(content, { touches: [{ clientX: 80, clientY: 300 }] });
    fireEvent.touchMove(content, { touches: [{ clientX: 80, clientY: 220 }] });
    expect(parseTranslateY(content)).toBeLessThan(-20);
    fireEvent.touchEnd(content);
    flushSpringFrames();
    expect(content.style.transform).toBe('');
  });

  it('uses window.innerHeight instead of larger layout clientHeight when mobile address bar shrinks viewport', () => {
    // documentElement.clientHeight=820 would imply maxScroll=580 (making 605 look past bottom),
    // whereas window.innerHeight=720 gives true maxScroll=680 (75px above bottom).
    setDocumentScroll(605, 1400, 820, 720);
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 300 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 210 }] });

    expect(content.style.transform).toBe('');
  });

  it('does not stretch when a touch starts mid-page, scrolls to top, and keeps pulling down', () => {
    setDocumentScroll(200, 1600, 800);
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 100 }] });
    // Native scroll reaches top mid-gesture
    setDocumentScroll(0, 1600, 800);
    fireEvent.scroll(window);
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 250 }] });

    expect(content.style.transform).toBe('');
  });

  it('does not activate when touchmove is non-cancelable', () => {
    setDocumentScroll(0, 1600, 800);
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 100 }] });
    const moveEv = createEvent.touchMove(target, {
      touches: [{ clientX: 100, clientY: 180 }],
      cancelable: false,
    });
    fireEvent(target, moveEv);

    expect(content.style.transform).toBe('');
  });

  it('does not trigger top stretch on direction jitter while scrolling down from top', () => {
    setDocumentScroll(0, 1600, 800);
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    // User starts dragging finger UP (totalDy = -50) to scroll down, then jitters down (+10px)
    // while totalDy is still negative (-40)
    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 300 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 250 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 260 }] });

    expect(content.style.transform).toBe('');
  });

  it('clears spring-back immediately without calling preventDefault when user swipes away from edge', () => {
    setDocumentScroll(0, 1600, 800);
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    // Pull down at top and release to start spring-back
    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 180 }] });
    expect(parseTranslateY(content)).toBeGreaterThan(20);
    fireEvent.touchEnd(target);

    // Advance 1 frame so spring is mid-flight
    flushSpringFrames(1, 16);
    expect(parseTranslateY(content)).toBeGreaterThan(5);

    // Touch down and swipe UP (scroll down away from top edge)
    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 200 }] });
    const moveEv = createEvent.touchMove(target, {
      touches: [{ clientX: 100, clientY: 170 }],
      cancelable: true,
    });
    fireEvent(target, moveEv);

    expect(content.style.transform).toBe('');
    expect(content.style.willChange).toBe('');
    expect(moveEv.defaultPrevented).toBe(false);
  });

  it('clears active stretch immediately if scroll moves away from edge during spring-back', () => {
    setDocumentScroll(0, 1600, 800);
    render(<WindowHarness />);
    const content = screen.getByTestId('content');
    const target = screen.getByTestId('plain');

    fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(target, { touches: [{ clientX: 100, clientY: 180 }] });
    expect(parseTranslateY(content)).toBeGreaterThan(20);
    fireEvent.touchEnd(target);

    setDocumentScroll(50, 1600, 800);
    fireEvent.scroll(window);

    expect(content.style.transform).toBe('');
    expect(content.style.willChange).toBe('');
  });

  it('does not invoke onTopPullRelease on touchcancel', () => {
    const onTopPullRelease = vi.fn(() => true);
    const RefHarness: React.FC = () => {
      const scrollRef = useRef<HTMLDivElement>(null);
      const contentRef = useRef<HTMLDivElement>(null);
      useElasticOverscroll({
        scrollContainer: scrollRef,
        contentRef,
        onTopPullRelease,
      });
      return (
        <div ref={scrollRef} data-testid="scroll-container">
          <div ref={contentRef} data-testid="scroll-content" />
        </div>
      );
    };
    render(<RefHarness />);
    const container = screen.getByTestId('scroll-container');
    const content = screen.getByTestId('scroll-content');
    setElementScroll(container, 0, 900, 400);

    fireEvent.touchStart(content, { touches: [{ clientX: 80, clientY: 100 }] });
    fireEvent.touchMove(content, { touches: [{ clientX: 80, clientY: 220 }] });
    expect(parseTranslateY(content)).toBeGreaterThan(20);
    fireEvent.touchCancel(content);

    expect(onTopPullRelease).not.toHaveBeenCalled();
  });
});
