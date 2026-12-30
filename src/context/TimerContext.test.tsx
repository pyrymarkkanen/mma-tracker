import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './AuthContext';
import { TimerProvider, useTimer } from './TimerContext';
import { TrainingProvider, useTraining } from './TrainingContext';
import * as timerAudio from '../utils/timerAudio';

vi.mock('../utils/timerAudio', () => ({
  playCountdownTick: vi.fn(),
  playRoundEndSound: vi.fn(),
  playRoundStartSound: vi.fn(),
  playWarningClap: vi.fn(),
  stopAllTimerAudio: vi.fn(),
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
    expect(harness.timer.phaseLabel).toContain('• 10 s');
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

  it('skips warning clapper and countdown tick when jumping straight to <= 3s during work', () => {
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
    expect(timerAudio.playCountdownTick).not.toHaveBeenCalled();
  });

  it('omits 3s countdown ticks during work but plays them during prep and rest', () => {
    const harness = setupTimerHarness();

    act(() => {
      harness.timer.setRounds(2);
      harness.timer.setWorkSeconds(10);
      harness.timer.setRestSeconds(5);
      harness.timer.setPrepSeconds(4);
    });

    act(() => {
      harness.timer.startOrPause();
    });

    expect(harness.timer.phase).toBe('prep');
    expect(timerAudio.playCountdownTick).not.toHaveBeenCalled();

    // Advance through 4s prep (3, 2, 1s left -> 3 countdown ticks)
    for (let s = 0; s < 4; s += 1) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    }
    expect(harness.timer.phase).toBe('work');
    expect(timerAudio.playCountdownTick).toHaveBeenCalledTimes(3);

    // Advance through entire 10s work round -> no additional countdown ticks during work
    for (let s = 0; s < 10; s += 1) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    }
    expect(harness.timer.phase).toBe('rest');
    expect(timerAudio.playCountdownTick).toHaveBeenCalledTimes(3);

    // Advance through 5s rest (3, 2, 1s left -> 3 more countdown ticks)
    for (let s = 0; s < 5; s += 1) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    }
    expect(harness.timer.phase).toBe('work');
    expect(harness.timer.currentRound).toBe(2);
    expect(timerAudio.playCountdownTick).toHaveBeenCalledTimes(6);
  });

  it('defaults to digital sound style for custom times and plays start/end cues', () => {
    const harness = setupTimerHarness();
    expect(harness.timer.soundStyle).toBe('airhorn'); // initial mma preset

    // Customizing from mma switches soundStyle to 'digital'
    act(() => {
      harness.timer.setRounds(2);
      harness.timer.setWorkSeconds(5);
      harness.timer.setRestSeconds(5);
      harness.timer.setPrepSeconds(5);
    });
    expect(harness.timer.soundStyle).toBe('digital');

    act(() => {
      harness.timer.startOrPause();
    });
    expect(timerAudio.playRoundStartSound).not.toHaveBeenCalled();
    expect(timerAudio.playRoundEndSound).not.toHaveBeenCalled();

    // Finish prep -> round 1 work starts ('digital' #1)
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(harness.timer.phase).toBe('work');
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledTimes(1);
    expect(timerAudio.playRoundStartSound).toHaveBeenLastCalledWith('digital');
    expect(timerAudio.playRoundEndSound).not.toHaveBeenCalled();

    // Finish round 1 work -> rest starts ('digital' #1)
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(harness.timer.phase).toBe('rest');
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledTimes(1);
    expect(timerAudio.playRoundEndSound).toHaveBeenCalledTimes(1);
    expect(timerAudio.playRoundEndSound).toHaveBeenLastCalledWith('digital');

    // Finish rest -> round 2 work starts ('digital' #2)
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(harness.timer.phase).toBe('work');
    expect(harness.timer.currentRound).toBe(2);
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledTimes(2);
    expect(timerAudio.playRoundStartSound).toHaveBeenLastCalledWith('digital');
    expect(timerAudio.playRoundEndSound).toHaveBeenCalledTimes(1);

    // Finish round 2 work -> finished ('digital' #2)
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(harness.timer.phase).toBe('finished');
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledTimes(2);
    expect(timerAudio.playRoundEndSound).toHaveBeenCalledTimes(2);
    expect(timerAudio.playRoundEndSound).toHaveBeenLastCalledWith('digital');

    // Without prep or rest: idle -> work (start), work -> work (end), work -> finished (end)
    vi.clearAllMocks();
    act(() => {
      harness.timer.reset();
      harness.timer.setRounds(2);
      harness.timer.setWorkSeconds(5);
      harness.timer.setRestSeconds(0);
      harness.timer.setPrepSeconds(0);
    });

    act(() => {
      harness.timer.startOrPause();
    });
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledTimes(1);
    expect(timerAudio.playRoundStartSound).toHaveBeenLastCalledWith('digital');
    expect(timerAudio.playRoundEndSound).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(harness.timer.phase).toBe('work');
    expect(harness.timer.currentRound).toBe(2);
    expect(timerAudio.playRoundEndSound).toHaveBeenCalledTimes(1);
    expect(timerAudio.playRoundEndSound).toHaveBeenLastCalledWith('digital');
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(harness.timer.phase).toBe('finished');
    expect(timerAudio.playRoundEndSound).toHaveBeenCalledTimes(2);
    expect(timerAudio.playRoundEndSound).toHaveBeenLastCalledWith('digital');
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledTimes(1);
  });

  it('defaults to airhorn for combat presets (mma, boxing, bjj) and digital for conditioning presets', () => {
    const harness = setupTimerHarness();

    for (const presetId of ['mma', 'boxing', 'bjj'] as const) {
      const preset = harness.timer.allPresets.find((p) => p.id === presetId);
      expect(preset).toBeDefined();
      act(() => {
        harness.timer.applyPreset(preset!);
        harness.timer.setPrepSeconds(0);
      });
      expect(harness.timer.soundStyle).toBe('airhorn');

      vi.clearAllMocks();
      act(() => {
        harness.timer.startOrPause();
      });
      expect(timerAudio.playRoundStartSound).toHaveBeenCalledWith('airhorn');
      act(() => {
        vi.advanceTimersByTime(preset!.workSeconds * 1000);
      });
      expect(timerAudio.playRoundEndSound).toHaveBeenCalledTimes(1);
      expect(timerAudio.playRoundEndSound).toHaveBeenCalledWith('airhorn');
    }

    for (const presetId of ['alactic', 'lactic'] as const) {
      const preset = harness.timer.allPresets.find((p) => p.id === presetId);
      expect(preset).toBeDefined();
      act(() => {
        harness.timer.applyPreset(preset!);
        harness.timer.setPrepSeconds(0);
      });
      expect(harness.timer.soundStyle).toBe('digital');

      vi.clearAllMocks();
      act(() => {
        harness.timer.startOrPause();
      });
      expect(timerAudio.playRoundStartSound).toHaveBeenCalledWith('digital');
      act(() => {
        vi.advanceTimersByTime(preset!.workSeconds * 1000);
      });
      expect(timerAudio.playRoundEndSound).toHaveBeenCalledTimes(1);
      expect(timerAudio.playRoundEndSound).toHaveBeenCalledWith('digital');
    }
  });

  it('respects explicit setSoundStyle override (bell/airhorn/digital) across custom edits and presets', () => {
    const harness = setupTimerHarness();

    // Explicitly select bell, then customize times -> bell stays selected
    act(() => {
      harness.timer.setSoundStyle('bell');
      harness.timer.setRounds(1);
      harness.timer.setWorkSeconds(5);
      harness.timer.setPrepSeconds(0);
    });
    expect(harness.timer.soundStyle).toBe('bell');

    act(() => {
      harness.timer.startOrPause();
    });
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledWith('bell');
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(timerAudio.playRoundEndSound).toHaveBeenCalledTimes(1);
    expect(timerAudio.playRoundEndSound).toHaveBeenCalledWith('bell');

    // Explicitly select airhorn, then customize times -> airhorn stays selected
    vi.clearAllMocks();
    act(() => {
      harness.timer.reset();
      harness.timer.setSoundStyle('airhorn');
      harness.timer.setRounds(1);
      harness.timer.setWorkSeconds(5);
      harness.timer.setPrepSeconds(0);
    });
    expect(harness.timer.soundStyle).toBe('airhorn');

    act(() => {
      harness.timer.startOrPause();
    });
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledWith('airhorn');
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(timerAudio.playRoundEndSound).toHaveBeenCalledWith('airhorn');

    // Apply mma preset (resets to airhorn), then explicitly switch to bell or digital
    vi.clearAllMocks();
    const mma = harness.timer.allPresets.find((p) => p.id === 'mma')!;
    act(() => {
      harness.timer.applyPreset(mma);
      harness.timer.setSoundStyle('digital');
      harness.timer.setPrepSeconds(0);
    });
    expect(harness.timer.soundStyle).toBe('digital');

    act(() => {
      harness.timer.startOrPause();
    });
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledWith('digital');
    act(() => {
      vi.advanceTimersByTime(mma.workSeconds * 1000);
    });
    expect(timerAudio.playRoundEndSound).toHaveBeenCalledWith('digital');
  });

  it('defaults legacy custom presets to digital and preserves explicit bell/airhorn/digital on custom presets', () => {
    const harness = setupTimerHarness();

    let legacyPreset!: ReturnType<typeof harness.training.saveTimerPreset>;
    let bellPreset!: ReturnType<typeof harness.training.saveTimerPreset>;
    let airhornPreset!: ReturnType<typeof harness.training.saveTimerPreset>;
    act(() => {
      legacyPreset = harness.training.saveTimerPreset({
        label: 'Vanha oma pohja',
        rounds: 3,
        workSeconds: 60,
        restSeconds: 30,
        prepSeconds: 5,
        sessionTypes: ['conditioning'],
      });
      bellPreset = harness.training.saveTimerPreset({
        label: 'Kello-sparri',
        rounds: 3,
        workSeconds: 180,
        restSeconds: 60,
        prepSeconds: 5,
        sessionTypes: ['sparring'],
        soundStyle: 'bell',
      });
      airhornPreset = harness.training.saveTimerPreset({
        label: 'Torvi-sparri',
        rounds: 3,
        workSeconds: 180,
        restSeconds: 60,
        prepSeconds: 5,
        sessionTypes: ['sparring'],
        soundStyle: 'airhorn',
      });
    });

    act(() => {
      harness.timer.applyPreset(legacyPreset);
    });
    expect(harness.timer.soundStyle).toBe('digital');

    act(() => {
      harness.timer.applyPreset(bellPreset);
    });
    expect(harness.timer.soundStyle).toBe('bell');

    act(() => {
      harness.timer.applyPreset(airhornPreset);
    });
    expect(harness.timer.soundStyle).toBe('airhorn');
  });

  it('stops all timer audio on pause, mute, reset, and preset change', () => {
    const harness = setupTimerHarness();

    act(() => {
      harness.timer.setRounds(2);
      harness.timer.setWorkSeconds(15);
      harness.timer.setPrepSeconds(0);
    });

    act(() => {
      harness.timer.startOrPause();
    });
    vi.clearAllMocks();

    // Pause
    act(() => {
      harness.timer.startOrPause();
    });
    expect(timerAudio.stopAllTimerAudio).toHaveBeenCalled();

    // Mute
    vi.clearAllMocks();
    act(() => {
      harness.timer.toggleSound();
    });
    expect(timerAudio.stopAllTimerAudio).toHaveBeenCalledTimes(1);

    // Reset
    vi.clearAllMocks();
    act(() => {
      harness.timer.reset();
    });
    expect(timerAudio.stopAllTimerAudio).toHaveBeenCalledTimes(1);

    // Apply preset
    vi.clearAllMocks();
    const boxing = harness.timer.allPresets.find((p) => p.id === 'boxing');
    expect(boxing).toBeDefined();
    act(() => {
      harness.timer.applyPreset(boxing!);
    });
    expect(timerAudio.stopAllTimerAudio).toHaveBeenCalledTimes(1);
  });

  it('does not kill round end sound on final round finish or round start sound on 0s prep start', () => {
    const harness = setupTimerHarness();

    act(() => {
      harness.timer.setRounds(1);
      harness.timer.setWorkSeconds(10);
      harness.timer.setPrepSeconds(0);
    });
    vi.clearAllMocks();

    act(() => {
      harness.timer.startOrPause();
    });
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledTimes(1);
    expect(timerAudio.stopAllTimerAudio).not.toHaveBeenCalled();

    vi.clearAllMocks();
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(harness.timer.phase).toBe('finished');
    expect(timerAudio.playRoundEndSound).toHaveBeenCalledTimes(1);
    // Only the pre-transition cleanup inside advancePhase runs, NOT a post-cue effect stop
    const endOrder = (timerAudio.playRoundEndSound as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
    const stopOrders = (timerAudio.stopAllTimerAudio as ReturnType<typeof vi.fn>).mock.invocationCallOrder;
    expect(stopOrders.every((o) => o < endOrder)).toBe(true);
  });

  it('catches up across multiple elapsed phases after background throttling', () => {
    const harness = setupTimerHarness();

    act(() => {
      harness.timer.setRounds(3);
      harness.timer.setPrepSeconds(5);
      harness.timer.setWorkSeconds(60);
      harness.timer.setRestSeconds(60);
    });

    act(() => {
      harness.timer.startOrPause();
    });
    expect(harness.timer.phase).toBe('prep');

    // Jump system clock forward 135s: 5s prep + 60s work (R1) + 60s rest (R1) + 10s into R2 work -> 50s left
    vi.clearAllMocks();
    act(() => {
      vi.setSystemTime(baseTime + 135_000);
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(harness.timer.phase).toBe('work');
    expect(harness.timer.currentRound).toBe(2);
    expect(harness.timer.remainingSeconds).toBe(50);
    expect(harness.timer.completedRounds).toBe(1);
    expect(timerAudio.playRoundStartSound).toHaveBeenCalledTimes(1);
  });

  it('counts only completed rounds when earlier rounds are skipped', () => {
    const harness = setupTimerHarness();

    act(() => {
      harness.timer.setRounds(4);
      harness.timer.setPrepSeconds(0);
      harness.timer.setWorkSeconds(10);
      harness.timer.setRestSeconds(0);
    });

    act(() => {
      harness.timer.startOrPause();
    });

    // Skip rounds 1, 2, 3 without counting as completed
    act(() => {
      harness.timer.advancePhase(false, false);
      harness.timer.advancePhase(false, false);
      harness.timer.advancePhase(false, false);
    });
    expect(harness.timer.currentRound).toBe(4);
    expect(harness.timer.completedRounds).toBe(0);

    // Let round 4 finish naturally -> only 1 completed round
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(harness.timer.phase).toBe('finished');
    expect(harness.timer.completedRounds).toBe(1);
  });

  it('re-acquires wake lock after sentinel release and releases immediately if paused mid-request', async () => {
    const releaseFns: Array<ReturnType<typeof vi.fn>> = [];
    const listeners: Array<() => void> = [];
    let resolvePending: ((s: unknown) => void) | null = null;
    let callCount = 0;

    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: vi.fn(() => {
          callCount += 1;
          if (callCount === 1) {
            const release = vi.fn(() => Promise.resolve());
            releaseFns.push(release);
            return Promise.resolve({
              released: false,
              release,
              addEventListener: (_type: string, cb: () => void) => listeners.push(cb),
            });
          }
          if (callCount === 2) {
            const release = vi.fn(() => Promise.resolve());
            releaseFns.push(release);
            return Promise.resolve({
              released: false,
              release,
              addEventListener: (_type: string, cb: () => void) => listeners.push(cb),
            });
          }
          return new Promise((resolve) => {
            resolvePending = resolve;
          });
        }),
      },
    });

    const harness = setupTimerHarness();
    await act(async () => {
      harness.timer.startOrPause();
      await Promise.resolve();
    });
    expect(harness.timer.wakeLockActive).toBe(true);

    // Browser releases wake lock when backgrounded
    act(() => {
      listeners.forEach((cb) => cb());
    });
    expect(harness.timer.wakeLockActive).toBe(false);

    // Returning to visible re-acquires wake lock
    await act(async () => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(callCount).toBe(2);
    expect(harness.timer.wakeLockActive).toBe(true);

    // Pause -> resume (starts pending request #3) -> pause before request resolves
    act(() => {
      harness.timer.startOrPause(); // pause
    });
    act(() => {
      harness.timer.startOrPause(); // resume -> starts request #3
    });
    act(() => {
      harness.timer.startOrPause(); // pause immediately before promise resolves
    });
    const staleRelease = vi.fn(() => Promise.resolve());
    await act(async () => {
      resolvePending?.({ released: false, release: staleRelease, addEventListener: vi.fn() });
      await Promise.resolve();
    });
    expect(staleRelease).toHaveBeenCalledTimes(1);
    expect(harness.timer.wakeLockActive).toBe(false);
  });

  it('preserves sub-second remaining time across repeated pause/resume without inflating duration', () => {
    const harness = setupTimerHarness();
    act(() => {
      harness.timer.setRounds(1);
      harness.timer.setWorkSeconds(5);
      harness.timer.setPrepSeconds(0);
    });

    act(() => {
      harness.timer.startOrPause();
    });
    expect(harness.timer.phase).toBe('work');

    // Run 500ms -> 4500ms left, pause & resume 3 times
    for (let i = 0; i < 3; i += 1) {
      act(() => {
        vi.advanceTimersByTime(500);
      });
      act(() => {
        harness.timer.startOrPause(); // pause
      });
      act(() => {
        vi.advanceTimersByTime(2000); // paused time does not count
      });
      act(() => {
        harness.timer.startOrPause(); // resume
      });
    }

    // 3 * 500ms = 1500ms elapsed, so 3500ms remain (not inflated to 4000–5000ms)
    expect(harness.timer.phase).toBe('work');
    act(() => {
      vi.advanceTimersByTime(3400);
    });
    expect(harness.timer.phase).toBe('work');
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(harness.timer.phase).toBe('finished');
  });
});
