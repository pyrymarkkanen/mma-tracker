import React from 'react';
import { ChevronDown, Copy, Edit3, Trash2 } from 'lucide-react';
import {
  RPE_LABELS,
  SESSION_TYPE_COLORS,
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

    const dateLabel = formatCompactSessionDate(session.date, todayStr, yesterdayStr, currentYear);
    const rpeMeta = RPE_LABELS[session.rpe] ?? RPE_LABELS[7];
    const sessionLoad = getSessionLoad(session);

    return (
      <article
        className={`session-item ${isExpanded ? 'expanded' : ''}`}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('button, a')) return;
          onToggleExpand(session.id);
        }}
      >
        <div className="session-item-header">
          <button
            ref={toggleBtnRef}
            type="button"
            className="session-item-toggle"
            aria-expanded={isExpanded}
            aria-label={`${dateLabel}, ${session.durationMinutes} min, RPE ${session.rpe} — ${
              isExpanded ? 'piilota tiedot' : 'näytä tiedot'
            }`}
            onClick={() => onToggleExpand(session.id)}
          >
            <ChevronDown
              size={16}
              className={`session-chevron ${isExpanded ? 'open' : ''}`}
            />
            <span className="session-date">{dateLabel}</span>
            <span className="session-duration tabular-nums">{session.durationMinutes} min</span>
            <span
              className="session-rpe-pill tabular-nums"
              style={{
                backgroundColor: rpeMeta.color,
                color: rpeMeta.textColor,
              }}
            >
              RPE {session.rpe}
            </span>
          </button>

          <div className="session-item-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label={`Kopioi treeni ${dateLabel} tänään`}
              title="Kirjaa samanlainen treeni tänään"
              onClick={() => onRepeat(session)}
            >
              <Copy size={14} />
              <span className="desktop-only">Kopioi</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label={`Muokkaa treeniä ${dateLabel}`}
              onClick={() => onEdit(session)}
            >
              <Edit3 size={15} />
              <span className="desktop-only">Muokkaa</span>
            </button>
          </div>
        </div>

        <div className="inline-row inline-row-tight">
          {session.sessionTypes.map((st) => (
            <span
              key={st}
              className="badge badge-tinted"
              style={{ '--pill-color': SESSION_TYPE_COLORS[st] } as React.CSSProperties}
            >
              {SESSION_TYPE_LABELS[st]}
            </span>
          ))}
          {session.topicIds.map((tid) => {
            const topic = topicMap.get(tid);
            if (!topic) return null;
            return (
              <span
                key={tid}
                className="badge badge-tinted"
                style={{ '--pill-color': topic.color } as React.CSSProperties}
              >
                {topic.name}
              </span>
            );
          })}
        </div>

        {!isExpanded && session.notes && (
          <p className="session-notes-preview">{session.notes}</p>
        )}

        {isExpanded && (
          <div className="session-item-details">
            <div className="session-details-metrics tabular-nums">
              <span className="badge">RPE {session.rpe}/10</span>
              <span className="badge">Kuorma {sessionLoad.toLocaleString('fi-FI')}</span>
              {session.sparringRounds && (
                <span
                  className="badge badge-tinted"
                  style={{ '--pill-color': SESSION_TYPE_COLORS.sparring } as React.CSSProperties}
                >
                  {session.sparringRounds}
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
                <strong>Seuraava fokus:</strong> {session.nextFocus}
              </div>
            )}

            <div className="session-details-footer">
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
    );
  }
);
SessionCard.displayName = 'SessionCard';
