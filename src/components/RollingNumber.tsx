import React, { useEffect, useRef } from 'react';
import { shouldSkipMotion } from '../utils/motion';

interface RollingNumberProps {
  value: string;
  className?: string;
  digitClassName?: string;
}

const DIGIT_RE = /^[0-9]$/;

interface DigitState {
  tick: number;
  prevChar: string;
  dir: 'up' | 'down';
}

/**
 * Single-DOM-text-node mechanical odometer number readout.
 * Uses CSS `::before { content: attr(data-prev) }` for outgoing digits so
 * `element.textContent` strictly matches `value` at all times.
 */
export const RollingNumber: React.FC<RollingNumberProps> = React.memo(
  ({ value, className, digitClassName }) => {
    const prevValueRef = useRef<string>(value);
    const digitStatesRef = useRef<Map<number, DigitState>>(new Map());
    const skipMotion = shouldSkipMotion();

    if (!skipMotion && prevValueRef.current !== value) {
      const prev = prevValueRef.current;
      const prevStates = digitStatesRef.current;
      const nextStates = new Map<number, DigitState>();

      const prevChars = Array.from(prev);
      const nextChars = Array.from(value);
      const len = nextChars.length;

      for (let i = 0; i < len; i += 1) {
        const ch = nextChars[i];
        const prevIdx = prevChars.length - (len - i);
        const oldCh = prevIdx >= 0 ? prevChars[prevIdx] : undefined;

        if (DIGIT_RE.test(ch) && oldCh !== undefined && DIGIT_RE.test(oldCh) && oldCh !== ch) {
          const oldNum = Number(oldCh);
          const newNum = Number(ch);
          let dir: 'up' | 'down';
          if (oldNum === 9 && newNum === 0) dir = 'up';
          else if (oldNum === 0 && newNum === 9) dir = 'down';
          else dir = newNum > oldNum ? 'up' : 'down';

          const existing = prevStates.get(prevIdx);
          nextStates.set(i, {
            tick: (existing?.tick ?? 0) + 1,
            prevChar: oldCh,
            dir,
          });
        } else if (DIGIT_RE.test(ch) && oldCh === ch) {
          const existing = prevStates.get(prevIdx);
          if (existing) {
            nextStates.set(i, existing);
          }
        }
      }
      digitStatesRef.current = nextStates;
      prevValueRef.current = value;
    }

    useEffect(() => {
      prevValueRef.current = value;
    }, [value]);

    const rootClass = className ? `rolling-number ${className}` : 'rolling-number';

    if (skipMotion) {
      return <span className={rootClass}>{value}</span>;
    }

    const chars = Array.from(value);

    return (
      <span className={rootClass}>
        {chars.map((ch, i) => {
          if (!DIGIT_RE.test(ch)) {
            return (
              <span key={`s-${i}`} className="rolling-char rolling-char-static">
                {ch}
              </span>
            );
          }

          const state = digitStatesRef.current.get(i);
          const isRolling = Boolean(state && state.tick > 0);
          const classes = [
            'rolling-char',
            'rolling-digit',
            isRolling && state ? `is-rolling-${state.dir}` : '',
            digitClassName ?? '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <span
              key={`d-${i}-${state?.tick ?? 0}`}
              className={classes}
              data-prev={isRolling && state ? state.prevChar : undefined}
            >
              {ch}
            </span>
          );
        })}
      </span>
    );
  }
);
RollingNumber.displayName = 'RollingNumber';
