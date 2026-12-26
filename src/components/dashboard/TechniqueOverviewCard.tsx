import React, { useState } from 'react';
import { ArrowRight, PlusCircle } from 'lucide-react';
import { useTabDirection } from '../../hooks/useTabDirection';
import {
  PROFICIENCY_LABELS,
  PROFICIENCY_ORDER,
  QuickLogPreselect,
} from '../../types/training';
import { TechniqueStat } from '../../utils/analytics';
import { SegmentedControl } from '../SegmentedControl';

type TechniqueTab = 'top' | 'rusty' | 'unpracticed';
const TECH_TABS: readonly TechniqueTab[] = ['top', 'rusty', 'unpracticed'];

interface TechniqueOverviewCardProps {
  topTechniques: TechniqueStat[];
  allRustyTechniques: TechniqueStat[];
  allUnpracticedTechniques: TechniqueStat[];
  onQuickLog: (preselect?: QuickLogPreselect) => void;
  onOpenTechniques?: () => void;
}

const ProficiencyBars: React.FC<{ proficiency: TechniqueStat['technique']['proficiency'] }> = ({
  proficiency,
}) => (
  <span
    className={`proficiency-bars ${
      proficiency === 'go_to' ? 'proficiency-bars-gold' : 'proficiency-bars-sapphire'
    }`}
    title={PROFICIENCY_LABELS[proficiency]}
    aria-label={`Taitotaso: ${PROFICIENCY_LABELS[proficiency]}`}
  >
    {[0, 1, 2, 3].map((i) => (
      <span key={i} className={i <= PROFICIENCY_ORDER[proficiency] ? 'filled' : ''} />
    ))}
  </span>
);

export const TechniqueOverviewCard: React.FC<TechniqueOverviewCardProps> = React.memo(
  ({
    topTechniques,
    allRustyTechniques,
    allUnpracticedTechniques,
    onQuickLog,
    onOpenTechniques,
  }) => {
    const [activeTab, setActiveTab] = useState<TechniqueTab>('top');
    const tabDir = useTabDirection(activeTab, TECH_TABS);

    const topItems = topTechniques.slice(0, 8);
    const rustyItems = allRustyTechniques.slice(0, 8);
    const unpracticedItems = allUnpracticedTechniques.slice(0, 8);
    const maxCount = topItems[0]?.countInRange ?? 1;

    const subtitle =
      activeTab === 'top'
        ? 'Valitun jakson eniten toistetut tekniikat'
        : activeTab === 'rusty'
          ? 'Yli 21 päivää sitten harjoitellut tekniikat'
          : 'Kirjastossa olevat vielä kokeilemattomat tekniikat';

    return (
      <section className="card tech-overview-card" aria-label="Tekniikkakatsaus">
        <div className="card-header card-header-compact">
          <div>
            <h2 className="card-title">Tekniikkakatsaus</h2>
            <p className="card-subtitle">{subtitle}</p>
          </div>

          {onOpenTechniques && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenTechniques}>
              Kaikki tekniikat
              <ArrowRight size={14} />
            </button>
          )}
        </div>

        <div className="tech-overview-tabs">
          <SegmentedControl<TechniqueTab>
            role="tablist"
            ariaLabel="Tekniikkakatsaus"
            size="sm"
            layoutGroupId="tech-overview-tab"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'top', label: 'Eniten harjoitellut' },
              { value: 'rusty', label: `Ruostumassa (${allRustyTechniques.length})` },
              { value: 'unpracticed', label: `Kokeilematta (${allUnpracticedTechniques.length})` },
            ]}
          />
        </div>

        <div
          key={activeTab}
          role="tabpanel"
          className={`subpanel-slide ${tabDir !== 'none' ? `is-dir-${tabDir}` : ''}`}
        >
          {activeTab === 'top' ? (
            topItems.length > 0 ? (
              <div className="tech-overview-list">
                {topItems.map((item) => {
                  const widthPct = Math.max(
                    10,
                    Math.round((item.countInRange / Math.max(1, maxCount)) * 100)
                  );
                  const color = item.topic?.color ?? 'var(--accent)';
                  return (
                    <div key={item.technique.id} className="tech-overview-row">
                      <div className="tech-overview-main">
                        <div className="tech-overview-head">
                          <span className="tech-overview-name-group">
                            <span
                              className="color-dot"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                            <span className="tech-overview-name">{item.technique.name}</span>
                            {item.topic && (
                              <span className="tech-overview-topic">{item.topic.name}</span>
                            )}
                          </span>
                          <span className="tech-overview-meta">
                            <ProficiencyBars proficiency={item.technique.proficiency} />
                            <span className="tech-overview-count tabular-nums">
                              {item.countInRange} krt
                            </span>
                          </span>
                        </div>
                        <div className="tech-overview-bar-track" aria-hidden="true">
                          <div
                            className="tech-overview-bar-fill"
                            style={{ width: `${widthPct}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        aria-label={`Kirjaa treeni tekniikalle ${item.technique.name}`}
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
                })}
              </div>
            ) : (
              <div className="empty-state">
                <p className="empty-state-text">
                  Merkitse tekniikoita treeneihin nähdäksesi jakauman.
                </p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onQuickLog()}>
                  <PlusCircle size={14} />
                  Kirjaa treeni tekniikoilla
                </button>
              </div>
            )
          ) : activeTab === 'rusty' ? (
            rustyItems.length > 0 ? (
              <div className="tech-overview-list">
                {rustyItems.map((item) => (
                  <div key={item.technique.id} className="tech-overview-row">
                    <div className="tech-overview-main">
                      <div className="tech-overview-head">
                        <span className="tech-overview-name-group">
                          <span
                            className="color-dot"
                            style={{ backgroundColor: item.topic?.color ?? 'var(--text-muted)' }}
                            aria-hidden="true"
                          />
                          <span className="tech-overview-name">{item.technique.name}</span>
                          {item.topic && (
                            <span className="tech-overview-topic">{item.topic.name}</span>
                          )}
                        </span>
                        <span className="tech-overview-meta">
                          <ProficiencyBars proficiency={item.technique.proficiency} />
                          <span className="tech-freshness-pill tech-freshness-pill-rusty tabular-nums">
                            {item.daysSinceLastPracticed} pv
                          </span>
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      aria-label={`Kirjaa treeni tekniikalle ${item.technique.name}`}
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
                ))}
              </div>
            ) : (
              <p className="muted-note modal-subtitle-reset">
                Ei yli 21 päivää tauolla olleita tekniikoita.
              </p>
            )
          ) : unpracticedItems.length > 0 ? (
            <div className="tech-overview-list">
              {unpracticedItems.map((item) => (
                <div key={item.technique.id} className="tech-overview-row">
                  <div className="tech-overview-main">
                    <div className="tech-overview-head">
                      <span className="tech-overview-name-group">
                        <span
                          className="color-dot"
                          style={{ backgroundColor: item.topic?.color ?? 'var(--text-muted)' }}
                          aria-hidden="true"
                        />
                        <span className="tech-overview-name">{item.technique.name}</span>
                        {item.topic && (
                          <span className="tech-overview-topic">{item.topic.name}</span>
                        )}
                      </span>
                      <span className="tech-overview-meta">
                        <ProficiencyBars proficiency={item.technique.proficiency} />
                        <span className="tech-overview-topic">
                          {PROFICIENCY_LABELS[item.technique.proficiency]}
                        </span>
                        <span className="tech-freshness-pill tech-freshness-pill-none">
                          Kokeilematta
                        </span>
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    aria-label={`Kirjaa treeni tekniikalle ${item.technique.name}`}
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
              ))}
            </div>
          ) : (
            <p className="muted-note modal-subtitle-reset">
              Kaikkia tekniikoita on jo harjoiteltu vähintään kerran
            </p>
          )}
        </div>
      </section>
    );
  }
);
TechniqueOverviewCard.displayName = 'TechniqueOverviewCard';
