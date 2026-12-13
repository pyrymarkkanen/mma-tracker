import React from 'react';
import { AlertTriangle, ArrowUpRight, Plus, Target } from 'lucide-react';
import {
  PROFICIENCY_LABELS,
  ProficiencyLevel,
  QuickLogPreselect,
} from '../../types/training';
import { ProficiencyNudge, TechniqueStat } from '../../utils/analytics';
import { MAX_FOCUS_TECHNIQUES } from '../../utils/preferences';

interface SmartInsightsSectionProps {
  nudges: ProficiencyNudge[];
  rustyTechniques: TechniqueStat[];
  focusTechniqueIds: string[];
  onPromote: (techId: string, techName: string, nextLevel: ProficiencyLevel) => void;
  onDismissNudge: (techId: string, currentLevel: ProficiencyLevel) => void;
  onToggleFocusTechnique: (techId: string) => void;
  onQuickLog: (preselect?: QuickLogPreselect) => void;
}

export const SmartInsightsSection: React.FC<SmartInsightsSectionProps> = React.memo(
  ({
    nudges,
    rustyTechniques,
    focusTechniqueIds,
    onPromote,
    onDismissNudge,
    onToggleFocusTechnique,
    onQuickLog,
  }) => {
    const topNudge = nudges[0] ?? null;
    const topRusty =
      rustyTechniques.find(
        (t) =>
          !focusTechniqueIds.includes(t.technique.id) &&
          (t.daysSinceLastPracticed ?? 0) >= 21
      ) ?? null;

    if (!topNudge && !topRusty) return null;

    const canPinFocus = focusTechniqueIds.length < MAX_FOCUS_TECHNIQUES;

    return (
      <section className="smart-insights-stack" aria-label="Älykkäät nostot">
        {topNudge && (
          <div className="smart-insight-card smart-insight-gold">
            <div className="smart-insight-content">
              <ArrowUpRight size={16} className="smart-insight-icon smart-insight-icon-gold" />
              <div className="smart-insight-text">
                <strong>{topNudge.technique.name}</strong>: {topNudge.totalCount} treeniä tasolla{' '}
                {PROFICIENCY_LABELS[topNudge.currentLevel]} &mdash; nostetaanko tasolle{' '}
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
        )}

        {topRusty && (
          <div className="smart-insight-card smart-insight-amber">
            <div className="smart-insight-content">
              <AlertTriangle size={16} className="smart-insight-icon smart-insight-icon-amber" />
              <div className="smart-insight-text">
                <strong>{topRusty.technique.name}</strong> &mdash;{' '}
                <span className="tabular-nums">{topRusty.daysSinceLastPracticed} pv</span>{' '}
                edellisestä kerrasta
              </div>
            </div>
            <div className="inline-row">
              {canPinFocus && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onToggleFocusTechnique(topRusty.technique.id)}
                >
                  <Target size={14} />
                  Kiinnitä fokukseen
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  onQuickLog({
                    topicId: topRusty.technique.topicId,
                    techniqueId: topRusty.technique.id,
                  })
                }
              >
                <Plus size={14} />
                Kirjaa
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }
);
SmartInsightsSection.displayName = 'SmartInsightsSection';
