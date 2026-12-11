import React, { useEffect, useState } from 'react';
import { BarChart3, Clock, Hash, Radar as RadarIcon } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TopicDistributionItem } from '../../utils/analytics';
import {
  CHART_AXIS_TICK,
  CHART_CATEGORY_TICK,
  CHART_COLORS,
  CHART_TOOLTIP_CONTENT_STYLE,
  CHART_TOOLTIP_ITEM_STYLE,
  CHART_TOOLTIP_LABEL_STYLE,
} from '../../utils/chartTheme';

interface TopicDistributionCardProps {
  topicDist: TopicDistributionItem[];
  topicChartMode: 'radar' | 'bar';
  topicMetric: 'sessions' | 'minutes';
  onChangeChartMode: (mode: 'radar' | 'bar') => void;
  onChangeMetric: (metric: 'sessions' | 'minutes') => void;
}

function truncateTopicLabel(name: string, maxLen: number): string {
  if (name.length <= maxLen) return name;
  return `${name.slice(0, maxLen - 1)}…`;
}

export const TopicDistributionCard: React.FC<TopicDistributionCardProps> = React.memo(
  ({
    topicDist,
    topicChartMode,
    topicMetric,
    onChangeChartMode,
    onChangeMetric,
  }) => {
    const [isCompact, setIsCompact] = useState(() =>
      typeof window !== 'undefined' ? window.innerWidth < 480 : false
    );

    useEffect(() => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
      const mq = window.matchMedia('(max-width: 479px)');
      const update = () => setIsCompact(mq.matches);
      update();
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }, []);

    const hasTopicData = topicDist.some((d) =>
      topicMetric === 'minutes' ? d.minutes > 0 : d.sessionCount > 0
    );
    const useBarForTopics = isCompact || topicChartMode === 'bar' || topicDist.length < 3;
    const topicMetricKey = topicMetric === 'minutes' ? 'minutes' : 'sessionCount';
    const topicMetricLabel = topicMetric === 'minutes' ? 'Aika' : 'Treenit';
    const barChartHeight = Math.max(220, topicDist.length * 32 + 40);

    const chartSummary = hasTopicData
      ? topicDist
          .filter((d) => (topicMetric === 'minutes' ? d.minutes > 0 : d.sessionCount > 0))
          .slice(0, 5)
          .map((d) =>
            topicMetric === 'minutes' ? `${d.name}: ${d.minutes} min` : `${d.name}: ${d.sessionCount} krt`
          )
          .join(', ')
      : 'Ei aihealuedataa';

    return (
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Aihealueet</h2>
            <p className="card-subtitle">
              {topicMetric === 'minutes'
                ? 'Harjoitusaika aihealueittain (min)'
                : 'Treenikerrat aihealueittain'}
            </p>
          </div>

          <div className="topic-chart-toolbar">
            <div className="segmented-control segmented-control-sm" role="group" aria-label="Mittari">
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

            {!isCompact && topicDist.length >= 3 && (
              <div
                className="segmented-control segmented-control-sm"
                role="group"
                aria-label="Kaaviotyyppi"
              >
                <button
                  type="button"
                  aria-pressed={topicChartMode === 'radar'}
                  className={`segmented-btn ${topicChartMode === 'radar' ? 'active' : ''}`}
                  onClick={() => onChangeChartMode('radar')}
                >
                  <RadarIcon size={13} />
                  <span>Tutka</span>
                </button>
                <button
                  type="button"
                  aria-pressed={topicChartMode === 'bar'}
                  className={`segmented-btn ${topicChartMode === 'bar' ? 'active' : ''}`}
                  onClick={() => onChangeChartMode('bar')}
                >
                  <BarChart3 size={13} />
                  <span>Palkki</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {hasTopicData ? (
          <div
            className="chart-container"
            style={useBarForTopics ? { height: barChartHeight } : undefined}
            role="img"
            aria-label={`Aihealueiden jakauma (${topicMetricLabel}): ${chartSummary}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              {useBarForTopics ? (
                <BarChart
                  data={topicDist}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={CHART_COLORS.gridStroke}
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={CHART_AXIS_TICK}
                    tickFormatter={(v) => (topicMetric === 'minutes' ? `${v} min` : `${v}`)}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={isCompact ? 132 : 146}
                    tick={{ ...CHART_CATEGORY_TICK, fontSize: isCompact ? 11 : 12 }}
                    tickFormatter={(value: string) =>
                      truncateTopicLabel(value, isCompact ? 20 : 22)
                    }
                  />
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                    itemStyle={CHART_TOOLTIP_ITEM_STYLE}
                    labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                    formatter={(value) => [
                      topicMetric === 'minutes'
                        ? `${Number(value).toLocaleString('fi-FI')} min`
                        : `${value} treeniä`,
                      topicMetricLabel,
                    ]}
                  />
                  <Bar dataKey={topicMetricKey} radius={[0, 6, 6, 0]}>
                    {topicDist.map((entry) => (
                      <Cell key={entry.topicId} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              ) : (
                <RadarChart
                  data={topicDist}
                  cx="50%"
                  cy="50%"
                  outerRadius="44%"
                  margin={{ top: 20, right: 74, bottom: 20, left: 74 }}
                >
                  <PolarGrid stroke={CHART_COLORS.polarGridStroke} />
                  <PolarAngleAxis
                    dataKey="name"
                    tick={{ fill: CHART_COLORS.labelText, fontSize: 11 }}
                    tickFormatter={(value: string) => truncateTopicLabel(value, 20)}
                  />
                  <Radar
                    name={topicMetricLabel}
                    dataKey={topicMetricKey}
                    stroke={CHART_COLORS.accent}
                    fill={CHART_COLORS.accent}
                    fillOpacity={0.35}
                    strokeWidth={2}
                  />
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                    itemStyle={CHART_TOOLTIP_ITEM_STYLE}
                    labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                    formatter={(value) => [
                      topicMetric === 'minutes'
                        ? `${Number(value).toLocaleString('fi-FI')} min`
                        : `${value} treeniä`,
                      topicMetricLabel,
                    ]}
                  />
                </RadarChart>
              )}
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="empty-state">
            <p className="modal-subtitle-reset">Ei vielä aihealuedataa valitulla aikavälillä.</p>
          </div>
        )}
      </div>
    );
  }
);
TopicDistributionCard.displayName = 'TopicDistributionCard';
