import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { PROFICIENCY_LABELS, ProficiencyLevel } from '../../types/training';
import { ProficiencyNudge } from '../../utils/analytics';

interface NudgeStackProps {
  nudges: ProficiencyNudge[];
  onPromote: (techId: string, techName: string, nextLevel: ProficiencyLevel) => void;
  onDismiss: (techId: string, currentLevel: ProficiencyLevel) => void;
}

export const NudgeStack: React.FC<NudgeStackProps> = React.memo(
  ({ nudges, onPromote, onDismiss }) => {
    const [showAll, setShowAll] = useState(false);

    if (nudges.length === 0) return null;

    const visibleNudges = showAll ? nudges : nudges.slice(0, 1);
    const hiddenCount = nudges.length - visibleNudges.length;

    return (
      <div className="nudge-stack mb-md">
        {visibleNudges.map((nudge) => (
          <div key={nudge.technique.id} className="nudge-banner">
            <div className="nudge-banner-text">
              <ArrowUpRight size={16} color="var(--success)" />
              <span>
                <strong>{nudge.technique.name}</strong>: {nudge.totalCount} treeniä tasolla{' '}
                {PROFICIENCY_LABELS[nudge.currentLevel]} &mdash; nostetaanko tasolle{' '}
                <strong>{PROFICIENCY_LABELS[nudge.suggestedLevel]}</strong>?
              </span>
            </div>
            <div className="inline-row">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  onPromote(nudge.technique.id, nudge.technique.name, nudge.suggestedLevel)
                }
              >
                Nosta tasolle {PROFICIENCY_LABELS[nudge.suggestedLevel]}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onDismiss(nudge.technique.id, nudge.currentLevel)}
              >
                Ohita
              </button>
            </div>
          </div>
        ))}

        {hiddenCount > 0 && (
          <div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowAll(true)}
            >
              Näytä muut nostoehdotukset (+{hiddenCount})
            </button>
          </div>
        )}
      </div>
    );
  }
);
NudgeStack.displayName = 'NudgeStack';
