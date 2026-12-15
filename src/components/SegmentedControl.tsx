import React, { useId } from 'react';
import { motion } from 'framer-motion';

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
}

const INDICATOR_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 36,
  mass: 0.75,
};

/** Segmented control with a Framer Motion sliding spring indicator and keyboard navigation. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  role = 'tablist',
  size = 'md',
  fullWidth = false,
  className = '',
  layoutGroupId,
}: SegmentedControlProps<T>) {
  const autoId = useId();
  const indicatorId = layoutGroupId ?? `segmented-indicator-${autoId}`;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (options.length < 2) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(options[(idx + 1) % options.length].value);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(options[(idx - 1 + options.length) % options.length].value);
    }
  };

  const rootClass = [
    'segmented-control',
    size === 'sm' ? 'segmented-control-sm' : '',
    fullWidth ? 'segmented-control-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={rootClass} role={role} aria-label={ariaLabel}>
      {options.map((opt, idx) => {
        const isActive = opt.value === value;
        const ariaState =
          role === 'tablist' ? { 'aria-selected': isActive } : { 'aria-pressed': isActive };

        return (
          <button
            key={opt.value}
            type="button"
            role={role === 'tablist' ? 'tab' : undefined}
            aria-label={opt.ariaLabel}
            {...ariaState}
            className={`segmented-btn ${isActive ? 'active' : ''}`}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {isActive && (
              <motion.span
                layoutId={indicatorId}
                className="segmented-btn-indicator"
                transition={INDICATOR_SPRING}
                aria-hidden="true"
              />
            )}
            <span className="segmented-btn-label">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
