import React, { useMemo, useState } from 'react';
import { Calendar, Edit3, PlusCircle, X } from 'lucide-react';
import { useTraining } from '../context/TrainingContext';
import { SESSION_TYPE_LABELS, TrainingSession } from '../types/training';
import { getHeatmapData, HeatmapCell, parseISODate } from '../utils/analytics';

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

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);

  const monthLabels = useMemo(() => {
    let prevMonth = -1;
    return weeks.map((week, idx) => {
      const d = parseISODate(week.weekStart);
      const month = d.getMonth();
      if (idx === 0 || month !== prevMonth) {
        prevMonth = month;
        return MONTH_SHORT_FI[month] ?? '';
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

  const activeCell = hoveredCell ?? (selectedDate
    ? weeks.flatMap((w) => w.cells).find((c) => c.date === selectedDate) ?? null
    : null);

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Calendar size={18} color="var(--accent)" />
            Aktiivisuus (16 viikkoa)
          </h2>
          <p className="card-subtitle">
            Väri kuvaa päivittäistä treenikuormitusta (kesto &times; RPE) &bull; klikkaa päivää
          </p>
        </div>
      </div>

      <div className="heatmap-wrapper">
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
                return (
                  <button
                    key={cell.date}
                    type="button"
                    aria-label={`${cell.date}: ${cell.count} treeniä, ${cell.minutes} min`}
                    aria-pressed={isSelected}
                    className={`heatmap-cell ${
                      cell.isFuture ? 'heatmap-future' : `heatmap-level-${cell.level}`
                    } ${isSelected ? 'heatmap-cell-selected' : ''}`}
                    style={{ padding: 0 }}
                    onMouseEnter={() => setHoveredCell(cell)}
                    onMouseLeave={() => setHoveredCell(null)}
                    onFocus={() => setHoveredCell(cell)}
                    onClick={() =>
                      setSelectedDate((prev) => (prev === cell.date ? null : cell.date))
                    }
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="heatmap-footer">
        <div>
          {activeCell ? (
            <span>
              <strong>{formatFinnishDate(activeCell.date)}:</strong>{' '}
              {activeCell.count > 0
                ? `${activeCell.count} treeniä (${activeCell.minutes} min, kuorma ${activeCell.load})`
                : 'Ei kirjattuja treenejä'}
            </span>
          ) : (
            <span>Vie hiiri tai klikkaa ruutua nähdäksesi päivän tiedot</span>
          )}
        </div>

        <div className="heatmap-legend">
          <span>Vähän</span>
          <span className="heatmap-cell heatmap-level-0" />
          <span className="heatmap-cell heatmap-level-1" />
          <span className="heatmap-cell heatmap-level-2" />
          <span className="heatmap-cell heatmap-level-3" />
          <span className="heatmap-cell heatmap-level-4" />
          <span>Paljon</span>
        </div>
      </div>

      {selectedDate && (
        <div className="heatmap-day-preview">
          <div className="heatmap-day-preview-header">
            <div style={{ fontWeight: 700, fontSize: 13 }}>
              {formatFinnishDate(selectedDate)} ({selectedDaySessions.length} treeniä)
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
              {selectedDaySessions.map((session) => (
                <div key={session.id} className="heatmap-day-session">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                    <div className="inline-row">
                      <span style={{ fontWeight: 600, fontSize: 13 }}>
                        {session.durationMinutes} min &bull; RPE {session.rpe}/10
                      </span>
                      {session.sparringRounds && (
                        <span className="badge badge-accent">
                          {session.sparringRounds}
                          {session.roundDurationMinutes ? ` × ${session.roundDurationMinutes} min` : ' erää'}
                        </span>
                      )}
                      {session.sessionTypes.map((st) => (
                        <span key={st} className="badge">
                          {SESSION_TYPE_LABELS[st]}
                        </span>
                      ))}
                      {session.topicIds.map((tid) => {
                        const topic = topicMap.get(tid);
                        if (!topic) return null;
                        return (
                          <span key={tid} className="badge">
                            <span className="color-dot" style={{ backgroundColor: topic.color }} />
                            {topic.name}
                          </span>
                        );
                      })}
                    </div>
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
              ))}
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
