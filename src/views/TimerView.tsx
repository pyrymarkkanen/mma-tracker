import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  PlusCircle,
  RotateCcw,
  SkipForward,
  Timer as TimerIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { playBellSound, playCountdownTick, playWarningClap } from '../utils/timerAudio';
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
}

const TIMER_PRESETS: TimerPreset[] = [
  { id: 'mma', label: 'MMA (5 × 5:00)', rounds: 5, workSeconds: 300, restSeconds: 60 },
  { id: 'boxing', label: 'Nyrkkeily (6 × 3:00)', rounds: 6, workSeconds: 180, restSeconds: 60 },
  { id: 'bjj', label: 'BJJ / Paini (6 × 6:00)', rounds: 6, workSeconds: 360, restSeconds: 60 },
  { id: 'hiit', label: 'HIIT / Tabata (8 × 0:30)', rounds: 8, workSeconds: 30, restSeconds: 15 },
];

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TimerView: React.FC<TimerViewProps> = ({ onLogFromTimer }) => {
  const [rounds, setRounds] = useState(5);
  const [workSeconds, setWorkSeconds] = useState(300);
  const [restSeconds, setRestSeconds] = useState(60);
  const [prepSeconds, setPrepSeconds] = useState(5);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [phase, setPhase] = useState<TimerPhase>('idle');
  const [currentRound, setCurrentRound] = useState(1);
  const [remainingSeconds, setRemainingSeconds] = useState(300);
  const [running, setRunning] = useState(false);
  const [completedRounds, setCompletedRounds] = useState(0);

  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const roundRef = useRef(currentRound);
  roundRef.current = currentRound;

  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !wakeLockRef.current) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Wake Lock not supported or rejected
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
    };
  }, [running, acquireWakeLock, releaseWakeLock]);

  const advancePhase = useCallback(
    (playAudio: boolean) => {
      const curPhase = phaseRef.current;
      const curRound = roundRef.current;

      if (curPhase === 'prep') {
        setPhase('work');
        setRemainingSeconds(workSeconds);
        if (playAudio && soundEnabledRef.current) playBellSound();
        return;
      }

      if (curPhase === 'work') {
        setCompletedRounds((prev) => Math.max(prev, curRound));
        if (curRound >= rounds) {
          setPhase('finished');
          setRemainingSeconds(0);
          setRunning(false);
          if (playAudio && soundEnabledRef.current) playBellSound();
          return;
        }
        if (restSeconds > 0) {
          setPhase('rest');
          setRemainingSeconds(restSeconds);
          if (playAudio && soundEnabledRef.current) playBellSound();
        } else {
          setCurrentRound(curRound + 1);
          setPhase('work');
          setRemainingSeconds(workSeconds);
          if (playAudio && soundEnabledRef.current) playBellSound();
        }
        return;
      }

      if (curPhase === 'rest') {
        setCurrentRound(curRound + 1);
        setPhase('work');
        setRemainingSeconds(workSeconds);
        if (playAudio && soundEnabledRef.current) playBellSound();
      }
    },
    [rounds, workSeconds, restSeconds]
  );

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        const next = prev - 1;
        if (soundEnabledRef.current) {
          if (phaseRef.current === 'work' && next === 10) {
            playWarningClap();
          } else if (next > 0 && next <= 3) {
            playCountdownTick();
          }
        }
        if (next <= 0) {
          advancePhase(true);
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [running, advancePhase]);

  const handleStartOrPause = () => {
    if (phase === 'idle' || phase === 'finished') {
      setCompletedRounds(0);
      setCurrentRound(1);
      if (prepSeconds > 0) {
        setPhase('prep');
        setRemainingSeconds(prepSeconds);
      } else {
        setPhase('work');
        setRemainingSeconds(workSeconds);
        if (soundEnabled) playBellSound();
      }
      setRunning(true);
      return;
    }
    setRunning((prev) => !prev);
  };

  const handleReset = () => {
    setRunning(false);
    setPhase('idle');
    setCurrentRound(1);
    setCompletedRounds(0);
    setRemainingSeconds(workSeconds);
  };

  const applyPreset = (preset: TimerPreset) => {
    setRunning(false);
    setPhase('idle');
    setCurrentRound(1);
    setCompletedRounds(0);
    setRounds(preset.rounds);
    setWorkSeconds(preset.workSeconds);
    setRestSeconds(preset.restSeconds);
    setRemainingSeconds(preset.workSeconds);
  };

  const handleLogSession = () => {
    const loggedRounds = completedRounds > 0 ? completedRounds : rounds;
    const totalSecs = loggedRounds * workSeconds + Math.max(0, loggedRounds - 1) * restSeconds;
    const durationMinutes = Math.max(5, Math.round(totalSecs / 60));
    const roundDurationMinutes = Math.max(0.5, Math.round((workSeconds / 60) * 10) / 10);

    onLogFromTimer({
      durationMinutes,
      sessionTypes: ['sparring'],
      sparringRounds: loggedRounds,
      roundDurationMinutes,
    });
  };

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
          ? `Erä ${currentRound} / ${rounds}`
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
          <p className="page-subtitle">
            Toimii täysin offline-tilassa &bull; äänimerkit ja näytön hereilläpito
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setSoundEnabled((v) => !v)}
          aria-pressed={soundEnabled}
        >
          {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          {soundEnabled ? 'Äänet päällä' : 'Äänet pois'}
        </button>
      </div>

      {/* Presets */}
      <div className="pill-group">
        {TIMER_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`pill-btn ${
              rounds === preset.rounds &&
              workSeconds === preset.workSeconds &&
              restSeconds === preset.restSeconds
                ? 'active'
                : ''
            }`}
            onClick={() => applyPreset(preset)}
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
          <button type="button" className="btn btn-primary" onClick={handleStartOrPause}>
            {running ? <Pause size={17} /> : <Play size={17} />}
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
              onClick={() => advancePhase(false)}
            >
              <SkipForward size={16} />
              Ohita vaihe
            </button>
          )}

          <button type="button" className="btn btn-ghost" onClick={handleReset}>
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
            <input
              id="timer-rounds"
              type="number"
              min={1}
              max={30}
              className="input"
              disabled={running}
              value={rounds}
              onChange={(e) => setRounds(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="timer-prep">
              Valmistautuminen (sekuntia)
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
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="timer-work">
              Erän kesto (sekuntia) — {formatClock(workSeconds)}
            </label>
            <input
              id="timer-work"
              type="number"
              min={10}
              max={900}
              step={15}
              className="input"
              disabled={running}
              value={workSeconds}
              onChange={(e) => {
                const val = Math.max(10, Math.min(900, Number(e.target.value) || 60));
                setWorkSeconds(val);
                if (phase === 'idle') setRemainingSeconds(val);
              }}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="timer-rest">
              Lepoaika (sekuntia) — {formatClock(restSeconds)}
            </label>
            <input
              id="timer-rest"
              type="number"
              min={0}
              max={300}
              step={5}
              className="input"
              disabled={running}
              value={restSeconds}
              onChange={(e) => setRestSeconds(Math.max(0, Math.min(300, Number(e.target.value) || 0)))}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
export default TimerView;
