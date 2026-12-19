import { useEffect } from 'react';
import { shouldSkipMotion } from '../utils/motion';

const SPOT_SELECTOR = '.card, .today-hero-canvas';

/** Desktop-only subtle radial specular border spotlight following the cursor. */
export function useCardSpotlight(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (shouldSkipMotion()) return;
    if (typeof window.matchMedia !== 'function') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    let activeCard: HTMLElement | null = null;
    let rafId: number | null = null;
    let pendingEvent: { x: number; y: number; target: EventTarget | null } | null = null;

    const clearCard = () => {
      if (activeCard) {
        delete activeCard.dataset.spot;
        activeCard = null;
      }
    };

    const flush = () => {
      rafId = null;
      const ev = pendingEvent;
      pendingEvent = null;
      if (!ev || !(ev.target instanceof Element)) {
        clearCard();
        return;
      }
      const nextCard = ev.target.closest<HTMLElement>(SPOT_SELECTOR);
      if (!nextCard) {
        clearCard();
        return;
      }
      if (activeCard && activeCard !== nextCard) {
        delete activeCard.dataset.spot;
      }
      activeCard = nextCard;
      const rect = nextCard.getBoundingClientRect();
      const relX = Math.round(ev.x - rect.left);
      const relY = Math.round(ev.y - rect.top);
      nextCard.style.setProperty('--spot-x', `${relX}px`);
      nextCard.style.setProperty('--spot-y', `${relY}px`);
      nextCard.dataset.spot = 'on';
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pendingEvent = { x: e.clientX, y: e.clientY, target: e.target };
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const handlePointerLeave = () => {
      pendingEvent = null;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      clearCard();
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      clearCard();
    };
  }, []);
}
