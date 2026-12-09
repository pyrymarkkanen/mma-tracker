import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './AuthContext';
import { TimerProvider, useTimer } from './TimerContext';
import { TrainingProvider, useTraining } from './TrainingContext';
import * as timerAudio from '../utils/timerAudio';

vi.mock('../utils/timerAudio', () => ({
  playBellSound: vi.fn(),
  playCountdownTick: vi.fn(),
  playWarningClap: vi.fn(),
  stopWarningClap: vi.fn(),
  unlockAudio: vi.fn(),
}));

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

interface HarnessRef {
  timer: ReturnType<typeof useTimer>;
  training: ReturnType<typeof useTraining>;
}

function setupTimerHarness(): HarnessRef {
  const ref = {} as HarnessRef;

  const Probe: React.FC = () => {
    ref.timer = useTimer();
    ref.training = useTraining();
    return null;
  };

  render(
    <AuthProvider>
      <TrainingProvider>
        <TimerProvider>
          <Probe />
        </TimerProvider>
      </TrainingProvider>
    </AuthProvider>
  );

  return ref;
}

describe('TimerContext 10s warning clapper', () => {
  const baseTime = new Date('2026-12-09T12:00:00.000Z').getTime();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(baseTime);
    vi.clearAllMocks();

    const ls = createMemoryStorage();
    const ss = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(window, 'sessionStorage', { value: ss, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: ss, configurable: true });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('plays warning clapper in each work round for a 15s custom preset and not during rest', () => {
    const harness = setupTimerHarness();

    act(() => {
      const preset = harness.training.saveTimerPreset({
        label: '15s intervalli',
        rounds: 2,
        workSeconds: 15,
        restSeconds: 10,
        prepSeconds: 0,
        sessionTypes: ['conditioning'],
      });
      harness.timer.applyPreset(preset);
    });

    act(() => {
      harness.timer.startOrPause();
    });

    expect(harness.timer.phase).toBe('work');
    expect(harness.timer.currentRound).toBe(1);
    expect(timerAudio.playWarningClap).not.toHaveBeenCalled();

    // Advance 4s -> 11s left
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(harness.timer.remainingSeconds).toBe(11);
    expect(timerAudio.playWarningClap).not.toHaveBeenCalled();

    // Advance 1s -> 10s left: clapper should play once and phaseLabel shows 10 s!
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(harness.timer.remainingSeconds).toBe(10);
    expect(harness.timer.phaseLabel).toContain('• 10 s!');
    expect(timerAudio.playWarningClap).toHaveBeenCalledTimes(1);

    // Advance into rest phase (remaining 10s of round 1)
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(harness.timer.phase).toBe('rest');
    expect(harness.timer.remainingSeconds).toBe(10);
    expect(timerAudio.playWarningClap).toHaveBeenCalledTimes(1);

    // Advance through 10s rest into round 2 work
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(harness.timer.phase).toBe('work');
    expect(harness.timer.currentRound).toBe(2);
    expect(timerAudio.playWarningClap).toHaveBeenCalledTimes(1);

    // Advance 5s into round 2 -> 10s left: clapper plays for round 2
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(harness.timer.remainingSeconds).toBe(10);
    expect(timerAudio.playWarningClap).toHaveBeenCalledTimes(2);
  });

  it('plays warning clapper during work (and not prep) for a 60s custom preset with 5s prep', () => {
    const harness = setupTimerHarness();

    act(() => {
      const preset = harness.training.saveTimerPreset({
        label: 'Oma minuuttierä',
        rounds: 2,
        workSeconds: 60,
        restSeconds: 15,
        prepSeconds: 5,
        sessionTypes: ['sparring'],
      });
      harness.timer.applyPreset(preset);
    });

    act(() => {
      harness.timer.startOrPause();
    });

    expect(harness.timer.phase).toBe('prep');

    // Finish 5s prep -> work starts
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(harness.timer.phase).toBe('work');
    expect(timerAudio.playWarningClap).not.toHaveBeenCalled();

    // Advance 49s -> 11s left
    act(() => {
      vi.advanceTimersByTime(49000);
    });
    expect(harness.timer.remainingSeconds).toBe(11);
    expect(timerAudio.playWarningClap).not.toHaveBeenCalled();

    // Advance 1s -> 10s left
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(harness.timer.remainingSeconds).toBe(10);
    expect(timerAudio.playWarningClap).toHaveBeenCalledTimes(1);
  });

  it('does not play warning clapper for 10s rounds or built-in 8s alactic preset', () => {
    const harness = setupTimerHarness();

    // Test built-in alactic (8s)
    const alactic = harness.timer.allPresets.find((p) => p.id === 'alactic');
    expect(alactic).toBeDefined();

    act(() => {
      harness.timer.applyPreset(alactic!);
      harness.timer.setPrepSeconds(0);
    });

    act(() => {
      harness.timer.startOrPause();
    });

    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(timerAudio.playWarningClap).not.toHaveBeenCalled();

    // Test custom 10s round
    act(() => {
      harness.timer.reset();
      harness.timer.setRounds(1);
      harness.timer.setWorkSeconds(10);
      harness.timer.setPrepSeconds(0);
    });

    act(() => {
      harness.timer.startOrPause();
    });

    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(harness.timer.phase).toBe('finished');
    expect(timerAudio.playWarningClap).not.toHaveBeenCalled();
  });

  it('still plays warning clapper once when throttled ticks skip over second 10', () => {
    const harness = setupTimerHarness();

    act(() => {
      harness.timer.setRounds(1);
      harness.timer.setWorkSeconds(15);
      harness.timer.setPrepSeconds(0);
    });

    act(() => {
      harness.timer.startOrPause();
    });

    // Advance 4s -> 11s left
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(harness.timer.remainingSeconds).toBe(11);
    expect(timerAudio.playWarningClap).not.toHaveBeenCalled();

    // Simulate browser timer throttling jumping from 4s elapsed to 6.25s elapsed (9s left)
    act(() => {
      vi.setSystemTime(baseTime + 6000);
      vi.advanceTimersByTime(250);
    });

    expect(harness.timer.remainingSeconds).toBe(9);
    expect(timerAudio.playWarningClap).toHaveBeenCalledTimes(1);

    // Ensure it does not replay on 8s..4s
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(harness.timer.remainingSeconds).toBe(4);
    expect(timerAudio.playWarningClap).toHaveBeenCalledTimes(1);
  });

  it('skips warning clapper and plays countdown tick when jumping straight to <= 3s', () => {
    const harness = setupTimerHarness();

    act(() => {
      harness.timer.setRounds(1);
      harness.timer.setWorkSeconds(15);
      harness.timer.setPrepSeconds(0);
    });

    act(() => {
      harness.timer.startOrPause();
    });

    // Advance 3s -> 12s left
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(harness.timer.remainingSeconds).toBe(12);
    expect(timerAudio.playWarningClap).not.toHaveBeenCalled();
    expect(timerAudio.playCountdownTick).not.toHaveBeenCalled();

    // Jump straight to 2s left
    act(() => {
      vi.setSystemTime(baseTime + 13000);
      vi.advanceTimersByTime(250);
    });

    expect(harness.timer.remainingSeconds).toBe(2);
    expect(timerAudio.playWarningClap).not.toHaveBeenCalled();
    expect(timerAudio.playCountdownTick).toHaveBeenCalledTimes(1);
  });
});
