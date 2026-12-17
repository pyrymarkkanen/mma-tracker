import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';
import { Modal } from './Modal';
import { triggerHaptic } from '../utils/haptics';

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  badge?: string | number;
  colorDot?: string;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}

export interface CustomSelectProps<T extends string = string> {
  id?: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly CustomSelectOption<T>[];
  ariaLabel?: string;
  sheetTitle?: string;
  placeholder?: string;
  disabled?: boolean;
  variant?: 'default' | 'compact' | 'inline-pill';
  className?: string;
  title?: string;
}

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxHeight: number;
  openUpward: boolean;
}

const MOBILE_MEDIA_QUERY = '(max-width: 639px)';

function getIsMobileViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function findNextEnabledIndex<T extends string>(
  options: readonly CustomSelectOption<T>[],
  startIndex: number,
  direction: 1 | -1
): number {
  const len = options.length;
  if (len === 0) return -1;
  for (let step = 0; step < len; step += 1) {
    const idx = (startIndex + step * direction + len) % len;
    if (!options[idx]?.disabled) return idx;
  }
  return -1;
}

/** Responsive select component: floating desktop popover and mobile bottom sheet. */
export function CustomSelect<T extends string = string>({
  id,
  value,
  onChange,
  options,
  ariaLabel,
  sheetTitle,
  placeholder = 'Valitse...',
  disabled = false,
  variant = 'default',
  className = '',
  title,
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState<boolean>(getIsMobileViewport);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [popoverCoords, setPopoverCoords] = useState<PopoverCoords | null>(null);

  const generatedId = useId();
  const listboxId = `custom-select-listbox-${generatedId}`;
  const sheetTitleId = `custom-select-sheet-title-${generatedId}`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(MOBILE_MEDIA_QUERY);
    setIsMobile(mql.matches);
    const handleChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', handleChange);
      return () => mql.removeEventListener('change', handleChange);
    }
    return undefined;
  }, []);

  const closeDesktopPopover = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const selectOption = useCallback(
    (opt: CustomSelectOption<T>) => {
      if (opt.disabled) return;
      triggerHaptic('tap');
      if (opt.value !== value) {
        onChange(opt.value);
      }
      setOpen(false);
      if (!isMobile) {
        requestAnimationFrame(() => {
          triggerRef.current?.focus();
        });
      }
    },
    [isMobile, onChange, value]
  );

  const openMenu = useCallback(
    (preferredIndex?: number) => {
      if (disabled || options.length === 0) return;
      const initialIdx =
        preferredIndex !== undefined &&
        preferredIndex >= 0 &&
        preferredIndex < options.length &&
        !options[preferredIndex].disabled
          ? preferredIndex
          : selectedIndex >= 0 && !options[selectedIndex].disabled
            ? selectedIndex
            : findNextEnabledIndex(options, 0, 1);
      setHighlightedIndex(initialIdx);
      setOpen(true);
    },
    [disabled, options, selectedIndex]
  );

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
    const availableSpace = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(120, Math.min(300, availableSpace));
    const baseMinWidth = variant === 'inline-pill' ? 144 : 180;
    const minWidth = Math.min(Math.max(rect.width, baseMinWidth), Math.max(140, window.innerWidth - 16));
    const clampedLeft = Math.max(8, Math.min(rect.left, window.innerWidth - minWidth - 8));

    setPopoverCoords({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      left: clampedLeft,
      minWidth,
      maxHeight,
      openUpward,
    });
  }, [variant]);

  useLayoutEffect(() => {
    if (!open || isMobile) {
      setPopoverCoords(null);
      return;
    }
    updatePopoverPosition();
  }, [open, isMobile, updatePopoverPosition, options.length]);

  useEffect(() => {
    if (!open || isMobile) return;
    const el = optionRefs.current[highlightedIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [open, isMobile, highlightedIndex]);

  useEffect(() => {
    if (!open || isMobile) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeDesktopPopover(true);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIndex((prev) =>
          findNextEnabledIndex(options, prev < 0 ? 0 : prev + 1, 1)
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIndex((prev) =>
          findNextEnabledIndex(options, prev < 0 ? options.length - 1 : prev - 1, -1)
        );
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIndex(findNextEnabledIndex(options, 0, 1));
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIndex(findNextEnabledIndex(options, options.length - 1, -1));
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        const opt = options[highlightedIndex];
        if (opt && !opt.disabled) {
          selectOption(opt);
        }
        return;
      }
      if (e.key === 'Tab') {
        setOpen(false);
      }
    };

    const handlePointerDown = (e: MouseEvent | PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleResize = () => {
      updatePopoverPosition();
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open, isMobile, options, highlightedIndex, selectOption, closeDesktopPopover, updatePopoverPosition]);

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      openMenu(selectedIndex >= 0 ? selectedIndex : findNextEnabledIndex(options, 0, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      openMenu(
        selectedIndex >= 0 ? selectedIndex : findNextEnabledIndex(options, options.length - 1, -1)
      );
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMenu();
    }
  };

  const triggerClass = [
    'custom-select-trigger',
    variant === 'compact' ? 'custom-select-trigger-compact' : '',
    variant === 'inline-pill' ? 'custom-select-trigger-inline-pill' : '',
    open ? 'is-open' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const renderOptionsList = (inSheet: boolean) => (
    <div
      id={listboxId}
      role="listbox"
      aria-label={ariaLabel ?? sheetTitle}
      aria-activedescendant={
        !inSheet && open && highlightedIndex >= 0 ? `${listboxId}-opt-${highlightedIndex}` : undefined
      }
      className={inSheet ? 'custom-select-sheet-list' : 'custom-select-popover-list'}
    >
      {options.map((opt, idx) => {
        const isSelected = opt.value === value;
        const isHighlighted = !inSheet && idx === highlightedIndex;
        const optClass = [
          'custom-select-option',
          isSelected ? 'is-selected' : '',
          isHighlighted ? 'is-highlighted' : '',
          opt.tone === 'danger' ? 'is-danger' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <button
            key={opt.value}
            ref={(el) => {
              optionRefs.current[idx] = el;
            }}
            id={`${listboxId}-opt-${idx}`}
            type="button"
            role="option"
            aria-selected={isSelected}
            disabled={opt.disabled}
            className={optClass}
            onMouseEnter={() => {
              if (!inSheet && !opt.disabled) setHighlightedIndex(idx);
            }}
            onClick={() => selectOption(opt)}
          >
            <span className="custom-select-option-main">
              {opt.colorDot && (
                <span
                  className="custom-select-dot"
                  style={{ backgroundColor: opt.colorDot }}
                  aria-hidden="true"
                />
              )}
              <span className="custom-select-option-label">{opt.label}</span>
            </span>
            <span className="custom-select-option-meta">
              {opt.badge !== undefined && (
                <span className="custom-select-badge tabular-nums">{opt.badge}</span>
              )}
              {isSelected && <Check size={15} className="custom-select-check" aria-hidden="true" />}
            </span>
          </button>
        );
      })}
    </div>
  );

  const desktopPopover =
    open && !isMobile && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            className={`custom-select-popover ${popoverCoords?.openUpward ? 'is-upward' : ''}`}
            style={
              popoverCoords
                ? {
                    top: popoverCoords.top,
                    bottom: popoverCoords.bottom,
                    left: popoverCoords.left,
                    minWidth: popoverCoords.minWidth,
                    maxHeight: popoverCoords.maxHeight,
                  }
                : { visibility: 'hidden', top: 0, left: 0 }
            }
          >
            {renderOptionsList(false)}
          </div>,
          document.body
        )
      : null;

  const mobileSheet =
    open && isMobile && typeof document !== 'undefined'
      ? createPortal(
          <Modal
            open={open}
            onClose={() => setOpen(false)}
            labelledBy={sheetTitleId}
            backdropClassName="modal-backdrop-sheet custom-select-sheet-backdrop"
            cardClassName="modal-card-sheet custom-select-sheet"
          >
            <div className="custom-select-sheet-handle" aria-hidden="true" />
            <div className="custom-select-sheet-header">
              <h3 id={sheetTitleId} className="custom-select-sheet-title">
                {sheetTitle ?? ariaLabel ?? 'Valitse'}
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setOpen(false)}
                aria-label="Sulje valikko"
              >
                <X size={18} />
              </button>
            </div>
            <div className="custom-select-sheet-body">{renderOptionsList(true)}</div>
          </Modal>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        className={triggerClass}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="custom-select-trigger-content">
          {selectedOption?.colorDot && (
            <span
              className="custom-select-dot"
              style={{ backgroundColor: selectedOption.colorDot }}
              aria-hidden="true"
            />
          )}
          <span className="custom-select-value">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          size={variant === 'inline-pill' ? 13 : 15}
          className="custom-select-chevron"
          aria-hidden="true"
        />
      </button>
      {desktopPopover}
      {mobileSheet}
    </>
  );
}
