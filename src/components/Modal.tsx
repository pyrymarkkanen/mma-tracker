import React, { useEffect, useId, useRef } from 'react';
import { motion } from 'framer-motion';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const openModalStack: string[] = [];
let savedBodyOverflow: string | null = null;

interface ModalProps {
  open: boolean;
  onClose: () => void;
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
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    if (openModalStack.length === 0 && typeof document !== 'undefined') {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    if (!openModalStack.includes(modalId)) {
      openModalStack.push(modalId);
    }

    const isDesktop = typeof window === 'undefined' || window.innerWidth >= 768;
    if (initialFocusRef?.current && (!autoFocusDesktopOnly || isDesktop)) {
      initialFocusRef.current.focus();
    } else if (dialogRef.current) {
      dialogRef.current.focus();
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
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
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
      if (openModalStack.length === 0 && typeof document !== 'undefined') {
        document.body.style.overflow = savedBodyOverflow ?? '';
        savedBodyOverflow = null;
      }
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open, modalId, initialFocusRef, autoFocusDesktopOnly]);

  if (!open) return null;

  const isSheet = Boolean(cardClassName?.includes('modal-card-sheet'));

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className={backdropClassName ? `modal-backdrop ${backdropClassName}` : 'modal-backdrop'}
      onClick={(e) => {
        if (backdropClose && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        initial={isSheet ? { y: 28, opacity: 0.96 } : { scale: 0.97, opacity: 0 }}
        animate={isSheet ? { y: 0, opacity: 1 } : { scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 36, mass: 0.8 }}
        className={cardClassName ? `modal-card ${cardClassName}` : 'modal-card'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
      >
        {children}
      </motion.div>
    </motion.div>
  );
};
