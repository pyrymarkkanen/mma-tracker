import React, { useRef } from 'react';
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
import { triggerHaptic } from '../utils/haptics';
import { SmoothCollapse } from './SmoothCollapse';

const SWIPE_THRESHOLD = 62;
const MAX_SWIPE_OFFSET = 92;
const DRAG_ACTIVATION_PX = 8;

function clampSessionSwipeOffset(dx: number): number {
  if (dx > MAX_SWIPE_OFFSET) {
    return MAX_SWIPE_OFFSET + (dx - MAX_SWIPE_OFFSET) * 0.15;
  }
  if (dx < -MAX_SWIPE_OFFSET) {
    return -MAX_SWIPE_OFFSET + (dx + MAX_SWIPE_OFFSET) * 0.15;
  }
  return dx;
}

function railOpacityFromDx(x: number, dir: 'copy' | 'edit'): number {
  if (dir === 'copy') {
    if (x <= 10) return 0;
    if (x >= 44) return 1;
    return (x - 10) / 34;
  }
  if (x >= -10) return 0;
  if (x <= -44) return 1;
  return (-x - 10) / 34;
}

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
  onOpenExerciseDetail?: (exerciseId: string, sourceEl?: HTMLElement | null) => void;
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

    const surfaceRef = useRef<HTMLElement>(null);
    const copyRailRef = useRef<HTMLDivElement>(null);
    const editRailRef = useRef<HTMLDivElement>(null);
    const didDragRef = useRef(false);
    const dragStateRef = useRef<{
      pointerId: number;
      startX: number;
      startY: number;
      lastX: number;
      axisLocked: 'none' | 'x' | 'y';
      armedSide: 'none' | 'copy' | 'edit';
    } | null>(null);

    const resetSwipeVisuals = (animateBack: boolean) => {
      const surface = surfaceRef.current;
      const copyRail = copyRailRef.current;
      const editRail = editRailRef.current;
      if (surface) {
        surface.style.transition = animateBack
          ? 'transform 200ms var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1))'
          : 'none';
        surface.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      if (copyRail) {
        copyRail.style.transition = animateBack ? 'opacity 180ms ease-out' : 'none';
        copyRail.style.opacity = '0';
        copyRail.classList.remove('is-armed');
      }
      if (editRail) {
        editRail.style.transition = animateBack ? 'opacity 180ms ease-out' : 'none';
        editRail.style.opacity = '0';
        editRail.classList.remove('is-armed');
      }
    };

    const handleSwipePointerDown = (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('a, .session-card-mono-actions button')) return;
      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: 0,
        axisLocked: 'none',
        armedSide: 'none',
      };
    };

    const handleSwipePointerMove = (e: React.PointerEvent<HTMLElement>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;

      if (state.axisLocked === 'none') {
        if (Math.abs(dx) < DRAG_ACTIVATION_PX && Math.abs(dy) < DRAG_ACTIVATION_PX) {
          return;
        }
        if (Math.abs(dx) > Math.abs(dy)) {
          state.axisLocked = 'x';
          didDragRef.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors in synthetic test environments
          }
          if (surfaceRef.current) surfaceRef.current.style.transition = 'none';
          if (copyRailRef.current) copyRailRef.current.style.transition = 'none';
          if (editRailRef.current) editRailRef.current.style.transition = 'none';
        } else {
          state.axisLocked = 'y';
          return;
        }
      }

      if (state.axisLocked !== 'x') return;

      state.lastX = dx;
      const clamped = clampSessionSwipeOffset(dx);
      if (surfaceRef.current) {
        surfaceRef.current.style.transform = `translate3d(${clamped}px, 0px, 0px)`;
      }
      if (copyRailRef.current) {
        copyRailRef.current.style.opacity = String(railOpacityFromDx(clamped, 'copy'));
      }
      if (editRailRef.current) {
        editRailRef.current.style.opacity = String(railOpacityFromDx(clamped, 'edit'));
      }

      const nextArmed: 'none' | 'copy' | 'edit' =
        dx >= SWIPE_THRESHOLD ? 'copy' : dx <= -SWIPE_THRESHOLD ? 'edit' : 'none';
      if (nextArmed !== state.armedSide) {
        state.armedSide = nextArmed;
        copyRailRef.current?.classList.toggle('is-armed', nextArmed === 'copy');
        editRailRef.current?.classList.toggle('is-armed', nextArmed === 'edit');
        if (nextArmed !== 'none') {
          triggerHaptic('selection');
        }
      }
    };

    const finishSwipeDrag = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;
      dragStateRef.current = null;

      if (state.axisLocked !== 'x') return;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture errors
      }

      const finalDx = state.lastX;
      resetSwipeVisuals(true);

      if (!cancelled) {
        if (finalDx >= SWIPE_THRESHOLD) {
          onRepeat(session);
        } else if (finalDx <= -SWIPE_THRESHOLD) {
          onEdit(session);
        }
      }

      window.setTimeout(() => {
        didDragRef.current = false;
      }, 120);
    };

    return (
      <div
        className={`timeline-entry${staggerIndex !== undefined ? ' stagger-item' : ''}${
          isExiting ? ' is-exiting' : ''
        }`}
        style={entryStyle}
      >
        <div className="session-swipe-shell">
          <div
            ref={copyRailRef}
            className="session-swipe-rail session-swipe-rail-copy"
            style={{ opacity: 0 }}
            aria-hidden="true"
          >
            <Copy size={15} />
            <span>Kopioi</span>
          </div>
          <div
            ref={editRailRef}
            className="session-swipe-rail session-swipe-rail-edit"
            style={{ opacity: 0 }}
            aria-hidden="true"
          >
            <Edit3 size={15} />
            <span>Muokkaa</span>
          </div>
          <article
            ref={surfaceRef}
            data-intensity={intensityTier}
            className={`session-card-mono ${isExpanded ? 'expanded' : ''}`}
            onPointerDown={handleSwipePointerDown}
            onPointerMove={handleSwipePointerMove}
            onPointerUp={(e) => finishSwipeDrag(e, false)}
            onPointerCancel={(e) => finishSwipeDrag(e, true)}
            onClick={(e) => {
              if (didDragRef.current) return;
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
            onClick={() => {
              if (didDragRef.current) return;
              onToggleExpand(session.id);
            }}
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
                      onClick={(e) => onOpenExerciseDetail?.(ex.exerciseId, e.currentTarget)}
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
      </div>
    );
  }
);
SessionCard.displayName = 'SessionCard';
