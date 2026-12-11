import React from 'react';
import { PlusCircle } from 'lucide-react';
import { PROFICIENCY_LABELS, QuickLogPreselect } from '../../types/training';
import { TechniqueStat } from '../../utils/analytics';

interface TopTechniquesCardProps {
  topTechniques: TechniqueStat[];
  onQuickLog: (preselect?: QuickLogPreselect) => void;
}

export const TopTechniquesCard: React.FC<TopTechniquesCardProps> = React.memo(
  ({ topTechniques, onQuickLog }) => {
    const maxCount = topTechniques[0]?.countInRange ?? 1;

    return (
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Eniten harjoitellut</h2>
            <p className="card-subtitle">Valitse tekniikka kirjataksesi treenin suoraan</p>
          </div>
        </div>

        {topTechniques.length > 0 ? (
          <div className="top-tech-list">
            {topTechniques.map((item) => {
              const widthPct = Math.max(10, Math.round((item.countInRange / maxCount) * 100));
              const color = item.topic?.color ?? 'var(--accent)';
              return (
                <button
                  key={item.technique.id}
                  type="button"
                  className="top-tech-item"
                  onClick={() =>
                    onQuickLog({
                      topicId: item.technique.topicId,
                      techniqueId: item.technique.id,
                    })
                  }
                  aria-label={`Kirjaa treeni tekniikalle ${item.technique.name} (${item.countInRange} krt)`}
                  title={`Kirjaa treeni tekniikalle ${item.technique.name}`}
                >
                  <div className="top-tech-header">
                    <span className="top-tech-name">{item.technique.name}</span>
                    <div className="top-tech-meta">
                      <span
                        className={`badge top-tech-proficiency proficiency-${item.technique.proficiency}`}
                      >
                        {PROFICIENCY_LABELS[item.technique.proficiency]}
                      </span>
                      <span className="top-tech-count tabular-nums">{item.countInRange} krt</span>
                      <PlusCircle size={15} className="top-tech-action-icon" aria-hidden="true" />
                    </div>
                  </div>
                  <div className="top-tech-progress-track" aria-hidden="true">
                    <div
                      className="top-tech-progress-fill"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <p className="empty-state-text">Merkitse tekniikoita treeneihin nähdäksesi jakauman.</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onQuickLog()}>
              <PlusCircle size={14} />
              Kirjaa treeni tekniikoilla
            </button>
          </div>
        )}
      </div>
    );
  }
);
TopTechniquesCard.displayName = 'TopTechniquesCard';
