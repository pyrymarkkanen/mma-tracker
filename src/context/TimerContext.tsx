import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { SessionType, TimerPreset, TimerSoundStyle } from '../types/training';
import { BUILTIN_TIMER_PRESETS } from '../utils/preferences';
import { triggerHaptic } from '../utils/haptics';
import {
  playCountdownTick,
  playRoundEndSound,
  playRoundStartSound,
  playWarningClap,
  stopAllTimerAudio,
  unlockAudio,
} from '../utils/timerAudio';
import type { QuickLogPreselect } from '../views/DashboardView';
import { useTrainingData, useTrainingPreferences } from './TrainingContext';

export type TimerPhase = 'idle' | 'prep' | 'work' | 'rest' | 'finished';

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface TimerStateContextValue {
  allPresets: TimerPreset[];
  activePresetId: string;
  rounds: number;
  workSeconds: number;
  restSeconds: number;
  prepSeconds: number;
  soundEnabled: boolean;
  soundStyle: TimerSoundStyle;
  phase: TimerPhase;
  currentRound: number;
  running: boolean;
  completedRounds: number;
  wakeLockActive: boolean;
  isSessionInProgress: boolean;
  isWarningActive: boolean;
  phaseClass: string;
  startOrPause: () => void;
  advancePhase: (playAudio?: boolean, countAsCompleted?: boolean) => void;
  reset: () => void;
  applyPreset: (preset: TimerPreset) => void;
  selectPresetIdWithoutReset: (presetId: string) => void;
  setRounds: (val: number) => void;
  setWorkSeconds: (val: number) => void;
  setRestSeconds: (val: number) => void;
  setPrepSeconds: (val: number) => void;
  setSoundStyle: (style: TimerSoundStyle) => void;
  toggleSound: () => void;
  buildQuickLogPreselect: () => QuickLogPreselect;
}

export interface TimerClockContextValue {
  remainingSeconds: number;
  totalRemainingWorkoutSeconds: number;
  nextPhaseText: string;
  progressPercent: number;
  phaseLabel: string;
}

type TimerContextValue = TimerStateContextValue & TimerClockContextValue;

const TimerStateContext = createContext<TimerStateContextValue | null>(null);
const TimerClockContext = createContext<TimerClockContextValue | null>(null);
const TimerActiveContext = createContext<boolean>(false);

export const TimerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data } = useTrainingData();
  const preferences = useTrainingPreferences();

  const [activePresetId, setActivePresetId] = useState<string>('mma');
  const [rounds, setRoundsState] = useState(5);
  const [workSeconds, setWorkSecondsState] = useState(300);
  const [restSeconds, setRestSecondsState] = useState(60);
  const [prepSeconds, setPrepSecondsState] = useState(5);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundStyle, setSoundStyleState] = useState<TimerSoundStyle>('airhorn');

  const [phase, setPhase] = useState<TimerPhase>('idle');
  const [currentRound, setCurrentRound] = useState(1);
  const [remainingSeconds, setRemainingSeconds] = useState(300);
  const [running, setRunning] = useState(false);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const wakeLockRef = useRef<{
    released?: boolean;
    release: () => Promise<void>;
    addEventListener?: (type: 'release', listener: () => void) => void;
  } | null>(null);
  const isMountedRef = useRef(true);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const soundStyleRef = useRef<TimerSoundStyle>(soundStyle);
  soundStyleRef.current = soundStyle;
  const soundStyleOverrideRef = useRef(false);
  const activePresetIdRef = useRef(activePresetId);
  activePresetIdRef.current = activePresetId;

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const roundRef = useRef(currentRound);
  roundRef.current = currentRound;
  const runningRef = useRef(running);
  runningRef.current = running;
  const remainingSecondsRef = useRef(remainingSeconds);
  remainingSecondsRef.current = remainingSeconds;
  const phaseEndTimeRef = useRef<number | null>(null);
  const pausedRemainingMsRef = useRef<number | null>(null);
  const lastCueSecondRef = useRef<number | null>(null);
  const warningClapPlayedRef = useRef(false);

  const allPresets = useMemo(
    () => [...BUILTIN_TIMER_PRESETS, ...preferences.customTimerPresets],
    [preferences.customTimerPresets]
  );

  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: {
          request: (type: 'screen') => Promise<{
            released?: boolean;
            release: () => Promise<void>;
            addEventListener?: (type: 'release', listener: () => void) => void;
          }>;
        };
      };
      if (!nav.wakeLock) return;
      if (wakeLockRef.current && !wakeLockRef.current.released) return;

      const sentinel = await nav.wakeLock.request('screen');
      if (!runningRef.current || !isMountedRef.current) {
        void sentinel.release().catch(() => {});
        return;
      }

      wakeLockRef.current = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
          if (isMountedRef.current) {
            setWakeLockActive(false);
          }
        }
      });
      setWakeLockActive(true);
    } catch {
      if (isMountedRef.current) {
        setWakeLockActive(false);
      }
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    try {
      const sentinel = wakeLockRef.current;
      wakeLockRef.current = null;
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    } catch {
      wakeLockRef.current = null;
    } finally {
      if (isMountedRef.current) {
        setWakeLockActive(false);
      }
    }
  }, []);

  useEffect(() => {
    if (running) {
      void acquireWakeLock();
    } else {
      releaseWakeLock();
    }
  }, [running, acquireWakeLock, releaseWakeLock]);

  useEffect(() => {
    isMountedRef.current = true;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && runningRef.current) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      isMountedRef.current = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseWakeLock();
      stopAllTimerAudio();
    };
  }, [acquireWakeLock, releaseWakeLock]);

  const advanceSinglePhase = useCallback(
    (
      countAsCompleted: boolean,
      anchorMs: number
    ): 'roundStart' | 'roundEnd' | null => {
      const curPhase = phaseRef.current;
      const curRound = roundRef.current;
      lastCueSecondRef.current = null;
      warningClapPlayedRef.current = false;

      const scheduleNext = (seconds: number) => {
        phaseEndTimeRef.current = runningRef.current ? anchorMs + seconds * 1000 : null;
        setRemainingSeconds(seconds);
      };

      if (curPhase === 'prep') {
        phaseRef.current = 'work';
        setPhase('work');
        scheduleNext(workSeconds);
        return 'roundStart';
      }

      if (curPhase === 'work') {
        if (countAsCompleted) {
          setCompletedRounds((prev) => Math.min(rounds, prev + 1));
        }
        if (curRound >= rounds) {
          phaseRef.current = 'finished';
          phaseEndTimeRef.current = null;
          runningRef.current = false;
          setPhase('finished');
          setRemainingSeconds(0);
          setRunning(false);
          return 'roundEnd';
        }
        if (restSeconds > 0) {
          phaseRef.current = 'rest';
          setPhase('rest');
          scheduleNext(restSeconds);
          return 'roundEnd';
        }
        roundRef.current = curRound + 1;
        phaseRef.current = 'work';
        setCurrentRound(curRound + 1);
        setPhase('work');
        scheduleNext(workSeconds);
        return 'roundEnd';
      }

      if (curPhase === 'rest') {
        if (curRound >= rounds) {
          phaseRef.current = 'finished';
          phaseEndTimeRef.current = null;
          runningRef.current = false;
          setPhase('finished');
          setRemainingSeconds(0);
          setRunning(false);
          return 'roundEnd';
        }
        roundRef.current = curRound + 1;
        phaseRef.current = 'work';
        setCurrentRound(curRound + 1);
        setPhase('work');
        scheduleNext(workSeconds);
        return 'roundStart';
      }

      return null;
    },
    [rounds, workSeconds, restSeconds]
  );

  const playTransitionCue = useCallback(
    (cue: 'roundStart' | 'roundEnd' | null, playAudio: boolean) => {
      if (!cue) return;
      triggerHaptic(cue);
      if (!playAudio || !soundEnabledRef.current) return;
      if (cue === 'roundStart') {
        playRoundStartSound(soundStyleRef.current);
      } else {
        playRoundEndSound(soundStyleRef.current);
      }
    },
    []
  );

  const advancePhase = useCallback(
    (playAudio: boolean = false, countAsCompleted: boolean = true) => {
      stopAllTimerAudio();
      const cue = advanceSinglePhase(countAsCompleted, Date.now());
      playTransitionCue(cue, playAudio);
    },
    [advanceSinglePhase, playTransitionCue]
  );

  useEffect(() => {
    if (!running) return;

    let timerId: number | null = null;
    let active = true;

    const clearScheduled = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleNextTick = () => {
      clearScheduled();
      if (!active || !runningRef.current) return;
      const end = phaseEndTimeRef.current;
      if (end === null) return;
      const msLeft = end - Date.now();
      // Wake up precisely on the next whole-second boundary, capped at 250ms for throttled-clock recovery
      const remainder = msLeft > 0 ? msLeft % 1000 : 0;
      const delayMs = msLeft <= 0 ? 16 : remainder === 0 ? 250 : Math.max(16, Math.min(250, remainder + 2));
      timerId = window.setTimeout(tick, delayMs);
    };

    const tick = () => {
      const end = phaseEndTimeRef.current;
      if (end === null) return;
      const now = Date.now();

      if (end <= now) {
        stopAllTimerAudio();
        let lastCue: 'roundStart' | 'roundEnd' | null = null;
        let guard = 0;
        while (
          phaseEndTimeRef.current !== null &&
          phaseEndTimeRef.current <= now &&
          phaseRef.current !== 'finished' &&
          guard < 200
        ) {
          const expiredEnd = phaseEndTimeRef.current;
          const cue = advanceSinglePhase(true, expiredEnd);
          if (cue) lastCue = cue;
          guard += 1;
        }
        playTransitionCue(lastCue, true);

        if (phaseEndTimeRef.current !== null && phaseRef.current !== 'finished') {
          const landedSecs = Math.max(1, Math.ceil((phaseEndTimeRef.current - now) / 1000));
          setRemainingSeconds((prev) => (prev === landedSecs ? prev : landedSecs));
          scheduleNextTick();
        }
        return;
      }

      const msLeft = end - now;
      const secsLeft = Math.max(0, Math.ceil(msLeft / 1000));

      setRemainingSeconds((prev) => (prev === secsLeft ? prev : secsLeft));

      if (lastCueSecondRef.current !== secsLeft) {
        lastCueSecondRef.current = secsLeft;
        if (
          phaseRef.current === 'work' &&
          workSeconds > 10 &&
          secsLeft <= 10 &&
          !warningClapPlayedRef.current
        ) {
          warningClapPlayedRef.current = true;
          triggerHaptic('warning');
          if (soundEnabledRef.current && secsLeft > 3) {
            playWarningClap();
          }
        }
        if (soundEnabledRef.current && phaseRef.current !== 'work' && secsLeft > 0 && secsLeft <= 3) {
          playCountdownTick();
        }
      }

      scheduleNextTick();
    };

    tick();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      clearScheduled();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [running, advanceSinglePhase, playTransitionCue, workSeconds]);

  const startOrPause = useCallback(() => {
    if (soundEnabledRef.current) {
      unlockAudio();
    }

    const curPhase = phaseRef.current;
    if (curPhase === 'idle' || curPhase === 'finished') {
      setCompletedRounds(0);
      roundRef.current = 1;
      setCurrentRound(1);
      lastCueSecondRef.current = null;
      warningClapPlayedRef.current = false;
      pausedRemainingMsRef.current = null;
      runningRef.current = true;
      if (prepSeconds > 0) {
        phaseRef.current = 'prep';
        setPhase('prep');
        setRemainingSeconds(prepSeconds);
        phaseEndTimeRef.current = Date.now() + prepSeconds * 1000;
        triggerHaptic('tap');
      } else {
        phaseRef.current = 'work';
        setPhase('work');
        setRemainingSeconds(workSeconds);
        phaseEndTimeRef.current = Date.now() + workSeconds * 1000;
        triggerHaptic('roundStart');
        if (soundEnabledRef.current) playRoundStartSound(soundStyleRef.current);
      }
      setRunning(true);
      return;
    }

    if (runningRef.current) {
      stopAllTimerAudio();
      if (phaseEndTimeRef.current !== null) {
        const msLeft = Math.max(0, phaseEndTimeRef.current - Date.now());
        pausedRemainingMsRef.current = msLeft;
        const secsLeft = Math.max(1, Math.ceil(msLeft / 1000));
        setRemainingSeconds(secsLeft);
      }
      phaseEndTimeRef.current = null;
      runningRef.current = false;
      setRunning(false);
    } else {
      const resumeMs = pausedRemainingMsRef.current ?? remainingSecondsRef.current * 1000;
      pausedRemainingMsRef.current = null;
      phaseEndTimeRef.current = Date.now() + resumeMs;
      lastCueSecondRef.current = null;
      runningRef.current = true;
      setRunning(true);
    }
  }, [prepSeconds, workSeconds]);

  const reset = useCallback(() => {
    stopAllTimerAudio();
    phaseEndTimeRef.current = null;
    pausedRemainingMsRef.current = null;
    lastCueSecondRef.current = null;
    warningClapPlayedRef.current = false;
    runningRef.current = false;
    phaseRef.current = 'idle';
    roundRef.current = 1;
    setRunning(false);
    setPhase('idle');
    setCurrentRound(1);
    setCompletedRounds(0);
    setRemainingSeconds(workSeconds);
  }, [workSeconds]);

  const applyPreset = useCallback((preset: TimerPreset) => {
    stopAllTimerAudio();
    phaseEndTimeRef.current = null;
    pausedRemainingMsRef.current = null;
    lastCueSecondRef.current = null;
    warningClapPlayedRef.current = false;
    runningRef.current = false;
    phaseRef.current = 'idle';
    roundRef.current = 1;
    setRunning(false);
    setPhase('idle');
    setCurrentRound(1);
    setCompletedRounds(0);
    const nextStyle: TimerSoundStyle = preset.soundStyle ?? 'digital';
    soundStyleOverrideRef.current = false;
    soundStyleRef.current = nextStyle;
    setSoundStyleState(nextStyle);
    activePresetIdRef.current = preset.id;
    setActivePresetId(preset.id);
    setRoundsState(preset.rounds);
    setWorkSecondsState(preset.workSeconds);
    setRestSecondsState(preset.restSeconds);
    if (preset.prepSeconds !== undefined) {
      setPrepSecondsState(preset.prepSeconds);
    }
    setRemainingSeconds(preset.workSeconds);
  }, []);

  const setSoundStyle = useCallback((style: TimerSoundStyle) => {
    soundStyleOverrideRef.current = true;
    soundStyleRef.current = style;
    setSoundStyleState(style);
  }, []);

  const markCustomPreset = useCallback(() => {
    if (activePresetIdRef.current !== 'custom') {
      activePresetIdRef.current = 'custom';
      setActivePresetId('custom');
      if (!soundStyleOverrideRef.current) {
        soundStyleRef.current = 'digital';
        setSoundStyleState('digital');
      }
    }
  }, []);

  const setRounds = useCallback(
    (val: number) => {
      const clamped = Math.max(1, Math.min(30, Math.round(val)));
      pausedRemainingMsRef.current = null;
      setRoundsState(clamped);
      markCustomPreset();
    },
    [markCustomPreset]
  );

  const setWorkSeconds = useCallback(
    (val: number) => {
      const clamped = Math.max(5, Math.min(900, Math.round(val)));
      pausedRemainingMsRef.current = null;
      setWorkSecondsState(clamped);
      markCustomPreset();
      if (phaseRef.current === 'idle') {
        setRemainingSeconds(clamped);
      }
    },
    [markCustomPreset]
  );

  const setRestSeconds = useCallback(
    (val: number) => {
      const clamped = Math.max(0, Math.min(300, Math.round(val)));
      pausedRemainingMsRef.current = null;
      setRestSecondsState(clamped);
      markCustomPreset();
    },
    [markCustomPreset]
  );

  const setPrepSeconds = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(30, Math.round(val)));
    pausedRemainingMsRef.current = null;
    setPrepSecondsState(clamped);
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      if (prev) {
        stopAllTimerAudio();
      }
      return !prev;
    });
  }, []);

  const buildQuickLogPreselect = useCallback((): QuickLogPreselect => {
    const loggedRounds = completedRounds > 0 ? completedRounds : rounds;
    const totalSecs = loggedRounds * workSeconds + Math.max(0, loggedRounds - 1) * restSeconds;
    const durationMinutes = Math.max(5, Math.round(totalSecs / 60));
    const roundDurationMinutes = Math.max(0.5, Math.round((workSeconds / 60) * 10) / 10);

    const matchedPreset = allPresets.find((p) => p.id === activePresetId);
    const isConditioning = matchedPreset
      ? matchedPreset.sessionTypes.includes('conditioning')
      : workSeconds <= 45;
    const sessionTypes: SessionType[] = matchedPreset?.sessionTypes.length
      ? matchedPreset.sessionTypes
      : isConditioning
        ? ['conditioning']
        : ['sparring'];

    const preferredTopicId = matchedPreset?.suggestedTopicId
      ? matchedPreset.suggestedTopicId
      : isConditioning
        ? 'topic-conditioning'
        : 'topic-boxing';

    const resolvedTopic =
      data.topics.find((t) => t.id === preferredTopicId) ??
      data.topics.find((t) => (isConditioning ? t.category === 'other' : t.category === 'mma')) ??
      data.topics[0];

    const validFocusTechs = preferences.focusTechniqueIds
      .map((id) => data.techniques.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));

    const topicIdSet = new Set<string>();
    if (resolvedTopic) topicIdSet.add(resolvedTopic.id);
    for (const tech of validFocusTechs) {
      topicIdSet.add(tech.topicId);
    }

    const topicIds = Array.from(topicIdSet);
    const techniqueIds = validFocusTechs.map((t) => t.id);

    return {
      durationMinutes,
      sessionTypes,
      ...(topicIds.length > 0 ? { topicIds } : {}),
      ...(techniqueIds.length > 0 ? { techniqueIds } : {}),
      ...(isConditioning
        ? {}
        : {
            sparringRounds: loggedRounds,
            roundDurationMinutes,
          }),
    };
  }, [
    completedRounds,
    rounds,
    workSeconds,
    restSeconds,
    allPresets,
    activePresetId,
    data.topics,
    data.techniques,
    preferences.focusTechniqueIds,
  ]);

  const isSessionInProgress = phase !== 'idle' && phase !== 'finished';

  const totalRemainingWorkoutSeconds = useMemo(() => {
    if (phase === 'finished') return 0;
    if (phase === 'idle') {
      return prepSeconds + rounds * workSeconds + Math.max(0, rounds - 1) * restSeconds;
    }
    const futureRounds = Math.max(0, rounds - currentRound);
    if (phase === 'prep') {
      return remainingSeconds + rounds * workSeconds + Math.max(0, rounds - 1) * restSeconds;
    }
    if (phase === 'work') {
      return remainingSeconds + futureRounds * (workSeconds + restSeconds);
    }
    return remainingSeconds + futureRounds * workSeconds + Math.max(0, futureRounds - 1) * restSeconds;
  }, [phase, prepSeconds, rounds, currentRound, workSeconds, restSeconds, remainingSeconds]);

  const nextPhaseText = useMemo(() => {
    if (phase === 'idle') return prepSeconds > 0 ? `Valmistautuminen ${prepSeconds} s` : 'Erä 1';
    if (phase === 'prep') return `Erä 1 (${formatClock(workSeconds)})`;
    if (phase === 'work') {
      if (currentRound >= rounds) return 'Harjoitus valmis';
      return restSeconds > 0 ? `Tauko (${formatClock(restSeconds)})` : `Erä ${currentRound + 1}`;
    }
    if (phase === 'rest') return `Erä ${currentRound + 1} (${formatClock(workSeconds)})`;
    return 'Valmis';
  }, [phase, prepSeconds, workSeconds, restSeconds, currentRound, rounds]);

  const phaseTotalSeconds =
    phase === 'prep' ? prepSeconds : phase === 'rest' ? restSeconds : workSeconds;
  const progressPercent =
    phase === 'idle'
      ? 0
      : phase === 'finished'
        ? 100
        : phaseTotalSeconds > 0
          ? Math.max(
              0,
              Math.min(
                100,
                Math.round(((phaseTotalSeconds - remainingSeconds) / phaseTotalSeconds) * 100)
              )
            )
          : 0;

  const phaseLabel =
    phase === 'idle'
      ? 'Valmis aloittamaan'
      : phase === 'prep'
        ? 'Valmistaudu'
        : phase === 'work'
          ? workSeconds > 10 && remainingSeconds <= 10 && remainingSeconds > 0
            ? `Erä ${currentRound} / ${rounds} • 10 s`
            : `Erä ${currentRound} / ${rounds}`
          : phase === 'rest'
            ? `Tauko (seuraavaksi erä ${currentRound + 1})`
            : 'Harjoitus valmis';

  const phaseClass =
    phase === 'work'
      ? 'timer-phase-work'
      : phase === 'rest'
        ? 'timer-phase-rest'
        : phase === 'prep'
          ? 'timer-phase-prep'
          : phase === 'finished'
            ? 'timer-phase-finished'
            : '';

  const selectPresetIdWithoutReset = useCallback((presetId: string) => {
    setActivePresetId(presetId);
  }, []);

  const isWarningActive =
    phase === 'work' &&
    running &&
    workSeconds > 10 &&
    remainingSeconds <= 10 &&
    remainingSeconds > 0;

  const stateValue = useMemo<TimerStateContextValue>(
    () => ({
      allPresets,
      activePresetId,
      rounds,
      workSeconds,
      restSeconds,
      prepSeconds,
      soundEnabled,
      soundStyle,
      phase,
      currentRound,
      running,
      completedRounds,
      wakeLockActive,
      isSessionInProgress,
      isWarningActive,
      phaseClass,
      startOrPause,
      advancePhase,
      reset,
      applyPreset,
      selectPresetIdWithoutReset,
      setRounds,
      setWorkSeconds,
      setRestSeconds,
      setPrepSeconds,
      setSoundStyle,
      toggleSound,
      buildQuickLogPreselect,
    }),
    [
      allPresets,
      activePresetId,
      rounds,
      workSeconds,
      restSeconds,
      prepSeconds,
      soundEnabled,
      soundStyle,
      phase,
      currentRound,
      running,
      completedRounds,
      wakeLockActive,
      isSessionInProgress,
      isWarningActive,
      phaseClass,
      startOrPause,
      advancePhase,
      reset,
      applyPreset,
      selectPresetIdWithoutReset,
      setRounds,
      setWorkSeconds,
      setRestSeconds,
      setPrepSeconds,
      setSoundStyle,
      toggleSound,
      buildQuickLogPreselect,
    ]
  );

  const clockValue = useMemo<TimerClockContextValue>(
    () => ({
      remainingSeconds,
      totalRemainingWorkoutSeconds,
      nextPhaseText,
      progressPercent,
      phaseLabel,
    }),
    [remainingSeconds, totalRemainingWorkoutSeconds, nextPhaseText, progressPercent, phaseLabel]
  );

  return (
    <TimerActiveContext.Provider value={isSessionInProgress}>
      <TimerStateContext.Provider value={stateValue}>
        <TimerClockContext.Provider value={clockValue}>{children}</TimerClockContext.Provider>
      </TimerStateContext.Provider>
    </TimerActiveContext.Provider>
  );
};

export function useTimerSessionActive(): boolean {
  return useContext(TimerActiveContext);
}

export function useTimerState(): TimerStateContextValue {
  const ctx = useContext(TimerStateContext);
  if (!ctx) {
    throw new Error('useTimerState must be used within TimerProvider');
  }
  return ctx;
}

export function useTimerClock(): TimerClockContextValue {
  const ctx = useContext(TimerClockContext);
  if (!ctx) {
    throw new Error('useTimerClock must be used within TimerProvider');
  }
  return ctx;
}

export function useTimer(): TimerContextValue {
  const state = useTimerState();
  const clock = useTimerClock();
  return useMemo(() => ({ ...state, ...clock }), [state, clock]);
}
