import React from 'react';
import { Activity } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WeeklyTrendPoint } from '../../utils/analytics';
import {
  CHART_AXIS_TICK,
  CHART_COLORS,
  CHART_TOOLTIP_CONTENT_STYLE,
  CHART_TOOLTIP_ITEM_STYLE,
  CHART_TOOLTIP_LABEL_STYLE,
} from '../../utils/chartTheme';

interface WeeklyLoadCardProps {
  weeklyTrend: WeeklyTrendPoint[];
  trendWeeks: number;
  chronicWeeklyLoad: number;
}

export const WeeklyLoadCard: React.FC<WeeklyLoadCardProps> = React.memo(
  ({ weeklyTrend, trendWeeks, chronicWeeklyLoad }) => {
    const hasLoadData = weeklyTrend.some((w) => w.load > 0);
    const maxLoad = Math.max(0, ...weeklyTrend.map((w) => w.load));

    return (
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Activity size={18} color="var(--success)" />
              Kuormitustrendi
            </h2>
            <p className="card-subtitle">
              Kuorma = kesto (min) &times; RPE &bull; viimeiset {trendWeeks} vko
              {chronicWeeklyLoad > 0 && ` • 4 vko ka ${chronicWeeklyLoad.toLocaleString('fi-FI')}`}
            </p>
          </div>
        </div>

        {hasLoadData ? (
          <div
            className="chart-container"
            role="img"
            aria-label={`Viikoittainen kuormitustrendi viimeiseltä ${trendWeeks} viikolta, huippu ${maxLoad.toLocaleString('fi-FI')}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklyTrend} margin={{ top: 14, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="loadGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS.success} stopOpacity={0.45} />
                    <stop offset="95%" stopColor={CHART_COLORS.success} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.gridStroke} />
                <XAxis dataKey="weekLabel" minTickGap={26} tick={CHART_AXIS_TICK} />
                <YAxis
                  width={48}
                  tick={CHART_AXIS_TICK}
                  tickFormatter={(v: number) => Number(v).toLocaleString('fi-FI')}
                />
                {chronicWeeklyLoad > 0 && (
                  <ReferenceLine
                    y={chronicWeeklyLoad}
                    stroke={CHART_COLORS.info}
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: '4 vko ka',
                      fill: CHART_COLORS.info,
                      fontSize: 11,
                      position: 'insideTopRight',
                    }}
                  />
                )}
                <Tooltip
                  contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                  itemStyle={CHART_TOOLTIP_ITEM_STYLE}
                  labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                  formatter={(value, _name, item) => {
                    const p = item?.payload as { minutes?: number; sessions?: number } | undefined;
                    const detail =
                      p && typeof p.sessions === 'number'
                        ? ` (${p.sessions} ${p.sessions === 1 ? 'treeni' : 'treeniä'}, ${p.minutes ?? 0} min)`
                        : '';
                    return [`${Number(value).toLocaleString('fi-FI')}${detail}`, 'Kuorma'];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="load"
                  stroke={CHART_COLORS.success}
                  strokeWidth={2.5}
                  fill="url(#loadGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="empty-state">
            <p className="modal-subtitle-reset">Ei vielä kuormitusdataa tältä jaksolta.</p>
          </div>
        )}
      </div>
    );
  }
);
WeeklyLoadCard.displayName = 'WeeklyLoadCard';
