import React from 'react';
import { ChevronDown, ChevronRight, Copy, Dumbbell, Edit3, Trash2 } from 'lucide-react';
import {
  GymWorkoutExercise,
  SESSION_TYPE_LABELS,
  Topic,
  TrainingSession,
} from '../types/training';
import { formatFiDate, getSessionLoad, parseISODate } from '../utils/analytics';
import {
  calculateWorkoutVolume,
  countCompletedSets,
  estimateOneRepMax,
} from '../utils/gymAnalytics';
import { SmoothCollapse } from './SmoothCollapse';

interface SessionCardProps {
  session: TrainingSession;
  topicMap: Map<string, Topic>;
  techMap: Map<string, { name: string }>;
  isExpanded: boolean;
  isExiting?: boolean;
  staggerIndex?: number;
  todayStr: string;
  yesterdayStr: string;
  currentYear: number;
  toggleBtnRef?: (el: HTMLButtonElement | null) => void;
  onRegisterToggleRef?: (sessionId: string, el: HTMLButtonElement | null) => void;
  onToggleExpand: (id: string) => void;
  onRepeat: (session: TrainingSession) => void;
  onEdit: (session: TrainingSession) => void;
  onDelete: (id: string) => void;
  onOpenExerciseDetail?: (exerciseId: string) => void;
}

function summarizeGymExercise(ex: GymWorkoutExercise): string {
  const completed = ex.sets.filter((s) => s.completed);
  const working = completed.filter((s) => s.type !== 'warmup');
  const pool = working.length > 0 ? working : completed;
  if (pool.length === 0) return `${ex.sets.length} sarjaa`;
  let best = pool[0];
  let bestE1rm = estimateOneRepMax(best.weightKg ?? 0, best.reps ?? 0);
  for (const s of pool) {
    const w = s.weightKg ?? 0;
    const r = s.reps ?? 0;
    const e1rm = estimateOneRepMax(w, r);
    const bw = best.weightKg ?? 0;
    const br = best.reps ?? 0;
    if (
      e1rm > bestE1rm ||
      (e1rm === bestE1rm && w > bw) ||
      (e1rm === bestE1rm && w === bw && r > br)
    ) {
      best = s;
      bestE1rm = e1rm;
    }
  }
  const weightStr = (best.weightKg ?? 0) > 0 ? `${best.weightKg} kg` : 'BW';
  return `${pool.length} sarjaa · paras ${weightStr} × ${best.reps ?? 0}`;
}

export function formatCompactSessionDate(
  dateStr: string,
  todayStr: string,
  yesterdayStr: string,
  currentYear: number
): string {
  if (dateStr === todayStr) return 'Tänään';
  if (dateStr === yesterdayStr) return 'Eilen';
  const parsed = parseISODate(dateStr);
  const sameYear = parsed.getFullYear() === currentYear;
  return formatFiDate(dateStr, !sameYear);
}

function getIntensityTier(rpe: number): 'light' | 'moderate' | 'hard' | 'max' {
  if (rpe >= 9) return 'max';
  if (rpe === 8) return 'hard';
  if (rpe >= 6) return 'moderate';
  return 'light';
}

export const SessionCard: React.FC<SessionCardProps> = React.memo(
  ({
    session,
    topicMap,
    techMap,
    isExpanded,
    isExiting = false,
    staggerIndex,
    todayStr,
    yesterdayStr,
    currentYear,
    toggleBtnRef,
    onRegisterToggleRef,
    onToggleExpand,
    onRepeat,
    onEdit,
    onDelete,
    onOpenExerciseDetail,
  }) => {
    const validTechNames = session.techniqueIds
      .map((id) => techMap.get(id)?.name)
      .filter((name): name is string => Boolean(name));

    const validTopicNames = session.topicIds
      .map((tid) => topicMap.get(tid)?.name)
      .filter((name): name is string => Boolean(name));

    const typeLabels = session.sessionTypes
      .map((st) => SESSION_TYPE_LABELS[st])
      .filter(Boolean);

    const gym = session.gymWorkout;
    const gymVolume = gym ? calculateWorkoutVolume(gym) : 0;
    const gymSets = gym ? countCompletedSets(gym) : 0;

    const dateLabel = formatCompactSessionDate(session.date, todayStr, yesterdayStr, currentYear);
    const sessionLoad = getSessionLoad(session);
    const intensityTier = getIntensityTier(session.rpe);

    const entryStyle =
      staggerIndex !== undefined
        ? ({ '--stagger-i': Math.min(staggerIndex, 10) } as React.CSSProperties)
        : undefined;

    return (
      <div
        className={`timeline-entry${staggerIndex !== undefined ? ' stagger-item' : ''}${
          isExiting ? ' is-exiting' : ''
        }`}
        style={entryStyle}
      >
        <article
          data-intensity={intensityTier}
          className={`session-card-mono ${isExpanded ? 'expanded' : ''}`}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('button, a')) return;
            onToggleExpand(session.id);
          }}
        >
          <button
            ref={(el) => {
              if (toggleBtnRef) toggleBtnRef(el);
              else if (onRegisterToggleRef) onRegisterToggleRef(session.id, el);
            }}
            type="button"
            className="session-card-mono-toggle"
            aria-expanded={isExpanded}
            aria-label={`${dateLabel}, ${session.durationMinutes} min, RPE ${session.rpe}: ${
              isExpanded ? 'piilota tiedot' : 'näytä tiedot'
            }`}
            onClick={() => onToggleExpand(session.id)}
          >
            <span className="session-card-mono-body-left">
              <span className="session-card-mono-left">
                <ChevronDown
                  size={16}
                  className={`session-chevron ${isExpanded ? 'open' : ''}`}
                />
                <span className="session-date">{dateLabel}</span>
                <span className="session-meta-sep" aria-hidden="true">
                  &middot;
                </span>
                <span className="session-duration tabular-nums">{session.durationMinutes} min</span>
              </span>

              {gym ? (
                <span className="session-card-mono-meta session-card-gym-meta">
                  <Dumbbell size={12} aria-hidden="true" />
                  <span>{gym.name}</span>
                  <span className="session-card-mono-sep" aria-hidden="true">
                    &middot;
                  </span>
                  <span className="tabular-nums">{gymSets} sarjaa</span>
                  {gymVolume > 0 && (
                    <>
                      <span className="session-card-mono-sep" aria-hidden="true">
                        &middot;
                      </span>
                      <span className="tabular-nums">{gymVolume.toLocaleString('fi-FI')} kg</span>
                    </>
                  )}
                </span>
              ) : (
                (typeLabels.length > 0 || validTopicNames.length > 0) && (
                  <span className="session-card-mono-meta">
                    {typeLabels.length > 0 && <span>{typeLabels.join(', ')}</span>}
                    {typeLabels.length > 0 && validTopicNames.length > 0 && (
                      <span className="session-card-mono-sep" aria-hidden="true">
                        &middot;
                      </span>
                    )}
                    {validTopicNames.length > 0 && <span>{validTopicNames.join(', ')}</span>}
                  </span>
                )
              )}
            </span>

            <span className="session-card-metrics-col">
              <span className="session-card-rpe-val tabular-nums">
                <span className="session-rpe-dot" aria-hidden="true" />
                RPE {session.rpe}
              </span>
              <span className="session-card-load-val tabular-nums">
                Kuorma {sessionLoad.toLocaleString('fi-FI')}
              </span>
            </span>
          </button>

          {!isExpanded && session.notes && (
            <p className="session-card-mono-preview">{session.notes}</p>
          )}

          <SmoothCollapse open={isExpanded}>
            <div className="session-item-details">
              <div className="session-details-metrics">
                <span className="session-details-stat">
                  RPE <span className="tabular-nums">{session.rpe}/10</span> &middot; Kuorma{' '}
                  <span className="tabular-nums">{sessionLoad.toLocaleString('fi-FI')}</span>
                </span>
                {session.sparringRounds && (
                  <span className="session-sparring-meta">
                    &middot; {session.sparringRounds}
                    {session.roundDurationMinutes
                      ? ` × ${session.roundDurationMinutes} min sparria`
                      : ' sparrierää'}
                  </span>
                )}
              </div>

              {gym && gym.exercises.length > 0 && (
                <div className="session-gym-exercise-list">
                  {gym.exercises.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      className="session-gym-exercise-btn"
                      onClick={() => onOpenExerciseDetail?.(ex.exerciseId)}
                    >
                      <span className="session-gym-ex-name">{ex.exerciseName}</span>
                      <span className="session-gym-ex-summary tabular-nums">
                        {summarizeGymExercise(ex)}
                      </span>
                      <ChevronRight size={14} className="session-gym-ex-chevron" />
                    </button>
                  ))}
                </div>
              )}

              {validTechNames.length > 0 && (
                <div className="session-tech-list">
                  <strong className="session-tech-label">Tekniikat:</strong>{' '}
                  {validTechNames.join(', ')}
                </div>
              )}

              {session.notes && <p className="session-notes">{session.notes}</p>}

              {session.nextFocus && (
                <div className="session-next-focus">
                  <strong>Seuraava focus:</strong> {session.nextFocus}
                </div>
              )}

              <div className="session-card-mono-actions">
                <div className="session-card-mono-actions-left">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    aria-label={`Kopioi treeni ${dateLabel} tänään`}
                    title="Kirjaa samanlainen treeni tänään"
                    onClick={() => onRepeat(session)}
                  >
                    <Copy size={14} />
                    Kopioi
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    aria-label={`Muokkaa treeniä ${dateLabel}`}
                    onClick={() => onEdit(session)}
                  >
                    <Edit3 size={14} />
                    Muokkaa
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-ghost-danger btn-sm"
                  aria-label="Poista treeni"
                  onClick={() => onDelete(session.id)}
                >
                  <Trash2 size={14} />
                  Poista
                </button>
              </div>
            </div>
          </SmoothCollapse>
        </article>
      </div>
    );
  }
);
SessionCard.displayName = 'SessionCard';
