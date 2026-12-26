import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  ariaLabel?: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  role?: 'tablist' | 'group';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
  layoutGroupId?: string;
  optionIdPrefix?: string;
}

interface IndicatorRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Segmented control with a container-local sliding indicator and keyboard navigation. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  role = 'tablist',
  size = 'md',
  fullWidth = false,
  className = '',
  optionIdPrefix,
}: SegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const [indicatorRect, setIndicatorRect] = useState<IndicatorRect | null>(null);
  const hasMeasuredRef = useRef(false);

  const measureIndicator = useCallback(() => {
    const btn = btnRefs.current.get(value);
    if (!btn) {
      setIndicatorRect(null);
      return;
    }
    const next: IndicatorRect = {
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      height: btn.offsetHeight,
    };
    setIndicatorRect((prev) =>
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.width === next.width &&
      prev.height === next.height
        ? prev
        : next
    );
  }, [value]);

  useLayoutEffect(() => {
    measureIndicator();
  }, [measureIndicator, options]);

  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      measureIndicator();
    });
    observer.observe(container);
    const activeBtn = btnRefs.current.get(value);
    if (activeBtn) observer.observe(activeBtn);

    return () => observer.disconnect();
  }, [measureIndicator, value, options]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (options.length < 2) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % options.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + options.length) % options.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = options.length - 1;
    }
    if (nextIdx === null) return;
    e.preventDefault();
    const nextValue = options[nextIdx].value;
    onChange(nextValue);
    btnRefs.current.get(nextValue)?.focus();
  };

  const hasIndicator = Boolean(indicatorRect && indicatorRect.width > 0 && indicatorRect.height > 0);
  const animateIndicator = hasMeasuredRef.current;
  if (hasIndicator && !hasMeasuredRef.current) {
    hasMeasuredRef.current = true;
  }

  const rootClass = [
    'segmented-control',
    size === 'sm' ? 'segmented-control-sm' : '',
    fullWidth ? 'segmented-control-full' : '',
    hasIndicator ? 'has-indicator' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={containerRef} className={rootClass} role={role} aria-label={ariaLabel}>
      {hasIndicator && indicatorRect && (
        <span
          className={`segmented-btn-indicator${animateIndicator ? ' is-animated' : ''}`}
          style={{
            transform: `translate3d(${indicatorRect.left}px, ${indicatorRect.top}px, 0)`,
            width: indicatorRect.width,
            height: indicatorRect.height,
          }}
          aria-hidden="true"
        />
      )}
      {options.map((opt, idx) => {
        const isActive = opt.value === value;
        const ariaState =
          role === 'tablist' ? { 'aria-selected': isActive } : { 'aria-pressed': isActive };

        return (
          <button
            key={opt.value}
            ref={(el) => {
              if (el) btnRefs.current.set(opt.value, el);
              else btnRefs.current.delete(opt.value);
            }}
            type="button"
            id={optionIdPrefix ? `${optionIdPrefix}-${opt.value}` : undefined}
            role={role === 'tablist' ? 'tab' : undefined}
            aria-label={opt.ariaLabel}
            {...ariaState}
            className={`segmented-btn ${isActive ? 'active' : ''}`}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            <span className="segmented-btn-label">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
