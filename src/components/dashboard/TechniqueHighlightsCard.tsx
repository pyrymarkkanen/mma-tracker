import React, { useState } from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { PROFICIENCY_LABELS, QuickLogPreselect } from '../../types/training';
import { TechniqueStat } from '../../utils/analytics';

interface TechniqueHighlightsCardProps {
  allRustyTechniques: TechniqueStat[];
  allUnpracticedTechniques: TechniqueStat[];
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onOpenTechniques?: () => void;
}

const TechCalloutRow: React.FC<{
  item: TechniqueStat;
  variant: 'rusty' | 'unpracticed';
  onQuickLog: (preselect?: QuickLogPreselect) => void;
}> = ({ item, variant, onQuickLog }) => (
  <div className="tech-callout-row">
    <div className="tech-callout-info">
      <span
        className="color-dot"
        style={{ backgroundColor: item.topic?.color ?? 'var(--text-muted)' }}
      />
      <span className="tech-callout-name">{item.technique.name}</span>
      {item.topic && <span className="tech-callout-topic">{item.topic.name}</span>}
      {variant === 'rusty' ? (
        <span className="badge badge-warn">{item.daysSinceLastPracticed} pv sitten</span>
      ) : (
        <span className={`badge proficiency-${item.technique.proficiency}`}>
          {PROFICIENCY_LABELS[item.technique.proficiency]}
        </span>
      )}
    </div>
    <button
      type="button"
      className="btn btn-secondary btn-sm"
      aria-label={`Kirjaa treeni: ${item.technique.name}`}
      onClick={() =>
        onQuickLog({
          topicId: item.technique.topicId,
          techniqueId: item.technique.id,
        })
      }
    >
      Kirjaa
    </button>
  </div>
);

export const TechniqueHighlightsCard: React.FC<TechniqueHighlightsCardProps> = React.memo(
  ({ allRustyTechniques, allUnpracticedTechniques, onQuickLog, onOpenTechniques }) => {
    const [techTab, setTechTab] = useState<'rusty' | 'unpracticed'>('rusty');

    const rustyTechniques = allRustyTechniques.slice(0, 6);
    const unpracticedTechniques = allUnpracticedTechniques.slice(0, 6);

    return (
      <div className="card mt-md">
        <div className="card-header card-header-compact">
          <div>
            <h2 className="card-title">
              <AlertTriangle size={17} color="var(--warning)" />
              Tekniikkanostot
            </h2>
          </div>

          <div className="inline-row">
            <div className="segmented-control" role="tablist" aria-label="Tekniikkanostot">
              <button
                type="button"
                role="tab"
                aria-selected={techTab === 'rusty'}
                className={`segmented-btn ${techTab === 'rusty' ? 'active' : ''}`}
                onClick={() => setTechTab('rusty')}
              >
                Ruostumassa ({allRustyTechniques.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={techTab === 'unpracticed'}
                className={`segmented-btn ${techTab === 'unpracticed' ? 'active' : ''}`}
                onClick={() => setTechTab('unpracticed')}
              >
                Kokeilematta ({allUnpracticedTechniques.length})
              </button>
            </div>

            {onOpenTechniques && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onOpenTechniques}
              >
                Kaikki tekniikat
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        </div>

        <div role="tabpanel">
          {techTab === 'rusty' ? (
            rustyTechniques.length > 0 ? (
              <div className="cards-grid-2">
                {rustyTechniques.map((item) => (
                  <TechCalloutRow
                    key={item.technique.id}
                    item={item}
                    variant="rusty"
                    onQuickLog={onQuickLog}
                  />
                ))}
              </div>
            ) : (
              <p className="muted-note modal-subtitle-reset">
                Ei yli 21 päivää tauolla olleita tekniikoita.
              </p>
            )
          ) : unpracticedTechniques.length > 0 ? (
            <div className="cards-grid-2">
              {unpracticedTechniques.map((item) => (
                <TechCalloutRow
                  key={item.technique.id}
                  item={item}
                  variant="unpracticed"
                  onQuickLog={onQuickLog}
                />
              ))}
            </div>
          ) : (
            <p className="muted-note modal-subtitle-reset">
              Kaikkia tekniikoita on jo harjoiteltu vähintään kerran!
            </p>
          )}
        </div>
      </div>
    );
  }
);
TechniqueHighlightsCard.displayName = 'TechniqueHighlightsCard';
