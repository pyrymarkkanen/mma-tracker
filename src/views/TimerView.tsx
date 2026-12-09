import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Minus,
  Pause,
  Play,
  Plus,
  PlusCircle,
  RotateCcw,
  SkipForward,
  Sun,
  Timer as TimerIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useTraining } from '../context/TrainingContext';
import { SessionType } from '../types/training';
import {
  playBellSound,
  playCountdownTick,
  playWarningClap,
  stopWarningClap,
  unlockAudio,
} from '../utils/timerAudio';
import type { QuickLogPreselect } from './DashboardView';

interface TimerViewProps {
  onLogFromTimer: (preselect: QuickLogPreselect) => void;
}

type TimerPhase = 'idle' | 'prep' | 'work' | 'rest' | 'finished';

interface TimerPreset {
  id: string;
  label: string;
  rounds: number;
  workSeconds: number;
  restSeconds: number;
  sessionTypes: SessionType[];
  suggestedTopicId: string;
}

const TIMER_PRESETS: TimerPreset[] = [
  {
    id: 'mma',
    label: 'MMA (5 × 5:00)',
    rounds: 5,
    workSeconds: 300,
    restSeconds: 60,
    sessionTypes: ['sparring'],
    suggestedTopicId: 'topic-boxing',
  },
  {
    id: 'boxing',
    label: 'Nyrkkeily (6 × 3:00)',
    rounds: 6,
    workSeconds: 180,
    restSeconds: 60,
    sessionTypes: ['sparring'],
    suggestedTopicId: 'topic-boxing',
  },
  {
    id: 'bjj',
    label: 'BJJ / Paini (6 × 6:00)',
    rounds: 6,
    workSeconds: 360,
    restSeconds: 60,
    sessionTypes: ['sparring'],
    suggestedTopicId: 'topic-ground',
  },
  {
    id: 'alactic',
    label: 'Alactic (4 × 8s, 90s lepo)',
    rounds: 4,
    workSeconds: 8,
    restSeconds: 90,
    sessionTypes: ['conditioning'],
    suggestedTopicId: 'topic-conditioning',
  },
  {
    id: 'lactic',
    label: 'Lactic (6 × 60s, 60s lepo)',
    rounds: 6,
    workSeconds: 60,
    restSeconds: 60,
    sessionTypes: ['conditioning'],
    suggestedTopicId: 'topic-conditioning',
  },
];

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TimerView: React.FC<TimerViewProps> = ({ onLogFromTimer }) => {
  const { data } = useTraining();
  const [activePresetId, setActivePresetId] = useState<string>('mma');
  const [rounds, setRounds] = useState(5);
  const [workSeconds, setWorkSeconds] = useState(300);
  const [restSeconds, setRestSeconds] = useState(60);
  const [prepSeconds, setPrepSeconds] = useState(5);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [roundsInput, setRoundsInput] = useState('5');
  const [workInput, setWorkInput] = useState('300');
  const [restInput, setRestInput] = useState('60');

  const [phase, setPhase] = useState<TimerPhase>('idle');
  const [currentRound, setCurrentRound] = useState(1);
  const [remainingSeconds, setRemainingSeconds] = useState(300);
  const [running, setRunning] = useState(false);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    action: () => void;
  } | null>(null);

  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const roundRef = useRef(currentRound);
  roundRef.current = currentRound;
  const runningRef = useRef(running);
  runningRef.current = running;
  const phaseEndTimeRef = useRef<number | null>(null);
  const lastCueSecondRef = useRef<number | null>(null);

  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !wakeLockRef.current) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
        setWakeLockActive(true);
      }
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    try {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    } catch {
      wakeLockRef.current = null;
    } finally {
      setWakeLockActive(false);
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
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && running) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseWakeLock();
      stopWarningClap();
    };
  }, [running, acquireWakeLock, releaseWakeLock]);

  const advancePhase = useCallback(
    (playAudio: boolean, countAsCompleted: boolean = true) => {
      stopWarningClap();
      const curPhase = phaseRef.current;
      const curRound = roundRef.current;
      lastCueSecondRef.current = null;

      const scheduleNext = (seconds: number) => {
        setRemainingSeconds(seconds);
        phaseEndTimeRef.current = runningRef.current ? Date.now() + seconds * 1000 : null;
      };

      if (curPhase === 'prep') {
        phaseRef.current = 'work';
        setPhase('work');
        scheduleNext(workSeconds);
        if (playAudio && soundEnabledRef.current) playBellSound();
        return;
      }

      if (curPhase === 'work') {
        if (countAsCompleted) {
          setCompletedRounds((prev) => Math.max(prev, curRound));
        }
        if (curRound >= rounds) {
          phaseRef.current = 'finished';
          phaseEndTimeRef.current = null;
          runningRef.current = false;
          setPhase('finished');
          setRemainingSeconds(0);
          setRunning(false);
          if (playAudio && soundEnabledRef.current) playBellSound();
          return;
        }
        if (restSeconds > 0) {
          phaseRef.current = 'rest';
          setPhase('rest');
          scheduleNext(restSeconds);
          if (playAudio && soundEnabledRef.current) playBellSound();
        } else {
          roundRef.current = curRound + 1;
          phaseRef.current = 'work';
          setCurrentRound(curRound + 1);
          setPhase('work');
          scheduleNext(workSeconds);
          if (playAudio && soundEnabledRef.current) playBellSound();
        }
        return;
      }

      if (curPhase === 'rest') {
        roundRef.current = curRound + 1;
        phaseRef.current = 'work';
        setCurrentRound(curRound + 1);
        setPhase('work');
        scheduleNext(workSeconds);
        if (playAudio && soundEnabledRef.current) playBellSound();
      }
    },
    [rounds, workSeconds, restSeconds]
  );

  useEffect(() => {
    if (!running) return;

    const tick = () => {
      const end = phaseEndTimeRef.current;
      if (end === null) return;
      const msLeft = end - Date.now();
      const secsLeft = Math.max(0, Math.ceil(msLeft / 1000));

      if (secsLeft <= 0) {
        advancePhase(true, true);
        return;
      }

      setRemainingSeconds((prev) => (prev === secsLeft ? prev : secsLeft));

      if (soundEnabledRef.current && lastCueSecondRef.current !== secsLeft) {
        lastCueSecondRef.current = secsLeft;
        if (phaseRef.current === 'work' && workSeconds > 15 && secsLeft === 10) {
          playWarningClap();
        } else if (secsLeft > 0 && secsLeft <= 3) {
          playCountdownTick();
        }
      }
    };

    tick();
    const interval = window.setInterval(tick, 250);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [running, advancePhase, workSeconds]);

  const handleStartOrPause = () => {
    if (soundEnabled) {
      unlockAudio();
    }

    if (phase === 'idle' || phase === 'finished') {
      setCompletedRounds(0);
      roundRef.current = 1;
      setCurrentRound(1);
      lastCueSecondRef.current = null;
      runningRef.current = true;
      if (prepSeconds > 0) {
        phaseRef.current = 'prep';
        setPhase('prep');
        setRemainingSeconds(prepSeconds);
        phaseEndTimeRef.current = Date.now() + prepSeconds * 1000;
      } else {
        phaseRef.current = 'work';
        setPhase('work');
        setRemainingSeconds(workSeconds);
        phaseEndTimeRef.current = Date.now() + workSeconds * 1000;
        if (soundEnabled) playBellSound();
      }
      setRunning(true);
      return;
    }

    if (running) {
      stopWarningClap();
      if (phaseEndTimeRef.current !== null) {
        const secsLeft = Math.max(1, Math.ceil((phaseEndTimeRef.current - Date.now()) / 1000));
        setRemainingSeconds(secsLeft);
      }
      phaseEndTimeRef.current = null;
      runningRef.current = false;
      setRunning(false);
    } else {
      phaseEndTimeRef.current = Date.now() + remainingSeconds * 1000;
      lastCueSecondRef.current = null;
      runningRef.current = true;
      setRunning(true);
    }
  };

  const executeReset = () => {
    stopWarningClap();
    phaseEndTimeRef.current = null;
    lastCueSecondRef.current = null;
    runningRef.current = false;
    phaseRef.current = 'idle';
    roundRef.current = 1;
    setRunning(false);
    setPhase('idle');
    setCurrentRound(1);
    setCompletedRounds(0);
    setRemainingSeconds(workSeconds);
  };

  const executePreset = (preset: TimerPreset) => {
    stopWarningClap();
    phaseEndTimeRef.current = null;
    lastCueSecondRef.current = null;
    runningRef.current = false;
    phaseRef.current = 'idle';
    roundRef.current = 1;
    setRunning(false);
    setPhase('idle');
    setCurrentRound(1);
    setCompletedRounds(0);
    setActivePresetId(preset.id);
    setRounds(preset.rounds);
    setRoundsInput(String(preset.rounds));
    setWorkSeconds(preset.workSeconds);
    setWorkInput(String(preset.workSeconds));
    setRestSeconds(preset.restSeconds);
    setRestInput(String(preset.restSeconds));
    setRemainingSeconds(preset.workSeconds);
  };

  const isSessionInProgress = phase !== 'idle' && phase !== 'finished';

  const handleRequestReset = () => {
    if (isSessionInProgress) {
      setPendingConfirm({
        title: 'Nollataanko käynnissä oleva ajastin?',
        description: `Olet menossa erässä ${currentRound}/${rounds}. Nollaus keskeyttää ajastimen ja tyhjentää kuluvan harjoituksen erät.`,
        action: executeReset,
      });
      return;
    }
    executeReset();
  };

  const handleRequestPreset = (preset: TimerPreset) => {
    if (isSessionInProgress) {
      setPendingConfirm({
        title: `Vaihdetaanko esiasetukseen "${preset.label}"?`,
        description: 'Käynnissä oleva ajastin pysähtyy ja nollataan uuteen esiasetukseen.',
        action: () => executePreset(preset),
      });
      return;
    }
    executePreset(preset);
  };

  const updateWorkSeconds = (nextVal: number) => {
    const clamped = Math.max(5, Math.min(900, Math.round(nextVal)));
    setWorkSeconds(clamped);
    setWorkInput(String(clamped));
    setActivePresetId('custom');
    if (phase === 'idle') setRemainingSeconds(clamped);
  };

  const updateRestSeconds = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(300, Math.round(nextVal)));
    setRestSeconds(clamped);
    setRestInput(String(clamped));
    setActivePresetId('custom');
  };

  const updateRounds = (nextVal: number) => {
    const clamped = Math.max(1, Math.min(30, Math.round(nextVal)));
    setRounds(clamped);
    setRoundsInput(String(clamped));
    setActivePresetId('custom');
  };

  const handleLogSession = () => {
    const loggedRounds = completedRounds > 0 ? completedRounds : rounds;
    const totalSecs = loggedRounds * workSeconds + Math.max(0, loggedRounds - 1) * restSeconds;
    const durationMinutes = Math.max(5, Math.round(totalSecs / 60));
    const roundDurationMinutes = Math.max(0.5, Math.round((workSeconds / 60) * 10) / 10);

    const matchedPreset = TIMER_PRESETS.find((p) => p.id === activePresetId);
    const isConditioning = matchedPreset
      ? matchedPreset.sessionTypes.includes('conditioning')
      : workSeconds <= 45;
    const sessionTypes: SessionType[] = isConditioning ? ['conditioning'] : ['sparring'];

    const preferredTopicId = matchedPreset?.suggestedTopicId
      ? matchedPreset.suggestedTopicId
      : isConditioning
        ? 'topic-conditioning'
        : 'topic-boxing';

    const resolvedTopic =
      data.topics.find((t) => t.id === preferredTopicId) ??
      data.topics.find((t) => (isConditioning ? t.category === 'other' : t.category === 'mma')) ??
      data.topics[0];

    onLogFromTimer({
      durationMinutes,
      sessionTypes,
      ...(resolvedTopic ? { topicId: resolvedTopic.id } : {}),
      ...(isConditioning
        ? {}
        : {
            sparringRounds: loggedRounds,
            roundDurationMinutes,
          }),
    });
  };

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
    // rest
    return remainingSeconds + futureRounds * workSeconds + Math.max(0, futureRounds - 1) * restSeconds;
  }, [phase, prepSeconds, rounds, currentRound, workSeconds, restSeconds, remainingSeconds]);

  const nextPhaseText = useMemo(() => {
    if (phase === 'idle') return prepSeconds > 0 ? `Valmistautuminen ${prepSeconds} s` : 'Erä 1';
    if (phase === 'prep') return `Erä 1 (${formatClock(workSeconds)})`;
    if (phase === 'work') {
      if (currentRound >= rounds) return 'Harjoitus valmis';
      return restSeconds > 0
        ? `Tauko (${formatClock(restSeconds)})`
        : `Erä ${currentRound + 1}`;
    }
    if (phase === 'rest') return `Erä ${currentRound + 1} (${formatClock(workSeconds)})`;
    return 'Valmis';
  }, [phase, prepSeconds, workSeconds, restSeconds, currentRound, rounds]);

  const phaseTotalSeconds =
    phase === 'prep'
      ? prepSeconds
      : phase === 'rest'
        ? restSeconds
        : workSeconds;
  const progressPercent =
    phase === 'idle'
      ? 0
      : phase === 'finished'
        ? 100
        : phaseTotalSeconds > 0
          ? Math.min(100, Math.round(((phaseTotalSeconds - remainingSeconds) / phaseTotalSeconds) * 100))
          : 0;

  const phaseLabel =
    phase === 'idle'
      ? 'Valmis aloittamaan'
      : phase === 'prep'
        ? 'Valmistaudu'
        : phase === 'work'
          ? workSeconds > 15 && remainingSeconds <= 10 && remainingSeconds > 0
            ? `Erä ${currentRound} / ${rounds} • 10 s!`
            : `Erä ${currentRound} / ${rounds}`
          : phase === 'rest'
            ? `Tauko (seuraavaksi erä ${currentRound + 1})`
            : 'Harjoitus valmis!';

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

  return (
    <div style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Eräajastin</h1>
        </div>

        <div className="inline-row">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              unlockAudio();
              playBellSound();
            }}
            title="Testaa eräkellon ääni ja äänenvoimakkuus"
          >
            <Bell size={15} />
            Testaa kello
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              unlockAudio();
              playWarningClap();
            }}
            title="Testaa 10 sekunnin puuklapperi (ten second clapper)"
          >
            10 s clapper
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              setSoundEnabled((v) => {
                if (v) stopWarningClap();
                return !v;
              })
            }
            aria-pressed={soundEnabled}
          >
            {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            {soundEnabled ? 'Äänet päällä' : 'Äänet pois'}
          </button>
        </div>
      </div>

      {/* Presets */}
      <div className="pill-group" role="group" aria-label="Ajastimen esiasetukset">
        {TIMER_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            aria-pressed={
              rounds === preset.rounds &&
              workSeconds === preset.workSeconds &&
              restSeconds === preset.restSeconds
            }
            className={`pill-btn ${
              rounds === preset.rounds &&
              workSeconds === preset.workSeconds &&
              restSeconds === preset.restSeconds
                ? 'active'
                : ''
            }`}
            onClick={() => handleRequestPreset(preset)}
          >
            <TimerIcon size={14} />
            {preset.label}
          </button>
        ))}
      </div>

      {/* Main Clock Card */}
      <div className={`card timer-display-card ${phaseClass}`}>
        <div className="timer-phase-badge">{phaseLabel}</div>
        <div className="timer-clock" aria-live="off">
          {phase === 'idle' ? formatClock(workSeconds) : formatClock(remainingSeconds)}
        </div>

        {/* Round progress dots */}
        {rounds <= 15 && (
          <div className="round-dots" aria-label={`Erä ${currentRound} / ${rounds}`}>
            {Array.from({ length: rounds }, (_, idx) => {
              const roundNum = idx + 1;
              const isDone =
                phase === 'finished' ||
                roundNum <= completedRounds ||
                (phase === 'rest' && roundNum <= currentRound);
              const isActive =
                (phase === 'work' || phase === 'prep') && roundNum === currentRound;
              return (
                <span
                  key={roundNum}
                  className={`round-dot ${
                    isActive ? 'round-dot-active' : isDone ? 'round-dot-done' : ''
                  }`}
                >
                  {roundNum}
                </span>
              );
            })}
          </div>
        )}

        <div className="timer-meta-strip tabular-nums">
          <span>Seuraavaksi: <strong>{nextPhaseText}</strong></span>
          <span>&bull;</span>
          <span>Kokonaisaika: <strong>{formatClock(totalRemainingWorkoutSeconds)}</strong></span>
          {wakeLockActive && (
            <span className="badge badge-success">
              <Sun size={11} />
              Näyttö päällä
            </span>
          )}
        </div>

        <div className="breakdown-track" style={{ height: 10, maxWidth: 420, margin: '0 auto 20px' }}>
          <div
            className="breakdown-fill"
            style={{
              width: `${progressPercent}%`,
              backgroundColor:
                phase === 'rest'
                  ? '#38bdf8'
                  : phase === 'prep'
                    ? '#f59e0b'
                    : phase === 'finished'
                      ? '#10b981'
                      : 'var(--accent)',
            }}
          />
        </div>

        <div className="inline-row" style={{ justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-primary timer-primary-btn"
            onClick={handleStartOrPause}
          >
            {running ? <Pause size={18} /> : <Play size={18} />}
            {running
              ? 'Tauko'
              : phase === 'idle' || phase === 'finished'
                ? 'Käynnistä'
                : 'Jatka'}
          </button>

          {phase !== 'idle' && phase !== 'finished' && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => advancePhase(false, false)}
            >
              <SkipForward size={16} />
              Ohita vaihe
            </button>
          )}

          <button type="button" className="btn btn-ghost" onClick={handleRequestReset}>
            <RotateCcw size={16} />
            Nollaa
          </button>
        </div>

        {(phase === 'finished' || completedRounds > 0) && (
          <div style={{ marginTop: 18 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogSession}>
              <PlusCircle size={15} />
              Kirjaa treeni tästä ({completedRounds > 0 ? completedRounds : rounds} erää)
            </button>
          </div>
        )}
      </div>

      {/* Custom Parameters */}
      <div className="card">
        <h2 className="card-title" style={{ marginBottom: 14 }}>
          Mukauta aikoja
        </h2>
        <div className="cards-grid-2">
          <div>
            <label className="field-label" htmlFor="timer-rounds">
              Erien määrä (1–30)
            </label>
            <div className="timer-stepper">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || rounds <= 1}
                aria-label="Vähennä erää"
                onClick={() => updateRounds(rounds - 1)}
              >
                <Minus size={15} />
              </button>
              <input
                id="timer-rounds"
                type="number"
                inputMode="numeric"
                min={1}
                max={30}
                className="input tabular-nums"
                disabled={running}
                value={roundsInput}
                onChange={(e) => {
                  setRoundsInput(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1 && n <= 30) {
                    setRounds(Math.round(n));
                    setActivePresetId('custom');
                  }
                }}
                onBlur={() => updateRounds(Number(roundsInput) || 1)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || rounds >= 30}
                aria-label="Lisää erä"
                onClick={() => updateRounds(rounds + 1)}
              >
                <Plus size={15} />
              </button>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="timer-prep">
              Valmistautuminen
            </label>
            <select
              id="timer-prep"
              className="select"
              disabled={running}
              value={prepSeconds}
              onChange={(e) => setPrepSeconds(Number(e.target.value))}
            >
              <option value={0}>Ei valmistautumista (0 s)</option>
              <option value={5}>5 sekuntia</option>
              <option value={10}>10 sekuntia</option>
              <option value={15}>15 sekuntia</option>
              <option value={30}>30 sekuntia</option>
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="timer-work">
              Erän kesto (sekuntia) &mdash; <span className="tabular-nums">{formatClock(workSeconds)}</span>
            </label>
            <div className="timer-stepper">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || workSeconds <= 5}
                aria-label="Vähennä 15 sekuntia"
                onClick={() => updateWorkSeconds(workSeconds - 15)}
              >
                -15s
              </button>
              <input
                id="timer-work"
                type="number"
                inputMode="numeric"
                min={5}
                max={900}
                step={1}
                className="input tabular-nums"
                disabled={running}
                value={workInput}
                onChange={(e) => {
                  setWorkInput(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 5 && n <= 900) {
                    setWorkSeconds(Math.round(n));
                    setActivePresetId('custom');
                    if (phase === 'idle') setRemainingSeconds(Math.round(n));
                  }
                }}
                onBlur={() => updateWorkSeconds(Number(workInput) || 60)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || workSeconds >= 900}
                aria-label="Lisää 15 sekuntia"
                onClick={() => updateWorkSeconds(workSeconds + 15)}
              >
                +15s
              </button>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="timer-rest">
              Lepoaika (sekuntia) &mdash; <span className="tabular-nums">{formatClock(restSeconds)}</span>
            </label>
            <div className="timer-stepper">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || restSeconds <= 0}
                aria-label="Vähennä 10 sekuntia"
                onClick={() => updateRestSeconds(restSeconds - 10)}
              >
                -10s
              </button>
              <input
                id="timer-rest"
                type="number"
                inputMode="numeric"
                min={0}
                max={300}
                step={5}
                className="input tabular-nums"
                disabled={running}
                value={restInput}
                onChange={(e) => {
                  setRestInput(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 0 && n <= 300) {
                    setRestSeconds(Math.round(n));
                    setActivePresetId('custom');
                  }
                }}
                onBlur={() => updateRestSeconds(Number(restInput) || 0)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={running || restSeconds >= 300}
                aria-label="Lisää 10 sekuntia"
                onClick={() => updateRestSeconds(restSeconds + 10)}
              >
                +10s
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel="Kyllä, nollaa"
        confirmVariant="danger"
        onConfirm={() => {
          const action = pendingConfirm?.action;
          setPendingConfirm(null);
          action?.();
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
};
export default TimerView;
