import React from 'react';
import { ChevronUp, Dumbbell, Timer } from 'lucide-react';
import { useGymWorkout } from '../../context/GymWorkoutContext';
import { formatClock } from '../../context/TimerContext';
import { runViewTransition } from '../../utils/motion';

export const GymMiniBar: React.FC = () => {
  const {
    activeWorkout,
    displayMode,
    elapsedSeconds,
    restRemainingSeconds,
    isRestRunning,
    expand,
  } = useGymWorkout();

  if (!activeWorkout || displayMode !== 'minimized') {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Käynnissä oleva salitreeni"
      className={`gym-mini-bar ${isRestRunning ? 'is-resting' : ''}`}
    >
      <button
        type="button"
        className="gym-mini-bar-btn"
        onClick={() => runViewTransition(expand)}
        aria-label={`Avaa salitreeni ${activeWorkout.name}`}
      >
        <div className="gym-mini-bar-left">
          <span className="gym-mini-live-dot" aria-hidden="true" />
          <Dumbbell size={15} className="gym-mini-bar-icon" aria-hidden="true" />
          <span className="gym-mini-bar-title">{activeWorkout.name}</span>
        </div>

        <div className="gym-mini-bar-right">
          {isRestRunning && (
            <span className="gym-mini-rest-pill tabular-nums">
              <Timer size={12} aria-hidden="true" />
              {formatClock(restRemainingSeconds)}
            </span>
          )}
          <span className="gym-mini-elapsed tabular-nums">
            {formatClock(elapsedSeconds)}
          </span>
          <ChevronUp size={16} className="gym-mini-expand-icon" aria-hidden="true" />
        </div>
      </button>
    </div>
  );
};
