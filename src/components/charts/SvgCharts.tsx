import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CHART_AXIS_TICK, CHART_COLORS } from '../../utils/chartTheme';
import { triggerHaptic } from '../../utils/haptics';
import { shouldSkipMotion } from '../../utils/motion';

interface Point2D {
  x: number;
  y: number;
}

const DEFAULT_FONT_FAMILY = CHART_AXIS_TICK.fontFamily;
const DEFAULT_FONT_SIZE = CHART_AXIS_TICK.fontSize;
const DEFAULT_TICK_FILL = CHART_AXIS_TICK.fill;

function useChartDimensions(
  containerRef: React.RefObject<HTMLDivElement | null>,
  fixedHeight?: number,
  fallbackWidth = 520,
  fallbackHeight = 240
): { width: number; height: number } {
  const [size, setSize] = useState<{ width: number; height: number }>(() => {
    const el = containerRef.current;
    const w = el && el.clientWidth > 0 ? el.clientWidth : fallbackWidth;
    const h =
      fixedHeight !== undefined
        ? fixedHeight
        : el && el.clientHeight > 0
          ? el.clientHeight
          : fallbackHeight;
    return { width: w, height: h };
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const commit = (nextW: number, nextH: number) => {
      setSize((prev) => {
        const w = nextW > 0 ? nextW : prev.width;
        const h = fixedHeight !== undefined ? fixedHeight : nextH > 0 ? nextH : prev.height;
        return prev.width === w && prev.height === h ? prev : { width: w, height: h };
      });
    };

    commit(el.clientWidth, el.clientHeight);
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      commit(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef, fixedHeight]);

  return fixedHeight !== undefined ? { width: size.width, height: fixedHeight } : size;
}

function resampleArray(arr: number[], targetLen: number): number[] {
  if (targetLen <= 0) return [];
  if (arr.length === 0) return new Array(targetLen).fill(0);
  if (arr.length === 1 || targetLen === 1) {
    return new Array(targetLen).fill(arr[0] ?? 0);
  }
  const out: number[] = new Array(targetLen);
  const srcLast = arr.length - 1;
  const dstLast = targetLen - 1;
  for (let i = 0; i < targetLen; i += 1) {
    const pos = (i / dstLast) * srcLast;
    const lo = Math.floor(pos);
    const hi = Math.min(srcLast, Math.ceil(pos));
    const frac = pos - lo;
    const a = arr[lo] ?? 0;
    const b = arr[hi] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/**
 * Interpolates an array of normalized numeric targets with cubic ease-out via requestAnimationFrame.
 * Snaps immediately on first mount or when motion is skipped.
 * When `allowResample` is true, cross-length updates linearly resample the previous series.
 */
function useAnimatedNumbers(
  targets: number[],
  durationMs = 240,
  allowResample = false
): number[] {
  const [displayed, setDisplayed] = useState<number[]>(targets);
  const displayedRef = useRef<number[]>(targets);
  const hasMountedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const prevTargetsRef = useRef<number[]>(targets);

  const signature = targets.map((v) => (Number.isFinite(v) ? v.toFixed(4) : '0')).join(',');

  useEffect(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const prevTargets = prevTargetsRef.current;
    prevTargetsRef.current = targets;

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      displayedRef.current = targets;
      setDisplayed(targets);
      return undefined;
    }

    const isCrossLength = targets.length !== prevTargets.length;
    const canResample =
      allowResample && isCrossLength && prevTargets.length >= 2 && targets.length >= 2;

    if (shouldSkipMotion() || (isCrossLength && !canResample)) {
      displayedRef.current = targets;
      setDisplayed(targets);
      return undefined;
    }

    const baseFrom =
      displayedRef.current.length === prevTargets.length ? displayedRef.current : prevTargets;
    const from = isCrossLength ? resampleArray(baseFrom, targets.length) : baseFrom;
    let changed = isCrossLength;
    if (!changed) {
      for (let i = 0; i < targets.length; i += 1) {
        if (Math.abs((from[i] ?? 0) - targets[i]) > 1e-4) {
          changed = true;
          break;
        }
      }
    }

    if (!changed) {
      displayedRef.current = targets;
      setDisplayed(targets);
      return undefined;
    }

    const startFrom = from.slice();
    const startTs = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTs;
      const t = Math.min(1, Math.max(0, elapsed / durationMs));
      const eased = 1 - Math.pow(1 - t, 3);
      const next = targets.map((target, idx) => {
        const startVal = startFrom[idx] ?? target;
        return startVal + (target - startVal) * eased;
      });
      displayedRef.current = next;
      setDisplayed(next);

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        displayedRef.current = targets;
        setDisplayed(targets);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, durationMs, allowResample]);

  if (!hasMountedRef.current || shouldSkipMotion() || displayed.length !== targets.length) {
    return targets;
  }
  return displayed;
}

interface NormalizedCurve {
  uStart: number;
  uEnd: number;
  values: number[];
}

const MORPH_SAMPLE_COUNT = 32;

function sampleNormalizedCurve(
  points: Array<{ u: number; v: number }>,
  sampleCount = MORPH_SAMPLE_COUNT
): NormalizedCurve {
  if (points.length === 0) {
    return { uStart: 0, uEnd: 1, values: new Array(sampleCount).fill(0) };
  }
  if (points.length === 1) {
    return {
      uStart: points[0].u,
      uEnd: points[0].u,
      values: new Array(sampleCount).fill(points[0].v),
    };
  }
  const uStart = points[0].u;
  const uEnd = points[points.length - 1].u;
  const span = Math.max(1e-6, uEnd - uStart);
  const values: number[] = new Array(sampleCount);
  let cursor = 0;

  for (let i = 0; i < sampleCount; i += 1) {
    const u = uStart + (i / (sampleCount - 1)) * span;
    while (cursor < points.length - 2 && points[cursor + 1].u < u) {
      cursor += 1;
    }
    const p0 = points[cursor];
    const p1 = points[Math.min(points.length - 1, cursor + 1)];
    const segSpan = p1.u - p0.u;
    const t = segSpan > 1e-6 ? Math.min(1, Math.max(0, (u - p0.u) / segSpan)) : 0;
    values[i] = p0.v + (p1.v - p0.v) * t;
  }

  return { uStart, uEnd, values };
}

/**
 * Morphs a single continuous curve across arbitrary data lengths via 32 evenly spaced
 * normalized control points, settling back onto exact native vertices once done.
 */
function useResampledAreaMorph(
  normPoints: Array<{ u: number; v: number }>,
  enabled: boolean,
  durationMs = 250
): NormalizedCurve | null {
  const [morphCurve, setMorphCurve] = useState<NormalizedCurve | null>(null);
  const prevCurveRef = useRef<NormalizedCurve | null>(null);
  const prevCountRef = useRef<number>(normPoints.length);
  const hasMountedRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  const signature = `${normPoints.length}:${normPoints
    .map((p) => `${p.u.toFixed(3)},${p.v.toFixed(3)}`)
    .join('|')}`;

  useEffect(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const nextSampled = sampleNormalizedCurve(normPoints, MORPH_SAMPLE_COUNT);
    const prevSampled = prevCurveRef.current;
    const prevCount = prevCountRef.current;
    prevCurveRef.current = nextSampled;
    prevCountRef.current = normPoints.length;

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      setMorphCurve(null);
      return undefined;
    }

    if (
      !enabled ||
      shouldSkipMotion() ||
      !prevSampled ||
      normPoints.length < 2 ||
      prevCount < 2 ||
      prevCount === normPoints.length
    ) {
      setMorphCurve(null);
      return undefined;
    }

    const startTs = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTs;
      const t = Math.min(1, Math.max(0, elapsed / durationMs));
      const eased = 1 - Math.pow(1 - t, 3);

      if (t >= 1) {
        rafRef.current = null;
        setMorphCurve(null);
        return;
      }

      const uStart = prevSampled.uStart + (nextSampled.uStart - prevSampled.uStart) * eased;
      const uEnd = prevSampled.uEnd + (nextSampled.uEnd - prevSampled.uEnd) * eased;
      const values = nextSampled.values.map((target, idx) => {
        const start = prevSampled.values[idx] ?? target;
        return start + (target - start) * eased;
      });
      setMorphCurve({ uStart, uEnd, values });
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, enabled, durationMs]);

  return morphCurve;
}

interface TouchDragState {
  x: number;
  y: number;
  dragged: boolean;
  wasSameIdx: boolean;
}

interface MouseDragState {
  anchorIdx: number;
  startX: number;
  dragged: boolean;
  wasRangePinned: boolean;
}

interface UseChartPointerScrubOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  count: number;
  padLeft: number;
  plotW: number;
  width: number;
  height: number;
  mode: 'slot' | 'point';
  enableRangeCompare?: boolean;
  onTapSlot?: (index: number) => void;
}

function useChartPointerScrub({
  containerRef,
  count,
  padLeft,
  plotW,
  width,
  height,
  mode,
  enableRangeCompare = false,
  onTapSlot,
}: UseChartPointerScrubOptions) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [touchPinned, setTouchPinned] = useState(false);
  const [rangeSelection, setRangeSelection] = useState<[number, number] | null>(null);
  const [rangePinned, setRangePinned] = useState(false);
  const hoverIdxRef = useRef<number | null>(null);
  hoverIdxRef.current = hoverIdx;
  const rangeSelectionRef = useRef<[number, number] | null>(null);
  rangeSelectionRef.current = rangeSelection;

  const svgRectRef = useRef<DOMRect | null>(null);
  const svgRectTsRef = useRef<number>(0);
  const touchDragRef = useRef<TouchDragState | null>(null);
  const mouseDragRef = useRef<MouseDragState | null>(null);
  const activeTouchesRef = useRef<Map<number, number>>(new Map());
  const lastHapticTsRef = useRef<number>(0);

  const fireThrottledHaptic = useCallback(() => {
    const now = performance.now();
    if (now - lastHapticTsRef.current >= 40) {
      lastHapticTsRef.current = now;
      triggerHaptic('selection');
    }
  }, []);

  const getIndexFromClientX = useCallback(
    (svgEl: SVGSVGElement, clientX: number, forceFresh = false): number | null => {
      if (count <= 0) return null;
      const now = performance.now();
      let rect = svgRectRef.current;
      if (forceFresh || !rect || rect.width <= 0 || now - svgRectTsRef.current > 150) {
        rect = svgEl.getBoundingClientRect();
        svgRectRef.current = rect;
        svgRectTsRef.current = now;
      }
      if (rect.width <= 0) return null;

      const relX = ((clientX - rect.left) / rect.width) * width - padLeft;
      if (mode === 'slot') {
        if (relX < -8 || relX > plotW + 8) return null;
        const slotW = plotW / Math.max(1, count);
        return Math.max(0, Math.min(count - 1, Math.floor(relX / Math.max(slotW, 1e-4))));
      }
      return count === 1
        ? 0
        : Math.max(0, Math.min(count - 1, Math.round((relX / Math.max(plotW, 1e-4)) * (count - 1))));
    },
    [count, padLeft, plotW, width, mode]
  );

  const commitHoverIdx = useCallback(
    (idx: number | null, fireHaptic = false) => {
      const prev = hoverIdxRef.current;
      if (prev === idx) return;
      hoverIdxRef.current = idx;
      setHoverIdx(idx);
      if (fireHaptic && idx !== null) {
        fireThrottledHaptic();
      }
    },
    [fireThrottledHaptic]
  );

  const commitRange = useCallback(
    (next: [number, number] | null, fireHaptic = false) => {
      const prev = rangeSelectionRef.current;
      if (prev === null && next === null) return;
      if (prev && next && prev[0] === next[0] && prev[1] === next[1]) return;
      rangeSelectionRef.current = next;
      setRangeSelection(next);
      if (fireHaptic && next !== null) {
        fireThrottledHaptic();
      }
    },
    [fireThrottledHaptic]
  );

  const handlePointerEnter = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      svgRectRef.current = e.currentTarget.getBoundingClientRect();
      svgRectTsRef.current = performance.now();
      if (e.pointerType !== 'touch' && !rangePinned) {
        const idx = getIndexFromClientX(e.currentTarget, e.clientX);
        commitHoverIdx(idx, false);
      }
    },
    [getIndexFromClientX, commitHoverIdx, rangePinned]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      svgRectRef.current = e.currentTarget.getBoundingClientRect();
      svgRectTsRef.current = performance.now();
      const idx = getIndexFromClientX(e.currentTarget, e.clientX);
      if (e.pointerType === 'touch') {
        if (enableRangeCompare) {
          activeTouchesRef.current.set(e.pointerId, e.clientX);
          if (activeTouchesRef.current.size >= 2) {
            const xs = Array.from(activeTouchesRef.current.values());
            const a = getIndexFromClientX(e.currentTarget, xs[0]);
            const b = getIndexFromClientX(e.currentTarget, xs[1]);
            if (a !== null && b !== null && a !== b) {
              setRangePinned(true);
              commitHoverIdx(null, false);
              commitRange([Math.min(a, b), Math.max(a, b)], true);
              return;
            }
          }
        }
        touchDragRef.current = {
          x: e.clientX,
          y: e.clientY,
          dragged: false,
          wasSameIdx: hoverIdxRef.current === idx && idx !== null,
        };
        if (idx !== null && !rangeSelectionRef.current) {
          setTouchPinned(true);
          commitHoverIdx(idx, false);
        }
      } else {
        const hadPinnedRange = rangeSelectionRef.current !== null;
        if (idx !== null && (enableRangeCompare || onTapSlot)) {
          mouseDragRef.current = {
            anchorIdx: idx,
            startX: e.clientX,
            dragged: false,
            wasRangePinned: hadPinnedRange,
          };
        }
        if (idx !== null && !hadPinnedRange) {
          commitHoverIdx(idx, false);
        }
      }
    },
    [getIndexFromClientX, commitHoverIdx, commitRange, enableRangeCompare, onTapSlot]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (count <= 0) return;
      if (e.pointerType === 'touch') {
        if (enableRangeCompare && activeTouchesRef.current.has(e.pointerId)) {
          activeTouchesRef.current.set(e.pointerId, e.clientX);
          if (activeTouchesRef.current.size >= 2) {
            const xs = Array.from(activeTouchesRef.current.values());
            const a = getIndexFromClientX(e.currentTarget, xs[0]);
            const b = getIndexFromClientX(e.currentTarget, xs[1]);
            if (a !== null && b !== null && a !== b) {
              setRangePinned(true);
              commitHoverIdx(null, false);
              commitRange([Math.min(a, b), Math.max(a, b)], true);
              return;
            }
          }
        }
        const start = touchDragRef.current;
        if (!start) return;
        const dx = Math.abs(e.clientX - start.x);
        const dy = Math.abs(e.clientY - start.y);
        if (dy > dx && dy > 10 && !start.dragged) {
          return;
        }
        if (dx > 6 && dx >= dy) {
          start.dragged = true;
          const idx = getIndexFromClientX(e.currentTarget, e.clientX);
          if (idx !== null) {
            commitRange(null, false);
            setRangePinned(false);
            commitHoverIdx(idx, true);
          }
        }
        return;
      }

      const mDrag = mouseDragRef.current;
      if (enableRangeCompare && mDrag && (e.shiftKey || (e.buttons & 1) === 1)) {
        const dx = Math.abs(e.clientX - mDrag.startX);
        if (dx > 8) {
          mDrag.dragged = true;
          const idx = getIndexFromClientX(e.currentTarget, e.clientX);
          if (idx !== null && idx !== mDrag.anchorIdx) {
            commitHoverIdx(null, false);
            commitRange([Math.min(mDrag.anchorIdx, idx), Math.max(mDrag.anchorIdx, idx)], true);
            return;
          }
        }
      } else if (mDrag && Math.abs(e.clientX - mDrag.startX) > 8) {
        mDrag.dragged = true;
      }

      if (rangePinned) return;
      const idx = getIndexFromClientX(e.currentTarget, e.clientX);
      commitHoverIdx(idx, false);
    },
    [count, getIndexFromClientX, commitHoverIdx, commitRange, enableRangeCompare, rangePinned]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.pointerType === 'touch') {
        activeTouchesRef.current.delete(e.pointerId);
        const start = touchDragRef.current;
        touchDragRef.current = null;
        if (start && !start.dragged && activeTouchesRef.current.size === 0) {
          if (rangeSelectionRef.current !== null) {
            setRangePinned(false);
            commitRange(null, false);
            return;
          }
          const tapIdx = getIndexFromClientX(e.currentTarget, e.clientX);
          if (onTapSlot && tapIdx !== null) {
            onTapSlot(tapIdx);
            return;
          }
          if (start.wasSameIdx) {
            setTouchPinned(false);
            hoverIdxRef.current = null;
            setHoverIdx(null);
          }
        }
        return;
      }

      const mDrag = mouseDragRef.current;
      mouseDragRef.current = null;
      if (mDrag && mDrag.dragged && rangeSelectionRef.current !== null) {
        setRangePinned(true);
        return;
      }
      if (mDrag && !mDrag.dragged) {
        if (mDrag.wasRangePinned) {
          setRangePinned(false);
          commitRange(null, false);
          return;
        }
        if (onTapSlot) {
          onTapSlot(mDrag.anchorIdx);
        }
      }
    },
    [getIndexFromClientX, commitRange, onTapSlot]
  );

  const handlePointerCancel = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType !== 'touch') return;
    touchDragRef.current = null;
    setTouchPinned(false);
    hoverIdxRef.current = null;
    setHoverIdx(null);
  }, []);

  const handlePointerLeave = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    svgRectRef.current = null;
    mouseDragRef.current = null;
    hoverIdxRef.current = null;
    setHoverIdx(null);
  }, []);

  useEffect(() => {
    svgRectRef.current = null;
  }, [width, height]);

  useEffect(() => {
    const clearRect = () => {
      svgRectRef.current = null;
    };
    window.addEventListener('scroll', clearRect, { capture: true, passive: true });
    window.addEventListener('resize', clearRect, { passive: true });
    return () => {
      window.removeEventListener('scroll', clearRect, { capture: true });
      window.removeEventListener('resize', clearRect);
    };
  }, []);

  useEffect(() => {
    if ((!touchPinned && !rangePinned) || (hoverIdx === null && rangeSelection === null)) {
      return undefined;
    }
    const handleOutside = (e: PointerEvent) => {
      const container = containerRef.current;
      if (container && !container.contains(e.target as Node)) {
        setTouchPinned(false);
        setRangePinned(false);
        hoverIdxRef.current = null;
        setHoverIdx(null);
        commitRange(null, false);
      }
    };
    document.addEventListener('pointerdown', handleOutside, { passive: true });
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [touchPinned, rangePinned, hoverIdx, rangeSelection, containerRef, commitRange]);

  useEffect(() => {
    setTouchPinned(false);
    setRangePinned(false);
    hoverIdxRef.current = null;
    setHoverIdx(null);
    commitRange(null, false);
  }, [count, commitRange]);

  const safeHoverIdx = hoverIdx !== null && hoverIdx < count ? hoverIdx : null;
  const safeRangeSelection: [number, number] | null =
    rangeSelection &&
    rangeSelection[0] >= 0 &&
    rangeSelection[1] < count &&
    rangeSelection[0] < rangeSelection[1]
      ? rangeSelection
      : null;

  return {
    safeHoverIdx,
    safeRangeSelection,
    svgPointerProps: {
      onPointerEnter: handlePointerEnter,
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerCancel,
    },
    containerPointerProps: {
      onPointerLeave: handlePointerLeave,
    },
  };
}

function computeNiceTicks(
  minVal: number,
  maxVal: number,
  targetCount = 5,
  allowDecimals = true
): number[] {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
    return [0];
  }
  let lo = minVal;
  let hi = maxVal;
  if (hi <= lo) {
    hi = lo + (allowDecimals ? 1 : 4);
  }
  const rawStep = (hi - lo) / Math.max(1, targetCount - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1e-6))));
  const normalized = rawStep / mag;
  let niceFactor: number;
  if (normalized <= 1) niceFactor = 1;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 2.5 && (allowDecimals || mag >= 10)) niceFactor = 2.5;
  else if (normalized <= 5) niceFactor = 5;
  else niceFactor = 10;

  let step = niceFactor * mag;
  if (!allowDecimals) {
    step = Math.max(1, Math.ceil(step));
  }

  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step * 0.001; v += step) {
    const clean = Math.round(v * 1000) / 1000;
    ticks.push(Object.is(clean, -0) ? 0 : clean);
    if (ticks.length > 16) break;
  }
  return ticks.length >= 2 ? ticks : [start, end];
}

function buildRoundedTopRectPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): string {
  const r = Math.min(radius, width / 2, height);
  if (r <= 0) {
    return `M${x},${y} h${width} v${height} h${-width} Z`;
  }
  return [
    `M${x},${y + r}`,
    `Q${x},${y} ${x + r},${y}`,
    `L${x + width - r},${y}`,
    `Q${x + width},${y} ${x + width},${y + r}`,
    `L${x + width},${y + height}`,
    `L${x},${y + height}`,
    'Z',
  ].join(' ');
}

/**
 * Fritsch-Carlson monotone cubic Hermite spline matching Recharts `type="monotone"`.
 */
function buildMonotonePath(points: Point2D[]): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M${points[0].x},${points[0].y}`;
  if (n === 2) {
    return `M${points[0].x},${points[0].y} L${points[1].x},${points[1].y}`;
  }

  const dx: number[] = new Array(n - 1);
  const dy: number[] = new Array(n - 1);
  const m: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = points[i + 1].x - points[i].x;
    dy[i] = points[i + 1].y - points[i].y;
    m[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0;
  }

  const tangents: number[] = new Array(n);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (m[i - 1] + m[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i += 1) {
    if (m[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m[i];
      const b = tangents[i + 1] / m[i];
      const s = a * a + b * b;
      if (s > 9) {
        const t = 3 / Math.sqrt(s);
        tangents[i] = t * a * m[i];
        tangents[i + 1] = t * b * m[i];
      }
    }
  }

  const parts: string[] = [`M${points[0].x},${points[0].y}`];
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const seg = dx[i] / 3;
    const cp1x = p0.x + seg;
    const cp1y = p0.y + tangents[i] * seg;
    const cp2x = p1.x - seg;
    const cp2y = p1.y - tangents[i + 1] * seg;
    parts.push(`C${cp1x},${cp1y} ${cp2x},${cp2y} ${p1.x},${p1.y}`);
  }
  return parts.join(' ');
}

function buildAreaPath(points: Point2D[], baselineY: number): string {
  if (points.length === 0) return '';
  const line = buildMonotonePath(points);
  const first = points[0];
  const last = points[points.length - 1];
  return `${line} L${last.x},${baselineY} L${first.x},${baselineY} Z`;
}

function selectXAxisIndices(
  count: number,
  plotWidth: number,
  minTickGap = 36
): Set<number> {
  const result = new Set<number>();
  if (count <= 0) return result;
  if (count === 1) {
    result.add(0);
    return result;
  }
  const slotWidth = plotWidth / Math.max(1, count - 1);
  const step = Math.max(1, Math.ceil(minTickGap / Math.max(slotWidth, 1)));
  for (let i = 0; i < count; i += step) {
    if (i === 0 || (count - 1 - i) * slotWidth >= minTickGap) {
      result.add(i);
    }
  }
  result.add(count - 1);
  return result;
}

interface ChartTooltipOverlayProps {
  x: number;
  containerWidth: number;
  content: React.ReactNode;
}

const ChartTooltipOverlay: React.FC<ChartTooltipOverlayProps> = ({
  x,
  containerWidth,
  content,
}) => {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [tooltipWidth, setTooltipWidth] = useState(156);

  useLayoutEffect(() => {
    const el = tooltipRef.current;
    if (el && el.offsetWidth > 0) {
      setTooltipWidth((prev) => (Math.abs(prev - el.offsetWidth) > 2 ? el.offsetWidth : prev));
    }
  }, [content]);

  if (content === null || content === undefined || content === false) return null;

  const pad = 8;
  const halfW = tooltipWidth / 2;
  const minCenter = pad + halfW;
  const maxCenter = Math.max(minCenter, containerWidth - pad - halfW);
  const clampedX = Math.min(maxCenter, Math.max(minCenter, x));

  return (
    <div
      ref={tooltipRef}
      className="svg-chart-tooltip"
      style={{ transform: `translate3d(${clampedX}px, 0, 0) translateX(-50%)` }}
    >
      {content}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 1. SvgBarChart (HeroTrendCard — load)
// ---------------------------------------------------------------------------

export interface SvgBarChartProps<T> {
  data: T[];
  height?: number;
  margin?: { top: number; right: number; left: number; bottom: number };
  yAxisWidth?: number;
  getLabel: (item: T) => string;
  getValue: (item: T) => number;
  getBarColor?: (item: T, index: number, total: number) => string;
  yTickFormatter?: (value: number) => string;
  maxBarSize?: number;
  barRadius?: number;
  minTickGap?: number;
  referenceLineY?: number;
  referenceLineColor?: string;
  highlightPeak?: boolean;
  selectedIndex?: number | null;
  onSelectIndex?: (index: number | null) => void;
  renderTooltip?: (item: T, index: number) => React.ReactNode;
}

export function SvgBarChart<T>({
  data,
  height,
  margin = { top: 12, right: 10, left: 0, bottom: 0 },
  yAxisWidth = 48,
  getLabel,
  getValue,
  getBarColor,
  yTickFormatter = (v) => String(v),
  maxBarSize = 38,
  barRadius = 4,
  minTickGap = 42,
  referenceLineY,
  referenceLineColor = CHART_COLORS.slate,
  highlightPeak = false,
  selectedIndex = null,
  onSelectIndex,
  renderTooltip,
}: SvgBarChartProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height: chartHeight } = useChartDimensions(containerRef, height, 520, 250);

  const padLeft = margin.left + yAxisWidth;
  const padRight = margin.right;
  const padTop = margin.top;
  const padBottom = margin.bottom + 24;
  const plotW = Math.max(10, width - padLeft - padRight);
  const plotH = Math.max(10, chartHeight - padTop - padBottom);
  const baselineY = padTop + plotH;

  const handleTapSlot = useCallback(
    (idx: number) => {
      if (!onSelectIndex) return;
      triggerHaptic('selection');
      onSelectIndex(selectedIndex === idx ? null : idx);
    },
    [onSelectIndex, selectedIndex]
  );

  const { safeHoverIdx, svgPointerProps, containerPointerProps } = useChartPointerScrub({
    containerRef,
    count: data.length,
    padLeft,
    plotW,
    width,
    height: chartHeight,
    mode: 'slot',
    onTapSlot: onSelectIndex ? handleTapSlot : undefined,
  });

  const { maxVal, yTicks } = useMemo(() => {
    let hi = referenceLineY && referenceLineY > 0 ? referenceLineY : 0;
    for (const d of data) {
      const v = getValue(d);
      if (v > hi) hi = v;
    }
    const ticks = computeNiceTicks(0, hi > 0 ? hi : 10, 5, false);
    const domainMax = ticks[ticks.length - 1] || 1;
    return { maxVal: domainMax, yTicks: ticks };
  }, [data, getValue, referenceLineY]);

  const rawRatios = useMemo(
    () => data.map((d) => Math.max(0, getValue(d)) / maxVal),
    [data, getValue, maxVal]
  );
  const animatedRatios = useAnimatedNumbers(rawRatios, 240, true);

  const peakIdx = useMemo(() => {
    if (!highlightPeak || data.length < 2) return null;
    let bestIdx = -1;
    let bestVal = 0;
    for (let i = 0; i < data.length; i += 1) {
      const v = Math.max(0, getValue(data[i]));
      if (v > 0 && v >= bestVal) {
        bestVal = v;
        bestIdx = i;
      }
    }
    return bestIdx >= 0 ? bestIdx : null;
  }, [highlightPeak, data, getValue]);

  const slotW = plotW / Math.max(1, data.length);
  const barW = Math.min(maxBarSize, Math.max(4, slotW * 0.68));
  const yToPx = (val: number) => baselineY - (Math.max(0, val) / maxVal) * plotH;
  const xTickIndices = useMemo(
    () => selectXAxisIndices(data.length, plotW, minTickGap),
    [data.length, plotW, minTickGap]
  );

  const activeItem = safeHoverIdx !== null ? data[safeHoverIdx] : undefined;
  const activeCenterX = safeHoverIdx !== null ? padLeft + safeHoverIdx * slotW + slotW / 2 : 0;

  return (
    <div
      ref={containerRef}
      className="svg-chart-root recharts-wrapper"
      data-elastic-ignore=""
      style={height !== undefined ? { height } : undefined}
      {...containerPointerProps}
    >
      <svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 ${width} ${chartHeight}`}
        className={`svg-chart-canvas${safeHoverIdx !== null ? ' has-hover' : ''}${
          onSelectIndex ? ' is-selectable' : ''
        }`}
        {...svgPointerProps}
      >
        {/* Horizontal dashed grid & Y labels */}
        {yTicks.map((tick) => {
          const y = yToPx(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={padLeft + plotW}
                y1={y}
                y2={y}
                stroke={CHART_COLORS.gridStroke}
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill={DEFAULT_TICK_FILL}
                fontSize={DEFAULT_FONT_SIZE}
                fontFamily={DEFAULT_FONT_FAMILY}
              >
                {yTickFormatter(tick)}
              </text>
            </g>
          );
        })}

        {/* Hover column highlight */}
        {safeHoverIdx !== null && activeItem !== undefined && (
          <rect
            x={0}
            y={padTop}
            width={slotW}
            height={plotH}
            fill="rgba(239, 238, 233, 0.04)"
            className="svg-chart-hover-col"
            style={{ transform: `translate3d(${padLeft + safeHoverIdx * slotW}px, 0, 0)` }}
            pointerEvents="none"
          />
        )}

        {/* Bars */}
        <g>
          {data.map((item, idx) => {
            const ratio = Math.max(0, animatedRatios[idx] ?? 0);
            const barH = ratio * plotH;
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const y = baselineY - barH;
            const fill = getBarColor
              ? getBarColor(item, idx, data.length)
              : idx === data.length - 1
                ? CHART_COLORS.accent
                : CHART_COLORS.barNeutral;
            const isHovered = safeHoverIdx === idx;
            const isSelected = selectedIndex === idx;
            const isPeak = peakIdx === idx && barH > 0;

            return (
              <g
                key={idx}
                className={`svg-chart-bar-slot${isHovered ? ' is-hovered' : ''}${
                  isSelected ? ' is-selected' : ''
                }`}
                pointerEvents="none"
              >
                {barH > 0 && (
                  <>
                    <path
                      d={buildRoundedTopRectPath(x, y, barW, barH, barRadius)}
                      fill={fill}
                      className="svg-chart-bar-enter"
                      style={{ '--bar-idx': idx } as React.CSSProperties}
                    />
                    {(isHovered || isSelected) && (
                      <line
                        x1={x + Math.min(barRadius, barW / 2)}
                        x2={x + barW - Math.min(barRadius, barW / 2)}
                        y1={y + 0.5}
                        y2={y + 0.5}
                        stroke={
                          isSelected ? 'var(--text-primary)' : 'rgba(245, 244, 240, 0.48)'
                        }
                        strokeWidth={isSelected ? 2 : 1}
                      />
                    )}
                    {isSelected && (
                      <path
                        d={buildRoundedTopRectPath(x - 1, y - 1, barW + 2, barH + 1, barRadius)}
                        fill="none"
                        stroke="var(--text-primary)"
                        strokeOpacity={0.78}
                        strokeWidth={1.25}
                      />
                    )}
                  </>
                )}
                {isPeak && (
                  <circle
                    cx={x + barW / 2}
                    cy={Math.max(padTop + 3, y - 6)}
                    r={2.5}
                    fill={CHART_COLORS.gold}
                    className="svg-chart-peak-ring"
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* Reference line */}
        {referenceLineY !== undefined && referenceLineY > 0 && (
          <g
            className="svg-chart-ref-group"
            style={{ transform: `translate3d(0, ${yToPx(referenceLineY)}px, 0)` }}
            pointerEvents="none"
          >
            <line
              x1={padLeft}
              x2={padLeft + plotW}
              y1={0}
              y2={0}
              stroke={referenceLineColor}
              strokeDasharray="4 4"
              strokeWidth={1.25}
            />
          </g>
        )}

        {/* X axis ticks */}
        {data.map((item, idx) => {
          if (!xTickIndices.has(idx)) return null;
          const cx = padLeft + idx * slotW + slotW / 2;
          return (
            <text
              key={idx}
              x={cx}
              y={baselineY + 17}
              textAnchor="middle"
              fill={DEFAULT_TICK_FILL}
              fontSize={DEFAULT_FONT_SIZE}
              fontFamily={DEFAULT_FONT_FAMILY}
            >
              {getLabel(item)}
            </text>
          );
        })}
      </svg>

      {safeHoverIdx !== null && activeItem !== undefined && renderTooltip && (
        <ChartTooltipOverlay
          x={activeCenterX}
          containerWidth={width}
          content={renderTooltip(activeItem, safeHoverIdx)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. SvgAreaChart (HeroTrendCard — acwr, ExerciseDetailModal)
// ---------------------------------------------------------------------------

export interface SvgAreaChartProps<T> {
  data: T[];
  height?: number;
  margin?: { top: number; right: number; left: number; bottom: number };
  yAxisWidth?: number;
  getLabel: (item: T) => string;
  getValue: (item: T) => number | null;
  getPointTone?: (item: T, index: number) => string;
  highlightPeak?: boolean;
  strokeColor?: string;
  fillColor?: string;
  fillOpacity?: number;
  useGradientFill?: boolean;
  yDomainMax?: (dataMax: number) => number;
  yTickFormatter?: (value: number) => string;
  allowYDecimals?: boolean;
  showDots?: boolean;
  connectNulls?: boolean;
  minTickGap?: number;
  referenceArea?: { y1: number; y2: number; fill: string; stroke?: string };
  referenceLineY?: number;
  referenceLineColor?: string;
  enableRangeCompare?: boolean;
  renderRangeTooltip?: (
    startItem: T,
    endItem: T,
    startIdx: number,
    endIdx: number
  ) => React.ReactNode;
  renderTooltip?: (item: T, index: number) => React.ReactNode;
}

export function SvgAreaChart<T>({
  data,
  height,
  margin = { top: 12, right: 12, left: 0, bottom: 0 },
  yAxisWidth = 42,
  getLabel,
  getValue,
  getPointTone,
  highlightPeak = false,
  strokeColor = CHART_COLORS.accent,
  fillColor = CHART_COLORS.accent,
  fillOpacity = 0.1,
  useGradientFill = false,
  yDomainMax,
  yTickFormatter = (v) => String(v),
  allowYDecimals = true,
  showDots = false,
  connectNulls = true,
  minTickGap = 44,
  referenceArea,
  referenceLineY,
  referenceLineColor = CHART_COLORS.warning,
  enableRangeCompare = false,
  renderRangeTooltip,
  renderTooltip,
}: SvgAreaChartProps<T>) {
  const gradId = useId();
  const rangeClipId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height: chartHeight } = useChartDimensions(containerRef, height, 520, 240);
  const [hasFinishedInitialDraw, setHasFinishedInitialDraw] = useState(() => shouldSkipMotion());

  useEffect(() => {
    if (hasFinishedInitialDraw) return undefined;
    const tid = window.setTimeout(() => setHasFinishedInitialDraw(true), 440);
    return () => window.clearTimeout(tid);
  }, [hasFinishedInitialDraw]);

  const padLeft = margin.left + yAxisWidth;
  const padRight = margin.right;
  const padTop = margin.top;
  const padBottom = margin.bottom + 24;
  const plotW = Math.max(10, width - padLeft - padRight);
  const plotH = Math.max(10, chartHeight - padTop - padBottom);
  const baselineY = padTop + plotH;

  const { safeHoverIdx, safeRangeSelection, svgPointerProps, containerPointerProps } =
    useChartPointerScrub({
      containerRef,
      count: data.length,
      padLeft,
      plotW,
      width,
      height: chartHeight,
      mode: 'point',
      enableRangeCompare,
    });

  const { maxVal, yTicks } = useMemo(() => {
    let rawMax = 0;
    for (const d of data) {
      const v = getValue(d);
      if (v !== null && Number.isFinite(v) && v > rawMax) rawMax = v;
    }
    let hi = yDomainMax ? yDomainMax(rawMax) : rawMax;
    if (referenceArea && referenceArea.y2 > hi) hi = referenceArea.y2;
    if (referenceLineY !== undefined && referenceLineY > hi) hi = referenceLineY;
    if (hi <= 0) hi = 1;
    const ticks = computeNiceTicks(0, hi, 5, allowYDecimals);
    const domainMax = ticks[ticks.length - 1] || hi;
    return { maxVal: domainMax, yTicks: ticks };
  }, [data, getValue, yDomainMax, referenceArea, referenceLineY, allowYDecimals]);

  const rawRatios = useMemo(
    () =>
      data.map((d) => {
        const v = getValue(d);
        return v !== null && Number.isFinite(v) ? Math.max(0, v) / maxVal : 0;
      }),
    [data, getValue, maxVal]
  );
  const animatedRatios = useAnimatedNumbers(rawRatios, 240);

  const validNormPoints = useMemo(() => {
    const out: Array<{ u: number; v: number }> = [];
    const denom = Math.max(1, data.length - 1);
    for (let i = 0; i < data.length; i += 1) {
      const val = getValue(data[i]);
      if (val !== null && Number.isFinite(val)) {
        out.push({ u: data.length <= 1 ? 0.5 : i / denom, v: rawRatios[i] ?? 0 });
      }
    }
    return out;
  }, [data, getValue, rawRatios]);

  const hasGaps = useMemo(() => {
    if (connectNulls) return false;
    let seenValid = false;
    let seenGapAfterValid = false;
    for (let i = 0; i < data.length; i += 1) {
      const v = getValue(data[i]);
      const valid = v !== null && Number.isFinite(v);
      if (valid) {
        if (seenGapAfterValid) return true;
        seenValid = true;
      } else if (seenValid) {
        seenGapAfterValid = true;
      }
    }
    return false;
  }, [connectNulls, data, getValue]);

  const morphCurve = useResampledAreaMorph(validNormPoints, !hasGaps, 250);

  const xForIndex = (idx: number) =>
    data.length <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (data.length - 1)) * plotW;
  const yToPx = (val: number) => baselineY - (Math.max(0, val) / maxVal) * plotH;
  const yForRatio = (ratio: number) => baselineY - Math.max(0, ratio) * plotH;

  const segments = useMemo(() => {
    if (morphCurve && !hasGaps) {
      const span = Math.max(0, morphCurve.uEnd - morphCurve.uStart);
      const count = morphCurve.values.length;
      return [
        morphCurve.values.map((v, idx) => {
          const u =
            count <= 1
              ? morphCurve.uStart
              : morphCurve.uStart + (idx / (count - 1)) * span;
          return { x: padLeft + u * plotW, y: yForRatio(v) };
        }),
      ];
    }
    const out: Point2D[][] = [];
    let current: Point2D[] = [];
    for (let i = 0; i < data.length; i += 1) {
      const v = getValue(data[i]);
      if (v === null || !Number.isFinite(v)) {
        if (!connectNulls && current.length > 0) {
          out.push(current);
          current = [];
        }
        continue;
      }
      current.push({ x: xForIndex(i), y: yForRatio(animatedRatios[i] ?? 0) });
    }
    if (current.length > 0) out.push(current);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [morphCurve, hasGaps, data, getValue, animatedRatios, connectNulls, padLeft, plotW, plotH, maxVal]);

  const peakIdx = useMemo(() => {
    if (!highlightPeak || data.length < 2) return null;
    let bestIdx = -1;
    let bestVal = 0;
    for (let i = 0; i < data.length; i += 1) {
      const v = getValue(data[i]);
      if (v !== null && Number.isFinite(v) && v > 0 && v >= bestVal) {
        bestVal = v;
        bestIdx = i;
      }
    }
    return bestIdx >= 0 ? bestIdx : null;
  }, [highlightPeak, data, getValue]);

  const xTickIndices = useMemo(
    () => selectXAxisIndices(data.length, plotW, minTickGap),
    [data.length, plotW, minTickGap]
  );

  const activeItem = safeHoverIdx !== null ? data[safeHoverIdx] : undefined;
  const activeVal = activeItem !== undefined ? getValue(activeItem) : null;
  const activeX = safeHoverIdx !== null ? xForIndex(safeHoverIdx) : 0;
  const activeY =
    safeHoverIdx !== null && activeVal !== null && Number.isFinite(activeVal)
      ? yForRatio(animatedRatios[safeHoverIdx] ?? 0)
      : 0;
  const activeTone =
    activeItem !== undefined && safeHoverIdx !== null && getPointTone
      ? getPointTone(activeItem, safeHoverIdx)
      : strokeColor;

  const rangeStartIdx = safeRangeSelection ? safeRangeSelection[0] : null;
  const rangeEndIdx = safeRangeSelection ? safeRangeSelection[1] : null;
  const rangeStartItem = rangeStartIdx !== null ? data[rangeStartIdx] : undefined;
  const rangeEndItem = rangeEndIdx !== null ? data[rangeEndIdx] : undefined;
  const isRangeActive =
    Boolean(enableRangeCompare && renderRangeTooltip && rangeStartIdx !== null && rangeEndIdx !== null) &&
    rangeStartItem !== undefined &&
    rangeEndItem !== undefined;
  const rangeStartX = rangeStartIdx !== null ? xForIndex(rangeStartIdx) : 0;
  const rangeEndX = rangeEndIdx !== null ? xForIndex(rangeEndIdx) : 0;
  const rangeStartVal = rangeStartItem !== undefined ? getValue(rangeStartItem) : null;
  const rangeEndVal = rangeEndItem !== undefined ? getValue(rangeEndItem) : null;
  const rangeStartY =
    rangeStartIdx !== null && rangeStartVal !== null && Number.isFinite(rangeStartVal)
      ? yForRatio(animatedRatios[rangeStartIdx] ?? 0)
      : 0;
  const rangeEndY =
    rangeEndIdx !== null && rangeEndVal !== null && Number.isFinite(rangeEndVal)
      ? yForRatio(animatedRatios[rangeEndIdx] ?? 0)
      : 0;

  return (
    <div
      ref={containerRef}
      className="svg-chart-root recharts-wrapper"
      data-elastic-ignore=""
      style={height !== undefined ? { height } : undefined}
      {...containerPointerProps}
    >
      <svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 ${width} ${chartHeight}`}
        className={`svg-chart-canvas${safeHoverIdx !== null ? ' has-hover' : ''}${
          isRangeActive ? ' has-range' : ''
        }`}
        {...svgPointerProps}
      >
        {(useGradientFill || isRangeActive) && (
          <defs>
            {useGradientFill && (
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={fillColor} stopOpacity={0.28} />
                <stop offset="95%" stopColor={fillColor} stopOpacity={0.02} />
              </linearGradient>
            )}
            {isRangeActive && (
              <clipPath id={rangeClipId}>
                <rect
                  x={rangeStartX}
                  y={padTop}
                  width={Math.max(1, rangeEndX - rangeStartX)}
                  height={plotH}
                />
              </clipPath>
            )}
          </defs>
        )}

        {/* Horizontal dashed grid & Y labels */}
        {yTicks.map((tick) => {
          const y = yToPx(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={padLeft + plotW}
                y1={y}
                y2={y}
                stroke={CHART_COLORS.gridStroke}
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill={DEFAULT_TICK_FILL}
                fontSize={DEFAULT_FONT_SIZE}
                fontFamily={DEFAULT_FONT_FAMILY}
              >
                {yTickFormatter(tick)}
              </text>
            </g>
          );
        })}

        {/* Optional reference area (e.g. ACWR optimal band) */}
        {referenceArea && (
          <rect
            x={padLeft}
            y={yToPx(referenceArea.y2)}
            width={plotW}
            height={Math.max(0, yToPx(referenceArea.y1) - yToPx(referenceArea.y2))}
            fill={referenceArea.fill}
            stroke={referenceArea.stroke}
            strokeOpacity={0.6}
          />
        )}

        {/* Optional reference line */}
        {referenceLineY !== undefined && (
          <g
            className="svg-chart-ref-group"
            style={{ transform: `translate3d(0, ${yToPx(referenceLineY)}px, 0)` }}
            pointerEvents="none"
          >
            <line
              x1={padLeft}
              x2={padLeft + plotW}
              y1={0}
              y2={0}
              stroke={referenceLineColor}
              strokeDasharray="4 4"
              strokeWidth={1.25}
            />
          </g>
        )}

        {/* Area & Line segments */}
        <g opacity={isRangeActive ? 0.24 : 1}>
          {segments.map((seg, idx) => (
            <g key={idx}>
              <path
                d={buildAreaPath(seg, baselineY)}
                fill={useGradientFill ? `url(#${gradId})` : fillColor}
                fillOpacity={useGradientFill ? 1 : fillOpacity}
                className={!hasFinishedInitialDraw ? 'svg-chart-area-fade' : undefined}
              />
              <path
                d={buildMonotonePath(seg)}
                fill="none"
                stroke={strokeColor}
                strokeWidth={2}
                pathLength={!hasFinishedInitialDraw ? 1 : undefined}
                className={!hasFinishedInitialDraw ? 'svg-chart-line-draw' : undefined}
              />
              {!hasFinishedInitialDraw && (
                <path
                  d={buildMonotonePath(seg)}
                  fill="none"
                  stroke="rgba(245, 244, 240, 0.72)"
                  strokeWidth={1.6}
                  pathLength={1}
                  className="svg-chart-line-laser"
                  pointerEvents="none"
                />
              )}
              {((showDots && !morphCurve) || seg.length === 1) &&
                seg.map((pt, pIdx) => (
                  <circle
                    key={pIdx}
                    cx={pt.x}
                    cy={pt.y}
                    r={seg.length === 1 ? 3.5 : 3}
                    fill={strokeColor}
                    className={!hasFinishedInitialDraw ? 'svg-chart-dot-pop' : undefined}
                    style={{ '--dot-idx': pIdx } as React.CSSProperties}
                  />
                ))}
            </g>
          ))}
        </g>

        {/* Illuminated range-comparison slice */}
        {isRangeActive && (
          <g pointerEvents="none">
            <rect
              x={rangeStartX}
              y={padTop}
              width={Math.max(1, rangeEndX - rangeStartX)}
              height={plotH}
              fill={strokeColor}
              fillOpacity={0.08}
            />
            <g clipPath={`url(#${rangeClipId})`}>
              {segments.map((seg, idx) => (
                <g key={`rc-${idx}`}>
                  <path
                    d={buildAreaPath(seg, baselineY)}
                    fill={useGradientFill ? `url(#${gradId})` : fillColor}
                    fillOpacity={useGradientFill ? 1 : fillOpacity * 1.4}
                  />
                  <path
                    d={buildMonotonePath(seg)}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={2.4}
                  />
                </g>
              ))}
            </g>
            <line
              x1={rangeStartX}
              x2={rangeStartX}
              y1={padTop}
              y2={baselineY}
              stroke="rgba(245, 244, 240, 0.42)"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            <line
              x1={rangeEndX}
              x2={rangeEndX}
              y1={padTop}
              y2={baselineY}
              stroke="rgba(245, 244, 240, 0.42)"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            <line
              x1={rangeStartX}
              x2={rangeEndX}
              y1={padTop + 2}
              y2={padTop + 2}
              stroke="var(--text-primary)"
              strokeWidth={1.5}
              strokeOpacity={0.65}
            />
            {rangeStartVal !== null && Number.isFinite(rangeStartVal) && (
              <g style={{ transform: `translate3d(${rangeStartX}px, ${rangeStartY}px, 0)` }}>
                <circle cx={0} cy={0} r={4.25} fill="var(--bg-surface)" stroke={strokeColor} strokeWidth={2} />
              </g>
            )}
            {rangeEndVal !== null && Number.isFinite(rangeEndVal) && (
              <g style={{ transform: `translate3d(${rangeEndX}px, ${rangeEndY}px, 0)` }}>
                <circle cx={0} cy={0} r={7.5} fill={strokeColor} fillOpacity={0.22} />
                <circle cx={0} cy={0} r={4.25} fill="var(--bg-surface)" stroke={strokeColor} strokeWidth={2} />
              </g>
            )}
          </g>
        )}

        {/* Persistent peak / PR reticle ring */}
        {peakIdx !== null && (
          <circle
            cx={xForIndex(peakIdx)}
            cy={yForRatio(animatedRatios[peakIdx] ?? 0)}
            r={5.5}
            fill="none"
            stroke={CHART_COLORS.gold}
            strokeWidth={1.5}
            className="svg-chart-peak-ring"
            pointerEvents="none"
          />
        )}

        {/* Hover crosshair & dual-ring active marker */}
        {safeHoverIdx !== null && activeItem !== undefined && (
          <g pointerEvents="none">
            <g
              className="svg-chart-cursor-line"
              style={{ transform: `translate3d(${activeX}px, 0, 0)` }}
            >
              <line
                x1={0}
                x2={0}
                y1={padTop}
                y2={baselineY}
                stroke="rgba(239, 238, 233, 0.2)"
                strokeWidth={1}
              />
            </g>
            {activeVal !== null && Number.isFinite(activeVal) && (
              <g
                className="svg-chart-active-marker"
                style={{ transform: `translate3d(${activeX}px, ${activeY}px, 0)` }}
              >
                <circle cx={0} cy={0} r={8.5} fill={activeTone} fillOpacity={0.22} />
                <circle
                  cx={0}
                  cy={0}
                  r={4.5}
                  fill="var(--bg-surface)"
                  stroke={activeTone}
                  strokeWidth={2.25}
                />
              </g>
            )}
          </g>
        )}

        {/* X axis ticks */}
        {data.map((item, idx) => {
          if (!xTickIndices.has(idx)) return null;
          return (
            <text
              key={idx}
              x={xForIndex(idx)}
              y={baselineY + 17}
              textAnchor="middle"
              fill={DEFAULT_TICK_FILL}
              fontSize={DEFAULT_FONT_SIZE}
              fontFamily={DEFAULT_FONT_FAMILY}
            >
              {getLabel(item)}
            </text>
          );
        })}
      </svg>

      {isRangeActive &&
      rangeStartItem !== undefined &&
      rangeEndItem !== undefined &&
      rangeStartIdx !== null &&
      rangeEndIdx !== null &&
      renderRangeTooltip ? (
        <ChartTooltipOverlay
          x={(rangeStartX + rangeEndX) / 2}
          containerWidth={width}
          content={renderRangeTooltip(rangeStartItem, rangeEndItem, rangeStartIdx, rangeEndIdx)}
        />
      ) : (
        safeHoverIdx !== null &&
        activeItem !== undefined &&
        renderTooltip && (
          <ChartTooltipOverlay
            x={activeX}
            containerWidth={width}
            content={renderTooltip(activeItem, safeHoverIdx)}
          />
        )
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. SvgComposedBarLineChart (HeroTrendCard — volume_rpe)
// ---------------------------------------------------------------------------

export interface SvgComposedBarLineChartProps<T> {
  data: T[];
  height?: number;
  margin?: { top: number; right: number; left: number; bottom: number };
  leftAxisWidth?: number;
  rightAxisWidth?: number;
  getLabel: (item: T) => string;
  getBarValue: (item: T) => number;
  getLineValue: (item: T) => number | null;
  barColor?: string;
  lineColor?: string;
  maxBarSize?: number;
  rightDomainMax?: number;
  rightTicks?: number[];
  minTickGap?: number;
  selectedIndex?: number | null;
  onSelectIndex?: (index: number | null) => void;
  renderTooltip?: (item: T, index: number) => React.ReactNode;
}

export function SvgComposedBarLineChart<T>({
  data,
  height,
  margin = { top: 12, right: 4, left: 0, bottom: 0 },
  leftAxisWidth = 44,
  rightAxisWidth = 34,
  getLabel,
  getBarValue,
  getLineValue,
  barColor = CHART_COLORS.barNeutral,
  lineColor = CHART_COLORS.accent,
  maxBarSize = 34,
  rightDomainMax = 10,
  rightTicks = [2, 4, 6, 8, 10],
  minTickGap = 42,
  selectedIndex = null,
  onSelectIndex,
  renderTooltip,
}: SvgComposedBarLineChartProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height: chartHeight } = useChartDimensions(containerRef, height, 520, 250);

  const padLeft = margin.left + leftAxisWidth;
  const padRight = margin.right + rightAxisWidth;
  const padTop = margin.top;
  const padBottom = margin.bottom + 24;
  const plotW = Math.max(10, width - padLeft - padRight);
  const plotH = Math.max(10, chartHeight - padTop - padBottom);
  const baselineY = padTop + plotH;

  const handleTapSlot = useCallback(
    (idx: number) => {
      if (!onSelectIndex) return;
      triggerHaptic('selection');
      onSelectIndex(selectedIndex === idx ? null : idx);
    },
    [onSelectIndex, selectedIndex]
  );

  const { safeHoverIdx, svgPointerProps, containerPointerProps } = useChartPointerScrub({
    containerRef,
    count: data.length,
    padLeft,
    plotW,
    width,
    height: chartHeight,
    mode: 'slot',
    onTapSlot: onSelectIndex ? handleTapSlot : undefined,
  });

  const { leftMax, leftTicks } = useMemo(() => {
    let hi = 0;
    for (const d of data) {
      const v = getBarValue(d);
      if (v > hi) hi = v;
    }
    const ticks = computeNiceTicks(0, hi > 0 ? hi : 60, 5, false);
    return { leftMax: ticks[ticks.length - 1] || 1, leftTicks: ticks };
  }, [data, getBarValue]);

  const rawBarRatios = useMemo(
    () => data.map((d) => Math.max(0, getBarValue(d)) / leftMax),
    [data, getBarValue, leftMax]
  );
  const rawLineRatios = useMemo(
    () =>
      data.map((d) => {
        const v = getLineValue(d);
        return v !== null && Number.isFinite(v) ? Math.max(0, v) / rightDomainMax : 0;
      }),
    [data, getLineValue, rightDomainMax]
  );
  const animatedBarRatios = useAnimatedNumbers(rawBarRatios, 240, true);
  const animatedLineRatios = useAnimatedNumbers(rawLineRatios, 240, true);

  const slotW = plotW / Math.max(1, data.length);
  const barW = Math.min(maxBarSize, Math.max(4, slotW * 0.62));
  const leftY = (v: number) => baselineY - (Math.max(0, v) / leftMax) * plotH;
  const rightY = (v: number) => baselineY - (Math.max(0, v) / rightDomainMax) * plotH;

  const linePoints = useMemo(() => {
    const pts: Point2D[] = [];
    for (let i = 0; i < data.length; i += 1) {
      const v = getLineValue(data[i]);
      if (v !== null && Number.isFinite(v)) {
        pts.push({
          x: padLeft + i * slotW + slotW / 2,
          y: baselineY - Math.max(0, animatedLineRatios[i] ?? 0) * plotH,
        });
      }
    }
    return pts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, getLineValue, animatedLineRatios, padLeft, slotW, plotH, baselineY]);

  const xTickIndices = useMemo(
    () => selectXAxisIndices(data.length, plotW, minTickGap),
    [data.length, plotW, minTickGap]
  );

  const activeItem = safeHoverIdx !== null ? data[safeHoverIdx] : undefined;
  const activeCenterX = safeHoverIdx !== null ? padLeft + safeHoverIdx * slotW + slotW / 2 : 0;
  const activeLineVal = activeItem !== undefined ? getLineValue(activeItem) : null;
  const activeLineY =
    safeHoverIdx !== null && activeLineVal !== null && Number.isFinite(activeLineVal)
      ? baselineY - Math.max(0, animatedLineRatios[safeHoverIdx] ?? 0) * plotH
      : 0;

  return (
    <div
      ref={containerRef}
      className="svg-chart-root recharts-wrapper"
      data-elastic-ignore=""
      style={height !== undefined ? { height } : undefined}
      {...containerPointerProps}
    >
      <svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 ${width} ${chartHeight}`}
        className={`svg-chart-canvas${safeHoverIdx !== null ? ' has-hover' : ''}${
          onSelectIndex ? ' is-selectable' : ''
        }`}
        {...svgPointerProps}
      >
        {/* Grid & left Y axis */}
        {leftTicks.map((tick) => {
          const y = leftY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={padLeft + plotW}
                y1={y}
                y2={y}
                stroke={CHART_COLORS.gridStroke}
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill={DEFAULT_TICK_FILL}
                fontSize={DEFAULT_FONT_SIZE}
                fontFamily={DEFAULT_FONT_FAMILY}
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Right Y axis */}
        {rightTicks.map((tick) => (
          <text
            key={tick}
            x={padLeft + plotW + 8}
            y={rightY(tick) + 4}
            textAnchor="start"
            fill={DEFAULT_TICK_FILL}
            fontSize={DEFAULT_FONT_SIZE}
            fontFamily={DEFAULT_FONT_FAMILY}
          >
            {tick}
          </text>
        ))}

        {/* Hover column */}
        {safeHoverIdx !== null && activeItem !== undefined && (
          <rect
            x={0}
            y={padTop}
            width={slotW}
            height={plotH}
            fill="rgba(239, 238, 233, 0.04)"
            className="svg-chart-hover-col"
            style={{ transform: `translate3d(${padLeft + safeHoverIdx * slotW}px, 0, 0)` }}
            pointerEvents="none"
          />
        )}

        {/* Bars */}
        <g>
          {data.map((_item, idx) => {
            const barH = Math.max(0, animatedBarRatios[idx] ?? 0) * plotH;
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const y = baselineY - barH;
            const isHovered = safeHoverIdx === idx;
            const isSelected = selectedIndex === idx;
            return (
              <g
                key={idx}
                className={`svg-chart-bar-slot${isHovered ? ' is-hovered' : ''}${
                  isSelected ? ' is-selected' : ''
                }`}
                pointerEvents="none"
              >
                {barH > 0 && (
                  <>
                    <path
                      d={buildRoundedTopRectPath(x, y, barW, barH, 4)}
                      fill={barColor}
                      className="svg-chart-bar-enter"
                      style={{ '--bar-idx': idx } as React.CSSProperties}
                    />
                    {(isHovered || isSelected) && (
                      <line
                        x1={x + Math.min(4, barW / 2)}
                        x2={x + barW - Math.min(4, barW / 2)}
                        y1={y + 0.5}
                        y2={y + 0.5}
                        stroke={
                          isSelected ? 'var(--text-primary)' : 'rgba(245, 244, 240, 0.48)'
                        }
                        strokeWidth={isSelected ? 2 : 1}
                      />
                    )}
                    {isSelected && (
                      <path
                        d={buildRoundedTopRectPath(x - 1, y - 1, barW + 2, barH + 1, 4)}
                        fill="none"
                        stroke="var(--text-primary)"
                        strokeOpacity={0.78}
                        strokeWidth={1.25}
                      />
                    )}
                  </>
                )}
              </g>
            );
          })}
        </g>

        {/* Overlay Line */}
        {linePoints.length > 0 && (
          <g key={`l-${data.length}`} pointerEvents="none">
            <path
              d={buildMonotonePath(linePoints)}
              fill="none"
              stroke={lineColor}
              strokeWidth={2}
              pathLength={1}
              className="svg-chart-line-draw"
            />
            {linePoints.map((pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={3}
                fill={lineColor}
                className="svg-chart-dot-pop"
                style={{ '--dot-idx': idx } as React.CSSProperties}
              />
            ))}
          </g>
        )}

        {/* Active line marker */}
        {safeHoverIdx !== null &&
          activeItem !== undefined &&
          activeLineVal !== null &&
          Number.isFinite(activeLineVal) && (
            <g
              className="svg-chart-active-marker"
              style={{ transform: `translate3d(${activeCenterX}px, ${activeLineY}px, 0)` }}
              pointerEvents="none"
            >
              <circle cx={0} cy={0} r={8} fill={lineColor} fillOpacity={0.22} />
              <circle
                cx={0}
                cy={0}
                r={4.25}
                fill="var(--bg-surface)"
                stroke={lineColor}
                strokeWidth={2}
              />
            </g>
          )}

        {/* X axis ticks */}
        {data.map((item, idx) => {
          if (!xTickIndices.has(idx)) return null;
          return (
            <text
              key={idx}
              x={padLeft + idx * slotW + slotW / 2}
              y={baselineY + 17}
              textAnchor="middle"
              fill={DEFAULT_TICK_FILL}
              fontSize={DEFAULT_FONT_SIZE}
              fontFamily={DEFAULT_FONT_FAMILY}
            >
              {getLabel(item)}
            </text>
          );
        })}
      </svg>

      {safeHoverIdx !== null && activeItem !== undefined && renderTooltip && (
        <ChartTooltipOverlay
          x={activeCenterX}
          containerWidth={width}
          content={renderTooltip(activeItem, safeHoverIdx)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. SvgStackedBarChart (StrengthTrendsSection)
// ---------------------------------------------------------------------------

export interface StackedSeriesDef<T> {
  key: string;
  color: string;
  getValue: (item: T) => number;
}

export interface SvgStackedBarChartProps<T> {
  data: T[];
  series: StackedSeriesDef<T>[];
  height?: number;
  margin?: { top: number; right: number; left: number; bottom: number };
  yAxisWidth?: number;
  getLabel: (item: T) => string;
  isCurrentItem?: (item: T) => boolean;
  yTickFormatter?: (value: number) => string;
  maxBarSize?: number;
  referenceLineY?: number;
  referenceLineLabel?: string;
  selectedIndex?: number | null;
  onSelectIndex?: (index: number | null) => void;
  renderTooltip?: (item: T, index: number) => React.ReactNode;
}

export function SvgStackedBarChart<T>({
  data,
  series,
  height = 216,
  margin = { top: 14, right: 12, left: 0, bottom: 0 },
  yAxisWidth = 44,
  getLabel,
  isCurrentItem,
  yTickFormatter = (v) => String(v),
  maxBarSize = 34,
  referenceLineY,
  referenceLineLabel,
  selectedIndex = null,
  onSelectIndex,
  renderTooltip,
}: SvgStackedBarChartProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width } = useChartDimensions(containerRef, undefined, 520, 240);

  const padLeft = margin.left + yAxisWidth;
  const padRight = margin.right;
  const padTop = margin.top;
  const padBottom = margin.bottom + 24;
  const plotW = Math.max(10, width - padLeft - padRight);
  const plotH = Math.max(10, height - padTop - padBottom);
  const baselineY = padTop + plotH;

  const handleTapSlot = useCallback(
    (idx: number) => {
      if (!onSelectIndex) return;
      triggerHaptic('selection');
      onSelectIndex(selectedIndex === idx ? null : idx);
    },
    [onSelectIndex, selectedIndex]
  );

  const { safeHoverIdx, svgPointerProps, containerPointerProps } = useChartPointerScrub({
    containerRef,
    count: data.length,
    padLeft,
    plotW,
    width,
    height,
    mode: 'slot',
    onTapSlot: onSelectIndex ? handleTapSlot : undefined,
  });

  const { maxVal, yTicks } = useMemo(() => {
    let hi = referenceLineY && referenceLineY > 0 ? referenceLineY : 0;
    for (const d of data) {
      let sum = 0;
      for (const s of series) {
        sum += Math.max(0, s.getValue(d));
      }
      if (sum > hi) hi = sum;
    }
    const ticks = computeNiceTicks(0, hi > 0 ? hi : 4, 5, false);
    return { maxVal: ticks[ticks.length - 1] || 1, yTicks: ticks };
  }, [data, series, referenceLineY]);

  const rawTotalRatios = useMemo(
    () =>
      data.map((d) => {
        let sum = 0;
        for (const s of series) {
          sum += Math.max(0, s.getValue(d));
        }
        return sum / maxVal;
      }),
    [data, series, maxVal]
  );
  const animatedTotalRatios = useAnimatedNumbers(rawTotalRatios, 240);

  const slotW = plotW / Math.max(1, data.length);
  const barW = Math.min(maxBarSize, Math.max(4, slotW * 0.66));
  const yToPx = (val: number) => baselineY - (Math.max(0, val) / maxVal) * plotH;
  const xTickIndices = useMemo(
    () => selectXAxisIndices(data.length, plotW, 38),
    [data.length, plotW]
  );

  const activeItem = safeHoverIdx !== null ? data[safeHoverIdx] : undefined;
  const activeCenterX = safeHoverIdx !== null ? padLeft + safeHoverIdx * slotW + slotW / 2 : 0;
  const refLineY = referenceLineY !== undefined && referenceLineY > 0 ? yToPx(referenceLineY) : 0;
  const refLabelOffsetY = refLineY - 5 < padTop + 9 ? 11 : -5;

  return (
    <div
      ref={containerRef}
      className="svg-chart-root recharts-wrapper"
      data-elastic-ignore=""
      style={{ height }}
      {...containerPointerProps}
    >
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={`svg-chart-canvas${safeHoverIdx !== null ? ' has-hover' : ''}${
          onSelectIndex ? ' is-selectable' : ''
        }`}
        {...svgPointerProps}
      >
        {/* Grid & Y labels */}
        {yTicks.map((tick) => {
          const y = yToPx(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={padLeft + plotW}
                y1={y}
                y2={y}
                stroke={CHART_COLORS.gridStroke}
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill={DEFAULT_TICK_FILL}
                fontSize={DEFAULT_FONT_SIZE}
                fontFamily={DEFAULT_FONT_FAMILY}
              >
                {yTickFormatter(tick)}
              </text>
            </g>
          );
        })}

        {/* Hover column */}
        {safeHoverIdx !== null && activeItem !== undefined && (
          <rect
            x={0}
            y={padTop}
            width={slotW}
            height={plotH}
            fill="rgba(255, 255, 255, 0.04)"
            className="svg-chart-hover-col"
            style={{ transform: `translate3d(${padLeft + safeHoverIdx * slotW}px, 0, 0)` }}
            pointerEvents="none"
          />
        )}

        {/* Stacked bars */}
        <g key={`sb-${data.length}`}>
          {data.map((item, idx) => {
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const isCurrent = Boolean(isCurrentItem?.(item));
            const isHovered = safeHoverIdx === idx;
            const isSelected = selectedIndex === idx;
            const positiveSegments = series
              .map((s) => ({ key: s.key, color: s.color, value: Math.max(0, s.getValue(item)) }))
              .filter((seg) => seg.value > 0);
            const rawTotalRatio = rawTotalRatios[idx] ?? 0;
            const scaleFactor =
              rawTotalRatio > 0 ? Math.max(0, animatedTotalRatios[idx] ?? rawTotalRatio) / rawTotalRatio : 0;

            let runningVal = 0;
            return (
              <g
                key={idx}
                className={`svg-chart-bar-slot${isHovered ? ' is-hovered' : ''}${
                  isSelected ? ' is-selected' : ''
                }`}
                pointerEvents="none"
              >
                <g
                  className="svg-chart-bar-enter"
                  style={{ '--bar-idx': idx } as React.CSSProperties}
                >
                  {positiveSegments.map((seg, sIdx) => {
                    const scaledVal = seg.value * scaleFactor;
                    const segBottomY = yToPx(runningVal);
                    runningVal += scaledVal;
                    const segTopY = yToPx(runningVal);
                    const segH = Math.max(0, segBottomY - segTopY);
                    if (segH <= 0) return null;
                    const isTop = sIdx === positiveSegments.length - 1;
                    const path = buildRoundedTopRectPath(x, segTopY, barW, segH, isTop ? 3 : 0);

                    if (isCurrent) {
                      return (
                        <path
                          key={seg.key}
                          d={path}
                          fill={seg.color}
                          fillOpacity={0.28}
                          stroke={seg.color}
                          strokeOpacity={0.78}
                          strokeWidth={1}
                          strokeDasharray="3 2"
                        />
                      );
                    }

                    return (
                      <g key={seg.key}>
                        <path d={path} fill={seg.color} fillOpacity={0.86} />
                        {isTop && (
                          <line
                            x1={x + 0.5}
                            x2={x + barW - 0.5}
                            y1={segTopY + 0.5}
                            y2={segTopY + 0.5}
                            stroke={
                              isHovered ? 'rgba(245, 244, 240, 0.52)' : 'rgba(255, 255, 255, 0.28)'
                            }
                            strokeWidth={1}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              </g>
            );
          })}
        </g>

        {/* Average reference line */}
        {referenceLineY !== undefined && referenceLineY > 0 && (
          <g
            className="svg-chart-ref-group"
            style={{ transform: `translate3d(0, ${refLineY}px, 0)` }}
            pointerEvents="none"
          >
            <line
              x1={padLeft}
              x2={padLeft + plotW}
              y1={0}
              y2={0}
              stroke="rgba(244, 244, 242, 0.34)"
              strokeDasharray="4 4"
              strokeWidth={1.25}
            />
            {referenceLineLabel && (
              <text
                x={padLeft + plotW - 2}
                y={refLabelOffsetY}
                textAnchor="end"
                fill="rgba(244, 244, 242, 0.62)"
                fontSize={10}
                fontFamily={DEFAULT_FONT_FAMILY}
              >
                {referenceLineLabel}
              </text>
            )}
          </g>
        )}

        {/* X labels */}
        {data.map((item, idx) => {
          if (!xTickIndices.has(idx)) return null;
          return (
            <text
              key={idx}
              x={padLeft + idx * slotW + slotW / 2}
              y={baselineY + 17}
              textAnchor="middle"
              fill={DEFAULT_TICK_FILL}
              fontSize={DEFAULT_FONT_SIZE}
              fontFamily={DEFAULT_FONT_FAMILY}
            >
              {getLabel(item)}
            </text>
          );
        })}
      </svg>

      {safeHoverIdx !== null && activeItem !== undefined && renderTooltip && (
        <ChartTooltipOverlay
          x={activeCenterX}
          containerWidth={width}
          content={renderTooltip(activeItem, safeHoverIdx)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. SvgRadarChart (TrainingDistributionCard — desktop)
// ---------------------------------------------------------------------------

export interface SvgRadarChartProps<T> {
  data: T[];
  height?: number;
  getLabel: (item: T) => string;
  getValue: (item: T) => number;
  labelFormatter?: (label: string) => string;
  strokeColor?: string;
  fillColor?: string;
  fillOpacity?: number;
  renderTooltip?: (item: T, index: number) => React.ReactNode;
}

export function SvgRadarChart<T>({
  data,
  height,
  getLabel,
  getValue,
  labelFormatter = (l) => l,
  strokeColor = CHART_COLORS.accent,
  fillColor = CHART_COLORS.accent,
  fillOpacity = 0.18,
  renderTooltip,
}: SvgRadarChartProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height: chartHeight } = useChartDimensions(containerRef, height, 360, 260);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [touchPinned, setTouchPinned] = useState(false);
  const count = data.length;

  useEffect(() => {
    setHoverIdx(null);
    setTouchPinned(false);
  }, [count]);

  useEffect(() => {
    if (!touchPinned || hoverIdx === null) return undefined;
    const handleOutside = (e: PointerEvent) => {
      const container = containerRef.current;
      if (container && !container.contains(e.target as Node)) {
        setTouchPinned(false);
        setHoverIdx(null);
      }
    };
    document.addEventListener('pointerdown', handleOutside, { passive: true });
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [touchPinned, hoverIdx]);

  const cx = width / 2;
  const cy = chartHeight / 2;
  const radius = Math.max(36, Math.min(width - 130, chartHeight - 52) / 2);

  const maxVal = useMemo(() => {
    let hi = 0;
    for (const d of data) {
      const v = getValue(d);
      if (v > hi) hi = v;
    }
    return hi > 0 ? hi : 1;
  }, [data, getValue]);

  const rawRatios = useMemo(
    () => data.map((d) => Math.max(0, getValue(d)) / maxVal),
    [data, getValue, maxVal]
  );
  const animatedRatios = useAnimatedNumbers(rawRatios, 240);

  const angleFor = (idx: number) => -Math.PI / 2 + (idx * 2 * Math.PI) / Math.max(1, count);
  const vertex = (idx: number, r: number): Point2D => {
    const a = angleFor(idx);
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const vertices = data.map((_, idx) => vertex(idx, Math.max(0, animatedRatios[idx] ?? 0) * radius));
  const polygonPoints = vertices.map((pt) => `${pt.x},${pt.y}`).join(' ');

  const activeItem = hoverIdx !== null ? data[hoverIdx] : undefined;
  const activePt = hoverIdx !== null && activeItem !== undefined ? vertices[hoverIdx] ?? null : null;

  return (
    <div
      ref={containerRef}
      className="svg-chart-root recharts-wrapper"
      data-elastic-ignore=""
      style={height !== undefined ? { height } : undefined}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'touch') {
          setHoverIdx(null);
        }
      }}
    >
      <svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 ${width} ${chartHeight}`}
        className="svg-chart-canvas"
      >
        {/* Concentric polar grid rings */}
        {rings.map((ratio) => {
          const pts = data
            .map((_, idx) => {
              const p = vertex(idx, radius * ratio);
              return `${p.x},${p.y}`;
            })
            .join(' ');
          return (
            <polygon
              key={ratio}
              points={pts}
              fill="none"
              stroke={CHART_COLORS.polarGridStroke}
            />
          );
        })}

        {/* Radial spokes & labels */}
        {data.map((item, idx) => {
          const outer = vertex(idx, radius);
          const labelPt = vertex(idx, radius + 14);
          const angle = angleFor(idx);
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const anchor = cos > 0.25 ? 'start' : cos < -0.25 ? 'end' : 'middle';
          const dy = sin > 0.5 ? 10 : sin < -0.5 ? -2 : 4;
          const rawLabel = getLabel(item);

          return (
            <g
              key={idx}
              onPointerEnter={(e) => {
                if (e.pointerType !== 'touch') setHoverIdx(idx);
              }}
              onPointerMove={(e) => {
                if (e.pointerType !== 'touch') setHoverIdx(idx);
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') {
                  if (touchPinned && hoverIdx === idx) {
                    setTouchPinned(false);
                    setHoverIdx(null);
                  } else {
                    setTouchPinned(true);
                    setHoverIdx(idx);
                  }
                } else {
                  setHoverIdx(idx);
                }
              }}
            >
              <line
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke={CHART_COLORS.polarGridStroke}
              />
              <circle cx={outer.x} cy={outer.y} r={18} fill="transparent" />
              <text
                x={labelPt.x}
                y={labelPt.y + dy}
                textAnchor={anchor}
                fill={CHART_COLORS.labelText}
                fontSize={11}
              >
                {labelFormatter(rawLabel)}
              </text>
            </g>
          );
        })}

        {/* Data polygon */}
        {count >= 3 && (
          <g key={`r-${data.length}`} pointerEvents="none" className="svg-chart-radar-enter">
            <polygon
              points={polygonPoints}
              stroke={strokeColor}
              strokeWidth={1.75}
              fill={fillColor}
              fillOpacity={fillOpacity}
            />
            {vertices.map((pt, idx) => (
              <circle key={idx} cx={pt.x} cy={pt.y} r={2.75} fill={strokeColor} />
            ))}
          </g>
        )}

        {/* Active vertex dual-ring halo */}
        {activePt && (
          <g
            className="svg-chart-active-marker"
            style={{ transform: `translate3d(${activePt.x}px, ${activePt.y}px, 0)` }}
            pointerEvents="none"
          >
            <circle cx={0} cy={0} r={8.5} fill={strokeColor} fillOpacity={0.22} />
            <circle
              cx={0}
              cy={0}
              r={4.25}
              fill="var(--bg-surface)"
              stroke={strokeColor}
              strokeWidth={2}
            />
          </g>
        )}
      </svg>

      {hoverIdx !== null && activeItem !== undefined && activePt && renderTooltip && (
        <ChartTooltipOverlay
          x={activePt.x}
          containerWidth={width}
          content={renderTooltip(activeItem, hoverIdx)}
        />
      )}
    </div>
  );
}
