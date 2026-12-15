import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, SlidersHorizontal, X } from 'lucide-react';
import { QuickLogPreselect, Technique, UserPreferences, WeeklyGoalMode } from '../../types/training';
import {
  AcwrResult,
  formatDurationHours,
  WeekDayActivity,
  WeekProgress,
} from '../../utils/analytics';
import { triggerHaptic } from '../../utils/haptics';
import { AcwrCalibratedGauge } from './AcwrCalibratedGauge';

interface TodayHeroProps {
  preferences: UserPreferences;
  weekProgress: WeekProgress;
  weekDays: WeekDayActivity[];
  acwr: AcwrResult;
  focusTechniques: Technique[];
  onSavePreferences: (patch: Partial<UserPreferences>) => void;
  onNotify: (msg: string) => void;
  onQuickLog: (preselect?: QuickLogPreselect) => void;
}

const GOAL_SESSION_PRESETS = [3, 4, 5, 6];
const GOAL_MINUTE_PRESETS = [180, 240, 300, 360];
const SCALE_TICK_COUNT = 24;

function getRemainingWeekLabel(weekDays: WeekDayActivity[], goalReached: boolean): string {
  if (goalReached) return 'Viikkotavoite täynnä';
  const todayIdx = weekDays.findIndex((d) => d.isToday);
  const daysRemaining = todayIdx === -1 ? 0 : Math.max(0, 6 - todayIdx);
  if (daysRemaining === 0) return 'Viikon viimeinen päivä';
  return `${daysRemaining} pv jäljellä`;
}

export const TodayHero: React.FC<TodayHeroProps> = React.memo(
  ({
    preferences,
    weekProgress,
    weekDays,
    acwr,
    focusTechniques,
    onSavePreferences,
    onNotify,
    onQuickLog,
  }) => {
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
      triggerHaptic('success');
      onNotify('Viikkotavoite päivitetty.');
    };

    const sessionsSummary =
      weekProgress.sessions === 1 ? '1 treeni' : `${weekProgress.sessions} treeniä`;
    const remainingLabel = getRemainingWeekLabel(weekDays, goalReached);
    const nextFocusTech = focusTechniques[0] ?? null;

    return (
      <section
        className="today-hero-canvas"
        data-acwr-status={acwr.status}
        aria-label="Viikon tilanne ja kuormitus"
      >
        <div className="today-hero-ambient" aria-hidden="true" />

        {/* Tier 1: Weekly Goal */}
        <div className="today-hero-tier">
          <div className="today-goal-header">
            <div className="today-goal-title-wrap">
              <span className="hero-section-label">Viikkotavoite</span>
              {!editingGoal && (
                <div className="today-goal-readout">
                  <span className="today-goal-value tabular-nums">
                    {goalCurrent}/{goalTarget}
                  </span>
                  <span className="today-goal-unit">
                    {preferences.weeklyGoalMode === 'sessions' ? 'TREENIÄ' : 'MIN'}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm today-goal-edit-btn"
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
            <>
              <div
                className={`today-goal-scale ${goalReached ? 'is-reached' : ''}`}
                role="meter"
                aria-label="Viikkotavoite"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={rawGoalPercent}
                aria-valuetext={
                  preferences.weeklyGoalMode === 'sessions'
                    ? `${goalCurrent} / ${goalTarget} treeniä (${rawGoalPercent} %)`
                    : `${goalCurrent} / ${goalTarget} min (${rawGoalPercent} %)`
                }
              >
                <div className="today-goal-scale-track">
                  <motion.div
                    className="today-goal-scale-fill"
                    initial={false}
                    animate={{ width: `${Math.round(goalProgress * 100)}%` }}
                    transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                  />
                </div>
                <div className="today-goal-scale-ticks" aria-hidden="true">
                  {Array.from({ length: SCALE_TICK_COUNT }, (_, idx) => {
                    const threshold = (idx + 1) / SCALE_TICK_COUNT;
                    const active = goalProgress >= threshold - 0.01 && goalProgress > 0;
                    const major = idx % 6 === 5;
                    return (
                      <span
                        key={idx}
                        className={`today-goal-tick ${major ? 'is-major' : ''} ${
                          active ? 'is-active' : ''
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="today-goal-meta">
                <span className="today-goal-stats">
                  {sessionsSummary} &middot; {formatDurationHours(weekProgress.minutes)} &middot;
                  Kuorma {weekProgress.load.toLocaleString('fi-FI')}
                </span>

                <span className="today-goal-context">
                  <span className={goalReached ? 'is-reached' : ''}>{remainingLabel}</span>
                  {nextFocusTech && (
                    <>
                      <span aria-hidden="true">&middot;</span>
                      <button
                        type="button"
                        className="today-goal-focus-link"
                        onClick={() =>
                          onQuickLog({
                            topicId: nextFocusTech.topicId,
                            techniqueId: nextFocusTech.id,
                          })
                        }
                      >
                        Focus: {nextFocusTech.name}
                      </button>
                    </>
                  )}
                </span>
              </div>
            </>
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

        <div className="today-hero-divider" aria-hidden="true" />

        {/* Tier 2: ACWR Calibrated Zone Gauge */}
        <div className="today-hero-tier">
          <AcwrCalibratedGauge acwr={acwr} />
        </div>
      </section>
    );
  }
);
TodayHero.displayName = 'TodayHero';
