import { describe, expect, it } from 'vitest';
import { TrainingSession } from '../types/training';
import {
  getExerciseHistory,
  getHistoricalBest1RmMap,
  getPreviousExerciseSetsMap,
  summarizeStrengthPeriod,
} from './gymAnalytics';
import {
  compareSessionsAsc,
  compareSessionsDesc,
  getCachedWeekStartIso,
  getGymHistoryIndex,
  getSessionIndex,
} from './sessionIndex';

function makeGymSession(
  id: string,
  date: string,
  createdAt: string,
  weightKg: number,
  reps: number,
  exerciseId = 'ex-back-squat',
  exerciseName = 'Back Squat'
): TrainingSession {
  return {
    id,
    date,
    durationMinutes: 60,
    rpe: 8,
    sessionTypes: ['gym'],
    topicIds: ['topic-strength'],
    techniqueIds: [],
    notes: '',
    createdAt,
    gymWorkout: {
      name: 'Voima',
      exercises: [
        {
          id: `gex-${id}`,
          exerciseId,
          exerciseName,
          restSeconds: 180,
          sets: [
            {
              id: `set-${id}-1`,
              weightKg,
              reps,
              type: 'normal',
              completed: true,
            },
          ],
        },
      ],
    },
  };
}

describe('sessionIndex', () => {
  it('sorts canonically descending/ascending with ASCII comparators and caches via WeakMap', () => {
    const s1 = makeGymSession('s1', '2026-12-01', '2026-12-01T10:00:00.000Z', 100, 5);
    const s2 = makeGymSession('s2', '2026-12-08', '2026-12-08T10:00:00.000Z', 105, 5);
    const s3 = makeGymSession('s3', '2026-12-08', '2026-12-08T15:00:00.000Z', 110, 5);
    const sessions = [s1, s3, s2];

    expect([...sessions].sort(compareSessionsDesc).map((s) => s.id)).toEqual(['s3', 's2', 's1']);
    expect([...sessions].sort(compareSessionsAsc).map((s) => s.id)).toEqual(['s1', 's2', 's3']);

    const idxA = getSessionIndex(sessions);
    const idxB = getSessionIndex(sessions);
    expect(idxA).toBe(idxB);
    expect(idxA.sessionsDesc.map((s) => s.id)).toEqual(['s3', 's2', 's1']);
    expect(idxA.gymSessionsAsc.map((s) => s.id)).toEqual(['s1', 's2', 's3']);
    // Must not mutate caller array
    expect(sessions.map((s) => s.id)).toEqual(['s1', 's3', 's2']);

    expect(getCachedWeekStartIso('2026-12-08')).toBe('2026-12-07');
    expect(getCachedWeekStartIso('2026-12-08')).toBe('2026-12-07');
  });

  it('indexes gym history, chronological PRs, latest sets, and best 1RM with excludeSessionId', () => {
    const s1 = makeGymSession('s1', '2026-12-01', '2026-12-01T10:00:00.000Z', 100, 5);
    const s2 = makeGymSession('s2', '2026-12-08', '2026-12-08T10:00:00.000Z', 110, 5);
    const s3 = makeGymSession('s3', '2026-12-15', '2026-12-15T10:00:00.000Z', 120, 5);
    const sessions = [s3, s1, s2];

    const gymIdxA = getGymHistoryIndex(sessions);
    const gymIdxB = getGymHistoryIndex(sessions);
    expect(gymIdxA).toBe(gymIdxB);

    const history = getExerciseHistory(sessions, 'ex-back-squat');
    expect(history.map((e) => e.sessionId)).toEqual(['s1', 's2', 's3']);

    // Baseline s1 is not a PR; s2 and s3 beat baseline
    const summary = summarizeStrengthPeriod(
      sessions,
      [s1, s2, s3],
      '30d',
      new Date(2026, 11, 16)
    );
    expect(summary.prCount).toBe(2);
    expect(summary.latestPrExerciseName).toBe('Back Squat');

    const latestMap = getPreviousExerciseSetsMap(sessions, ['ex-back-squat']);
    expect(latestMap.get('ex-back-squat')?.[0].weightKg).toBe(120);

    const latestExcluded = getPreviousExerciseSetsMap(sessions, ['ex-back-squat'], 's3');
    expect(latestExcluded.get('ex-back-squat')?.[0].weightKg).toBe(110);

    const bestAll = getHistoricalBest1RmMap(sessions, ['ex-back-squat']);
    expect(bestAll.get('ex-back-squat')).toBe(Math.round(120 * (1 + 5 / 30) * 10) / 10);

    const bestExcluded = getHistoricalBest1RmMap(sessions, ['ex-back-squat'], 's3');
    expect(bestExcluded.get('ex-back-squat')).toBe(Math.round(110 * (1 + 5 / 30) * 10) / 10);
  });
});
