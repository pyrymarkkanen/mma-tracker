import { RefObject, useEffect } from 'react';

const DEFAULT_MOBILE_MAX_WIDTH = 767;
const DEFAULT_MAX_PULL = 92;
const DEFAULT_RESISTANCE = 0.48;
const SPRING_STIFFNESS = 360;
const SPRING_DAMPING = 28;
const SPRING_MASS = 1;
const MAX_FRAME_DT = 0.032;
const MAX_SUBSTEP_DT = 0.008;
const SETTLE_OFFSET_EPSILON = 0.25;
const SETTLE_VELOCITY_EPSILON = 5;

const ALWAYS_IGNORE_SELECTOR =
  'input[type="range"], textarea, select, [contenteditable="true"], .recharts-wrapper, [data-elastic-ignore]';

const WINDOW_IGNORE_SELECTOR =
  '[role="dialog"], .modal-backdrop, .gym-overlay-root, .timer-focus-mode, .bottom-nav, .floating-bars-stack, .toast';

export interface UseElasticOverscrollOptions {
  /** Scroll container to monitor. Defaults to `'window'`. */
  scrollContainer?: 'window' | RefObject<HTMLElement | null>;
  /** Element whose `transform` is animated while pulling past scroll boundaries. */
  contentRef: RefObject<HTMLElement | null>;
  /** Maximum viewport width (px) where mobile elastic overscroll is active. Defaults to 767. */
  mobileMaxWidth?: number;
  /** Maximum visual pull distance (px) under infinite drag. Defaults to 92. */
  maxPull?: number;
  /** Initial drag responsiveness factor (0..1]. Defaults to 0.48. */
  resistance?: number;
  /** Disables the effect without unmounting. */
  disabled?: boolean;
  /** Resets any active overscroll offset immediately when changed (e.g. tab switch). */
  resetKey?: string | number;
  /** Optional hook invoked when a top pull is released; returning true consumes the gesture without spring-back. */
  onTopPullRelease?: (offsetPx: number) => boolean;
}

/**
 * Computes Apple UIScrollView-style rubber-band offset from raw overscroll delta.
 * Strictly bounded within `(-maxPull, maxPull)` with smooth asymptotic resistance.
 */
export function rubberBandDistance(
  rawDelta: number,
  maxPull = DEFAULT_MAX_PULL,
  resistance = DEFAULT_RESISTANCE
): number {
  if (!Number.isFinite(rawDelta) || rawDelta === 0 || maxPull <= 0 || resistance <= 0) {
    return 0;
  }
  const sign = rawDelta < 0 ? -1 : 1;
  const abs = Math.abs(rawDelta);
  return sign * ((abs * maxPull * resistance) / (maxPull + resistance * abs));
}

/**
 * Inverts `rubberBandDistance` so interrupting a spring-back mid-flight resumes
 * smoothly from the current visual offset without jumping.
 */
export function inverseRubberBandDistance(
  offset: number,
  maxPull = DEFAULT_MAX_PULL,
  resistance = DEFAULT_RESISTANCE
): number {
  if (!Number.isFinite(offset) || offset === 0 || maxPull <= 0.5 || resistance <= 0) {
    return 0;
  }
  const sign = offset < 0 ? -1 : 1;
  const clamped = Math.min(Math.abs(offset), maxPull - 0.5);
  return sign * ((clamped * maxPull) / (resistance * (maxPull - clamped)));
}

function getScrollMetrics(scrollEl: HTMLElement | null): { scrollTop: number; maxScroll: number } {
  if (scrollEl) {
    const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    return {
      scrollTop: Math.max(0, Math.min(maxScroll, scrollEl.scrollTop)),
      maxScroll,
    };
  }
  const scrollingEl = document.scrollingElement || document.documentElement;
  const scrollHeight = Math.max(
    scrollingEl?.scrollHeight ?? 0,
    document.documentElement?.scrollHeight ?? 0,
    document.body?.scrollHeight ?? 0
  );
  const viewportHeight =
    window.innerHeight > 0 ? window.innerHeight : (scrollingEl?.clientHeight ?? 0);
  const maxScroll = Math.max(0, scrollHeight - viewportHeight);
  const scrollTop = Math.max(
    0,
    window.scrollY || window.pageYOffset || scrollingEl?.scrollTop || 0
  );
  return {
    scrollTop: Math.min(maxScroll, scrollTop),
    maxScroll,
  };
}

function scrollContainerBy(scrollEl: HTMLElement | null, deltaY: number): void {
  if (deltaY === 0) return;
  if (scrollEl) {
    scrollEl.scrollTop += deltaY;
    return;
  }
  if (typeof window.scrollBy === 'function') {
    window.scrollBy(0, deltaY);
  }
}

function shouldIgnoreTarget(target: EventTarget | null, isWindowMode: boolean): boolean {
  if (!(target instanceof Element)) return true;
  if (target.closest(ALWAYS_IGNORE_SELECTOR)) return true;
  if (isWindowMode) {
    if (document.body.style.overflow === 'hidden') return true;
    if (target.closest(WINDOW_IGNORE_SELECTOR)) return true;
  }
  return false;
}

function canNestedVerticalScroll(
  target: EventTarget | null,
  boundaryEl: HTMLElement | null,
  stepY: number
): boolean {
  if (!(target instanceof Element) || stepY === 0) return false;
  let node: Element | null = target;
  const stopAt = boundaryEl ?? document.body;

  while (node && node !== stopAt && node !== document.documentElement) {
    if (node instanceof HTMLElement && node.scrollHeight > node.clientHeight + 1) {
      const overflowY = window.getComputedStyle(node).overflowY;
      if (overflowY === 'auto' || overflowY === 'scroll') {
        if (stepY > 0 && node.scrollTop > 1) return true;
        if (stepY < 0 && node.scrollTop < node.scrollHeight - node.clientHeight - 1) return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Adds mobile-only (`<= mobileMaxWidth`) touch rubber-band overscroll and harmonic
 * spring-back to either `window` or an inner scrollable container.
 */
export function useElasticOverscroll({
  scrollContainer = 'window',
  contentRef,
  mobileMaxWidth = DEFAULT_MOBILE_MAX_WIDTH,
  maxPull = DEFAULT_MAX_PULL,
  resistance = DEFAULT_RESISTANCE,
  disabled = false,
  resetKey,
  onTopPullRelease,
}: UseElasticOverscrollOptions): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined' || disabled) {
      return;
    }

    const isWindowMode = scrollContainer === 'window';
    const scrollEl = isWindowMode ? null : scrollContainer.current;
    const listenerTarget: Window | HTMLElement | null = isWindowMode ? window : scrollEl;
    if (!listenerTarget) return;

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const isEligible = (): boolean =>
      window.innerWidth <= mobileMaxWidth && !(motionQuery?.matches ?? false);

    let activeTouch = false;
    let touchEligible = false;
    let hasNestedScroller = false;
    let axis: 'undecided' | 'vertical' | 'horizontal' = 'undecided';
    let startX = 0;
    let startY = 0;
    let lastY = 0;
    let rawPull = 0;
    let offset = 0;
    let velocity = 0;
    let hasPreventedDefault = false;
    let startScrollTop = 0;
    let startedAtTop = false;
    let startedAtBottom = false;
    let hasNativeScrolled = false;
    let frozenMaxScroll: number | null = null;
    let interruptedOffset = 0;
    let rafId: number | null = null;
    let lastFrameTime = 0;

    const hasNestedScrollableAncestor = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      let node: Element | null = target;
      const stopAt = scrollEl ?? document.body;
      while (node && node !== stopAt && node !== document.documentElement) {
        if (node instanceof HTMLElement && node.scrollHeight > node.clientHeight + 1) {
          const overflowY = window.getComputedStyle(node).overflowY;
          if (overflowY === 'auto' || overflowY === 'scroll') {
            return true;
          }
        }
        node = node.parentElement;
      }
      return false;
    };

    const applyTransform = (nextOffset: number) => {
      const el = contentRef.current;
      if (!el) return;
      if (nextOffset === 0) {
        el.style.transform = '';
        el.style.willChange = '';
      } else {
        el.style.willChange = 'transform';
        el.style.transform = `translate3d(0, ${nextOffset.toFixed(2)}px, 0)`;
      }
    };

    const cancelSpring = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const resetImmediate = () => {
      cancelSpring();
      activeTouch = false;
      touchEligible = false;
      hasNestedScroller = false;
      axis = 'undecided';
      rawPull = 0;
      offset = 0;
      velocity = 0;
      hasPreventedDefault = false;
      startScrollTop = 0;
      startedAtTop = false;
      startedAtBottom = false;
      hasNativeScrolled = false;
      frozenMaxScroll = null;
      interruptedOffset = 0;
      applyTransform(0);
    };

    const startSpringBack = () => {
      cancelSpring();
      if (Math.abs(offset) < SETTLE_OFFSET_EPSILON) {
        resetImmediate();
        return;
      }

      lastFrameTime = performance.now();

      const tick = (now: number) => {
        const rawDt = Math.max(0, (now - lastFrameTime) / 1000);
        lastFrameTime = now;
        const clampedDt = Math.min(rawDt || 1 / 60, MAX_FRAME_DT);

        const steps = Math.max(1, Math.ceil(clampedDt / MAX_SUBSTEP_DT));
        const subDt = clampedDt / steps;

        for (let i = 0; i < steps; i += 1) {
          const force = -SPRING_STIFFNESS * offset - SPRING_DAMPING * velocity;
          const acceleration = force / SPRING_MASS;
          velocity += acceleration * subDt;
          offset += velocity * subDt;
        }

        if (
          Math.abs(offset) < SETTLE_OFFSET_EPSILON &&
          Math.abs(velocity) < SETTLE_VELOCITY_EPSILON
        ) {
          resetImmediate();
          return;
        }

        rawPull = inverseRubberBandDistance(offset, maxPull, resistance);
        applyTransform(offset);
        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
    };

    const handleScroll = () => {
      if (activeTouch && rawPull === 0 && !hasPreventedDefault) {
        hasNativeScrolled = true;
      }
      const activeOffset = offset !== 0 ? offset : interruptedOffset;
      if (activeOffset !== 0) {
        const { scrollTop, maxScroll } = getScrollMetrics(scrollEl);
        const effectiveMaxScroll = frozenMaxScroll ?? maxScroll;
        if (
          (activeOffset > 0 && scrollTop > 1) ||
          (activeOffset < 0 && effectiveMaxScroll > 1 && scrollTop < effectiveMaxScroll - 1)
        ) {
          resetImmediate();
        }
      }
    };

    const handleTouchStart = (e: Event) => {
      const touchEvent = e as TouchEvent;
      touchEligible = isEligible();
      if (!touchEligible) {
        if (offset !== 0) resetImmediate();
        return;
      }

      if (touchEvent.touches.length !== 1) {
        activeTouch = false;
        if (offset !== 0) startSpringBack();
        return;
      }

      if (shouldIgnoreTarget(touchEvent.target, isWindowMode)) {
        activeTouch = false;
        return;
      }

      const { scrollTop, maxScroll } = getScrollMetrics(scrollEl);
      const effectiveMaxScroll = frozenMaxScroll ?? maxScroll;
      const atTop = scrollTop <= 1;
      const atBottom = effectiveMaxScroll <= 1 || scrollTop >= effectiveMaxScroll - 1;

      if (offset !== 0) {
        const stillAtPulledEdge = (offset > 0 && atTop) || (offset < 0 && atBottom);
        if (!stillAtPulledEdge) {
          resetImmediate();
        } else {
          cancelSpring();
          velocity = 0;
          interruptedOffset = offset;
          rawPull = 0;
          axis = 'undecided';
        }
      } else {
        // Fast path: mid-page touches cannot initiate an edge rubber-band pull
        if (!atTop && !atBottom) {
          activeTouch = false;
          hasNestedScroller = false;
          return;
        }
        cancelSpring();
        velocity = 0;
        interruptedOffset = 0;
        rawPull = 0;
        axis = 'undecided';
      }

      const touch = touchEvent.touches[0];
      activeTouch = true;
      hasNestedScroller = hasNestedScrollableAncestor(touchEvent.target);
      startX = touch.clientX;
      startY = touch.clientY;
      lastY = touch.clientY;
      hasPreventedDefault = false;
      startScrollTop = scrollTop;
      startedAtTop = atTop;
      startedAtBottom = maxScroll <= 1 || scrollTop >= maxScroll - 1;
      hasNativeScrolled = false;
      frozenMaxScroll = null;
    };

    const handleTouchMove = (e: Event) => {
      const touchEvent = e as TouchEvent;
      if (!activeTouch || !touchEligible) return;
      if (hasNativeScrolled && rawPull === 0 && interruptedOffset === 0) return;

      if (touchEvent.touches.length !== 1) {
        activeTouch = false;
        if (interruptedOffset !== 0) {
          offset = interruptedOffset;
          interruptedOffset = 0;
        }
        if (offset !== 0) startSpringBack();
        return;
      }

      const touch = touchEvent.touches[0];
      const totalDx = touch.clientX - startX;
      const totalDy = touch.clientY - startY;
      const stepY = touch.clientY - lastY;
      lastY = touch.clientY;

      if (axis === 'undecided') {
        if (Math.abs(totalDx) < 4 && Math.abs(totalDy) < 4) {
          return;
        }
        if (Math.abs(totalDx) * 1.15 >= Math.abs(totalDy)) {
          axis = 'horizontal';
          return;
        }
        axis = 'vertical';
      }

      if (axis === 'horizontal' || stepY === 0) {
        return;
      }

      if (
        hasNestedScroller &&
        rawPull === 0 &&
        interruptedOffset === 0 &&
        canNestedVerticalScroll(touchEvent.target, scrollEl, stepY)
      ) {
        return;
      }

      const { scrollTop, maxScroll } = getScrollMetrics(scrollEl);
      const effectiveMaxScroll = frozenMaxScroll ?? maxScroll;
      const atTop = scrollTop <= 1;
      const atBottom = effectiveMaxScroll <= 1 || scrollTop >= effectiveMaxScroll - 1;

      if (rawPull === 0 && !hasPreventedDefault && Math.abs(scrollTop - startScrollTop) > 1) {
        hasNativeScrolled = true;
      }

      if (interruptedOffset !== 0) {
        const pullingSameWay =
          (interruptedOffset > 0 && stepY > 0 && atTop) ||
          (interruptedOffset < 0 && stepY < 0 && atBottom);
        if (pullingSameWay && touchEvent.cancelable) {
          frozenMaxScroll = maxScroll;
          rawPull = inverseRubberBandDistance(interruptedOffset, maxPull, resistance) + stepY;
          interruptedOffset = 0;
          offset = rubberBandDistance(rawPull, maxPull, resistance);
          applyTransform(offset);
          touchEvent.preventDefault();
          hasPreventedDefault = true;
          return;
        }
        interruptedOffset = 0;
        offset = 0;
        rawPull = 0;
        velocity = 0;
        frozenMaxScroll = null;
        applyTransform(0);
        hasNativeScrolled = true;
        return;
      }

      if (rawPull !== 0) {
        if (
          (rawPull > 0 && scrollTop > 1) ||
          (rawPull < 0 && effectiveMaxScroll > 1 && scrollTop < effectiveMaxScroll - 1)
        ) {
          resetImmediate();
          return;
        }

        const nextRawPull = rawPull + stepY;
        const crossedZero =
          (rawPull > 0 && nextRawPull <= 0) || (rawPull < 0 && nextRawPull >= 0);

        if (crossedZero && effectiveMaxScroll > 1) {
          rawPull = 0;
          offset = 0;
          frozenMaxScroll = null;
          applyTransform(0);
          hasNativeScrolled = true;
          if (hasPreventedDefault) {
            scrollContainerBy(scrollEl, -nextRawPull);
            if (touchEvent.cancelable) {
              touchEvent.preventDefault();
            }
          }
          return;
        }

        rawPull = nextRawPull;
        offset = rubberBandDistance(rawPull, maxPull, resistance);
        applyTransform(offset);
        if (touchEvent.cancelable) {
          touchEvent.preventDefault();
          hasPreventedDefault = true;
        }
        return;
      }

      if (hasPreventedDefault) {
        scrollContainerBy(scrollEl, -stepY);
        if (touchEvent.cancelable) {
          touchEvent.preventDefault();
        }
        return;
      }

      if (!touchEvent.cancelable || hasNativeScrolled) {
        return;
      }

      const canStartTopPull = startedAtTop && atTop && stepY > 0 && totalDy > 0;
      const canStartBottomPull = startedAtBottom && atBottom && stepY < 0 && totalDy < 0;

      if (canStartTopPull || canStartBottomPull) {
        frozenMaxScroll = maxScroll;
        rawPull = stepY;
        offset = rubberBandDistance(rawPull, maxPull, resistance);
        applyTransform(offset);
        touchEvent.preventDefault();
        hasPreventedDefault = true;
      }
    };

    const handleTouchEnd = () => finishTouch(false);
    const handleTouchCancel = () => finishTouch(true);

    const finishTouch = (cancelled: boolean) => {
      if (!activeTouch) return;
      activeTouch = false;
      axis = 'undecided';
      hasPreventedDefault = false;
      frozenMaxScroll = null;
      hasNativeScrolled = false;
      if (interruptedOffset !== 0) {
        offset = interruptedOffset;
        interruptedOffset = 0;
      }
      if (offset !== 0) {
        if (!cancelled && offset > 0 && onTopPullRelease && onTopPullRelease(offset)) {
          resetImmediate();
          return;
        }
        startSpringBack();
      } else {
        rawPull = 0;
        applyTransform(0);
      }
    };

    const handleResize = () => {
      touchEligible = isEligible();
      if (!touchEligible && (offset !== 0 || interruptedOffset !== 0 || activeTouch || rafId !== null)) {
        resetImmediate();
      }
    };

    listenerTarget.addEventListener('touchstart', handleTouchStart, { passive: true });
    listenerTarget.addEventListener('touchmove', handleTouchMove, { passive: false });
    listenerTarget.addEventListener('touchend', handleTouchEnd, { passive: true });
    listenerTarget.addEventListener('touchcancel', handleTouchCancel, { passive: true });
    listenerTarget.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      listenerTarget.removeEventListener('touchstart', handleTouchStart);
      listenerTarget.removeEventListener('touchmove', handleTouchMove);
      listenerTarget.removeEventListener('touchend', handleTouchEnd);
      listenerTarget.removeEventListener('touchcancel', handleTouchCancel);
      listenerTarget.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      resetImmediate();
    };
  }, [scrollContainer, contentRef, mobileMaxWidth, maxPull, resistance, disabled, resetKey, onTopPullRelease]);
}
