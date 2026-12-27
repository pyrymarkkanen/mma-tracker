import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { triggerHaptic } from '../utils/haptics';
import { shouldSkipMotion } from '../utils/motion';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const SHEET_DRAG_HANDLE_SELECTOR =
  '.quicklog-sheet-header, .sheet-drag-handle, .custom-select-sheet-header';

const EXIT_DURATION_MS = 190;

const openModalStack: string[] = [];
const bodyScrollLockTokens = new Set<string>();
const shellRecessTokens = new Set<string>();
let savedBodyOverflow: string | null = null;

export function acquireShellRecess(token: string): void {
  if (typeof document === 'undefined') return;
  shellRecessTokens.add(token);
  document.documentElement.dataset.shellRecessed = 'true';
}

export function releaseShellRecess(token: string): void {
  if (typeof document === 'undefined') return;
  if (!shellRecessTokens.delete(token)) return;
  if (shellRecessTokens.size === 0) {
    const root = document.documentElement;
    delete root.dataset.shellRecessed;
    delete root.dataset.shellRecessDragging;
    root.style.removeProperty('--shell-recess-drag');
  }
}

export function setShellRecessDragProgress(progress: number | null): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (progress === null) {
    delete root.dataset.shellRecessDragging;
    root.style.removeProperty('--shell-recess-drag');
    return;
  }
  const clamped = Math.min(1, Math.max(0, progress));
  root.dataset.shellRecessDragging = 'true';
  root.style.setProperty('--shell-recess-drag', clamped.toFixed(4));
}

export function acquireBodyScrollLock(token: string): void {
  if (typeof document === 'undefined') return;
  if (bodyScrollLockTokens.size === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  bodyScrollLockTokens.add(token);
}

export function releaseBodyScrollLock(token: string): void {
  if (typeof document === 'undefined') return;
  if (!bodyScrollLockTokens.delete(token)) return;
  if (bodyScrollLockTokens.size === 0) {
    document.body.style.overflow = savedBodyOverflow ?? '';
    savedBodyOverflow = null;
  }
}

export function hasOpenModal(): boolean {
  return openModalStack.length > 0;
}

interface ModalProps {
  open: boolean;
  onClose: () => void;
  onAfterClose?: () => void;
  swipeDismiss?: boolean;
  labelledBy: string;
  describedBy?: string;
  cardClassName?: string;
  backdropClassName?: string;
  initialFocusRef?: React.RefObject<HTMLElement>;
  autoFocusDesktopOnly?: boolean;
  backdropClose?: boolean;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  onAfterClose,
  swipeDismiss,
  labelledBy,
  describedBy,
  cardClassName,
  backdropClassName,
  initialFocusRef,
  autoFocusDesktopOnly = false,
  backdropClose = true,
  children,
}) => {
  const modalId = useId();
  const backdropRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onAfterCloseRef = useRef(onAfterClose);
  onAfterCloseRef.current = onAfterClose;

  const [rendered, setRendered] = useState(open);
  const [isClosing, setIsClosing] = useState(false);
  const prevOpenRef = useRef(open);
  const closeTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startY: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
  } | null>(null);

  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;

    if (open) {
      setRendered(true);
      setIsClosing(false);
      return;
    }

    if (!wasOpen) {
      setRendered(false);
      setIsClosing(false);
      return;
    }

    const isVtDetailClose =
      typeof document !== 'undefined' &&
      document.documentElement.dataset.vtDetail === 'close';
    if (shouldSkipMotion() || isVtDetailClose) {
      setRendered(false);
      setIsClosing(false);
      onAfterCloseRef.current?.();
      return;
    }

    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setRendered(false);
      setIsClosing(false);
      onAfterCloseRef.current?.();
    }, EXIT_DURATION_MS);
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    acquireBodyScrollLock(modalId);
    if (!openModalStack.includes(modalId)) {
      openModalStack.push(modalId);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (openModalStack[openModalStack.length - 1] !== modalId) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) {
          e.preventDefault();
          dialogRef.current.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const idx = openModalStack.lastIndexOf(modalId);
      if (idx !== -1) {
        openModalStack.splice(idx, 1);
      }
      releaseBodyScrollLock(modalId);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open, modalId]);

  useEffect(() => {
    if (!open || !rendered) return;
    const isDesktop = typeof window === 'undefined' || window.innerWidth >= 768;
    if (initialFocusRef?.current && (!autoFocusDesktopOnly || isDesktop)) {
      initialFocusRef.current.focus();
    } else if (dialogRef.current) {
      dialogRef.current.focus();
    }
  }, [open, rendered, initialFocusRef, autoFocusDesktopOnly]);

  const isSheet = Boolean(cardClassName?.includes('modal-card-sheet'));
  const shouldRecessShell = Boolean(isSheet || cardClassName?.includes('modal-card-wide'));
  const enableSwipeDismiss = Boolean((swipeDismiss ?? isSheet) && open && !isClosing);

  useEffect(() => {
    if (!open || !shouldRecessShell) return undefined;
    acquireShellRecess(modalId);
    return () => {
      releaseShellRecess(modalId);
    };
  }, [open, shouldRecessShell, modalId]);

  if (!rendered) return null;

  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enableSwipeDismiss || shouldSkipMotion()) return;
    if (e.pointerType === 'mouse' && (e.button !== 0 || window.innerWidth > 767)) return;
    const target = e.target as HTMLElement | null;
    if (!target || !target.closest(SHEET_DRAG_HANDLE_SELECTOR)) return;
    if (target.closest('button, input, select, textarea, a')) return;

    dragStateRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: 0,
      lastTime: performance.now(),
      velocityY: 0,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    if (dialogRef.current) dialogRef.current.style.transition = 'none';
    if (backdropRef.current) backdropRef.current.style.transition = 'none';
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const rawDy = e.clientY - state.startY;
    const dy = rawDy < 0 ? rawDy * 0.08 : rawDy;
    const now = performance.now();
    const dt = now - state.lastTime;
    if (dt > 0) {
      state.velocityY = ((dy - state.lastY) / dt) * 1000;
      state.lastTime = now;
    }
    state.lastY = dy;

    const progress = Math.min(1, Math.max(0, dy / 300));
    if (shouldRecessShell) {
      setShellRecessDragProgress(progress);
    }
    if (dialogRef.current) {
      dialogRef.current.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
    }
    if (backdropRef.current) {
      backdropRef.current.style.opacity = String(1 - progress * 0.75);
    }
  };

  const finishCardDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    if (shouldRecessShell) {
      setShellRecessDragProgress(null);
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture errors
    }

    if (!cancelled && (state.lastY > 90 || (state.lastY > 24 && state.velocityY > 420))) {
      triggerHaptic('tap');
      if (dialogRef.current) {
        dialogRef.current.style.transition = '';
        dialogRef.current.style.transform = '';
      }
      if (backdropRef.current) {
        backdropRef.current.style.transition = '';
        backdropRef.current.style.opacity = '';
      }
      onCloseRef.current();
      return;
    }

    if (dialogRef.current) {
      dialogRef.current.style.transition = 'transform 240ms var(--ease-out)';
      dialogRef.current.style.transform = '';
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = 'opacity 240ms var(--ease-out)';
      backdropRef.current.style.opacity = '';
    }
  };

  const handleCardPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    finishCardDrag(e, false);
  };

  const handleCardPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    finishCardDrag(e, true);
  };

  const backdropClasses = [
    'modal-backdrop',
    isClosing ? 'modal-backdrop-closing' : 'modal-backdrop-animated',
    backdropClassName ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const cardClasses = [
    'modal-card',
    isClosing
      ? isSheet
        ? 'modal-sheet-closing'
        : 'modal-card-closing'
      : isSheet
        ? 'modal-sheet-animated'
        : 'modal-card-animated',
    cardClassName ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const modalNode = (
    <div
      ref={backdropRef}
      className={backdropClasses}
      aria-hidden={isClosing || undefined}
      onClick={(e) => {
        if (!isClosing && backdropClose && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={cardClasses}
        {...(isClosing
          ? { 'aria-hidden': true }
          : {
              role: 'dialog' as const,
              'aria-modal': true,
              'aria-labelledby': labelledBy,
              'aria-describedby': describedBy,
            })}
        onPointerDown={handleCardPointerDown}
        onPointerMove={handleCardPointerMove}
        onPointerUp={handleCardPointerEnd}
        onPointerCancel={handleCardPointerCancel}
      >
        {children}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
