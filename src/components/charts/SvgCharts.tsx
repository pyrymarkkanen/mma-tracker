import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CHART_AXIS_TICK, CHART_COLORS } from '../../utils/chartTheme';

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
  if (content === null || content === undefined || content === false) return null;
  const clampedPct = Math.min(82, Math.max(18, (x / Math.max(1, containerWidth)) * 100));
  const alignRight = x > containerWidth * 0.62;
  return (
    <div
      className={`svg-chart-tooltip${alignRight ? ' is-right' : ''}`}
      style={{ left: `${clampedPct}%` }}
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
  renderTooltip,
}: SvgBarChartProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height: chartHeight } = useChartDimensions(containerRef, height, 520, 250);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const padLeft = margin.left + yAxisWidth;
  const padRight = margin.right;
  const padTop = margin.top;
  const padBottom = margin.bottom + 24;
  const plotW = Math.max(10, width - padLeft - padRight);
  const plotH = Math.max(10, chartHeight - padTop - padBottom);
  const baselineY = padTop + plotH;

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

  const slotW = plotW / Math.max(1, data.length);
  const barW = Math.min(maxBarSize, Math.max(4, slotW * 0.68));
  const yToPx = (val: number) => baselineY - (Math.max(0, val) / maxVal) * plotH;
  const xTickIndices = useMemo(
    () => selectXAxisIndices(data.length, plotW, minTickGap),
    [data.length, plotW, minTickGap]
  );

  const safeHoverIdx = hoverIdx !== null && hoverIdx < data.length ? hoverIdx : null;
  const activeItem = safeHoverIdx !== null ? data[safeHoverIdx] : undefined;
  const activeCenterX = safeHoverIdx !== null ? padLeft + safeHoverIdx * slotW + slotW / 2 : 0;

  useEffect(() => {
    setHoverIdx(null);
  }, [data.length]);

  return (
    <div
      ref={containerRef}
      className="svg-chart-root recharts-wrapper"
      data-elastic-ignore=""
      style={height !== undefined ? { height } : undefined}
      onPointerLeave={() => setHoverIdx(null)}
    >
      <svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 ${width} ${chartHeight}`}
        className="svg-chart-canvas"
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
            x={padLeft + safeHoverIdx * slotW}
            y={padTop}
            width={slotW}
            height={plotH}
            fill="rgba(239, 238, 233, 0.04)"
          />
        )}

        {/* Bars */}
        <g key={`${data.length}-${data[0] ? getLabel(data[0]) : ''}-${data.length > 0 ? getLabel(data[data.length - 1]) : ''}`}>
          {data.map((item, idx) => {
            const val = Math.max(0, getValue(item));
            const barH = (val / maxVal) * plotH;
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const y = baselineY - barH;
            const fill = getBarColor
              ? getBarColor(item, idx, data.length)
              : idx === data.length - 1
                ? CHART_COLORS.accent
                : CHART_COLORS.barNeutral;

            return (
              <g
                key={idx}
                onPointerEnter={() => setHoverIdx(idx)}
                onPointerMove={() => setHoverIdx(idx)}
              >
                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                />
                {barH > 0 && (
                  <path
                    d={buildRoundedTopRectPath(x, y, barW, barH, barRadius)}
                    fill={fill}
                    className="svg-chart-bar-enter"
                    style={{ '--bar-idx': idx } as React.CSSProperties}
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* Reference line */}
        {referenceLineY !== undefined && referenceLineY > 0 && (
          <line
            x1={padLeft}
            x2={padLeft + plotW}
            y1={yToPx(referenceLineY)}
            y2={yToPx(referenceLineY)}
            stroke={referenceLineColor}
            strokeDasharray="4 4"
            strokeWidth={1.25}
          />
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
  renderTooltip?: (item: T, index: number) => React.ReactNode;
}

export function SvgAreaChart<T>({
  data,
  height,
  margin = { top: 12, right: 12, left: 0, bottom: 0 },
  yAxisWidth = 42,
  getLabel,
  getValue,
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
  renderTooltip,
}: SvgAreaChartProps<T>) {
  const gradId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height: chartHeight } = useChartDimensions(containerRef, height, 520, 240);
  const svgRectRef = useRef<DOMRect | null>(null);
  const svgRectTsRef = useRef<number>(0);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const padLeft = margin.left + yAxisWidth;
  const padRight = margin.right;
  const padTop = margin.top;
  const padBottom = margin.bottom + 24;
  const plotW = Math.max(10, width - padLeft - padRight);
  const plotH = Math.max(10, chartHeight - padTop - padBottom);
  const baselineY = padTop + plotH;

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

  const xForIndex = (idx: number) =>
    data.length <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (data.length - 1)) * plotW;
  const yToPx = (val: number) => baselineY - (Math.max(0, val) / maxVal) * plotH;

  const segments = useMemo(() => {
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
      current.push({ x: xForIndex(i), y: yToPx(v) });
    }
    if (current.length > 0) out.push(current);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, getValue, connectNulls, padLeft, plotW, plotH, maxVal]);

  const xTickIndices = useMemo(
    () => selectXAxisIndices(data.length, plotW, minTickGap),
    [data.length, plotW, minTickGap]
  );

  const handlePointerEnter = (e: React.PointerEvent<SVGSVGElement>) => {
    svgRectRef.current = e.currentTarget.getBoundingClientRect();
    svgRectTsRef.current = performance.now();
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    svgRectRef.current = e.currentTarget.getBoundingClientRect();
    svgRectTsRef.current = performance.now();
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (data.length === 0) return;
    const now = performance.now();
    let rect = svgRectRef.current;
    if (!rect || rect.width <= 0 || now - svgRectTsRef.current > 150) {
      rect = e.currentTarget.getBoundingClientRect();
      svgRectRef.current = rect;
      svgRectTsRef.current = now;
    }
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * width - padLeft;
    const idx =
      data.length === 1
        ? 0
        : Math.max(0, Math.min(data.length - 1, Math.round((relX / plotW) * (data.length - 1))));
    setHoverIdx((prev) => (prev === idx ? prev : idx));
  };

  const safeHoverIdx = hoverIdx !== null && hoverIdx < data.length ? hoverIdx : null;
  const activeItem = safeHoverIdx !== null ? data[safeHoverIdx] : undefined;
  const activeVal = activeItem !== undefined ? getValue(activeItem) : null;
  const activeX = safeHoverIdx !== null ? xForIndex(safeHoverIdx) : 0;

  useEffect(() => {
    svgRectRef.current = null;
  }, [width, chartHeight]);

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
    setHoverIdx(null);
  }, [data.length]);

  return (
    <div
      ref={containerRef}
      className="svg-chart-root recharts-wrapper"
      data-elastic-ignore=""
      style={height !== undefined ? { height } : undefined}
      onPointerLeave={() => {
        svgRectRef.current = null;
        setHoverIdx(null);
      }}
    >
      <svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 ${width} ${chartHeight}`}
        className="svg-chart-canvas"
        onPointerEnter={handlePointerEnter}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
      >
        {useGradientFill && (
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={fillColor} stopOpacity={0.28} />
              <stop offset="95%" stopColor={fillColor} stopOpacity={0.02} />
            </linearGradient>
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
          <line
            x1={padLeft}
            x2={padLeft + plotW}
            y1={yToPx(referenceLineY)}
            y2={yToPx(referenceLineY)}
            stroke={referenceLineColor}
            strokeDasharray="4 4"
            strokeWidth={1.25}
          />
        )}

        {/* Area & Line segments */}
        <g key={`${data.length}-${data[0] ? getLabel(data[0]) : ''}-${data.length > 0 ? getLabel(data[data.length - 1]) : ''}`}>
          {segments.map((seg, idx) => (
            <g key={idx}>
              <path
                d={buildAreaPath(seg, baselineY)}
                fill={useGradientFill ? `url(#${gradId})` : fillColor}
                fillOpacity={useGradientFill ? 1 : fillOpacity}
                className="svg-chart-area-fade"
              />
              <path
                d={buildMonotonePath(seg)}
                fill="none"
                stroke={strokeColor}
                strokeWidth={2}
                pathLength={1}
                className="svg-chart-line-draw"
              />
              {showDots &&
                seg.map((pt, pIdx) => (
                  <circle
                    key={pIdx}
                    cx={pt.x}
                    cy={pt.y}
                    r={3}
                    fill={strokeColor}
                    className="svg-chart-dot-pop"
                    style={{ '--dot-idx': pIdx } as React.CSSProperties}
                  />
                ))}
            </g>
          ))}
        </g>

        {/* Hover cursor & active dot */}
        {safeHoverIdx !== null && activeItem !== undefined && (
          <g>
            <line
              x1={activeX}
              x2={activeX}
              y1={padTop}
              y2={baselineY}
              stroke="rgba(239, 238, 233, 0.16)"
              strokeWidth={1}
            />
            {activeVal !== null && Number.isFinite(activeVal) && (
              <circle cx={activeX} cy={yToPx(activeVal)} r={4.5} fill={strokeColor} />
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

      {safeHoverIdx !== null && activeItem !== undefined && renderTooltip && (
        <ChartTooltipOverlay
          x={activeX}
          containerWidth={width}
          content={renderTooltip(activeItem, safeHoverIdx)}
        />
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
  renderTooltip,
}: SvgComposedBarLineChartProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height: chartHeight } = useChartDimensions(containerRef, height, 520, 250);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const padLeft = margin.left + leftAxisWidth;
  const padRight = margin.right + rightAxisWidth;
  const padTop = margin.top;
  const padBottom = margin.bottom + 24;
  const plotW = Math.max(10, width - padLeft - padRight);
  const plotH = Math.max(10, chartHeight - padTop - padBottom);
  const baselineY = padTop + plotH;

  const { leftMax, leftTicks } = useMemo(() => {
    let hi = 0;
    for (const d of data) {
      const v = getBarValue(d);
      if (v > hi) hi = v;
    }
    const ticks = computeNiceTicks(0, hi > 0 ? hi : 60, 5, false);
    return { leftMax: ticks[ticks.length - 1] || 1, leftTicks: ticks };
  }, [data, getBarValue]);

  const slotW = plotW / Math.max(1, data.length);
  const barW = Math.min(maxBarSize, Math.max(4, slotW * 0.62));
  const leftY = (v: number) => baselineY - (Math.max(0, v) / leftMax) * plotH;
  const rightY = (v: number) => baselineY - (Math.max(0, v) / rightDomainMax) * plotH;

  const linePoints = useMemo(() => {
    const pts: Point2D[] = [];
    for (let i = 0; i < data.length; i += 1) {
      const v = getLineValue(data[i]);
      if (v !== null && Number.isFinite(v)) {
        pts.push({ x: padLeft + i * slotW + slotW / 2, y: rightY(v) });
      }
    }
    return pts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, getLineValue, padLeft, slotW, plotH, rightDomainMax]);

  const xTickIndices = useMemo(
    () => selectXAxisIndices(data.length, plotW, minTickGap),
    [data.length, plotW, minTickGap]
  );

  const safeHoverIdx = hoverIdx !== null && hoverIdx < data.length ? hoverIdx : null;
  const activeItem = safeHoverIdx !== null ? data[safeHoverIdx] : undefined;
  const activeCenterX = safeHoverIdx !== null ? padLeft + safeHoverIdx * slotW + slotW / 2 : 0;

  useEffect(() => {
    setHoverIdx(null);
  }, [data.length]);

  return (
    <div
      ref={containerRef}
      className="svg-chart-root recharts-wrapper"
      data-elastic-ignore=""
      style={height !== undefined ? { height } : undefined}
      onPointerLeave={() => setHoverIdx(null)}
    >
      <svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 ${width} ${chartHeight}`}
        className="svg-chart-canvas"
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
            x={padLeft + safeHoverIdx * slotW}
            y={padTop}
            width={slotW}
            height={plotH}
            fill="rgba(239, 238, 233, 0.04)"
          />
        )}

        {/* Bars */}
        <g key={`c-${data.length}-${data[0] ? getLabel(data[0]) : ''}-${data.length > 0 ? getLabel(data[data.length - 1]) : ''}`}>
          {data.map((item, idx) => {
            const val = Math.max(0, getBarValue(item));
            const barH = (val / leftMax) * plotH;
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const y = baselineY - barH;
            return (
              <g
                key={idx}
                onPointerEnter={() => setHoverIdx(idx)}
                onPointerMove={() => setHoverIdx(idx)}
              >
                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                />
                {barH > 0 && (
                  <path
                    d={buildRoundedTopRectPath(x, y, barW, barH, 4)}
                    fill={barColor}
                    className="svg-chart-bar-enter"
                    style={{ '--bar-idx': idx } as React.CSSProperties}
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* Overlay Line */}
        {linePoints.length > 0 && (
          <g
            key={`l-${data.length}-${data[0] ? getLabel(data[0]) : ''}-${data.length > 0 ? getLabel(data[data.length - 1]) : ''}`}
            pointerEvents="none"
          >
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
  renderTooltip,
}: SvgStackedBarChartProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width } = useChartDimensions(containerRef, undefined, 520, 240);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const padLeft = margin.left + yAxisWidth;
  const padRight = margin.right;
  const padTop = margin.top;
  const padBottom = margin.bottom + 24;
  const plotW = Math.max(10, width - padLeft - padRight);
  const plotH = Math.max(10, height - padTop - padBottom);
  const baselineY = padTop + plotH;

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

  const slotW = plotW / Math.max(1, data.length);
  const barW = Math.min(maxBarSize, Math.max(4, slotW * 0.66));
  const yToPx = (val: number) => baselineY - (Math.max(0, val) / maxVal) * plotH;
  const xTickIndices = useMemo(
    () => selectXAxisIndices(data.length, plotW, 38),
    [data.length, plotW]
  );

  const safeHoverIdx = hoverIdx !== null && hoverIdx < data.length ? hoverIdx : null;
  const activeItem = safeHoverIdx !== null ? data[safeHoverIdx] : undefined;
  const activeCenterX = safeHoverIdx !== null ? padLeft + safeHoverIdx * slotW + slotW / 2 : 0;

  useEffect(() => {
    setHoverIdx(null);
  }, [data.length]);

  return (
    <div
      ref={containerRef}
      className="svg-chart-root recharts-wrapper"
      data-elastic-ignore=""
      style={{ height }}
      onPointerLeave={() => setHoverIdx(null)}
    >
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="svg-chart-canvas"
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
            x={padLeft + safeHoverIdx * slotW}
            y={padTop}
            width={slotW}
            height={plotH}
            fill="rgba(255, 255, 255, 0.04)"
          />
        )}

        {/* Stacked bars */}
        <g key={`sb-${data.length}-${series.map((s) => s.key).join(',')}-${data[0] ? getLabel(data[0]) : ''}`}>
          {data.map((item, idx) => {
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const isCurrent = Boolean(isCurrentItem?.(item));
            const positiveSegments = series
              .map((s) => ({ key: s.key, color: s.color, value: Math.max(0, s.getValue(item)) }))
              .filter((seg) => seg.value > 0);

            let runningVal = 0;
            return (
              <g
                key={idx}
                onPointerEnter={() => setHoverIdx(idx)}
                onPointerMove={() => setHoverIdx(idx)}
              >
                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                />
                <g
                  className="svg-chart-bar-enter"
                  style={{ '--bar-idx': idx } as React.CSSProperties}
                >
                  {positiveSegments.map((seg, sIdx) => {
                    const segBottomY = yToPx(runningVal);
                    runningVal += seg.value;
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
                            stroke="rgba(255, 255, 255, 0.28)"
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
          <g pointerEvents="none">
            <line
              x1={padLeft}
              x2={padLeft + plotW}
              y1={yToPx(referenceLineY)}
              y2={yToPx(referenceLineY)}
              stroke="rgba(244, 244, 242, 0.34)"
              strokeDasharray="4 4"
              strokeWidth={1.25}
            />
            {referenceLineLabel && (
              <text
                x={padLeft + plotW - 2}
                y={Math.max(padTop + 9, yToPx(referenceLineY) - 5)}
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
  const count = data.length;

  useEffect(() => {
    setHoverIdx(null);
  }, [count]);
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

  const angleFor = (idx: number) => -Math.PI / 2 + (idx * 2 * Math.PI) / Math.max(1, count);
  const vertex = (idx: number, r: number): Point2D => {
    const a = angleFor(idx);
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const polygonPoints = data
    .map((d, idx) => {
      const pt = vertex(idx, (Math.max(0, getValue(d)) / maxVal) * radius);
      return `${pt.x},${pt.y}`;
    })
    .join(' ');

  const activeItem = hoverIdx !== null ? data[hoverIdx] : undefined;
  const activePt =
    hoverIdx !== null && activeItem !== undefined
      ? vertex(hoverIdx, (Math.max(0, getValue(activeItem)) / maxVal) * radius)
      : null;

  return (
    <div
      ref={containerRef}
      className="svg-chart-root recharts-wrapper"
      data-elastic-ignore=""
      style={height !== undefined ? { height } : undefined}
      onPointerLeave={() => setHoverIdx(null)}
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
              onPointerEnter={() => setHoverIdx(idx)}
              onPointerMove={() => setHoverIdx(idx)}
            >
              <line
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke={CHART_COLORS.polarGridStroke}
              />
              <circle cx={outer.x} cy={outer.y} r={16} fill="transparent" />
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
          <polygon
            key={`r-${data.length}`}
            points={polygonPoints}
            stroke={strokeColor}
            strokeWidth={1.75}
            fill={fillColor}
            fillOpacity={fillOpacity}
            pointerEvents="none"
            className="svg-chart-radar-enter"
          />
        )}

        {/* Active vertex dot */}
        {activePt && (
          <circle cx={activePt.x} cy={activePt.y} r={4} fill={strokeColor} pointerEvents="none" />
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
