import React, { useState } from 'react';
import { Check, SlidersHorizontal, X } from 'lucide-react';
import { UserPreferences, WeeklyGoalMode } from '../../types/training';
import {
  AcwrResult,
  AcwrStatus,
  formatDecimalFi,
  formatDurationHours,
  WeekProgress,
} from '../../utils/analytics';
import { SegmentedControl } from '../SegmentedControl';
import { TelemetryRing, TelemetryTone } from '../TelemetryRing';

interface TodayHeroRingsProps {
  preferences: UserPreferences;
  weekProgress: WeekProgress;
  acwr: AcwrResult;
  onSavePreferences: (patch: Partial<UserPreferences>) => void;
  onNotify: (msg: string) => void;
}

const GOAL_SESSION_PRESETS = [3, 4, 5, 6];
const GOAL_MINUTE_PRESETS = [180, 240, 300, 360];

const ACWR_META: Record<
  AcwrStatus,
  { label: string; tone: TelemetryTone; badgeClass: string; hint: string }
> = {
  insufficient: {
    label: 'Kerää 2 vko dataa',
    tone: 'slate',
    badgeClass: 'badge-slate',
    hint: 'Tarvitaan väh. 4 treeniä ja 2 viikon historia.',
  },
  low: {
    label: 'Palauttava',
    tone: 'slate',
    badgeClass: 'badge-slate',
    hint: 'Kevyt jakso (< 0,8) suhteessa 4 viikon keskiarvoon.',
  },
  optimal: {
    label: 'Optimaalinen',
    tone: 'emerald',
    badgeClass: 'badge-success',
    hint: 'Ihanteellinen kehitysalue (0,8–1,3).',
  },
  elevated: {
    label: 'Kohonnut kuorma',
    tone: 'amber',
    badgeClass: 'badge-warn',
    hint: 'Kuorma nousussa (1,3–1,5) — huolehdi palautumisesta.',
  },
  high: {
    label: 'Ylikuormitusriski',
    tone: 'coral',
    badgeClass: 'badge-danger',
    hint: 'Terävä kuormituspiikki (> 1,5) — harkitse kevennystä.',
  },
};

export const TodayHeroRings: React.FC<TodayHeroRingsProps> = React.memo(
  ({ preferences, weekProgress, acwr, onSavePreferences, onNotify }) => {
    const [editingGoal, setEditingGoal] = useState(false);
    const [goalModeDraft, setGoalModeDraft] = useState<WeeklyGoalMode>(preferences.weeklyGoalMode);
    const [goalValueDraft, setGoalValueDraft] = useState<string>(() =>
      String(
        preferences.weeklyGoalMode === 'sessions'
          ? preferences.weeklyGoalSessions
          : preferences.weeklyGoalMinutes
      )
    );

    const goalTarget =
      preferences.weeklyGoalMode === 'sessions'
        ? preferences.weeklyGoalSessions
        : preferences.weeklyGoalMinutes;
    const goalCurrent =
      preferences.weeklyGoalMode === 'sessions' ? weekProgress.sessions : weekProgress.minutes;
    const rawGoalPercent = goalTarget > 0 ? Math.round((goalCurrent / goalTarget) * 100) : 0;
    const goalProgress = goalTarget > 0 ? Math.min(1, goalCurrent / goalTarget) : 0;
    const goalReached = rawGoalPercent >= 100;

    const acwrMeta = ACWR_META[acwr.status];
    const acwrProgress =
      acwr.ratio !== null ? Math.min(1, Math.max(0, acwr.ratio / 2.0)) : 0;
    const ratioFormatted = acwr.ratio !== null ? formatDecimalFi(acwr.ratio, 2) : '—';

    const handleOpenGoalEditor = () => {
      setGoalModeDraft(preferences.weeklyGoalMode);
      setGoalValueDraft(
        String(
          preferences.weeklyGoalMode === 'sessions'
            ? preferences.weeklyGoalSessions
            : preferences.weeklyGoalMinutes
        )
      );
      setEditingGoal(true);
    };

    const handleSaveGoal = (e: React.FormEvent) => {
      e.preventDefault();
      const parsed = Number(goalValueDraft);
      const patch: Partial<UserPreferences> = {
        weeklyGoalMode: goalModeDraft,
        weeklyGoalSessions:
          goalModeDraft === 'sessions'
            ? Math.max(1, Math.min(21, Math.round(parsed) || 3))
            : preferences.weeklyGoalSessions,
        weeklyGoalMinutes:
          goalModeDraft === 'minutes'
            ? Math.max(15, Math.min(2400, Math.round(parsed) || 180))
            : preferences.weeklyGoalMinutes,
      };
      onSavePreferences(patch);
      setEditingGoal(false);
      onNotify('Viikkotavoite päivitetty.');
    };

    const sessionsSummary =
      weekProgress.sessions === 1 ? '1 treeni' : `${weekProgress.sessions} treeniä`;

    return (
      <section className="today-hero-grid" aria-label="Viikon tilanne ja kuormitus">
        {/* Viikkotavoite Ring Card */}
        <article
          className={`card hero-ring-card ${goalReached ? 'card-ambient-gold' : 'card-ambient-sapphire'}`}
        >
          <div className="hero-ring-card-header">
            <div className="min-w-0">
              <h2 className="card-title">Viikkotavoite</h2>
              <p className="card-subtitle tabular-nums">
                {sessionsSummary} &bull; {formatDurationHours(weekProgress.minutes)}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => (editingGoal ? setEditingGoal(false) : handleOpenGoalEditor())}
              aria-label={
                editingGoal ? 'Peruuta viikkotavoitteen muokkaus' : 'Muokkaa viikkotavoitetta'
              }
            >
              {editingGoal ? (
                <>
                  <X size={14} />
                  Peruuta
                </>
              ) : (
                <>
                  <SlidersHorizontal size={14} />
                  Muokkaa
                </>
              )}
            </button>
          </div>

          {!editingGoal ? (
            <div className="hero-ring-body">
              <TelemetryRing
                progress={goalProgress}
                tone={goalReached ? 'gold' : 'sapphire'}
                size={132}
                strokeWidth={9}
                glow
                ariaLabel="Viikkotavoite"
                valueNow={rawGoalPercent}
                valueMin={0}
                valueMax={100}
                valueText={
                  preferences.weeklyGoalMode === 'sessions'
                    ? `${goalCurrent} / ${goalTarget} treeniä (${rawGoalPercent} %)`
                    : `${goalCurrent} / ${goalTarget} min (${rawGoalPercent} %)`
                }
              >
                <span className="hero-ring-value tabular-nums">
                  {goalCurrent}/{goalTarget}
                </span>
                <span className="hero-ring-unit">
                  {preferences.weeklyGoalMode === 'sessions' ? 'treeniä' : 'min'}
                </span>
              </TelemetryRing>

              <div className="hero-ring-meta">
                <span className={`badge tabular-nums ${goalReached ? 'badge-gold' : 'badge-info'}`}>
                  {goalReached
                    ? `Tavoite täynnä (${rawGoalPercent} %)`
                    : `${rawGoalPercent} % tavoitteesta`}
                </span>
                <div className="hero-telemetry-pair tabular-nums">
                  <div className="hero-telemetry-item">
                    <span className="hero-telemetry-label">Tämän vkon kuorma</span>
                    <span className="hero-telemetry-val">
                      {weekProgress.load.toLocaleString('fi-FI')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveGoal} className="stack-sm">
              <div className="pill-group">
                {(goalModeDraft === 'sessions' ? GOAL_SESSION_PRESETS : GOAL_MINUTE_PRESETS).map(
                  (val) => (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={goalValueDraft === String(val)}
                      className={`pill-btn ${goalValueDraft === String(val) ? 'active' : ''}`}
                      onClick={() => setGoalValueDraft(String(val))}
                    >
                      {goalModeDraft === 'sessions' ? `${val} treeniä` : `${val} min`}
                    </button>
                  )
                )}
              </div>
              <div className="inline-row">
                <SegmentedControl<WeeklyGoalMode>
                  role="group"
                  size="sm"
                  ariaLabel="Tavoitteen yksikkö"
                  value={goalModeDraft}
                  onChange={(nextMode) => {
                    setGoalModeDraft(nextMode);
                    setGoalValueDraft(
                      String(
                        nextMode === 'sessions'
                          ? preferences.weeklyGoalSessions
                          : preferences.weeklyGoalMinutes
                      )
                    );
                  }}
                  options={[
                    { value: 'sessions', label: 'Treenit' },
                    { value: 'minutes', label: 'Minuutit' },
                  ]}
                />
                <input
                  type="number"
                  inputMode="numeric"
                  className="input tabular-nums goal-value-input"
                  aria-label="Tavoitemäärä"
                  min={goalModeDraft === 'sessions' ? 1 : 15}
                  max={goalModeDraft === 'sessions' ? 21 : 2400}
                  value={goalValueDraft}
                  onChange={(e) => setGoalValueDraft(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  <Check size={14} />
                  Tallenna
                </button>
              </div>
            </form>
          )}
        </article>

        {/* Kuormitus (ACWR) Ring Card */}
        <article
          className={`card hero-ring-card ${acwr.status === 'optimal' ? 'card-ambient-emerald' : ''}`}
        >
          <div className="hero-ring-card-header">
            <div className="min-w-0">
              <h2 className="card-title">Kuormitus (ACWR)</h2>
              <p className="card-subtitle">7 pv vs. 28 pv keskiarvo</p>
            </div>
            <span className={`badge ${acwrMeta.badgeClass}`}>{acwrMeta.label}</span>
          </div>

          <div className="hero-ring-body">
            <TelemetryRing
              progress={acwrProgress}
              tone={acwrMeta.tone}
              size={132}
              strokeWidth={9}
              glow={acwr.status !== 'insufficient'}
              ariaLabel="Kuormitustasapaino ACWR"
              valueNow={acwr.ratio !== null ? Math.round(acwr.ratio * 100) : 0}
              valueMin={0}
              valueMax={200}
              valueText={`${ratioFormatted} (${acwrMeta.label})`}
            >
              <span className="hero-ring-value tabular-nums">{ratioFormatted}</span>
              <span className="hero-ring-unit">ACWR</span>
            </TelemetryRing>

            <div className="hero-ring-meta">
              <div className="hero-telemetry-pair tabular-nums">
                <div className="hero-telemetry-item">
                  <span className="hero-telemetry-label">7 pv</span>
                  <span className="hero-telemetry-val">
                    {acwr.acuteLoad.toLocaleString('fi-FI')}
                  </span>
                </div>
                <div className="hero-telemetry-item">
                  <span className="hero-telemetry-label">28 pv ka</span>
                  <span className="hero-telemetry-val">
                    {acwr.chronicWeeklyLoad.toLocaleString('fi-FI')}{' '}
                    <span className="hero-telemetry-unit">/ vko</span>
                  </span>
                </div>
              </div>
              <p className="hero-ring-hint">{acwrMeta.hint}</p>
            </div>
          </div>
        </article>
      </section>
    );
  }
);
TodayHeroRings.displayName = 'TodayHeroRings';
