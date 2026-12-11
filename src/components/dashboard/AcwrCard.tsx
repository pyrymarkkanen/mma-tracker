import React from 'react';
import { AcwrResult, AcwrStatus, formatDecimalFi } from '../../utils/analytics';

interface AcwrCardProps {
  acwr: AcwrResult;
}

const ACWR_STATUS_META: Record<
  AcwrStatus,
  { label: string; textClass: string; hint: string }
> = {
  insufficient: {
    label: 'Kerää 2 vko dataa',
    textClass: 'acwr-status-muted',
    hint: 'Tarvitaan väh. 4 treeniä ja 2 viikon historia.',
  },
  low: {
    label: 'Palauttava',
    textClass: 'acwr-status-info',
    hint: 'Kevyt jakso (< 0,8) suhteessa 4 viikon keskiarvoon.',
  },
  optimal: {
    label: 'Optimaalinen',
    textClass: 'acwr-status-ok',
    hint: 'Ihanteellinen kehitysalue (0,8–1,3).',
  },
  elevated: {
    label: 'Kohonnut kuorma',
    textClass: 'acwr-status-warn',
    hint: 'Kuorma nousussa (1,3–1,5) — huolehdi palautumisesta.',
  },
  high: {
    label: 'Ylikuormitusriski',
    textClass: 'acwr-status-danger',
    hint: 'Terävä kuormituspiikki (> 1,5) — harkitse kevennystä.',
  },
};

export const AcwrCard: React.FC<AcwrCardProps> = React.memo(({ acwr }) => {
  const acwrMeta = ACWR_STATUS_META[acwr.status];
  const ratioFormatted = acwr.ratio !== null ? formatDecimalFi(acwr.ratio, 2) : '—';

  return (
    <div className="card">
      <div className="card-header card-header-compact">
        <h2 className="card-title">Kuormitustasapaino</h2>
        <span className={`acwr-status-label ${acwrMeta.textClass}`}>{acwrMeta.label}</span>
      </div>

      <div className="acwr-header-row">
        <div className="acwr-value tabular-nums">{ratioFormatted}</div>
      </div>

      <div className="acwr-stats-row">
        <div className="acwr-stat-item">
          <span className="acwr-stat-label">7 pv kuorma</span>
          <span className="acwr-stat-value tabular-nums">
            {acwr.acuteLoad.toLocaleString('fi-FI')}
          </span>
        </div>
        <div className="acwr-stat-item">
          <span className="acwr-stat-label">28 pv ka / vko</span>
          <span className="acwr-stat-value tabular-nums">
            {acwr.chronicWeeklyLoad.toLocaleString('fi-FI')}{' '}
            <span className="acwr-stat-unit">/ vko</span>
          </span>
        </div>
      </div>

      <p className="muted-note acwr-hint">{acwrMeta.hint}</p>
    </div>
  );
});
AcwrCard.displayName = 'AcwrCard';
