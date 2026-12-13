import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AcwrResult,
  AcwrStatus,
  AcwrTrendPoint,
  formatDecimalFi,
  WeeklyTrendPoint,
} from '../../utils/analytics';
import { CHART_AXIS_TICK, CHART_COLORS } from '../../utils/chartTheme';

type HeroTrendTab = 'load' | 'acwr' | 'volume_rpe';

interface HeroTrendCardProps {
  weeklyTrend: WeeklyTrendPoint[];
  trendWeeks: number;
  acwr: AcwrResult;
  acwrTrend: AcwrTrendPoint[];
  acwrDays: number;
}

const ACWR_STATUS_BADGE: Record<AcwrStatus, { label: string; badgeClass: string }> = {
  insufficient: { label: 'Kerää 2 vko dataa', badgeClass: 'badge-slate' },
  low: { label: 'Palauttava', badgeClass: 'badge-slate' },
  optimal: { label: 'Optimaalinen', badgeClass: 'badge-success' },
  elevated: { label: 'Kohonnut kuorma', badgeClass: 'badge-warn' },
  high: { label: 'Ylikuormitusriski', badgeClass: 'badge-danger' },
};

interface GlassTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    dataKey?: string;
    value?: number | null;
    payload?: WeeklyTrendPoint | AcwrTrendPoint;
  }>;
  mode: HeroTrendTab;
}

const HeroTrendTooltip: React.FC<GlassTooltipProps> = ({ active, payload, label, mode }) => {
  if (!active || !payload || payload.length === 0) return null;

  const firstPayload = payload[0]?.payload;

  if (mode === 'load') {
    const point = firstPayload as WeeklyTrendPoint | undefined;
    const loadVal = typeof point?.load === 'number' ? point.load : Number(payload[0]?.value ?? 0);
    return (
      <div className="trends-tooltip">
        <div className="trends-tooltip-label">Vko {label}</div>
        <div className="trends-tooltip-row tabular-nums">
          <span className="trends-tooltip-key">Kuorma</span>
          <span className="trends-tooltip-val">{loadVal.toLocaleString('fi-FI')}</span>
        </div>
        {point && (
          <div className="trends-tooltip-sub tabular-nums">
            {point.sessions} {point.sessions === 1 ? 'treeni' : 'treeniä'} &middot; {point.minutes} min
          </div>
        )}
      </div>
    );
  }

  if (mode === 'acwr') {
    const point = firstPayload as AcwrTrendPoint | undefined;
    if (!point || point.ratio === null) return null;
    return (
      <div className="trends-tooltip">
        <div className="trends-tooltip-label">{point.label}</div>
        <div className="trends-tooltip-row tabular-nums">
          <span className="trends-tooltip-key">ACWR</span>
          <span className="trends-tooltip-val">{formatDecimalFi(point.ratio, 2)}</span>
        </div>
        <div className="trends-tooltip-sub tabular-nums">
          7 pv {point.acuteLoad.toLocaleString('fi-FI')} &middot; 28 pv ka{' '}
          {point.chronicLoad.toLocaleString('fi-FI')}
        </div>
      </div>
    );
  }

  const point = firstPayload as WeeklyTrendPoint | undefined;
  return (
    <div className="trends-tooltip">
      <div className="trends-tooltip-label">Vko {label}</div>
      <div className="trends-tooltip-row tabular-nums">
        <span className="trends-tooltip-key">Treeniaika</span>
        <span className="trends-tooltip-val">{point?.minutes ?? 0} min</span>
      </div>
      <div className="trends-tooltip-row tabular-nums">
        <span className="trends-tooltip-key">Keskim. RPE</span>
        <span className="trends-tooltip-val">
          {point?.avgRpe !== null && point?.avgRpe !== undefined
            ? `${formatDecimalFi(point.avgRpe, 1)} / 10`
            : '—'}
        </span>
      </div>
      {point && (
        <div className="trends-tooltip-sub tabular-nums">
          {point.sessions} {point.sessions === 1 ? 'treeni' : 'treeniä'}
        </div>
      )}
    </div>
  );
};

export const HeroTrendCard: React.FC<HeroTrendCardProps> = React.memo(
  ({ weeklyTrend, trendWeeks, acwr, acwrTrend, acwrDays }) => {
    const [heroTab, setHeroTab] = useState<HeroTrendTab>('load');

    const hasLoadData = weeklyTrend.some((w) => w.load > 0);
    const hasMinutesData = weeklyTrend.some((w) => w.minutes > 0);
    const hasAcwrCurve =
      acwr.status !== 'insufficient' && acwrTrend.some((point) => point.ratio !== null);

    const maxLoad = Math.max(0, ...weeklyTrend.map((w) => w.load));
    const acwrBadge = ACWR_STATUS_BADGE[acwr.status];

    const headerMeta =
      heroTab === 'load'
        ? {
            title: 'Kuormitustrendi',
            subtitle: `Viikoittainen kuorma (kesto × RPE) · viimeiset ${trendWeeks} vko`,
          }
        : heroTab === 'acwr'
          ? {
              title: 'Kuormitustasapaino (ACWR)',
              subtitle: `Päivittäinen 7 pv / 28 pv suhde · viimeiset ${acwrDays} pv`,
            }
          : {
              title: 'Aika & intensiteetti',
              subtitle: `Viikoittaiset minuutit ja keskim. RPE · viimeiset ${trendWeeks} vko`,
            };

    return (
      <section className="card card-ambient-sapphire hero-trend-card" aria-label="Harjoitustrendi">
        <div className="card-header">
          <div>
            <h2 className="card-title">{headerMeta.title}</h2>
            <p className="card-subtitle">{headerMeta.subtitle}</p>
          </div>

          <div className="segmented-control segmented-control-sm" role="tablist" aria-label="Trendikaavio">
            <button
              type="button"
              role="tab"
              aria-selected={heroTab === 'load'}
              className={`segmented-btn ${heroTab === 'load' ? 'active' : ''}`}
              onClick={() => setHeroTab('load')}
            >
              Kuorma
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={heroTab === 'acwr'}
              className={`segmented-btn ${heroTab === 'acwr' ? 'active' : ''}`}
              onClick={() => setHeroTab('acwr')}
            >
              ACWR
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={heroTab === 'volume_rpe'}
              className={`segmented-btn ${heroTab === 'volume_rpe' ? 'active' : ''}`}
              onClick={() => setHeroTab('volume_rpe')}
            >
              Aika &amp; RPE
            </button>
          </div>
        </div>

        <div className="hero-trend-meta-row">
          {heroTab === 'load' && acwr.chronicWeeklyLoad > 0 && (
            <span className="chart-ref-legend tabular-nums">
              <span className="chart-ref-line" aria-hidden="true" />
              4 vko ka {acwr.chronicWeeklyLoad.toLocaleString('fi-FI')}
            </span>
          )}

          {heroTab === 'acwr' && (
            <div className="hero-acwr-status-row">
              <span className={`badge ${acwrBadge.badgeClass}`}>{acwrBadge.label}</span>
              {acwr.ratio !== null && (
                <span className="hero-acwr-ratio-pill tabular-nums">
                  Suhde {formatDecimalFi(acwr.ratio, 2)}
                </span>
              )}
            </div>
          )}

          {heroTab === 'volume_rpe' && (
            <div className="hero-inline-legend">
              <span className="hero-legend-item">
                <span className="hero-legend-swatch hero-legend-swatch-sapphire" aria-hidden="true" />
                Treeniaika (min)
              </span>
              <span className="hero-legend-item">
                <span className="hero-legend-swatch hero-legend-swatch-gold" aria-hidden="true" />
                Keskim. RPE (1–10)
              </span>
            </div>
          )}
        </div>

        {heroTab === 'load' ? (
          hasLoadData ? (
            <div
              className="hero-trend-chart-wrap"
              role="img"
              aria-label={`Viikoittainen kuormitustrendi viimeiseltä ${trendWeeks} viikolta, huippu ${maxLoad.toLocaleString('fi-FI')}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyTrend} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="heroLoadBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART_COLORS.accent} stopOpacity={0.95} />
                      <stop offset="100%" stopColor={CHART_COLORS.accent} stopOpacity={0.28} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={CHART_COLORS.gridStroke}
                    vertical={false}
                  />
                  <XAxis dataKey="weekLabel" minTickGap={24} tick={CHART_AXIS_TICK} />
                  <YAxis
                    width={48}
                    tick={CHART_AXIS_TICK}
                    tickFormatter={(v: number) => Number(v).toLocaleString('fi-FI')}
                  />
                  {acwr.chronicWeeklyLoad > 0 && (
                    <ReferenceLine
                      y={acwr.chronicWeeklyLoad}
                      stroke={CHART_COLORS.slate}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                  )}
                  <Tooltip
                    cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                    content={<HeroTrendTooltip mode="load" />}
                  />
                  <Bar
                    dataKey="load"
                    fill="url(#heroLoadBarGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={38}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="empty-state">
              <p className="modal-subtitle-reset">Ei vielä kuormitusdataa tältä jaksolta.</p>
            </div>
          )
        ) : heroTab === 'acwr' ? (
          hasAcwrCurve ? (
            <>
              <div
                className="hero-trend-chart-wrap"
                role="img"
                aria-label={`Päivittäinen ACWR-käyrä viimeiseltä ${acwrDays} päivältä`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={acwrTrend} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="heroAcwrAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={CHART_COLORS.accent} stopOpacity={0.34} />
                        <stop offset="95%" stopColor={CHART_COLORS.accent} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={CHART_COLORS.gridStroke}
                      vertical={false}
                    />
                    <XAxis dataKey="label" minTickGap={26} tick={CHART_AXIS_TICK} />
                    <YAxis
                      width={42}
                      domain={[
                        0,
                        (dataMax: number) => Math.max(1.8, Math.ceil((dataMax + 0.15) * 10) / 10),
                      ]}
                      tick={CHART_AXIS_TICK}
                      tickFormatter={(v: number) => formatDecimalFi(Number(v), 1)}
                    />
                    <ReferenceArea
                      y1={0.8}
                      y2={1.3}
                      fill={CHART_COLORS.emeraldBand}
                      stroke={CHART_COLORS.emeraldBandStroke}
                      strokeOpacity={0.6}
                    />
                    <ReferenceLine
                      y={1.5}
                      stroke={CHART_COLORS.warning}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    <Tooltip
                      cursor={{ stroke: 'rgba(255, 255, 255, 0.16)', strokeWidth: 1 }}
                      content={<HeroTrendTooltip mode="acwr" />}
                    />
                    <Area
                      type="monotone"
                      dataKey="ratio"
                      stroke={CHART_COLORS.accent}
                      strokeWidth={2.5}
                      fill="url(#heroAcwrAreaGrad)"
                      connectNulls
                      dot={false}
                      activeDot={{ r: 5, fill: CHART_COLORS.accent, strokeWidth: 0 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="hero-acwr-zone-footer tabular-nums">
                <span className="hero-legend-item">
                  <span className="hero-legend-swatch hero-legend-swatch-emerald" aria-hidden="true" />
                  Optimaalinen 0,8–1,3
                </span>
                <span className="hero-legend-item">
                  <span className="hero-legend-swatch hero-legend-swatch-amber" aria-hidden="true" />
                  Korkea kuorma &gt; 1,5
                </span>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <p className="modal-subtitle-reset">
                ACWR-käyrä aktivoituu, kun sinulla on vähintään 4 treeniä ja 2 viikon
                harjoitushistoria.
              </p>
            </div>
          )
        ) : hasMinutesData ? (
          <div
            className="hero-trend-chart-wrap"
            role="img"
            aria-label={`Viikoittainen treeniaika ja keskimääräinen RPE viimeiseltä ${trendWeeks} viikolta`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={weeklyTrend} margin={{ top: 12, right: 4, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="heroMinutesBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CHART_COLORS.accent} stopOpacity={0.85} />
                    <stop offset="100%" stopColor={CHART_COLORS.accent} stopOpacity={0.22} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={CHART_COLORS.gridStroke}
                  vertical={false}
                />
                <XAxis dataKey="weekLabel" minTickGap={24} tick={CHART_AXIS_TICK} />
                <YAxis
                  yAxisId="minutes"
                  width={44}
                  tick={CHART_AXIS_TICK}
                  tickFormatter={(v: number) => `${v}`}
                />
                <YAxis
                  yAxisId="rpe"
                  orientation="right"
                  width={34}
                  domain={[0, 10]}
                  ticks={[2, 4, 6, 8, 10]}
                  tick={CHART_AXIS_TICK}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                  content={<HeroTrendTooltip mode="volume_rpe" />}
                />
                <Bar
                  yAxisId="minutes"
                  dataKey="minutes"
                  fill="url(#heroMinutesBarGrad)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={34}
                />
                <Line
                  yAxisId="rpe"
                  type="monotone"
                  dataKey="avgRpe"
                  stroke={CHART_COLORS.gold}
                  strokeWidth={2.5}
                  connectNulls
                  dot={{ r: 3.5, fill: CHART_COLORS.gold, strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: CHART_COLORS.gold, strokeWidth: 0 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="empty-state">
            <p className="modal-subtitle-reset">Ei vielä harjoitusminuutteja tältä jaksolta.</p>
          </div>
        )}
      </section>
    );
  }
);
HeroTrendCard.displayName = 'HeroTrendCard';
