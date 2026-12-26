import React, { useEffect, useState } from 'react';
import { shouldSkipMotion } from '../utils/motion';

interface RollingNumberProps {
  value: string;
  className?: string;
  digitClassName?: string;
}

const DIGIT_RE = /^[0-9]$/;
const TOKEN_RE = /(\d+|\D+)/g;

interface DigitState {
  tick: number;
  prevChar: string;
  dir: 'up' | 'down';
}

interface RollSnapshot {
  prevValue: string;
  states: Map<number, DigitState>;
}

function directionFor(oldCh: string, newCh: string): 'up' | 'down' {
  const oldNum = Number(oldCh);
  const newNum = Number(newCh);
  if (oldNum === 9 && newNum === 0) return 'up';
  if (oldNum === 0 && newNum === 9) return 'down';
  return newNum > oldNum ? 'up' : 'down';
}

function computeDigitTransitions(
  prev: string,
  next: string,
  prevStates: Map<number, DigitState>
): Map<number, DigitState> {
  const nextStates = new Map<number, DigitState>();

  const prevTokens = prev.match(TOKEN_RE) ?? [];
  const nextTokens = next.match(TOKEN_RE) ?? [];

  const sameSeparators =
    prevTokens.length === nextTokens.length &&
    prevTokens.every((tok, idx) => {
      const nextTok = nextTokens[idx];
      const isPrevDigits = /^\d+$/.test(tok);
      const isNextDigits = /^\d+$/.test(nextTok);
      if (isPrevDigits && isNextDigits) return true;
      return !isPrevDigits && !isNextDigits && tok === nextTok;
    });

  if (sameSeparators) {
    let prevOffset = 0;
    let nextOffset = 0;
    for (let t = 0; t < nextTokens.length; t += 1) {
      const prevTok = prevTokens[t];
      const nextTok = nextTokens[t];
      if (/^\d+$/.test(nextTok)) {
        for (let j = 0; j < nextTok.length; j += 1) {
          const ch = nextTok[j];
          const nextIdx = nextOffset + j;
          const prevLocalIdx = prevTok.length - (nextTok.length - j);
          if (prevLocalIdx >= 0) {
            const prevIdx = prevOffset + prevLocalIdx;
            const oldCh = prevTok[prevLocalIdx];
            if (oldCh !== ch) {
              const existing = prevStates.get(prevIdx);
              nextStates.set(nextIdx, {
                tick: (existing?.tick ?? 0) + 1,
                prevChar: oldCh,
                dir: directionFor(oldCh, ch),
              });
            } else {
              const existing = prevStates.get(prevIdx);
              if (existing) nextStates.set(nextIdx, existing);
            }
          }
        }
      }
      prevOffset += prevTok.length;
      nextOffset += nextTok.length;
    }
    return nextStates;
  }

  // Fallback: right-align whole string
  const prevChars = Array.from(prev);
  const nextChars = Array.from(next);
  const len = nextChars.length;

  for (let i = 0; i < len; i += 1) {
    const ch = nextChars[i];
    const prevIdx = prevChars.length - (len - i);
    const oldCh = prevIdx >= 0 ? prevChars[prevIdx] : undefined;

    if (DIGIT_RE.test(ch) && oldCh !== undefined && DIGIT_RE.test(oldCh) && oldCh !== ch) {
      const existing = prevStates.get(prevIdx);
      nextStates.set(i, {
        tick: (existing?.tick ?? 0) + 1,
        prevChar: oldCh,
        dir: directionFor(oldCh, ch),
      });
    } else if (DIGIT_RE.test(ch) && oldCh === ch) {
      const existing = prevStates.get(prevIdx);
      if (existing) nextStates.set(i, existing);
    }
  }

  return nextStates;
}

/**
 * Single-DOM-text-node mechanical odometer number readout.
 * Uses CSS `::before { content: attr(data-prev) }` for outgoing digits so
 * `element.textContent` strictly matches `value` at all times.
 */
export const RollingNumber: React.FC<RollingNumberProps> = React.memo(
  ({ value, className, digitClassName }) => {
    const skipMotion = shouldSkipMotion();
    const [snapshot, setSnapshot] = useState<RollSnapshot>(() => ({
      prevValue: value,
      states: new Map<number, DigitState>(),
    }));

    useEffect(() => {
      if (skipMotion) {
        setSnapshot((prev) =>
          prev.prevValue === value && prev.states.size === 0
            ? prev
            : { prevValue: value, states: new Map<number, DigitState>() }
        );
        return;
      }
      setSnapshot((prev) => {
        if (prev.prevValue === value) return prev;
        return {
          prevValue: value,
          states: computeDigitTransitions(prev.prevValue, value, prev.states),
        };
      });
    }, [value, skipMotion]);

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

          const state = snapshot.states.get(i);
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
