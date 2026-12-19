import React from 'react';
import { Flame, Plus } from 'lucide-react';
import { QuickLogPreselect } from '../../types/training';
import { parseISODate, WeekDayActivity } from '../../utils/analytics';

interface WeekRhythmStripProps {
  weekDays: WeekDayActivity[];
  currentWeekStreak: number;
  sessionsThisWeek: number;
  onQuickLog: (preselect?: QuickLogPreselect) => void;
}

export const WeekRhythmStrip: React.FC<WeekRhythmStripProps> = React.memo(
  ({ weekDays, currentWeekStreak, sessionsThisWeek, onQuickLog }) => {
    const maxMinutes = Math.max(1, ...weekDays.map((d) => d.minutes));

    return (
      <section className="card week-rhythm-card" aria-label="Viikon rytmi">
        <div className="week-rhythm-header">
          <h2 className="card-title">Viikon rytmi</h2>

          {currentWeekStreak > 0 ? (
            <span
              className={`badge tabular-nums ${
                sessionsThisWeek > 0 ? 'badge-gold' : 'badge-warn'
              }`}
              title={
                sessionsThisWeek > 0
                  ? `${currentWeekStreak} viikon putki varmistettu tälle viikolle`
                  : `${currentWeekStreak} viikon putki — treenaa tällä viikolla säilyttääksesi putken`
              }
              aria-label={
                sessionsThisWeek > 0
                  ? `${currentWeekStreak} viikon treeniputki`
                  : `${currentWeekStreak} viikon putki, treenaa tällä viikolla`
              }
            >
              <Flame size={13} aria-hidden="true" />
              {currentWeekStreak} vko
            </span>
          ) : (
            <span className="badge badge-slate tabular-nums">
              {sessionsThisWeek === 0
                ? 'Aloita putki'
                : `${sessionsThisWeek} ${sessionsThisWeek === 1 ? 'treeni' : 'treeniä'}`}
            </span>
          )}
        </div>

        <div className="week-rhythm-grid">
          {weekDays.map((day, idx) => {
            const hasTraining = day.sessionCount > 0;
            const fillPct = hasTraining
              ? Math.max(22, Math.round((day.minutes / maxMinutes) * 100))
              : 0;
            const dateDisplay = parseISODate(day.date).toLocaleDateString('fi-FI', {
              day: 'numeric',
              month: 'numeric',
            });
            const ariaLabel = day.isFuture
              ? `${day.shortLabel} ${dateDisplay}: tuleva päivä`
              : hasTraining
                ? `${day.shortLabel} ${dateDisplay}: ${day.sessionCount} treeniä, ${day.minutes} min, max RPE ${day.maxRpe} — kirjaa lisää`
                : `${day.shortLabel} ${dateDisplay}: Ei treenejä — kirjaa treeni`;

            return (
              <button
                key={day.date}
                type="button"
                disabled={day.isFuture}
                aria-label={ariaLabel}
                title={ariaLabel}
                className={`week-rhythm-day ${day.isToday ? 'is-today' : ''} ${
                  hasTraining ? 'is-trained' : ''
                } ${day.isFuture ? 'is-future' : ''}`}
                onClick={() => onQuickLog({ date: day.date })}
              >
                <div className="week-rhythm-bar-track" aria-hidden="true">
                  {hasTraining && (
                    <div
                      className="week-rhythm-bar-fill week-rhythm-bar-animate"
                      style={{ height: `${fillPct}%`, '--bar-idx': idx } as React.CSSProperties}
                    />
                  )}
                </div>
                <span className="week-rhythm-weekday">{day.shortLabel}</span>
                <span className="week-rhythm-minutes tabular-nums">
                  {hasTraining ? (
                    `${day.minutes}m`
                  ) : day.isToday ? (
                    <Plus
                      size={12}
                      strokeWidth={2.2}
                      className="week-rhythm-today-plus"
                      aria-hidden="true"
                    />
                  ) : !day.isFuture ? (
                    '–'
                  ) : (
                    <span className="week-rhythm-empty" aria-hidden="true" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    );
  }
);
WeekRhythmStrip.displayName = 'WeekRhythmStrip';
