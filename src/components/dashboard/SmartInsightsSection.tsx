import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  PROFICIENCY_LABELS,
  ProficiencyLevel,
} from '../../types/training';
import { ProficiencyNudge } from '../../utils/analytics';

interface SmartInsightsSectionProps {
  nudges: ProficiencyNudge[];
  onPromote: (techId: string, techName: string, nextLevel: ProficiencyLevel) => void;
  onDismissNudge: (techId: string, currentLevel: ProficiencyLevel) => void;
}

export const SmartInsightsSection: React.FC<SmartInsightsSectionProps> = React.memo(
  ({
    nudges,
    onPromote,
    onDismissNudge,
  }) => {
    const topNudge = nudges[0] ?? null;

    if (!topNudge) return null;

    return (
      <section className="smart-insights-stack" aria-label="Älykkäät nostot">
        <div className="smart-insight-card smart-insight-gold">
          <div className="smart-insight-content">
            <ArrowUpRight size={16} className="smart-insight-icon smart-insight-icon-gold" />
            <div className="smart-insight-text">
              <strong>{topNudge.technique.name}</strong>: {topNudge.totalCount} treeniä tasolla{' '}
              {PROFICIENCY_LABELS[topNudge.currentLevel]} &middot; nostetaanko tasolle{' '}
              <strong>{PROFICIENCY_LABELS[topNudge.suggestedLevel]}</strong>?
            </div>
          </div>
          <div className="inline-row">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                onPromote(
                  topNudge.technique.id,
                  topNudge.technique.name,
                  topNudge.suggestedLevel
                )
              }
            >
              Nosta tasolle {PROFICIENCY_LABELS[topNudge.suggestedLevel]}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                onDismissNudge(topNudge.technique.id, topNudge.currentLevel)
              }
            >
              Ohita
            </button>
          </div>
        </div>
      </section>
    );
  }
);
SmartInsightsSection.displayName = 'SmartInsightsSection';
