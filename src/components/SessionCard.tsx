import React from 'react';
import { ChevronDown, Copy, Edit3, Trash2 } from 'lucide-react';
import {
  SESSION_TYPE_LABELS,
  Topic,
  TrainingSession,
} from '../types/training';
import { getSessionLoad, parseISODate } from '../utils/analytics';

interface SessionCardProps {
  session: TrainingSession;
  topicMap: Map<string, Topic>;
  techMap: Map<string, { name: string }>;
  isExpanded: boolean;
  todayStr: string;
  yesterdayStr: string;
  currentYear: number;
  toggleBtnRef?: (el: HTMLButtonElement | null) => void;
  onToggleExpand: (id: string) => void;
  onRepeat: (session: TrainingSession) => void;
  onEdit: (session: TrainingSession) => void;
  onDelete: (id: string) => void;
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
  return parsed.toLocaleDateString('fi-FI', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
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
    todayStr,
    yesterdayStr,
    currentYear,
    toggleBtnRef,
    onToggleExpand,
    onRepeat,
    onEdit,
    onDelete,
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

    const dateLabel = formatCompactSessionDate(session.date, todayStr, yesterdayStr, currentYear);
    const sessionLoad = getSessionLoad(session);
    const intensityTier = getIntensityTier(session.rpe);

    return (
      <div className="timeline-entry">
        <span
          className={`timeline-dot-mono ${isExpanded ? 'is-expanded' : ''}`}
          aria-hidden="true"
        />
        <article
          data-intensity={intensityTier}
          className={`session-card-mono ${isExpanded ? 'expanded' : ''}`}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('button, a')) return;
            onToggleExpand(session.id);
          }}
        >
          <button
            ref={toggleBtnRef}
            type="button"
            className="session-card-mono-toggle"
            aria-expanded={isExpanded}
            aria-label={`${dateLabel}, ${session.durationMinutes} min, RPE ${session.rpe} — ${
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

              {(typeLabels.length > 0 || validTopicNames.length > 0) && (
                <span className="session-card-mono-meta">
                  {typeLabels.length > 0 && <span>{typeLabels.join(', ')}</span>}
                  {typeLabels.length > 0 && validTopicNames.length > 0 && (
                    <span className="session-card-mono-sep" aria-hidden="true">
                      &middot;
                    </span>
                  )}
                  {validTopicNames.length > 0 && <span>{validTopicNames.join(', ')}</span>}
                </span>
              )}
            </span>

            <span className="session-card-metrics-col">
              <span className="session-card-rpe-val tabular-nums">RPE {session.rpe}</span>
              <span className="session-card-load-val tabular-nums">
                {sessionLoad.toLocaleString('fi-FI')}
              </span>
            </span>
          </button>

          {!isExpanded && session.notes && (
            <p className="session-card-mono-preview">{session.notes}</p>
          )}

          {isExpanded && (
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
          )}
        </article>
      </div>
    );
  }
);
SessionCard.displayName = 'SessionCard';
