import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Hash } from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { SESSION_TYPE_COLORS, SESSION_TYPE_LABELS } from '../../types/training';
import { SessionTypeBreakdownItem, TopicDistributionItem } from '../../utils/analytics';
import { CHART_COLORS } from '../../utils/chartTheme';

type DistributionTab = 'topics' | 'types';

interface TrainingDistributionCardProps {
  topicDist: TopicDistributionItem[];
  topicMetric: 'sessions' | 'minutes';
  onChangeMetric: (metric: 'sessions' | 'minutes') => void;
  typeBreakdown: SessionTypeBreakdownItem[];
}

function truncateTopicLabel(name: string, maxLen: number): string {
  if (name.length <= maxLen) return name;
  return `${name.slice(0, maxLen - 1)}…`;
}

interface RadarTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{ value?: number }>;
  topicMetric: 'sessions' | 'minutes';
}

const DistributionRadarTooltip: React.FC<RadarTooltipProps> = ({
  active,
  label,
  payload,
  topicMetric,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const val = Number(payload[0]?.value ?? 0);
  const formatted =
    topicMetric === 'minutes'
      ? `${val.toLocaleString('fi-FI')} min`
      : `${val} ${val === 1 ? 'treeni' : 'treeniä'}`;
  return (
    <div className="trends-tooltip">
      <div className="trends-tooltip-label">{label}</div>
      <div className="trends-tooltip-row tabular-nums">
        <span className="trends-tooltip-key">{topicMetric === 'minutes' ? 'Aika' : 'Kerrat'}</span>
        <span className="trends-tooltip-val">{formatted}</span>
      </div>
    </div>
  );
};

export const TrainingDistributionCard: React.FC<TrainingDistributionCardProps> = React.memo(
  ({ topicDist, topicMetric, onChangeMetric, typeBreakdown }) => {
    const [activeTab, setActiveTab] = useState<DistributionTab>('topics');
    const [isDesktop, setIsDesktop] = useState(() =>
      typeof window !== 'undefined' ? window.innerWidth >= 720 : true
    );

    useEffect(() => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
      const mq = window.matchMedia('(min-width: 720px)');
      const update = () => setIsDesktop(mq.matches);
      update();
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }, []);

    const getVal = (item: TopicDistributionItem) =>
      topicMetric === 'minutes' ? item.minutes : item.sessionCount;

    const { rankedTopics, totalTopicValue, maxTopicValue } = useMemo(() => {
      const active = topicDist
        .filter((d) => (topicMetric === 'minutes' ? d.minutes > 0 : d.sessionCount > 0))
        .sort((a, b) =>
          topicMetric === 'minutes' ? b.minutes - a.minutes : b.sessionCount - a.sessionCount
        );
      const total = active.reduce(
        (sum, d) => sum + (topicMetric === 'minutes' ? d.minutes : d.sessionCount),
        0
      );
      const maxVal = active[0]
        ? topicMetric === 'minutes'
          ? active[0].minutes
          : active[0].sessionCount
        : 1;
      return { rankedTopics: active, totalTopicValue: total, maxTopicValue: maxVal };
    }, [topicDist, topicMetric]);

    const activeTypes = useMemo(
      () => typeBreakdown.filter((item) => item.count > 0),
      [typeBreakdown]
    );

    const showRadar = isDesktop && topicDist.length >= 3;
    const topicMetricKey = topicMetric === 'minutes' ? 'minutes' : 'sessionCount';
    const topicMetricLabel = topicMetric === 'minutes' ? 'Aika' : 'Treenit';

    const subtitle =
      activeTab === 'topics'
        ? topicMetric === 'minutes'
          ? 'Harjoitusaika aihealueittain'
          : 'Treenikerrat aihealueittain'
        : 'Harjoitusten jakauma tyypeittäin';

    return (
      <section className="card distribution-card" aria-label="Harjoitusjakauma">
        <div className="card-header">
          <div>
            <h2 className="card-title">Harjoitusjakauma</h2>
            <p className="card-subtitle">{subtitle}</p>
          </div>

          <div className="distribution-controls">
            <div
              className="segmented-control segmented-control-sm"
              role="tablist"
              aria-label="Harjoitusjakauma"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'topics'}
                className={`segmented-btn ${activeTab === 'topics' ? 'active' : ''}`}
                onClick={() => setActiveTab('topics')}
              >
                Aihealueet
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'types'}
                className={`segmented-btn ${activeTab === 'types' ? 'active' : ''}`}
                onClick={() => setActiveTab('types')}
              >
                Treenityypit
              </button>
            </div>

            {activeTab === 'topics' && (
              <div
                className="segmented-control segmented-control-sm"
                role="group"
                aria-label="Aihealueiden mittari"
              >
                <button
                  type="button"
                  aria-pressed={topicMetric === 'sessions'}
                  className={`segmented-btn ${topicMetric === 'sessions' ? 'active' : ''}`}
                  onClick={() => onChangeMetric('sessions')}
                >
                  <Hash size={13} />
                  <span>Kerrat</span>
                </button>
                <button
                  type="button"
                  aria-pressed={topicMetric === 'minutes'}
                  className={`segmented-btn ${topicMetric === 'minutes' ? 'active' : ''}`}
                  onClick={() => onChangeMetric('minutes')}
                >
                  <Clock size={13} />
                  <span>Aika</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div role="tabpanel">
          {activeTab === 'topics' ? (
            rankedTopics.length > 0 ? (
              <div
                className={`distribution-topics-layout ${
                  showRadar ? 'distribution-topics-with-radar' : ''
                }`}
              >
                {showRadar && (
                  <div
                    className="distribution-radar-pane"
                    role="img"
                    aria-label={`Aihealueiden tutka (${topicMetricLabel})`}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart
                        data={topicDist}
                        cx="50%"
                        cy="50%"
                        outerRadius="52%"
                        margin={{ top: 16, right: 64, bottom: 16, left: 64 }}
                      >
                        <PolarGrid stroke={CHART_COLORS.polarGridStroke} />
                        <PolarAngleAxis
                          dataKey="name"
                          tick={{ fill: CHART_COLORS.labelText, fontSize: 11 }}
                          tickFormatter={(value: string) => truncateTopicLabel(value, 22)}
                        />
                        <Radar
                          name={topicMetricLabel}
                          dataKey={topicMetricKey}
                          stroke={CHART_COLORS.accent}
                          fill={CHART_COLORS.accent}
                          fillOpacity={0.32}
                          strokeWidth={2}
                        />
                        <Tooltip content={<DistributionRadarTooltip topicMetric={topicMetric} />} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <div className="distribution-ranked-list">
                  {rankedTopics.map((item) => {
                    const value = getVal(item);
                    const sharePct =
                      totalTopicValue > 0 ? Math.round((value / totalTopicValue) * 100) : 0;
                    const barWidthPct = Math.max(
                      6,
                      Math.round((value / Math.max(1, maxTopicValue)) * 100)
                    );
                    const valueText =
                      topicMetric === 'minutes'
                        ? `${item.minutes.toLocaleString('fi-FI')} min`
                        : `${item.sessionCount} krt`;

                    return (
                      <div key={item.topicId} className="distribution-rank-row">
                        <div className="distribution-rank-head">
                          <span className="distribution-rank-name">
                            <span
                              className="color-dot"
                              style={{ backgroundColor: item.color }}
                              aria-hidden="true"
                            />
                            <span>{item.name}</span>
                          </span>
                          <span className="distribution-rank-stats tabular-nums">
                            <span className="distribution-rank-pct">{sharePct} %</span>
                            <span className="distribution-rank-val">{valueText}</span>
                          </span>
                        </div>
                        <div className="distribution-rank-track" aria-hidden="true">
                          <div
                            className="distribution-rank-fill"
                            style={{ width: `${barWidthPct}%`, backgroundColor: item.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="empty-state">
                <p className="modal-subtitle-reset">Ei vielä aihealuedataa valitulla aikavälillä.</p>
              </div>
            )
          ) : activeTypes.length > 0 ? (
            <div className="stacked-mix-wrap">
              <div
                className="stacked-mix-bar"
                role="img"
                aria-label={activeTypes
                  .map((t) => `${SESSION_TYPE_LABELS[t.type]} ${t.percentage} %`)
                  .join(', ')}
              >
                {activeTypes.map((item) => (
                  <div
                    key={item.type}
                    className="stacked-mix-segment"
                    style={{
                      flexGrow: item.count,
                      backgroundColor: SESSION_TYPE_COLORS[item.type],
                    }}
                    title={`${SESSION_TYPE_LABELS[item.type]}: ${item.count} (${item.percentage} %)`}
                  />
                ))}
              </div>

              <div className="stacked-mix-legend">
                {activeTypes.map((item) => (
                  <div key={item.type} className="stacked-mix-legend-item">
                    <span className="stacked-mix-legend-left">
                      <span
                        className="color-dot"
                        style={{ backgroundColor: SESSION_TYPE_COLORS[item.type] }}
                        aria-hidden="true"
                      />
                      <span>{SESSION_TYPE_LABELS[item.type]}</span>
                    </span>
                    <span className="stacked-mix-legend-right tabular-nums">
                      {item.count === 1 ? '1 treeni' : `${item.count} treeniä`} ({item.percentage} %)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <p className="modal-subtitle-reset">Ei treenityyppidataa valitulla aikavälillä.</p>
            </div>
          )}
        </div>
      </section>
    );
  }
);
TrainingDistributionCard.displayName = 'TrainingDistributionCard';
