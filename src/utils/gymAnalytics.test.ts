import { describe, expect, it } from 'vitest';
import { createDemoAppData } from '../data/defaultSeed';
import { getAllGymExercises } from '../data/gymExercises';
import { GymWorkoutData, TrainingSession } from '../types/training';
import {
  calculateSetVolume,
  calculateWorkoutVolume,
  countCompletedSets,
  detectWorkoutPRs,
  estimateOneRepMax,
  getExerciseHistory,
  getExerciseRecords,
  getPinnedOrTopGymExercises,
  getPreviousExerciseSets,
  getWeeklyGymVolumeTrend,
  isGymSession,
  isMmaSession,
} from './gymAnalytics';

function makeGymSession(
  id: string,
  date: string,
  workout: GymWorkoutData,
  createdAt?: string
): TrainingSession {
  return {
    id,
    date,
    durationMinutes: 60,
    rpe: 8,
    sessionTypes: ['gym'],
    topicIds: ['topic-conditioning'],
    techniqueIds: [],
    notes: '',
    createdAt: createdAt ?? `${date}T18:00:00.000Z`,
    gymWorkout: workout,
  };
}

describe('gymAnalytics', () => {
  it('computes Epley 1RM accurately and guards edge cases', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(100, 5)).toBe(116.7);
    expect(estimateOneRepMax(0, 10)).toBe(0);
    expect(estimateOneRepMax(80, 0)).toBe(0);
    expect(estimateOneRepMax(-10, 5)).toBe(0);
  });

  it('calculates set volume, workout volume, and completed set count', () => {
    expect(
      calculateSetVolume({
        id: 's1',
        weightKg: 80,
        reps: 8,
        type: 'normal',
        completed: true,
      })
    ).toBe(640);

    expect(
      calculateSetVolume({
        id: 's2',
        weightKg: 80,
        reps: 8,
        type: 'normal',
        completed: false,
      })
    ).toBe(0);

    const workout: GymWorkoutData = {
      name: 'Voima A',
      exercises: [
        {
          id: 'e1',
          exerciseId: 'ex-bench-press',
          exerciseName: 'Bench Press',
          restSeconds: 120,
          sets: [
            { id: 's1', weightKg: 40, reps: 10, type: 'warmup', completed: true },
            { id: 's2', weightKg: 80, reps: 5, type: 'normal', completed: true },
            { id: 's3', weightKg: 80, reps: 5, type: 'normal', completed: false },
          ],
        },
      ],
    };

    expect(countCompletedSets(workout)).toBe(2);
    expect(calculateWorkoutVolume(workout)).toBe(800);
  });

  it('distinguishes gym sessions from MMA sessions', () => {
    const gymSession = makeGymSession('g1', '2026-12-01', {
      name: 'Voima',
      exercises: [],
    });
    const mmaSession: TrainingSession = {
      id: 'm1',
      date: '2026-12-02',
      durationMinutes: 90,
      rpe: 8,
      sessionTypes: ['sparring'],
      topicIds: ['topic-boxing'],
      techniqueIds: [],
      notes: '',
      createdAt: '2026-12-02T18:00:00.000Z',
    };

    expect(isGymSession(gymSession)).toBe(true);
    expect(isMmaSession(gymSession)).toBe(false);
    expect(isGymSession(mmaSession)).toBe(false);
    expect(isMmaSession(mmaSession)).toBe(true);
  });

  it('builds exercise history and records while excluding warmup sets from 1RM & PRs', () => {
    const s1 = makeGymSession('g1', '2026-11-20', {
      name: 'Voima A',
      exercises: [
        {
          id: 'e1',
          exerciseId: 'ex-back-squat',
          exerciseName: 'Back Squat',
          restSeconds: 180,
          sets: [
            { id: '1', weightKg: 120, reps: 1, type: 'warmup', completed: true },
            { id: '2', weightKg: 90, reps: 5, type: 'normal', completed: true },
          ],
        },
      ],
    });
    const s2 = makeGymSession('g2', '2026-12-01', {
      name: 'Voima A',
      exercises: [
        {
          id: 'e2',
          exerciseId: 'ex-back-squat',
          exerciseName: 'Back Squat',
          restSeconds: 180,
          sets: [
            { id: '3', weightKg: 100, reps: 5, type: 'normal', completed: true },
            { id: '4', weightKg: 105, reps: 3, type: 'normal', completed: true },
            { id: '5', weightKg: 110, reps: 2, type: 'normal', completed: false },
          ],
        },
      ],
    });

    const history = getExerciseHistory([s2, s1], 'ex-back-squat');
    expect(history).toHaveLength(2);
    expect(history[0].sessionId).toBe('g1');
    expect(history[1].sessionId).toBe('g2');
    // Warmup 120kg excluded from 1RM / heaviest working set
    expect(history[0].heaviestWeight).toBe(90);
    expect(history[0].bestEstimated1RM).toBe(105);

    const records = getExerciseRecords(history);
    expect(records.totalSessions).toBe(2);
    expect(records.totalSets).toBe(4);
    expect(records.bestEstimated1RM?.value).toBe(116.7);
    expect(records.heaviestSet).toEqual({ weightKg: 105, reps: 3, date: '2026-12-01' });
    expect(records.bestSetVolume?.volume).toBe(500);
    expect(records.bestSessionVolume?.volume).toBe(815);
  });

  it('fetches previous completed sets and detects new workout PRs', () => {
    const older = makeGymSession('g1', '2026-11-25', {
      name: 'Voima A',
      exercises: [
        {
          id: 'e1',
          exerciseId: 'ex-bench-press',
          exerciseName: 'Bench Press',
          restSeconds: 150,
          sets: [{ id: '1', weightKg: 80, reps: 5, type: 'normal', completed: true }],
        },
      ],
    });

    expect(getPreviousExerciseSets([older], 'ex-bench-press')).toHaveLength(1);
    expect(getPreviousExerciseSets([older], 'ex-bench-press', 'g1')).toHaveLength(0);

    const nextWorkout: GymWorkoutData = {
      name: 'Voima A',
      exercises: [
        {
          id: 'e2',
          exerciseId: 'ex-bench-press',
          exerciseName: 'Bench Press',
          restSeconds: 150,
          sets: [{ id: '2', weightKg: 85, reps: 5, type: 'normal', completed: true }],
        },
      ],
    };

    const prs = detectWorkoutPRs(nextWorkout, [older]);
    expect(prs).toHaveLength(1);
    expect(prs[0].exerciseId).toBe('ex-bench-press');
    expect(prs[0].kind).toBe('1rm');

    // Without prior baseline, no PR badge is generated
    expect(detectWorkoutPRs(nextWorkout, [])).toHaveLength(0);
  });

  it('computes weekly gym volume trend and pinned/top exercises', () => {
    const now = new Date(2026, 11, 16); // Wed Dec 16, 2026
    const sessions = [
      makeGymSession('g1', '2026-12-14', {
        name: 'Voima A',
        exercises: [
          {
            id: 'e1',
            exerciseId: 'ex-back-squat',
            exerciseName: 'Back Squat',
            restSeconds: 180,
            sets: [{ id: '1', weightKg: 100, reps: 5, type: 'normal', completed: true }],
          },
          {
            id: 'e2',
            exerciseId: 'ex-bench-press',
            exerciseName: 'Bench Press',
            restSeconds: 150,
            sets: [{ id: '2', weightKg: 80, reps: 5, type: 'normal', completed: true }],
          },
        ],
      }),
      makeGymSession('g2', '2026-12-08', {
        name: 'Voima B',
        exercises: [
          {
            id: 'e3',
            exerciseId: 'ex-back-squat',
            exerciseName: 'Back Squat',
            restSeconds: 180,
            sets: [{ id: '3', weightKg: 95, reps: 5, type: 'normal', completed: true }],
          },
        ],
      }),
    ];

    const weekly = getWeeklyGymVolumeTrend(sessions, 4, now);
    expect(weekly).toHaveLength(4);
    expect(weekly[weekly.length - 1].totalVolumeKg).toBe(900);
    expect(weekly[weekly.length - 2].totalVolumeKg).toBe(475);

    const allEx = getAllGymExercises();
    const fallbackTop = getPinnedOrTopGymExercises(sessions, [], allEx, 3);
    expect(fallbackTop[0].id).toBe('ex-back-squat');

    const explicitPinned = getPinnedOrTopGymExercises(sessions, ['ex-deadlift'], allEx, 3);
    expect(explicitPinned.map((e) => e.id)).toEqual(['ex-deadlift']);
  });

  it('seeds progressive multi-week demo gym workouts with valid catalog exercise IDs', () => {
    const now = new Date(2026, 11, 16);
    const demo = createDemoAppData(now);

    // Sorted newest-first
    for (let i = 0; i < demo.sessions.length - 1; i += 1) {
      expect(demo.sessions[i].date >= demo.sessions[i + 1].date).toBe(true);
    }

    const gymSessions = demo.sessions.filter(isGymSession);
    expect(gymSessions.length).toBeGreaterThanOrEqual(12);

    const exerciseById = new Map(getAllGymExercises().map((ex) => [ex.id, ex]));
    for (const s of gymSessions) {
      expect(s.gymWorkout).toBeDefined();
      for (const ex of s.gymWorkout!.exercises) {
        const catalogExercise = exerciseById.get(ex.exerciseId);
        expect(catalogExercise).toBeDefined();
        expect(ex.exerciseName).toBe(catalogExercise?.name);
      }
    }

    const weekly = getWeeklyGymVolumeTrend(gymSessions, 8, now);
    const nonZeroWeeks = weekly.filter((w) => w.totalVolumeKg > 0);
    expect(nonZeroWeeks.length).toBeGreaterThanOrEqual(6);

    for (const liftId of ['ex-back-squat', 'ex-bench-press', 'ex-trap-bar-deadlift']) {
      const history = getExerciseHistory(gymSessions, liftId);
      expect(history.length).toBeGreaterThanOrEqual(4);
      expect(history[history.length - 1].bestEstimated1RM).toBeGreaterThan(
        history[0].bestEstimated1RM
      );
    }
  });
});
