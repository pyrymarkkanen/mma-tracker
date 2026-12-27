export type HapticKind =
  | 'selection'
  | 'tap'
  | 'success'
  | 'pr'
  | 'warning'
  | 'roundStart'
  | 'roundEnd'
  | 'swipeAction';

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 5,
  tap: 10,
  success: [12, 40, 18],
  pr: [15, 40, 25],
  warning: [20, 60, 20],
  roundStart: [35, 50, 35],
  roundEnd: [60, 60, 100],
  swipeAction: 16,
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Triggers subtle device vibration when supported and reduced motion is not requested. */
export function triggerHaptic(kind: HapticKind): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  if (prefersReducedMotion()) {
    return;
  }
  try {
    navigator.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    // Ignore unsupported or blocked vibration calls
  }
}
