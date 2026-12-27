import React, { useEffect, useRef, useState } from 'react';
import { Check, SlidersHorizontal, X } from 'lucide-react';
import { UserPreferences, WeeklyGoalMode } from '../../types/training';
import {
  AcwrResult,
  formatDurationHours,
  WeekDayActivity,
  WeekProgress,
} from '../../utils/analytics';
import { triggerHaptic } from '../../utils/haptics';
import { shouldSkipMotion } from '../../utils/motion';
import { RollingNumber } from '../RollingNumber';
import { SegmentedControl } from '../SegmentedControl';
import { SmoothCollapse } from '../SmoothCollapse';
import { AcwrCalibratedGauge } from './AcwrCalibratedGauge';

function useDeferredWhileCovered<T>(value: T, isCovered: boolean, delayMs = 180): T {
  const [displayed, setDisplayed] = useState<T>(value);
  const wasCoveredRef = useRef(isCovered);
  const releaseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (shouldSkipMotion()) {
      if (releaseTimerRef.current !== null) {
        window.clearTimeout(releaseTimerRef.current);
        releaseTimerRef.current = null;
      }
      wasCoveredRef.current = isCovered;
      setDisplayed(value);
      return undefined;
    }

    const wasCovered = wasCoveredRef.current;
    wasCoveredRef.current = isCovered;

    if (isCovered) {
      if (releaseTimerRef.current !== null) {
        window.clearTimeout(releaseTimerRef.current);
        releaseTimerRef.current = null;
      }
      return undefined;
    }

    if (wasCovered && !isCovered) {
      if (releaseTimerRef.current !== null) {
        window.clearTimeout(releaseTimerRef.current);
      }
      releaseTimerRef.current = window.setTimeout(() => {
        releaseTimerRef.current = null;
        setDisplayed(value);
      }, delayMs);
      return () => {
        if (releaseTimerRef.current !== null) {
          window.clearTimeout(releaseTimerRef.current);
          releaseTimerRef.current = null;
        }
      };
    }

    setDisplayed(value);
    return undefined;
  }, [value, isCovered, delayMs]);

  return shouldSkipMotion() ? value : displayed;
}

interface TodayHeroProps {
  preferences: UserPreferences;
  weekProgress: WeekProgress;
  weekDays: WeekDayActivity[];
  acwr: AcwrResult;
  isOverlayCovering?: boolean;
  onSavePreferences: (patch: Partial<UserPreferences>) => void;
  onNotify: (msg: string) => void;
}

const GOAL_SESSION_PRESETS = [3, 4, 5, 6];
const GOAL_MINUTE_PRESETS = [180, 240, 300, 360];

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
    weekProgress: liveWeekProgress,
    weekDays,
    acwr: liveAcwr,
    isOverlayCovering = false,
    onSavePreferences,
    onNotify,
  }) => {
    const weekProgress = useDeferredWhileCovered(liveWeekProgress, isOverlayCovering, 180);
    const acwr = useDeferredWhileCovered(liveAcwr, isOverlayCovering, 180);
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
    const goalReached = goalTarget > 0 && goalCurrent >= goalTarget;
    const rawGoalPercent =
      goalTarget > 0
        ? goalCurrent < goalTarget
          ? Math.min(99, Math.round((goalCurrent / goalTarget) * 100))
          : Math.round((goalCurrent / goalTarget) * 100)
        : 0;
    const goalProgress = goalTarget > 0 ? Math.min(1, goalCurrent / goalTarget) : 0;

    const prevGoalReachedRef = useRef(goalReached);
    const [goalJustReached, setGoalJustReached] = useState(false);

    useEffect(() => {
      const wasReached = prevGoalReachedRef.current;
      prevGoalReachedRef.current = goalReached;
      if (!wasReached && goalReached && !shouldSkipMotion()) {
        setGoalJustReached(true);
        const tid = window.setTimeout(() => setGoalJustReached(false), 900);
        return () => window.clearTimeout(tid);
      }
      if (!goalReached) {
        setGoalJustReached(false);
      }
      return undefined;
    }, [goalReached]);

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
    const useSegmentedBar = preferences.weeklyGoalMode === 'sessions' && goalTarget <= 10;

    return (
      <section
        className="today-hero-canvas instrument-boot-rim"
        data-acwr-status={acwr.status}
        aria-label="Viikon tilanne ja kuormitus"
      >
        {/* Tier 1: Weekly Goal */}
        <div className="today-hero-tier">
          <div className="today-goal-header">
            <div className="today-goal-title-wrap">
              <span className="hero-section-label">Viikkotavoite</span>
              {!editingGoal && (
                <div className="today-goal-readout">
                  <span className="today-goal-value tabular-nums">
                    <RollingNumber value={`${goalCurrent}/${goalTarget}`} />
                  </span>
                  <span className="today-goal-unit">
                    {preferences.weeklyGoalMode === 'sessions' ? 'treeniä' : 'min'}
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

          <SmoothCollapse open={!editingGoal}>
            <>
              <div
                className={`today-goal-scale ${goalReached ? 'is-reached is-sheen' : ''} ${
                  goalJustReached ? 'is-just-reached' : ''
                }`}
                role="meter"
                aria-label="Viikkotavoite"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, rawGoalPercent)}
                aria-valuetext={
                  preferences.weeklyGoalMode === 'sessions'
                    ? `${goalCurrent} / ${goalTarget} treeniä (${rawGoalPercent} %)`
                    : `${goalCurrent} / ${goalTarget} min (${rawGoalPercent} %)`
                }
              >
                {useSegmentedBar ? (
                  <div
                    className="today-goal-segments"
                    style={{ '--goal-segments': goalTarget } as React.CSSProperties}
                    aria-hidden="true"
                  >
                    {Array.from({ length: goalTarget }, (_, idx) => {
                      const isFilled = idx < goalCurrent;
                      return (
                        <span
                          key={idx}
                          className={`today-goal-segment ${isFilled ? 'is-filled' : ''}`}
                          style={{ '--seg-idx': idx } as React.CSSProperties}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div className="today-goal-scale-track">
                    <div
                      className="today-goal-scale-fill"
                      style={{ width: `${Math.round(goalProgress * 100)}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="today-goal-meta">
                <span className="today-goal-stats">
                  {preferences.weeklyGoalMode === 'sessions'
                    ? formatDurationHours(weekProgress.minutes)
                    : sessionsSummary}{' '}
                  &middot; Kuorma {weekProgress.load.toLocaleString('fi-FI')}
                </span>

                <span className="today-goal-context">
                  <span className={goalReached ? 'is-reached' : ''}>{remainingLabel}</span>
                </span>
              </div>
            </>
          </SmoothCollapse>

          <SmoothCollapse open={editingGoal}>
            <form onSubmit={handleSaveGoal} className="stack-sm">
              <SegmentedControl<string>
                role="group"
                size="sm"
                ariaLabel="Viikkotavoitteen pikavalinnat"
                className="timer-goal-presets-seg"
                value={goalValueDraft}
                onChange={(val) => setGoalValueDraft(val)}
                options={(goalModeDraft === 'sessions'
                  ? GOAL_SESSION_PRESETS
                  : GOAL_MINUTE_PRESETS
                ).map((val) => ({
                  value: String(val),
                  label: goalModeDraft === 'sessions' ? `${val} treeniä` : `${val} min`,
                }))}
              />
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
          </SmoothCollapse>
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
