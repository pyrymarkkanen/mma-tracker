import { flushSync } from 'react-dom';

export type MotionDirection = 'left' | 'right' | 'none';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isTestEnvironment(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /jsdom/i.test(navigator.userAgent ?? '');
}

export function shouldSkipMotion(): boolean {
  return prefersReducedMotion() || isTestEnvironment();
}

interface ViewTransitionLike {
  finished: Promise<void>;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

export function runViewTransition(
  update: () => void,
  direction: MotionDirection = 'none'
): void {
  if (shouldSkipMotion() || typeof document === 'undefined') {
    update();
    return;
  }
  const doc = document as DocumentWithViewTransition;
  if (typeof doc.startViewTransition !== 'function') {
    update();
    return;
  }

  const root = document.documentElement;
  root.dataset.vtDir = direction;
  try {
    const transition = doc.startViewTransition(() => {
      flushSync(update);
    });
    if (transition && transition.finished && typeof transition.finished.then === 'function') {
      const cleanup = () => {
        if (root.dataset.vtDir === direction) {
          delete root.dataset.vtDir;
        }
      };
      void transition.finished.then(cleanup, cleanup);
    } else {
      delete root.dataset.vtDir;
    }
  } catch {
    delete root.dataset.vtDir;
    update();
  }
}
