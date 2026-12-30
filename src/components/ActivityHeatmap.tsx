import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Edit3, PlusCircle, X } from 'lucide-react';
import { SmoothCollapse } from './SmoothCollapse';
import { useTrainingData } from '../context/TrainingContext';
import { SESSION_TYPE_LABELS, TrainingSession } from '../types/training';
import { triggerHaptic } from '../utils/haptics';
import {
  formatFiDate,
  getHeatmapData,
  getSessionLoad,
  HeatmapCell,
  parseISODate,
  toISODate,
} from '../utils/analytics';

interface ActivityHeatmapProps {
  sessions: TrainingSession[];
  onSelectDayLog?: (date: string) => void;
  onEditSession?: (session: TrainingSession) => void;
}

const WEEKDAY_LABELS = ['Ma', '', 'Ke', '', 'Pe', '', 'Su'];
const MONTH_SHORT_FI = [
  'tammi',
  'helmi',
  'maalis',
  'huhti',
  'touko',
  'kesä',
  'heinä',
  'elo',
  'syys',
  'loka',
  'marras',
  'joulu',
];

function getRpeTone(rpe: number): 'low' | 'mid' | 'hard' | 'max' {
  if (rpe <= 4) return 'low';
  if (rpe <= 6) return 'mid';
  if (rpe <= 8) return 'hard';
  return 'max';
}

function formatFinnishDate(dateStr: string): string {
  return formatFiDate(dateStr, true);
}

export const ActivityHeatmap: React.FC<ActivityHeatmapProps> = React.memo(({
  sessions,
  onSelectDayLog,
  onEditSession,
}) => {
  const { topicMap, techMap } = useTrainingData();
  const [todayStr, setTodayStr] = useState(() => toISODate(new Date()));
  const weeks = useMemo(
    () => getHeatmapData(sessions, 12, parseISODate(todayStr)),
    [sessions, todayStr]
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const lastSelectedDateRef = useRef<string | null>(null);
  if (selectedDate) {
    lastSelectedDateRef.current = selectedDate;
  }
  const previewDate = selectedDate ?? lastSelectedDateRef.current;
  const [focusedDate, setFocusedDate] = useState<string | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());

  useEffect(() => {
    const el = wrapperRef.current;
    if (el && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = el.scrollWidth;
    }
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const current = toISODate(new Date());
        setTodayStr((prev) => (prev === current ? prev : current));
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const { cellMap, orderedDates, coordMap, formattedDateMap } = useMemo(() => {
    const map = new Map<string, HeatmapCell>();
    const dates: string[] = [];
    const coords = new Map<string, { wIdx: number; dIdx: number }>();
    const formatted = new Map<string, string>();
    weeks.forEach((week, wIdx) => {
      week.cells.forEach((cell, dIdx) => {
        map.set(cell.date, cell);
        coords.set(cell.date, { wIdx, dIdx });
        formatted.set(cell.date, formatFinnishDate(cell.date));
        if (!cell.isFuture) {
          dates.push(cell.date);
        }
      });
    });
    return { cellMap: map, orderedDates: dates, coordMap: coords, formattedDateMap: formatted };
  }, [weeks]);

  const tabTargetDate = useMemo(() => {
    if (focusedDate && cellMap.get(focusedDate) && !cellMap.get(focusedDate)?.isFuture) {
      return focusedDate;
    }
    if (selectedDate && cellMap.get(selectedDate) && !cellMap.get(selectedDate)?.isFuture) {
      return selectedDate;
    }
    if (cellMap.get(todayStr) && !cellMap.get(todayStr)?.isFuture) {
      return todayStr;
    }
    return orderedDates[orderedDates.length - 1] ?? null;
  }, [focusedDate, selectedDate, todayStr, cellMap, orderedDates]);

  const focusCell = useCallback((date: string) => {
    setFocusedDate(date);
    cellRefs.current.get(date)?.focus();
  }, []);

  const handleCellKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, cellDate: string) => {
      const coord = coordMap.get(cellDate);
      if (!coord) return;

      let nextCell: HeatmapCell | undefined;
      if (e.key === 'ArrowRight') {
        nextCell = weeks[coord.wIdx + 1]?.cells[coord.dIdx];
      } else if (e.key === 'ArrowLeft') {
        nextCell = weeks[coord.wIdx - 1]?.cells[coord.dIdx];
      } else if (e.key === 'ArrowDown') {
        if (coord.dIdx < 6) {
          nextCell = weeks[coord.wIdx]?.cells[coord.dIdx + 1];
        } else {
          nextCell = weeks[coord.wIdx + 1]?.cells[0];
        }
      } else if (e.key === 'ArrowUp') {
        if (coord.dIdx > 0) {
          nextCell = weeks[coord.wIdx]?.cells[coord.dIdx - 1];
        } else {
          nextCell = weeks[coord.wIdx - 1]?.cells[6];
        }
      } else if (e.key === 'Home') {
        const first = orderedDates[0];
        if (first) nextCell = cellMap.get(first);
      } else if (e.key === 'End') {
        const last = orderedDates[orderedDates.length - 1];
        if (last) nextCell = cellMap.get(last);
      } else {
        return;
      }

      e.preventDefault();
      if (nextCell && !nextCell.isFuture) {
        focusCell(nextCell.date);
      }
    },
    [coordMap, weeks, orderedDates, cellMap, focusCell]
  );

  const monthLabels = useMemo(() => {
    let prevMonth = -1;
    let lastLabelIdx = -3;
    return weeks.map((week, idx) => {
      const d = parseISODate(week.weekStart);
      const month = d.getMonth();
      if (idx === 0) {
        prevMonth = month;
        const nextWeekMonth = weeks[1] ? parseISODate(weeks[1].weekStart).getMonth() : month;
        if (nextWeekMonth !== month) {
          return '';
        }
        lastLabelIdx = 0;
        return MONTH_SHORT_FI[month] ?? '';
      }
      if (month !== prevMonth) {
        prevMonth = month;
        if (idx - lastLabelIdx >= 2) {
          lastLabelIdx = idx;
          return MONTH_SHORT_FI[month] ?? '';
        }
      }
      return '';
    });
  }, [weeks]);

  const selectedDaySessions = useMemo(() => {
    if (!previewDate) return [];
    return sessions
      .filter((s) => s.date === previewDate)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [sessions, previewDate]);

  const activeCell = selectedDate ? cellMap.get(selectedDate) ?? null : null;

  const { activeDays, activeWeeks, consistencyPct } = useMemo(() => {
    let days = 0;
    let activeWks = 0;
    for (const week of weeks) {
      let weekHasSession = false;
      for (const cell of week.cells) {
        if (!cell.isFuture && cell.count > 0) {
          days += 1;
          weekHasSession = true;
        }
      }
      if (weekHasSession) activeWks += 1;
    }
    const pct = weeks.length > 0 ? Math.round((activeWks / weeks.length) * 100) : 0;
    return { activeDays: days, activeWeeks: activeWks, consistencyPct: pct };
  }, [weeks]);

  return (
    <div className="card activity-heatmap-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Aktiivisuus</h2>
          <p className="card-subtitle">Viimeiset 12 viikkoa &bull; sävyn kirkkaus kuvaa RPE-intensiteettiä</p>
        </div>

        <div className="heatmap-consistency-stats" aria-label="12 viikon johdonmukaisuus">
          <span className="heatmap-stat-pill tabular-nums">{activeDays} aktiivista pv</span>
          <span className="heatmap-stat-pill tabular-nums">
            {activeWeeks}/{weeks.length} vko ({consistencyPct} %)
          </span>
        </div>
      </div>

      <div ref={wrapperRef} className="heatmap-wrapper">
        <div
          className="heatmap-inner"
          style={{ '--hm-weeks': weeks.length } as React.CSSProperties}
        >
          <div className="heatmap-months" aria-hidden="true">
            <span className="heatmap-weekdays-spacer" />
            {monthLabels.map((label, idx) => (
              <span key={idx} className="heatmap-month-label">
                {label}
              </span>
            ))}
          </div>

          <div className="heatmap-grid" role="grid" aria-label="12 viikon aktiivisuusruudukko">
            <div className="heatmap-weekdays" aria-hidden="true">
              {WEEKDAY_LABELS.map((label, idx) => (
                <span key={idx}>{label}</span>
              ))}
            </div>

            {weeks.map((week, wIdx) => (
              <div key={week.weekStart} className="heatmap-week-col" role="row">
                {week.cells.map((cell, dIdx) => {
                  const isSelected = selectedDate === cell.date;
                  const isToday = cell.date === todayStr;
                  const countLabel = cell.count === 1 ? '1 treeni' : `${cell.count} treeniä`;
                  const fiDate = formattedDateMap.get(cell.date) ?? formatFinnishDate(cell.date);
                  const ariaLabel = cell.isFuture
                    ? `${fiDate}: tuleva päivä`
                    : cell.count > 0
                      ? `${fiDate}${isToday ? ' (tänään)' : ''}: ${countLabel}, ${cell.minutes} min, max RPE ${cell.maxRpe}/10, kuorma ${cell.load.toLocaleString('fi-FI')}`
                      : `${fiDate}${isToday ? ' (tänään)' : ''}: Ei treenejä`;
                  return (
                    <button
                      key={cell.date}
                      ref={(el) => {
                        if (el) cellRefs.current.set(cell.date, el);
                        else cellRefs.current.delete(cell.date);
                      }}
                      type="button"
                      role="gridcell"
                      tabIndex={cell.isFuture ? -1 : tabTargetDate === cell.date ? 0 : -1}
                      disabled={cell.isFuture}
                      aria-disabled={cell.isFuture || undefined}
                      aria-label={ariaLabel}
                      title={ariaLabel}
                      aria-pressed={cell.isFuture ? undefined : isSelected}
                      className={`heatmap-cell ${
                        cell.isFuture ? 'heatmap-future' : `heatmap-level-${cell.rpeLevel}`
                      } ${isToday ? 'heatmap-cell-today' : ''} ${
                        isSelected ? 'heatmap-cell-selected' : ''
                      } ${cell.count >= 2 && !cell.isFuture ? 'heatmap-cell-multi' : ''}`}
                      style={{ '--hm-wave': wIdx * 2 + dIdx } as React.CSSProperties}
                      onKeyDown={(e) => handleCellKeyDown(e, cell.date)}
                      onClick={() => {
                        if (cell.isFuture) return;
                        triggerHaptic('selection');
                        setFocusedDate(cell.date);
                        setSelectedDate((prev) => (prev === cell.date ? null : cell.date));
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="heatmap-footer">
        <div>
          {activeCell ? (
            <span className="tabular-nums">
              <strong>{formatFinnishDate(activeCell.date)}:</strong>{' '}
              {activeCell.count > 0
                ? `${activeCell.count === 1 ? '1 treeni' : `${activeCell.count} treeniä`} (${activeCell.minutes} min, max RPE ${activeCell.maxRpe}/10, kuorma ${activeCell.load.toLocaleString('fi-FI')})`
                : 'Ei kirjattuja treenejä'}
            </span>
          ) : (
            <span>Valitse päivä nähdäksesi tiedot</span>
          )}
        </div>

        <div className="heatmap-legend" aria-label="RPE-intensiteettiasteikko">
          <span>RPE 0</span>
          <span className="heatmap-cell heatmap-level-0" title="0 (lepopäivä)" />
          <span className="heatmap-cell heatmap-level-1" title="RPE 1–4 (kevyt)" />
          <span className="heatmap-cell heatmap-level-2" title="RPE 5–6 (kohtalainen)" />
          <span className="heatmap-cell heatmap-level-3" title="RPE 7–8 (kova)" />
          <span className="heatmap-cell heatmap-level-4" title="RPE 9–10 (maksimaalinen)" />
          <span>9–10</span>
          <span className="heatmap-legend-multi" title="Valkoinen piste: vähintään 2 treeniä samana päivänä">
            &bull; 2+ treeniä
          </span>
        </div>
      </div>

      <SmoothCollapse open={Boolean(selectedDate)} durationMs={220}>
        {previewDate && (
        <div className="heatmap-day-preview">
          <div key={previewDate} className="heatmap-day-preview-stage">
          <div className="heatmap-day-preview-header">
            <div className="heatmap-day-preview-title">
              {formatFinnishDate(previewDate)} (
              {selectedDaySessions.length === 1
                ? '1 treeni'
                : `${selectedDaySessions.length} treeniä`}
              )
            </div>
            <div className="inline-row">
              {onSelectDayLog && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onSelectDayLog(previewDate)}
                >
                  <PlusCircle size={14} />
                  Kirjaa treeni tälle päivälle
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Sulje päiväesikatselu"
                onClick={() => setSelectedDate(null)}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {selectedDaySessions.length > 0 ? (
            <div className="heatmap-day-list">
              {selectedDaySessions.map((session) => {
                const techNames = session.techniqueIds
                  .map((id) => techMap.get(id)?.name)
                  .filter((n): n is string => Boolean(n));
                const validTopics = session.topicIds
                  .map((tid) => topicMap.get(tid))
                  .filter((topic): topic is NonNullable<typeof topic> => Boolean(topic));
                const load = getSessionLoad(session);
                const rpeTone = getRpeTone(session.rpe);
                return (
                  <div key={session.id} className="heatmap-day-session">
                    <div className="heatmap-day-session-body">
                      <div className="inline-row">
                        <span className="heatmap-day-session-meta tabular-nums">
                          {session.durationMinutes} min
                        </span>
                        <span className={`session-load-pill session-load-${rpeTone} tabular-nums`}>
                          RPE {session.rpe} &middot; {load.toLocaleString('fi-FI')}
                        </span>
                        {(session.sparringRounds ?? 0) > 0 && (
                          <span className="session-type-chip tabular-nums">
                            {session.sparringRounds}
                            {session.roundDurationMinutes
                              ? ` × ${session.roundDurationMinutes} min sparria`
                              : ' sparrierää'}
                          </span>
                        )}
                      </div>
                      {(session.sessionTypes.length > 0 || validTopics.length > 0) && (
                        <div className="session-meta-row">
                          {session.sessionTypes.map((st) => (
                            <span key={st} className="session-type-chip">
                              {SESSION_TYPE_LABELS[st]}
                            </span>
                          ))}
                          {session.sessionTypes.length > 0 && validTopics.length > 0 && (
                            <span className="session-badge-divider" aria-hidden="true" />
                          )}
                          {validTopics.map((topic) => (
                            <span key={topic.id} className="session-topic-item">
                              <span className="color-dot" style={{ backgroundColor: topic.color }} />
                              <span>{topic.name}</span>
                            </span>
                          ))}
                        </div>
                      )}
                      {techNames.length > 0 && (
                        <div className="heatmap-day-session-detail">
                          <strong>Tekniikat:</strong> {techNames.join(', ')}
                        </div>
                      )}
                      {session.notes && (
                        <div className="heatmap-day-session-detail">{session.notes}</div>
                      )}
                    </div>
                    {onEditSession && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Muokkaa treeniä ${formatFinnishDate(previewDate)}`}
                        onClick={() => onEditSession(session)}
                      >
                        <Edit3 size={14} />
                        Muokkaa
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="muted-note heatmap-empty-note">
              Tälle päivälle ei ole vielä kirjattu treenejä.
            </p>
          )}
          </div>
        </div>
        )}
      </SmoothCollapse>
    </div>
  );
});
ActivityHeatmap.displayName = 'ActivityHeatmap';
