import { useEffect, useRef } from 'react';
import { MotionDirection } from '../utils/motion';

/** Tracks spatial direction when switching between ordered tab values. */
export function useTabDirection<T extends string>(
  value: T,
  order: readonly T[]
): MotionDirection {
  const prevRef = useRef<T>(value);
  const dirRef = useRef<MotionDirection>('none');

  if (prevRef.current !== value) {
    const prevIdx = order.indexOf(prevRef.current);
    const nextIdx = order.indexOf(value);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      dirRef.current = nextIdx > prevIdx ? 'right' : 'left';
    } else {
      dirRef.current = 'none';
    }
    prevRef.current = value;
  }

  useEffect(() => {
    prevRef.current = value;
  }, [value]);

  return dirRef.current;
}
