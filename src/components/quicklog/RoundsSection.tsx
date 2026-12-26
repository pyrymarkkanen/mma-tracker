import React from 'react';
import { Plus, X } from 'lucide-react';

interface RoundsSectionProps {
  expanded: boolean;
  sparringRoundsInput: string;
  roundDurationInput: string;
  parsedDuration: number;
  onExpand: () => void;
  onChangeRounds: (val: string) => void;
  onChangeRoundDuration: (val: string) => void;
  onClear: () => void;
}

const ROUND_PRESETS = [
  { rounds: 3, minutes: 3, label: '3×3 min' },
  { rounds: 5, minutes: 5, label: '5×5 min' },
  { rounds: 6, minutes: 3, label: '6×3 min' },
  { rounds: 6, minutes: 5, label: '6×5 min' },
  { rounds: 6, minutes: 6, label: '6×6 min' },
];

export const RoundsSection: React.FC<RoundsSectionProps> = React.memo(({
  expanded,
  sparringRoundsInput,
  roundDurationInput,
  parsedDuration,
  onExpand,
  onChangeRounds,
  onChangeRoundDuration,
  onClear,
}) => {
  const r = Number(sparringRoundsInput);
  const d = Number(roundDurationInput);
  const estimatedRoundMinutes =
    Number.isFinite(r) && r >= 1 && Number.isFinite(d) && d >= 0.5
      ? Math.round(r * d * 10) / 10
      : null;

  const exceedsDuration =
    estimatedRoundMinutes !== null && estimatedRoundMinutes > parsedDuration;

  if (!expanded) {
    return (
      <div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onExpand}>
          <Plus size={14} />
          Lisää sparri- tai drillierät (valinnainen)
        </button>
      </div>
    );
  }

  return (
    <div className="rounds-box">
      <div className="section-head">
        <span className="field-label field-label-inline">
          Sparri- / drillierät (valinnainen)
          {estimatedRoundMinutes !== null && (
            <span className="rounds-estimate">
              ({sparringRoundsInput} &times; {roundDurationInput} min ={' '}
              {estimatedRoundMinutes.toLocaleString('fi-FI')} min)
            </span>
          )}
        </span>
        {(sparringRoundsInput !== '' || roundDurationInput !== '') && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClear}>
            <X size={13} />
            Tyhjennä erät
          </button>
        )}
      </div>

      <div className="pill-group mb-sm">
        {ROUND_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            aria-pressed={
              sparringRoundsInput === String(p.rounds) &&
              roundDurationInput === String(p.minutes)
            }
            className={`pill-btn pill-btn-compact ${
              sparringRoundsInput === String(p.rounds) &&
              roundDurationInput === String(p.minutes)
                ? 'active'
                : ''
            }`}
            onClick={() => {
              onChangeRounds(String(p.rounds));
              onChangeRoundDuration(String(p.minutes));
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="inline-row">
        <div className="rounds-input-col">
          <label className="field-label field-label-sm" htmlFor="sparring-rounds">
            Erien määrä
          </label>
          <input
            id="sparring-rounds"
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            className="input tabular-nums"
            placeholder="Esim. 5"
            value={sparringRoundsInput}
            onChange={(e) => onChangeRounds(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault();
            }}
          />
        </div>
        <div className="rounds-input-col">
          <label className="field-label field-label-sm" htmlFor="round-duration">
            Erän pituus (min)
          </label>
          <input
            id="round-duration"
            type="number"
            inputMode="decimal"
            min={0.5}
            max={60}
            step={0.5}
            className="input tabular-nums"
            placeholder="Esim. 5"
            value={roundDurationInput}
            onChange={(e) => onChangeRoundDuration(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault();
            }}
          />
        </div>
      </div>

      {exceedsDuration && (
        <p className="rounds-warning" role="status">
          Huomio: arvioitu eräaika ({estimatedRoundMinutes.toLocaleString('fi-FI')} min) ylittää
          treenin kokonaiskeston ({parsedDuration} min).
        </p>
      )}
    </div>
  );
});
RoundsSection.displayName = 'RoundsSection';
