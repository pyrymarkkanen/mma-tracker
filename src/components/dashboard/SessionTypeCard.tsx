import React from 'react';
import { Layers } from 'lucide-react';
import { SESSION_TYPE_COLORS, SESSION_TYPE_LABELS } from '../../types/training';
import { SessionTypeBreakdownItem } from '../../utils/analytics';

interface SessionTypeCardProps {
  typeBreakdown: SessionTypeBreakdownItem[];
}

export const SessionTypeCard: React.FC<SessionTypeCardProps> = React.memo(({ typeBreakdown }) => {
  const hasTypeData = typeBreakdown.some((item) => item.count > 0);

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Layers size={18} color="var(--accent)" />
            Treenityypit
          </h2>
          <p className="card-subtitle">Harjoitusten jakauma tyypeittäin</p>
        </div>
      </div>

      {hasTypeData ? (
        <div className="breakdown-list">
          {typeBreakdown.map((item) => (
            <div key={item.type} className="breakdown-row">
              <div className="breakdown-header">
                <span>{SESSION_TYPE_LABELS[item.type]}</span>
                <span className="breakdown-count tabular-nums">
                  {item.count === 1 ? '1 treeni' : `${item.count} treeniä`} ({item.percentage} %)
                </span>
              </div>
              <div className="breakdown-track">
                <div
                  className="breakdown-fill"
                  style={{
                    width: `${item.percentage}%`,
                    backgroundColor: SESSION_TYPE_COLORS[item.type],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <p className="modal-subtitle-reset">Ei treenityyppidataa valitulla aikavälillä.</p>
        </div>
      )}
    </div>
  );
});
SessionTypeCard.displayName = 'SessionTypeCard';
