import React, { useMemo, useState } from 'react';
import { Calendar } from 'lucide-react';
import { TrainingSession } from '../types/training';
import { getHeatmapData, HeatmapCell, parseISODate } from '../utils/analytics';

interface ActivityHeatmapProps {
  sessions: TrainingSession[];
}

const WEEKDAY_LABELS = ['Ma', '', 'Ke', '', 'Pe', '', 'Su'];

function formatFinnishDate(dateStr: string): string {
  const d = parseISODate(dateStr);
  return d.toLocaleDateString('fi-FI', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });
}

export const ActivityHeatmap: React.FC<ActivityHeatmapProps> = ({ sessions }) => {
  const weeks = useMemo(() => getHeatmapData(sessions, 16), [sessions]);
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Calendar size={18} color="var(--accent)" />
            Aktiivisuus (16 viikkoa)
          </h2>
          <p className="card-subtitle">Väri kuvaa päivittäistä treenikuormitusta (kesto &times; RPE)</p>
        </div>
      </div>

      <div className="heatmap-wrapper">
        <div className="heatmap-grid">
          <div className="heatmap-weekdays" aria-hidden="true">
            {WEEKDAY_LABELS.map((label, idx) => (
              <span key={idx}>{label}</span>
            ))}
          </div>

          {weeks.map((week) => (
            <div key={week.weekStart} className="heatmap-week-col">
              {week.cells.map((cell) => (
                <button
                  key={cell.date}
                  type="button"
                  aria-label={`${cell.date}: ${cell.count} treeniä, ${cell.minutes} min`}
                  className={`heatmap-cell ${
                    cell.isFuture ? 'heatmap-future' : `heatmap-level-${cell.level}`
                  }`}
                  style={{ padding: 0 }}
                  onMouseEnter={() => setHoveredCell(cell)}
                  onFocus={() => setHoveredCell(cell)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="heatmap-footer">
        <div>
          {hoveredCell ? (
            <span>
              <strong>{formatFinnishDate(hoveredCell.date)}:</strong>{' '}
              {hoveredCell.count > 0
                ? `${hoveredCell.count} treeniä (${hoveredCell.minutes} min, kuorma ${hoveredCell.load})`
                : 'Ei kirjattuja treenejä'}
            </span>
          ) : (
            <span>Vie hiiri tai napauta ruutua nähdäksesi päivän tiedot</span>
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
    </div>
  );
};
