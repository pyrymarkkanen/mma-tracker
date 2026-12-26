import React, { useEffect, useRef, useState } from 'react';
import { shouldSkipMotion } from '../utils/motion';

interface SmoothCollapseProps {
  open: boolean;
  durationMs?: number;
  className?: string;
  children: React.ReactNode;
}

/** Pure CSS grid-template-rows accordion collapse that unmounts children when closed. */
export const SmoothCollapse: React.FC<SmoothCollapseProps> = ({
  open,
  durationMs = 220,
  className,
  children,
}) => {
  const [mounted, setMounted] = useState(open);
  const [isOpen, setIsOpen] = useState(open);
  const prevOpenRef = useRef(open);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (!open && document.activeElement instanceof HTMLElement && el.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    if ('inert' in el) {
      (el as HTMLDivElement & { inert: boolean }).inert = !open;
    }
  }, [open, mounted]);

  useEffect(() => {
    if (prevOpenRef.current === open) return undefined;
    prevOpenRef.current = open;

    if (open) {
      if (shouldSkipMotion()) {
        setMounted(true);
        setIsOpen(true);
        return undefined;
      }
      setMounted(true);
      setIsOpen(false);
      let innerRaf: number | null = null;
      const outerRaf = window.requestAnimationFrame(() => {
        innerRaf = window.requestAnimationFrame(() => {
          setIsOpen(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(outerRaf);
        if (innerRaf !== null) window.cancelAnimationFrame(innerRaf);
      };
    }

    if (shouldSkipMotion()) {
      setIsOpen(false);
      setMounted(false);
      return undefined;
    }

    setIsOpen(false);
    const tid = window.setTimeout(() => {
      setMounted(false);
    }, durationMs);
    return () => {
      window.clearTimeout(tid);
    };
  }, [open, durationMs]);

  if (!mounted) return null;

  const classes = [
    'smooth-collapse',
    isOpen ? 'is-open' : 'is-closing',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={rootRef} className={classes} aria-hidden={!open || undefined}>
      <div className="smooth-collapse-inner">{children}</div>
    </div>
  );
};
