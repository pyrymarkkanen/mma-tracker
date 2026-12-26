import React from 'react';
import { Maximize2, Pause, Play, Timer } from 'lucide-react';
import { formatClock, useTimer } from '../context/TimerContext';
import type { NavTab } from './Layout';

interface TimerMiniBarProps {
  activeTab: NavTab;
  quickLogOpen?: boolean;
  onOpenTimer: () => void;
}

export const TimerMiniBar: React.FC<TimerMiniBarProps> = React.memo(({
  activeTab,
  quickLogOpen = false,
  onOpenTimer,
}) => {
  const {
    phase,
    currentRound,
    rounds,
    remainingSeconds,
    running,
    isSessionInProgress,
    startOrPause,
  } = useTimer();

  if ((activeTab === 'timer' && !quickLogOpen) || !isSessionInProgress) {
    return null;
  }

  const phaseTitle =
    phase === 'prep'
      ? 'Valmistaudu'
      : phase === 'rest'
        ? `Lepo · Erä ${currentRound}/${rounds}`
        : `Erä ${currentRound}/${rounds}`;

  return (
    <div
      role="region"
      aria-label="Käynnissä oleva eräajastin"
      className={`timer-mini-bar ${
        phase === 'rest'
          ? 'timer-mini-bar-rest'
          : phase === 'prep'
            ? 'timer-mini-bar-prep'
            : 'timer-mini-bar-work'
      }`}
    >
      <button
        type="button"
        className="timer-mini-bar-info"
        onClick={onOpenTimer}
        title="Avaa eräajastin"
      >
        <Timer size={16} />
        <span className="timer-mini-bar-phase">{phaseTitle}</span>
        <span className="timer-mini-bar-clock tabular-nums">{formatClock(remainingSeconds)}</span>
      </button>

      <div className="timer-mini-bar-actions">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          aria-label={running ? 'Pysäytä ajastin' : 'Jatka ajastinta'}
          onClick={startOrPause}
        >
          {running ? <Pause size={14} /> : <Play size={14} />}
          <span>{running ? 'Pysäytä' : 'Jatka'}</span>
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label="Avaa ajastinnäkymä"
          onClick={onOpenTimer}
        >
          <Maximize2 size={14} />
        </button>
      </div>
    </div>
  );
});
TimerMiniBar.displayName = 'TimerMiniBar';
