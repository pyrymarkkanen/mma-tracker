import React, { useState } from 'react';
import { Check, SlidersHorizontal, Target, X } from 'lucide-react';
import { UserPreferences, WeeklyGoalMode } from '../../types/training';
import { formatDurationHours, WeekProgress } from '../../utils/analytics';

interface WeeklyGoalCardProps {
  preferences: UserPreferences;
  weekProgress: WeekProgress;
  onSavePreferences: (patch: Partial<UserPreferences>) => void;
  onNotify: (msg: string) => void;
}

const GOAL_SESSION_PRESETS = [3, 4, 5, 6];
const GOAL_MINUTE_PRESETS = [180, 240, 300, 360];

export const WeeklyGoalCard: React.FC<WeeklyGoalCardProps> = React.memo(
  ({ preferences, weekProgress, onSavePreferences, onNotify }) => {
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
    const goalBarPercent = Math.min(100, rawGoalPercent);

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

    return (
      <div className="card">
        <div className="card-header card-header-compact">
          <div>
            <h2 className="card-title">
              <Target size={17} color="var(--accent)" />
              Viikkotavoite
            </h2>
            <p className="card-subtitle tabular-nums">
              {weekProgress.sessions === 1 ? '1 treeni' : `${weekProgress.sessions} treeniä`} &bull;{' '}
              {formatDurationHours(weekProgress.minutes)}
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
          <div>
            <div className="goal-summary-row">
              <span className="goal-summary-value tabular-nums">
                {preferences.weeklyGoalMode === 'sessions'
                  ? `${goalCurrent} / ${goalTarget} treeniä`
                  : `${goalCurrent} / ${goalTarget} min`}
              </span>
              <span
                className={`badge tabular-nums ${rawGoalPercent >= 100 ? 'badge-success' : ''}`}
              >
                {rawGoalPercent >= 100 ? `Tavoite täynnä (${rawGoalPercent} %)` : `${rawGoalPercent} %`}
              </span>
            </div>
            <div className="breakdown-track breakdown-track-lg">
              <div
                className="breakdown-fill"
                style={{
                  width: `${goalBarPercent}%`,
                  backgroundColor: rawGoalPercent >= 100 ? 'var(--success)' : 'var(--accent)',
                }}
              />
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
              <select
                className="select goal-mode-select"
                aria-label="Tavoitteen yksikkö"
                value={goalModeDraft}
                onChange={(e) => {
                  const nextMode = e.target.value as WeeklyGoalMode;
                  setGoalModeDraft(nextMode);
                  setGoalValueDraft(
                    String(
                      nextMode === 'sessions'
                        ? preferences.weeklyGoalSessions
                        : preferences.weeklyGoalMinutes
                    )
                  );
                }}
              >
                <option value="sessions">Treenit</option>
                <option value="minutes">Minuutit</option>
              </select>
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
      </div>
    );
  }
);
WeeklyGoalCard.displayName = 'WeeklyGoalCard';
