import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useTabDirection } from '../../hooks/useTabDirection';
import { SESSION_TYPE_LABELS, TrainingSession } from '../../types/training';
import {
  AcwrResult,
  AcwrStatus,
  AcwrTrendPoint,
  addDays,
  formatDecimalFi,
  formatFiDate,
  getSessionLoad,
  parseISODate,
  toISODate,
  WeeklyTrendPoint,
} from '../../utils/analytics';
import { CHART_COLORS } from '../../utils/chartTheme';
import {
  SvgAreaChart,
  SvgBarChart,
  SvgComposedBarLineChart,
} from '../charts/SvgCharts';
import { SegmentedControl } from '../SegmentedControl';
import { SmoothCollapse } from '../SmoothCollapse';

type HeroTrendTab = 'load' | 'acwr' | 'volume_rpe';
const HERO_TABS: readonly HeroTrendTab[] = ['load', 'acwr', 'volume_rpe'];

interface HeroTrendCardProps {
  weeklyTrend: WeeklyTrendPoint[];
  trendWeeks: number;
  acwr: AcwrResult;
  acwrTrend: AcwrTrendPoint[];
  acwrDays: number;
  sessions?: TrainingSession[];
  onEditSession?: (session: TrainingSession) => void;
}

const ACWR_STATUS_BADGE: Record<AcwrStatus, { label: string; badgeClass: string }> = {
  insufficient: { label: 'Kerää 2 vko dataa', badgeClass: 'badge-slate' },
  low: { label: 'Palauttava', badgeClass: 'badge-slate' },
  optimal: { label: 'Optimaalinen', badgeClass: 'badge-success' },
  elevated: { label: 'Kohonnut kuorma', badgeClass: 'badge-warn' },
  high: { label: 'Ylikuormitusriski', badgeClass: 'badge-danger' },
};

function getAcwrZoneColor(ratio: number | null): string {
  if (ratio === null || ratio < 0.8) return CHART_COLORS.slate;
  if (ratio <= 1.3) return CHART_COLORS.success;
  if (ratio <= 1.5) return CHART_COLORS.warning;
  return CHART_COLORS.danger;
}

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
    const zoneColor = getAcwrZoneColor(point.ratio);
    return (
      <div className="trends-tooltip">
        <div className="trends-tooltip-label">{point.label}</div>
        <div className="trends-tooltip-row tabular-nums">
          <span className="trends-tooltip-key">ACWR</span>
          <span className="trends-tooltip-val trends-tooltip-val-dot">
            <span
              className="trends-tooltip-zone-dot"
              style={{ backgroundColor: zoneColor }}
              aria-hidden="true"
            />
            {formatDecimalFi(point.ratio, 2)}
          </span>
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
  ({ weeklyTrend, trendWeeks, acwr, acwrTrend, acwrDays, sessions, onEditSession }) => {
    const [heroTab, setHeroTab] = useState<HeroTrendTab>('load');
    const heroDir = useTabDirection(heroTab, HERO_TABS);
    const [selectedWeekIdx, setSelectedWeekIdx] = useState<number | null>(null);

    useEffect(() => {
      setSelectedWeekIdx(null);
    }, [heroTab, trendWeeks, weeklyTrend.length]);

    const selectedWeek =
      heroTab !== 'acwr' &&
      selectedWeekIdx !== null &&
      selectedWeekIdx >= 0 &&
      selectedWeekIdx < weeklyTrend.length
        ? weeklyTrend[selectedWeekIdx]
        : null;

    const selectedWeekSessions = useMemo(() => {
      if (!selectedWeek || !sessions) return [];
      const weekEnd = toISODate(addDays(parseISODate(selectedWeek.weekStart), 6));
      return sessions
        .filter((s) => s.date >= selectedWeek.weekStart && s.date <= weekEnd)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    }, [selectedWeek, sessions]);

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
      <section className="card hero-trend-card instrument-boot-rim" aria-label="Harjoitustrendi">
        <div className="card-header">
          <div>
            <h2 className="card-title">{headerMeta.title}</h2>
            <p className="card-subtitle">{headerMeta.subtitle}</p>
          </div>

          <SegmentedControl<HeroTrendTab>
            role="tablist"
            ariaLabel="Trendikaavio"
            size="sm"
            layoutGroupId="hero-trend-tab"
            value={heroTab}
            onChange={setHeroTab}
            options={[
              { value: 'load', label: 'Kuorma' },
              { value: 'acwr', label: 'ACWR' },
              { value: 'volume_rpe', label: 'Aika & RPE' },
            ]}
          />
        </div>

        <div className="hero-trend-meta-row">
          {heroTab === 'load' && acwr.chronicWeeklyLoad > 0 && (
            <span className="chart-ref-legend tabular-nums">
              <span className="chart-ref-line" aria-hidden="true" />
              4 vko ka {acwr.chronicWeeklyLoad.toLocaleString('fi-FI')}
            </span>
          )}

          {heroTab === 'acwr' && (
            <>
              <div className="hero-acwr-status-row">
                <span className={`badge ${acwrBadge.badgeClass}`}>{acwrBadge.label}</span>
                {acwr.ratio !== null && (
                  <span className="hero-acwr-ratio-pill tabular-nums">
                    Suhde {formatDecimalFi(acwr.ratio, 2)}
                  </span>
                )}
              </div>
              {hasAcwrCurve && (
                <div className="hero-inline-legend tabular-nums">
                  <span className="hero-legend-item">
                    <span className="hero-legend-swatch hero-legend-swatch-emerald" aria-hidden="true" />
                    Optimaalinen 0,8–1,3
                  </span>
                  <span className="hero-legend-item">
                    <span className="hero-legend-swatch hero-legend-swatch-amber" aria-hidden="true" />
                    Korkea kuorma &gt; 1,5
                  </span>
                </div>
              )}
            </>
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

        <div
          key={heroTab}
          className={`hero-trend-stage subpanel-slide ${heroDir !== 'none' ? `is-dir-${heroDir}` : ''}`}
        >
          {heroTab === 'load' ? (
            hasLoadData ? (
              <div
                className="hero-trend-chart-wrap"
                role="img"
                aria-label={`Viikoittainen kuormitustrendi viimeiseltä ${trendWeeks} viikolta, huippu ${maxLoad.toLocaleString('fi-FI')}`}
              >
                <SvgBarChart
                  data={weeklyTrend}
                  margin={{ top: 12, right: 10, left: 0, bottom: 0 }}
                  yAxisWidth={48}
                  getLabel={(d) => d.weekLabel}
                  getValue={(d) => d.load}
                  getBarColor={(_d, idx, total) =>
                    idx === total - 1 ? CHART_COLORS.accent : CHART_COLORS.barCrimson
                  }
                  yTickFormatter={(v) => Number(v).toLocaleString('fi-FI')}
                  maxBarSize={38}
                  barRadius={4}
                  minTickGap={42}
                  referenceLineY={acwr.chronicWeeklyLoad > 0 ? acwr.chronicWeeklyLoad : undefined}
                  referenceLineColor={CHART_COLORS.slate}
                  highlightPeak
                  selectedIndex={selectedWeekIdx}
                  onSelectIndex={sessions ? setSelectedWeekIdx : undefined}
                  renderTooltip={(point) => (
                    <HeroTrendTooltip
                      active
                      label={point.weekLabel}
                      payload={[{ value: point.load, payload: point }]}
                      mode="load"
                    />
                  )}
                />
              </div>
            ) : (
              <div className="empty-state">
                <p className="modal-subtitle-reset">Ei vielä kuormitusdataa tältä jaksolta.</p>
              </div>
            )
          ) : heroTab === 'acwr' ? (
            hasAcwrCurve ? (
              <div
                className="hero-trend-chart-wrap"
                role="img"
                aria-label={`Päivittäinen ACWR-käyrä viimeiseltä ${acwrDays} päivältä`}
              >
                <SvgAreaChart
                  data={acwrTrend}
                  margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
                  yAxisWidth={42}
                  getLabel={(d) => d.label}
                  getValue={(d) => d.ratio}
                  getPointTone={(pt) => getAcwrZoneColor(pt.ratio)}
                  strokeColor={CHART_COLORS.accent}
                  fillColor={CHART_COLORS.accent}
                  fillOpacity={0.1}
                  yDomainMax={(dataMax) => Math.max(1.8, Math.ceil((dataMax + 0.15) * 10) / 10)}
                  yTickFormatter={(v) => formatDecimalFi(Number(v), 1)}
                  minTickGap={44}
                  connectNulls
                  referenceArea={{
                    y1: 0.8,
                    y2: 1.3,
                    fill: CHART_COLORS.emeraldBand,
                    stroke: CHART_COLORS.emeraldBandStroke,
                  }}
                  referenceLineY={1.5}
                  referenceLineColor={CHART_COLORS.warning}
                  enableRangeCompare
                  renderRangeTooltip={(start, end) => {
                    const startR = start.ratio ?? 0;
                    const endR = end.ratio ?? 0;
                    const diff = endR - startR;
                    const sign = diff > 0 ? '+' : '';
                    const tone = diff > 0.01 ? 'is-up' : diff < -0.01 ? 'is-down' : 'is-flat';
                    return (
                      <div className="trends-tooltip range-compare-tooltip">
                        <div className="trends-tooltip-label tabular-nums">
                          {start.label} → {end.label}
                        </div>
                        <div className="trends-tooltip-row tabular-nums">
                          <span className="trends-tooltip-key">ACWR</span>
                          <span className="trends-tooltip-val">
                            {formatDecimalFi(startR, 2)} → {formatDecimalFi(endR, 2)}
                          </span>
                        </div>
                        <div className="trends-tooltip-sub tabular-nums">
                          <span className={`range-delta-val ${tone}`}>
                            Δ {sign}
                            {formatDecimalFi(diff, 2)}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                  renderTooltip={(point) => (
                    <HeroTrendTooltip
                      active
                      label={point.label}
                      payload={[{ value: point.ratio, payload: point }]}
                      mode="acwr"
                    />
                  )}
                />
              </div>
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
              <SvgComposedBarLineChart
                data={weeklyTrend}
                margin={{ top: 12, right: 4, left: 0, bottom: 0 }}
                leftAxisWidth={44}
                rightAxisWidth={34}
                getLabel={(d) => d.weekLabel}
                getBarValue={(d) => d.minutes}
                getLineValue={(d) => d.avgRpe}
                barColor={CHART_COLORS.barCrimsonSoft}
                lineColor={CHART_COLORS.labelText}
                maxBarSize={34}
                rightDomainMax={10}
                rightTicks={[2, 4, 6, 8, 10]}
                minTickGap={42}
                selectedIndex={selectedWeekIdx}
                onSelectIndex={sessions ? setSelectedWeekIdx : undefined}
                renderTooltip={(point) => (
                  <HeroTrendTooltip
                    active
                    label={point.weekLabel}
                    payload={[{ value: point.minutes, payload: point }]}
                    mode="volume_rpe"
                  />
                )}
              />
            </div>
          ) : (
            <div className="empty-state">
              <p className="modal-subtitle-reset">Ei vielä harjoitusminuutteja tältä jaksolta.</p>
            </div>
          )}
        </div>

        <SmoothCollapse open={selectedWeek !== null && Boolean(sessions)}>
          {selectedWeek && (
            <div className="week-drilldown-drawer" aria-label={`Viikkoerittely vko ${selectedWeek.weekLabel}`}>
              <div className="week-drilldown-head">
                <div>
                  <span className="week-drilldown-title">
                    Vko {selectedWeek.weekLabel}
                  </span>
                  <span className="week-drilldown-meta tabular-nums">
                    {selectedWeek.sessions} {selectedWeek.sessions === 1 ? 'treeni' : 'treeniä'} &middot;{' '}
                    {selectedWeek.minutes} min &middot; Kuorma {selectedWeek.load.toLocaleString('fi-FI')}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm week-drilldown-close"
                  aria-label="Sulje viikkoerittely"
                  onClick={() => setSelectedWeekIdx(null)}
                >
                  <X size={14} />
                </button>
              </div>
              {selectedWeekSessions.length === 0 ? (
                <p className="week-drilldown-empty">Ei kirjattuja treenejä tällä viikolla.</p>
              ) : (
                <div className="week-drilldown-list">
                  {selectedWeekSessions.map((session) => {
                    const label = session.gymWorkout
                      ? session.gymWorkout.name
                      : session.sessionTypes.map((st) => SESSION_TYPE_LABELS[st]).join(', ') || 'Treeni';
                    return (
                      <button
                        key={session.id}
                        type="button"
                        className="week-drilldown-row"
                        onClick={() => onEditSession?.(session)}
                      >
                        <span className="week-drilldown-row-main">
                          <span className="week-drilldown-row-date tabular-nums">
                            {formatFiDate(session.date, false)}
                          </span>
                          <span className="week-drilldown-row-label">{label}</span>
                        </span>
                        <span className="week-drilldown-row-stats tabular-nums">
                          {session.durationMinutes} min &middot; RPE {session.rpe} &middot;{' '}
                          {getSessionLoad(session).toLocaleString('fi-FI')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </SmoothCollapse>
      </section>
    );
  }
);
HeroTrendCard.displayName = 'HeroTrendCard';
