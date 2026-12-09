import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Edit3, PlusCircle, X } from 'lucide-react';
import { useTraining } from '../context/TrainingContext';
import { SESSION_TYPE_LABELS, TrainingSession } from '../types/training';
import { getHeatmapData, HeatmapCell, parseISODate, toISODate } from '../utils/analytics';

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

function formatFinnishDate(dateStr: string): string {
  const d = parseISODate(dateStr);
  return d.toLocaleDateString('fi-FI', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });
}

export const ActivityHeatmap: React.FC<ActivityHeatmapProps> = ({
  sessions,
  onSelectDayLog,
  onEditSession,
}) => {
  const { data } = useTraining();
  const weeks = useMemo(() => getHeatmapData(sessions, 16), [sessions]);
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (el && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = el.scrollWidth;
    }
  }, []);

  const todayStr = useMemo(() => toISODate(new Date()), []);
  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);
  const techMap = useMemo(() => new Map(data.techniques.map((t) => [t.id, t])), [data.techniques]);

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
    if (!selectedDate) return [];
    return sessions
      .filter((s) => s.date === selectedDate)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [sessions, selectedDate]);

  const activeCell =
    hoveredCell ??
    (selectedDate
      ? weeks.flatMap((w) => w.cells).find((c) => c.date === selectedDate) ?? null
      : null);

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Calendar size={18} color="var(--accent)" />
            Aktiivisuus
          </h2>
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

          <div className="heatmap-grid">
            <div className="heatmap-weekdays" aria-hidden="true">
              {WEEKDAY_LABELS.map((label, idx) => (
                <span key={idx}>{label}</span>
              ))}
            </div>

            {weeks.map((week) => (
              <div key={week.weekStart} className="heatmap-week-col">
                {week.cells.map((cell) => {
                  const isSelected = selectedDate === cell.date;
                  const isToday = cell.date === todayStr;
                  const countLabel = cell.count === 1 ? '1 treeni' : `${cell.count} treeniä`;
                  return (
                    <button
                      key={cell.date}
                      type="button"
                      disabled={cell.isFuture}
                      aria-disabled={cell.isFuture || undefined}
                      aria-label={
                        cell.isFuture
                          ? `${cell.date}: tuleva päivä`
                          : `${cell.date}${isToday ? ' (tänään)' : ''}: ${countLabel}, ${cell.minutes} min, kuorma ${cell.load}`
                      }
                      aria-pressed={cell.isFuture ? undefined : isSelected}
                      className={`heatmap-cell ${
                        cell.isFuture ? 'heatmap-future' : `heatmap-level-${cell.level}`
                      } ${isToday ? 'heatmap-cell-today' : ''} ${
                        isSelected ? 'heatmap-cell-selected' : ''
                      } ${cell.count >= 2 && !cell.isFuture ? 'heatmap-cell-multi' : ''}`}
                      style={{ padding: 0 }}
                      onMouseEnter={() => {
                        if (!cell.isFuture) setHoveredCell(cell);
                      }}
                      onMouseLeave={() => setHoveredCell(null)}
                      onFocus={() => {
                        if (!cell.isFuture) setHoveredCell(cell);
                      }}
                      onBlur={() => setHoveredCell(null)}
                      onClick={() => {
                        if (cell.isFuture) return;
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
                ? `${activeCell.count === 1 ? '1 treeni' : `${activeCell.count} treeniä`} (${activeCell.minutes} min, kuorma ${activeCell.load.toLocaleString('fi-FI')})`
                : 'Ei kirjattuja treenejä'}
            </span>
          ) : (
            <span>Klikkaa päivää nähdäksesi tiedot</span>
          )}
        </div>

        <div className="heatmap-legend">
          <span>Kuorma:</span>
          <span className="heatmap-cell heatmap-level-0" title="0 (lepopäivä)" />
          <span className="heatmap-cell heatmap-level-1" title="1–299 (kevyt)" />
          <span className="heatmap-cell heatmap-level-2" title="300–549 (perus)" />
          <span className="heatmap-cell heatmap-level-3" title="550–899 (kova)" />
          <span className="heatmap-cell heatmap-level-4" title="900+ (erittäin kova)" />
          <span>900+</span>
        </div>
      </div>

      {selectedDate && (
        <div className="heatmap-day-preview">
          <div className="heatmap-day-preview-header">
            <div style={{ fontWeight: 700, fontSize: 13 }}>
              {formatFinnishDate(selectedDate)} (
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
                  onClick={() => onSelectDayLog(selectedDate)}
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
              {selectedDaySessions.map((session) => {
                const techNames = session.techniqueIds
                  .map((id) => techMap.get(id)?.name)
                  .filter((n): n is string => Boolean(n));
                const load = session.durationMinutes * session.rpe;
                return (
                  <div key={session.id} className="heatmap-day-session">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
                      <div className="inline-row">
                        <span style={{ fontWeight: 600, fontSize: 13 }} className="tabular-nums">
                          {session.durationMinutes} min &bull; RPE {session.rpe}/10 &bull; Kuorma{' '}
                          {load.toLocaleString('fi-FI')}
                        </span>
                        {session.sparringRounds && (
                          <span className="badge badge-warn">
                            {session.sparringRounds}
                            {session.roundDurationMinutes
                              ? ` × ${session.roundDurationMinutes} min sparria`
                              : ' sparrierää'}
                          </span>
                        )}
                        {session.sessionTypes.map((st) => (
                          <span key={st} className="badge badge-accent">
                            {SESSION_TYPE_LABELS[st]}
                          </span>
                        ))}
                        {session.topicIds.map((tid) => {
                          const topic = topicMap.get(tid);
                          if (!topic) return null;
                          return (
                            <span key={tid} className="badge">
                              <span
                                className="color-dot"
                                style={{ backgroundColor: topic.color }}
                              />
                              {topic.name}
                            </span>
                          );
                        })}
                      </div>
                      {techNames.length > 0 && (
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          <strong>Tekniikat:</strong> {techNames.join(', ')}
                        </div>
                      )}
                      {session.notes && (
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {session.notes}
                        </div>
                      )}
                    </div>
                    {onEditSession && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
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
            <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
              Tälle päivälle ei ole vielä kirjattu harjoituksia.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
