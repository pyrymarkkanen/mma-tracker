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

export const DETAIL_MORPH_NAME = 'detail-card-morph';

interface ViewTransitionLike {
  finished: Promise<void>;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

export function canUseViewTransitions(): boolean {
  if (shouldSkipMotion() || typeof document === 'undefined') return false;
  const doc = document as DocumentWithViewTransition;
  return typeof doc.startViewTransition === 'function';
}

let activeSharedDetail: { key: string; sourceEl: HTMLElement } | null = null;

export function openSharedDetailTransition(
  key: string,
  sourceEl: HTMLElement | null,
  openUpdate: () => void
): void {
  if (activeSharedDetail) {
    activeSharedDetail.sourceEl.style.viewTransitionName = '';
    activeSharedDetail = null;
  }

  if (!sourceEl || !sourceEl.isConnected || !canUseViewTransitions()) {
    openUpdate();
    return;
  }

  const doc = document as DocumentWithViewTransition;
  const root = document.documentElement;
  activeSharedDetail = { key, sourceEl };
  sourceEl.style.viewTransitionName = DETAIL_MORPH_NAME;
  root.dataset.vtDetail = 'open';

  try {
    const transition = doc.startViewTransition!(() => {
      sourceEl.style.viewTransitionName = '';
      flushSync(openUpdate);
    });
    const cleanup = () => {
      if (root.dataset.vtDetail === 'open') {
        delete root.dataset.vtDetail;
      }
      sourceEl.style.viewTransitionName = '';
    };
    if (transition && transition.finished && typeof transition.finished.then === 'function') {
      void transition.finished.then(cleanup, cleanup);
    } else {
      cleanup();
    }
  } catch {
    delete root.dataset.vtDetail;
    sourceEl.style.viewTransitionName = '';
    activeSharedDetail = null;
    openUpdate();
  }
}

export function closeSharedDetailTransition(
  key: string,
  closeUpdate: () => void
): boolean {
  const saved = activeSharedDetail;
  activeSharedDetail = null;

  if (
    !saved ||
    saved.key !== key ||
    !saved.sourceEl.isConnected ||
    !canUseViewTransitions()
  ) {
    closeUpdate();
    return false;
  }

  const rect = saved.sourceEl.getBoundingClientRect();
  const isInViewport =
    rect.width > 0 && rect.bottom > 0 && rect.top < (window.innerHeight || 0);
  if (!isInViewport) {
    closeUpdate();
    return false;
  }

  const doc = document as DocumentWithViewTransition;
  const root = document.documentElement;
  root.dataset.vtDetail = 'close';

  try {
    const transition = doc.startViewTransition!(() => {
      flushSync(closeUpdate);
      saved.sourceEl.style.viewTransitionName = DETAIL_MORPH_NAME;
    });
    const cleanup = () => {
      if (root.dataset.vtDetail === 'close') {
        delete root.dataset.vtDetail;
      }
      saved.sourceEl.style.viewTransitionName = '';
    };
    if (transition && transition.finished && typeof transition.finished.then === 'function') {
      void transition.finished.then(cleanup, cleanup);
    } else {
      cleanup();
    }
    return true;
  } catch {
    delete root.dataset.vtDetail;
    saved.sourceEl.style.viewTransitionName = '';
    closeUpdate();
    return false;
  }
}

export function runViewTransition(
  update: () => void,
  direction: MotionDirection = 'none'
): void {
  if (!canUseViewTransitions()) {
    update();
    return;
  }
  const doc = document as DocumentWithViewTransition;

  const root = document.documentElement;
  root.dataset.vtDir = direction;
  try {
    const transition = doc.startViewTransition!(() => {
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
