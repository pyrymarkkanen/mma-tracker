import React, { useMemo } from 'react';
import { Gauge } from 'lucide-react';
import { AcwrResult, AcwrStatus, formatDecimalFi } from '../../utils/analytics';

interface AcwrCardProps {
  acwr: AcwrResult;
}

const ACWR_STATUS_META: Record<
  AcwrStatus,
  { label: string; badgeClass: string; hint: string }
> = {
  insufficient: {
    label: 'Kerää 2 vko dataa',
    badgeClass: '',
    hint: 'Tarvitaan väh. 4 treeniä ja 2 viikon historia.',
  },
  low: {
    label: 'Palauttava',
    badgeClass: 'badge-info',
    hint: 'Kevyt jakso (< 0,8) suhteessa 4 viikon keskiarvoon.',
  },
  optimal: {
    label: 'Optimaalinen',
    badgeClass: 'badge-success',
    hint: 'Ihanteellinen kehitysalue (0,8–1,3).',
  },
  elevated: {
    label: 'Kohonnut kuorma',
    badgeClass: 'badge-warn',
    hint: 'Kuorma nousussa (1,3–1,5) — huolehdi palautumisesta.',
  },
  high: {
    label: 'Ylikuormitusriski',
    badgeClass: 'badge-accent',
    hint: 'Terävä kuormituspiikki (> 1,5) — harkitse kevennystä.',
  },
};

export const AcwrCard: React.FC<AcwrCardProps> = React.memo(({ acwr }) => {
  const acwrMeta = ACWR_STATUS_META[acwr.status];

  const acwrNeedlePercent = useMemo(() => {
    if (acwr.ratio === null) return null;
    const clamped = Math.max(0, Math.min(2.0, acwr.ratio));
    return Math.round((clamped / 2.0) * 100);
  }, [acwr.ratio]);

  const ratioFormatted = acwr.ratio !== null ? formatDecimalFi(acwr.ratio, 2) : '—';

  return (
    <div className="card">
      <div className="card-header card-header-compact">
        <div>
          <h2 className="card-title">
            <Gauge size={17} color="var(--info)" />
            Kuormitustasapaino
          </h2>
          <p className="card-subtitle">Akuutti 7 pv / krooninen 28 pv (kesto &times; RPE)</p>
        </div>
        <span className={`badge ${acwrMeta.badgeClass}`}>{acwrMeta.label}</span>
      </div>

      <div className="acwr-header-row">
        <div className="acwr-value tabular-nums">{ratioFormatted}</div>
        <div className="acwr-meta tabular-nums">
          7 pv: <strong>{acwr.acuteLoad.toLocaleString('fi-FI')}</strong> &bull; 28 pv ka:{' '}
          <strong>{acwr.chronicWeeklyLoad.toLocaleString('fi-FI')}</strong> / vko
        </div>
      </div>

      <div
        className="acwr-gauge"
        role="meter"
        aria-label="Kuormitustasapaino (ACWR)"
        aria-valuemin={0}
        aria-valuemax={2}
        aria-valuenow={acwr.ratio ?? 0}
        aria-valuetext={
          acwr.ratio !== null ? `${ratioFormatted} — ${acwrMeta.label}` : acwrMeta.label
        }
      >
        <div className="acwr-gauge-track" aria-hidden="true">
          <div className="acwr-zone acwr-zone-low" />
          <div className="acwr-zone acwr-zone-optimal" />
          <div className="acwr-zone acwr-zone-elevated" />
          <div className="acwr-zone acwr-zone-high" />
        </div>
        {acwrNeedlePercent !== null && (
          <div className="acwr-needle" style={{ left: `${acwrNeedlePercent}%` }} aria-hidden="true" />
        )}
        <div className="acwr-gauge-labels" aria-hidden="true">
          <span className="acwr-tick acwr-tick-0">0,0</span>
          <span className="acwr-tick acwr-tick-08">0,8</span>
          <span className="acwr-tick acwr-tick-13">1,3</span>
          <span className="acwr-tick acwr-tick-15">1,5</span>
          <span className="acwr-tick acwr-tick-20">2,0+</span>
        </div>
      </div>

      <p className="muted-note acwr-hint">{acwrMeta.hint}</p>
    </div>
  );
});
AcwrCard.displayName = 'AcwrCard';
