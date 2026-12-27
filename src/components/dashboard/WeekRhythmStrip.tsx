import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Plus, X } from 'lucide-react';
import { QuickLogPreselect, SESSION_TYPE_LABELS, TrainingSession } from '../../types/training';
import { parseISODate, WeekDayActivity } from '../../utils/analytics';
import { triggerHaptic } from '../../utils/haptics';
import { SmoothCollapse } from '../SmoothCollapse';

interface WeekRhythmStripProps {
  weekDays: WeekDayActivity[];
  weekSessions?: TrainingSession[];
  currentWeekStreak: number;
  sessionsThisWeek: number;
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onEditSession?: (session: TrainingSession) => void;
}

const WEEKDAY_LONG_FI = [
  'Sunnuntai',
  'Maanantai',
  'Tiistai',
  'Keskiviikko',
  'Torstai',
  'Perjantai',
  'Lauantai',
] as const;

export const WeekRhythmStrip: React.FC<WeekRhythmStripProps> = React.memo(
  ({
    weekDays,
    weekSessions,
    currentWeekStreak,
    sessionsThisWeek,
    onQuickLog,
    onEditSession,
  }) => {
    const maxMinutes = Math.max(1, ...weekDays.map((d) => d.minutes));
    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const gridRef = useRef<HTMLDivElement>(null);
    const scrubActiveRef = useRef(false);
    const scrubMovedRef = useRef(false);
    const scrubStartXRef = useRef(0);
    const lastScrubDateRef = useRef<string | null>(null);

    useEffect(() => {
      if (selectedDate && !weekDays.some((d) => d.date === selectedDate)) {
        setSelectedDate(null);
      }
    }, [selectedDate, weekDays]);

    const selectedDay = useMemo(
      () => (selectedDate ? weekDays.find((d) => d.date === selectedDate) ?? null : null),
      [selectedDate, weekDays]
    );

    const selectedDaySessions = useMemo(() => {
      if (!selectedDay || !weekSessions) return [];
      return weekSessions.filter((s) => s.date === selectedDay.date);
    }, [selectedDay, weekSessions]);

    const getDayAtClientX = useCallback(
      (clientX: number): WeekDayActivity | null => {
        const el = gridRef.current;
        if (!el || weekDays.length === 0) return null;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0) return null;
        const ratio = Math.min(0.9999, Math.max(0, (clientX - rect.left) / rect.width));
        const idx = Math.floor(ratio * weekDays.length);
        const day = weekDays[idx];
        return day && !day.isFuture ? day : null;
      },
      [weekDays]
    );

    const handleGridPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'touch') return;
      scrubActiveRef.current = true;
      scrubMovedRef.current = false;
      scrubStartXRef.current = e.clientX;
      lastScrubDateRef.current = selectedDate;
    };

    const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!scrubActiveRef.current || e.pointerType !== 'touch') return;
      if (Math.abs(e.clientX - scrubStartXRef.current) > 8) {
        scrubMovedRef.current = true;
      }
      if (!scrubMovedRef.current) return;
      const day = getDayAtClientX(e.clientX);
      if (day && day.date !== lastScrubDateRef.current) {
        lastScrubDateRef.current = day.date;
        setSelectedDate(day.date);
        triggerHaptic('selection');
      }
    };

    const handleGridPointerEnd = () => {
      scrubActiveRef.current = false;
      if (scrubMovedRef.current) {
        window.setTimeout(() => {
          scrubMovedRef.current = false;
        }, 80);
      }
    };

    const selectedDateHeading = useMemo(() => {
      if (!selectedDay) return '';
      const d = parseISODate(selectedDay.date);
      return `${WEEKDAY_LONG_FI[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`;
    }, [selectedDay]);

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
                  : `${currentWeekStreak} viikon putki, treenaa tällä viikolla säilyttääksesi putken`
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

        <div
          ref={gridRef}
          className="week-rhythm-grid"
          data-elastic-ignore=""
          onPointerDown={handleGridPointerDown}
          onPointerMove={handleGridPointerMove}
          onPointerUp={handleGridPointerEnd}
          onPointerCancel={handleGridPointerEnd}
        >
          {weekDays.map((day, idx) => {
            const hasTraining = day.sessionCount > 0;
            const fillPct = hasTraining
              ? Math.max(22, Math.round((day.minutes / maxMinutes) * 100))
              : 0;
            const isSelected = selectedDate === day.date;
            const dateDisplay = parseISODate(day.date).toLocaleDateString('fi-FI', {
              day: 'numeric',
              month: 'numeric',
            });
            const ariaLabel = day.isFuture
              ? `${day.shortLabel} ${dateDisplay}: tuleva päivä`
              : hasTraining
                ? `${day.shortLabel} ${dateDisplay}: ${day.sessionCount} treeniä, ${day.minutes} min, max RPE ${day.maxRpe}: näytä päivä`
                : `${day.shortLabel} ${dateDisplay}: Ei treenejä, näytä päivä`;

            return (
              <button
                key={day.date}
                type="button"
                disabled={day.isFuture}
                aria-pressed={isSelected}
                aria-label={ariaLabel}
                title={ariaLabel}
                className={`week-rhythm-day ${day.isToday ? 'is-today' : ''} ${
                  hasTraining ? 'is-trained' : ''
                } ${day.isFuture ? 'is-future' : ''} ${isSelected ? 'is-selected' : ''}`}
                onClick={() => {
                  if (scrubMovedRef.current) return;
                  triggerHaptic('selection');
                  setSelectedDate((prev) => (prev === day.date ? null : day.date));
                }}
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

        <SmoothCollapse open={selectedDay !== null}>
          {selectedDay && (
            <div className="week-rhythm-drawer" aria-label={`Päivän yhteenveto ${selectedDateHeading}`}>
              <div className="week-rhythm-drawer-head">
                <div>
                  <span className="week-rhythm-drawer-date">{selectedDateHeading}</span>
                  <span className="week-rhythm-drawer-meta tabular-nums">
                    {selectedDay.sessionCount > 0
                      ? `${selectedDay.sessionCount} ${
                          selectedDay.sessionCount === 1 ? 'treeni' : 'treeniä'
                        } · ${selectedDay.minutes} min`
                      : 'Lepopäivä'}
                  </span>
                </div>
                <div className="week-rhythm-drawer-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onQuickLog({ date: selectedDay.date })}
                  >
                    <Plus size={13} />
                    Kirjaa treeni
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm week-drilldown-close"
                    aria-label="Sulje päivän yhteenveto"
                    onClick={() => setSelectedDate(null)}
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              {selectedDaySessions.length > 0 && (
                <div className="week-rhythm-drawer-list">
                  {selectedDaySessions.map((session) => {
                    const label = session.gymWorkout
                      ? session.gymWorkout.name
                      : session.sessionTypes.map((st) => SESSION_TYPE_LABELS[st]).join(', ') || 'Treeni';
                    return (
                      <button
                        key={session.id}
                        type="button"
                        className="week-rhythm-drawer-row"
                        onClick={() => onEditSession?.(session)}
                      >
                        <span className="week-rhythm-drawer-row-title">{label}</span>
                        <span className="week-rhythm-drawer-row-stats tabular-nums">
                          {session.durationMinutes} min &middot; RPE {session.rpe}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </SmoothCollapse>
      </section>
    );
  }
);
WeekRhythmStrip.displayName = 'WeekRhythmStrip';
