import { describe, expect, it } from 'vitest';
import { createDemoAppData } from '../data/defaultSeed';
import { buildGymExerciseMap, getAllGymExercises } from '../data/gymExercises';
import { GymWorkoutData, TrainingSession } from '../types/training';
import {
  calculateSetVolume,
  calculateStrengthComparison,
  calculateWorkoutVolume,
  classifyMovementPattern,
  countCompletedSets,
  detectWorkoutPRs,
  estimateOneRepMax,
  formatRoutineLastPerformed,
  getExerciseHistory,
  getExerciseOverloadRow,
  getExerciseRecords,
  getMovementPatternBalance,
  getPinnedOrTopGymExercises,
  getPreviousExerciseSets,
  getRoutineLastPerformedMap,
  getWeeklyGymLoadTrend,
  getWeeklyGymVolumeTrend,
  isGymSession,
  isHardWorkingSet,
  isMmaSession,
  summarizeStrengthPeriod,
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

  it('classifies movement patterns deterministically including deadlifts as lower', () => {
    const map = buildGymExerciseMap();
    expect(classifyMovementPattern('ex-back-squat', 'Back Squat', map)).toBe('lower');
    expect(classifyMovementPattern('ex-deadlift', 'Deadlift', map)).toBe('lower');
    expect(classifyMovementPattern('ex-trap-bar-deadlift', 'Trap Bar Deadlift', map)).toBe('lower');
    expect(classifyMovementPattern('ex-rdl', 'Romanian Deadlift', map)).toBe('lower');
    expect(classifyMovementPattern('ex-bench-press', 'Bench Press', map)).toBe('push');
    expect(classifyMovementPattern('ex-ohp', 'Barbell Overhead Press', map)).toBe('push');
    expect(classifyMovementPattern('ex-dips', 'Dips', map)).toBe('push');
    expect(classifyMovementPattern('ex-barbell-row', 'Barbell Row', map)).toBe('pull');
    expect(classifyMovementPattern('ex-pull-up', 'Pull-Up', map)).toBe('pull');
    expect(classifyMovementPattern('ex-face-pull', 'Face Pull', map)).toBe('pull');
    expect(classifyMovementPattern('ex-pallof-press', 'Pallof Press', map)).toBe('core');
    expect(classifyMovementPattern('custom-1', 'Käsipainokyykky', map)).toBe('lower');
    expect(classifyMovementPattern('custom-2', 'Vinopenkki', map)).toBe('push');
    expect(classifyMovementPattern('custom-3', 'Leuanveto myötäotteella', map)).toBe('pull');
    expect(classifyMovementPattern('custom-4', 'Tuntematon liike', map)).toBe('other');
  });

  it('counts hard working sets (RPE >= 7, failure, missing RPE fallback) and excludes warmups', () => {
    expect(
      isHardWorkingSet({ id: '1', weightKg: 60, reps: 5, type: 'warmup', completed: true }, 9)
    ).toBe(false);
    expect(
      isHardWorkingSet({ id: '2', weightKg: 100, reps: 5, type: 'normal', completed: false }, 9)
    ).toBe(false);
    expect(
      isHardWorkingSet({ id: '3', weightKg: 100, reps: 5, type: 'normal', completed: true, rpe: 6.5 }, 8)
    ).toBe(false);
    expect(
      isHardWorkingSet({ id: '4', weightKg: 100, reps: 5, type: 'normal', completed: true, rpe: 7 }, 6)
    ).toBe(true);
    expect(
      isHardWorkingSet({ id: '5', weightKg: 100, reps: 5, type: 'failure', completed: true, rpe: 5 }, 5)
    ).toBe(true);
    // Missing RPE falls back to counting all completed working sets
    expect(
      isHardWorkingSet({ id: '6', weightKg: 100, reps: 5, type: 'normal', completed: true }, 0)
    ).toBe(true);
  });

  it('computes honest comparison, fatigue warning, and PR count across rolling periods', () => {
    const now = new Date(2026, 11, 17);
    const sPrev1 = {
      ...makeGymSession('p1', '2026-11-01', {
        name: 'A',
        exercises: [
          {
            id: 'e1',
            exerciseId: 'ex-bench-press',
            exerciseName: 'Bench Press',
            restSeconds: 150,
            sets: [{ id: '1', weightKg: 80, reps: 5, type: 'normal', completed: true }],
          },
        ],
      }),
      rpe: 7,
    };
    const sPrev2 = {
      ...makeGymSession('p2', '2026-11-10', {
        name: 'B',
        exercises: [
          {
            id: 'e2',
            exerciseId: 'ex-bench-press',
            exerciseName: 'Bench Press',
            restSeconds: 150,
            sets: [{ id: '2', weightKg: 80, reps: 5, type: 'normal', completed: true }],
          },
        ],
      }),
      rpe: 7,
    };
    // Current 30d: 1 session -> < 2 sessions suppresses comparison deltas
    const sCurr1 = {
      ...makeGymSession('c1', '2026-12-10', {
        name: 'A',
        exercises: [
          {
            id: 'e3',
            exerciseId: 'ex-bench-press',
            exerciseName: 'Bench Press',
            restSeconds: 150,
            sets: [{ id: '3', weightKg: 85, reps: 5, type: 'normal', completed: true }],
          },
        ],
      }),
      rpe: 8,
    };

    const allSparse = [sPrev1, sPrev2, sCurr1];
    const currSparse = summarizeStrengthPeriod(allSparse, [sCurr1], '30d', now);
    const prevSummary = summarizeStrengthPeriod(allSparse, [sPrev1, sPrev2], '30d', now);
    expect(currSparse.prCount).toBe(1);

    const compSparse = calculateStrengthComparison(currSparse, prevSummary, '30d');
    expect(compSparse.hasEnoughData).toBe(false);
    expect(compSparse.sessionsPct).toBeNull();

    // Add second current session with elevated RPE (+1.0) and flat/lower volume -> fatigue signal
    const sCurr2 = {
      ...makeGymSession('c2', '2026-12-15', {
        name: 'B',
        exercises: [
          {
            id: 'e4',
            exerciseId: 'ex-bench-press',
            exerciseName: 'Bench Press',
            restSeconds: 150,
            sets: [{ id: '4', weightKg: 70, reps: 5, type: 'normal', completed: true }],
          },
        ],
      }),
      rpe: 8,
    };
    const allWith2 = [sPrev1, sPrev2, sCurr1, sCurr2];
    const curr2 = summarizeStrengthPeriod(allWith2, [sCurr1, sCurr2], '30d', now);
    const compFatigue = calculateStrengthComparison(curr2, prevSummary, '30d');
    expect(compFatigue.hasEnoughData).toBe(true);
    expect(compFatigue.avgRpeDiff).toBe(1);
    expect(compFatigue.fatigueInterpretation.isFatigueWarning).toBe(true);
    expect(compFatigue.fatigueInterpretation.tone).toBe('danger');
  });

  it('builds Progressive Overload rows with Uusi, +kg, +reps, -RPE, PR, Nousussa, and Tasanne', () => {
    const now = new Date(2026, 11, 17);
    const map = buildGymExerciseMap();
    const squat = map.get('ex-back-squat')!;
    const bench = map.get('ex-bench-press')!;
    const row = map.get('ex-barbell-row')!;

    const s1: TrainingSession = {
      ...makeGymSession('s1', '2026-12-01', {
        name: 'A',
        exercises: [
          {
            id: 'e1',
            exerciseId: 'ex-back-squat',
            exerciseName: 'Back Squat',
            restSeconds: 180,
            sets: [{ id: '1', weightKg: 100, reps: 5, type: 'normal', completed: true, rpe: 8 }],
          },
          {
            id: 'e2',
            exerciseId: 'ex-bench-press',
            exerciseName: 'Bench Press',
            restSeconds: 150,
            sets: [{ id: '2', weightKg: 80, reps: 5, type: 'normal', completed: true, rpe: 8 }],
          },
          {
            id: 'e3',
            exerciseId: 'ex-barbell-row',
            exerciseName: 'Barbell Row',
            restSeconds: 120,
            sets: [{ id: '3', weightKg: 70, reps: 8, type: 'normal', completed: true }],
          },
        ],
      }),
      rpe: 0,
    };

    // First log -> Uusi
    const rowFirst = getExerciseOverloadRow([s1], row, now);
    expect(rowFirst.delta?.label).toBe('Uusi');
    expect(rowFirst.topSet?.rpe).toBeNull();

    const s2: TrainingSession = {
      ...makeGymSession('s2', '2026-12-08', {
        name: 'A',
        exercises: [
          {
            id: 'e4',
            exerciseId: 'ex-back-squat',
            exerciseName: 'Back Squat',
            restSeconds: 180,
            sets: [{ id: '4', weightKg: 102.5, reps: 5, type: 'normal', completed: true, rpe: 8 }],
          },
          {
            id: 'e5',
            exerciseId: 'ex-bench-press',
            exerciseName: 'Bench Press',
            restSeconds: 150,
            sets: [{ id: '5', weightKg: 80, reps: 5, type: 'normal', completed: true, rpe: 8 }],
          },
        ],
      }),
      rpe: 8,
    };

    const s3: TrainingSession = {
      ...makeGymSession('s3', '2026-12-14', {
        name: 'A',
        exercises: [
          {
            id: 'e6',
            exerciseId: 'ex-back-squat',
            exerciseName: 'Back Squat',
            restSeconds: 180,
            sets: [{ id: '6', weightKg: 102.5, reps: 5, type: 'normal', completed: true, rpe: 7.5 }],
          },
          {
            id: 'e7',
            exerciseId: 'ex-bench-press',
            exerciseName: 'Bench Press',
            restSeconds: 150,
            sets: [{ id: '7', weightKg: 80, reps: 5, type: 'normal', completed: true, rpe: 8 }],
          },
        ],
      }),
      rpe: 8,
    };

    const squatRow = getExerciseOverloadRow([s1, s2, s3], squat, now);
    expect(squatRow.relativeDateLabel).toBe('3 pv sitten');
    expect(squatRow.delta?.label).toBe('−0,5 RPE');
    expect(squatRow.status.kind).toBe('rising');
    expect(squatRow.status.label).toBe('Nousussa');

    const benchRow = getExerciseOverloadRow([s1, s2, s3], bench, now);
    expect(benchRow.delta?.label).toBe('±0');
    expect(benchRow.status.kind).toBe('plateau');
    expect(benchRow.status.label).toBe('Tasanne · 3 krt');

    const squatPrRow = getExerciseOverloadRow([s1, s2], squat, now);
    expect(squatPrRow.delta?.label).toBe('+2,5 kg');
    expect(squatPrRow.status.kind).toBe('pr');
  });

  it('computes 8-week stacked load trend excluding current week from avg, plus movement balance', () => {
    const now = new Date(2026, 11, 17); // Thu Dec 17, 2026
    const map = buildGymExerciseMap();
    const sessions = [
      makeGymSession('w1', '2026-12-08', {
        name: 'A',
        exercises: [
          {
            id: 'e1',
            exerciseId: 'ex-back-squat',
            exerciseName: 'Back Squat',
            restSeconds: 180,
            sets: [
              { id: '1', weightKg: 100, reps: 5, type: 'normal', completed: true },
              { id: '2', weightKg: 100, reps: 5, type: 'normal', completed: true },
            ],
          },
          {
            id: 'e2',
            exerciseId: 'ex-bench-press',
            exerciseName: 'Bench Press',
            restSeconds: 150,
            sets: [{ id: '3', weightKg: 80, reps: 5, type: 'normal', completed: true }],
          },
          {
            id: 'e3',
            exerciseId: 'ex-barbell-row',
            exerciseName: 'Barbell Row',
            restSeconds: 120,
            sets: [{ id: '4', weightKg: 70, reps: 8, type: 'normal', completed: true }],
          },
        ],
      }),
      // Current week partial session should NOT inflate/deflate 7-completed-week average
      makeGymSession('curr', '2026-12-16', {
        name: 'B',
        exercises: [
          {
            id: 'e4',
            exerciseId: 'ex-deadlift',
            exerciseName: 'Deadlift',
            restSeconds: 180,
            sets: [{ id: '5', weightKg: 140, reps: 5, type: 'normal', completed: true }],
          },
        ],
      }),
    ];

    const load = getWeeklyGymLoadTrend(sessions, map, 8, now);
    expect(load.points).toHaveLength(8);
    expect(load.points[load.points.length - 1].isCurrentWeek).toBe(true);
    expect(load.points[load.points.length - 1].lower).toBe(1);
    expect(load.points[load.points.length - 2].totalHardSets).toBe(4);
    expect(load.points[load.points.length - 2].lower).toBe(2);
    expect(load.points[load.points.length - 2].push).toBe(1);
    expect(load.points[load.points.length - 2].pull).toBe(1);
    // 4 hard sets across 7 completed weeks = 0.6
    expect(load.avgHardSets).toBe(0.6);

    const balance = getMovementPatternBalance(sessions, map);
    expect(balance.totalHardSets).toBe(5);
    expect(balance.pushSets).toBe(1);
    expect(balance.pullSets).toBe(1);
    expect(balance.pushPullRatio).toBe(1);
    expect(balance.status).toBe('balanced');
    const lowerItem = balance.items.find((i) => i.pattern === 'lower');
    expect(lowerItem?.hardSets).toBe(3);
    expect(lowerItem?.percentage).toBe(60);
  });

  it('ignores warmup-only sessions as PR/plateau baselines, groups duplicate workout blocks, and classifies custom names accurately', () => {
    const now = new Date(2026, 11, 20);
    const map = buildGymExerciseMap();
    const squat = map.get('ex-back-squat')!;

    const warmupOnly = makeGymSession('w1', '2026-12-10', {
      name: 'Lämmittely',
      exercises: [
        {
          id: 'e1',
          exerciseId: 'ex-back-squat',
          exerciseName: 'Back Squat',
          restSeconds: 180,
          sets: [{ id: 'ws1', weightKg: 40, reps: 10, type: 'warmup', completed: true }],
        },
      ],
    });
    const firstWorking = makeGymSession('w2', '2026-12-15', {
      name: 'Kyykky',
      exercises: [
        {
          id: 'e2',
          exerciseId: 'ex-back-squat',
          exerciseName: 'Back Squat',
          restSeconds: 180,
          sets: [{ id: 's1', weightKg: 80, reps: 5, type: 'normal', completed: true }],
        },
      ],
    });

    const row = getExerciseOverloadRow([warmupOnly, firstWorking], squat, now);
    expect(row.delta?.label).toBe('Uusi');
    expect(row.status.kind).toBe('none');
    expect(detectWorkoutPRs(firstWorking.gymWorkout!, [warmupOnly])).toEqual([]);

    // Warmup-only session AFTER a working session must not trigger a bogus plateau
    const warmupAfter = makeGymSession('w3', '2026-12-18', {
      name: 'Lämmittely 2',
      exercises: [
        {
          id: 'e3',
          exerciseId: 'ex-back-squat',
          exerciseName: 'Back Squat',
          restSeconds: 180,
          sets: [{ id: 'ws2', weightKg: 40, reps: 10, type: 'warmup', completed: true }],
        },
      ],
    });
    const rowAfter = getExerciseOverloadRow([firstWorking, warmupAfter], squat, now);
    expect(rowAfter.topSet?.weightKg).toBe(80);
    expect(rowAfter.status.kind).not.toBe('plateau');

    // Duplicate exercise blocks in one workout are grouped (no duplicate PRs, combined volume PR works)
    const duplicateBlocks = {
      name: 'Penkki + backoff',
      exercises: [
        {
          id: 'b1',
          exerciseId: 'ex-back-squat',
          exerciseName: 'Back Squat',
          restSeconds: 180,
          sets: [{ id: 'ds1', weightKg: 90, reps: 5, type: 'normal' as const, completed: true }],
        },
        {
          id: 'b2',
          exerciseId: 'ex-back-squat',
          exerciseName: 'Back Squat',
          restSeconds: 180,
          sets: [{ id: 'ds2', weightKg: 95, reps: 5, type: 'normal' as const, completed: true }],
        },
      ],
    };
    const dupPrs = detectWorkoutPRs(duplicateBlocks, [firstWorking]);
    expect(dupPrs).toHaveLength(1);
    expect(dupPrs[0].exerciseId).toBe('ex-back-squat');

    // Custom exercise regex classification order
    expect(classifyMovementPattern('ex-custom-pallof', 'Pallof Press (kuminauha)')).toBe('core');
    expect(classifyMovementPattern('ex-custom-rear', 'Rear Delt Fly (kone)')).toBe('pull');
    expect(classifyMovementPattern('ex-custom-psoutu', 'Penkkisoutu')).toBe('pull');
    expect(classifyMovementPattern('ex-custom-brow', 'Bench Row')).toBe('pull');
  });

  it('returns recentE1rmPoints in chronological order, excluding warmups/0-weight sets and capping to 8', () => {
    const now = new Date(2026, 11, 27);
    const map = buildGymExerciseMap();
    const squat = map.get('ex-back-squat')!;

    const sessions: TrainingSession[] = [];
    for (let i = 0; i < 10; i += 1) {
      const day = String(10 + i).padStart(2, '0');
      sessions.push(
        makeGymSession(`seq-${i}`, `2026-12-${day}`, {
          name: `Voima ${i}`,
          exercises: [
            {
              id: `e-${i}`,
              exerciseId: 'ex-back-squat',
              exerciseName: 'Back Squat',
              restSeconds: 180,
              sets: [
                { id: `ws-${i}`, weightKg: 150, reps: 1, type: 'warmup', completed: true },
                { id: `s-${i}`, weightKg: 80 + i * 5, reps: 5, type: 'normal', completed: true },
              ],
            },
          ],
        })
      );
    }

    // Also include a bodyweight / 0-weight working session that should be filtered out of sparkline
    sessions.push(
      makeGymSession('seq-bw', '2026-12-21', {
        name: 'BW',
        exercises: [
          {
            id: 'e-bw',
            exerciseId: 'ex-back-squat',
            exerciseName: 'Back Squat',
            restSeconds: 60,
            sets: [{ id: 's-bw', weightKg: 0, reps: 10, type: 'normal', completed: true }],
          },
        ],
      })
    );

    const row = getExerciseOverloadRow(sessions, squat, now);
    expect(row.recentE1rmPoints).toHaveLength(8);
    expect(row.recentE1rmPoints[0]).toBe(estimateOneRepMax(90, 5));
    expect(row.recentE1rmPoints[7]).toBe(estimateOneRepMax(125, 5));
    for (let i = 1; i < row.recentE1rmPoints.length; i += 1) {
      expect(row.recentE1rmPoints[i]).toBeGreaterThan(row.recentE1rmPoints[i - 1]);
    }
  });
});

describe('routine last performed helpers', () => {
  it('matches routines by routineId first and falls back to trimmed case-insensitive name', () => {
    const routines = [
      { id: 'r-a', name: 'A', exercises: [], updatedAt: '2026-12-01T10:00:00.000Z' },
      { id: 'r-b', name: 'B', exercises: [], updatedAt: '2026-12-01T10:00:00.000Z' },
      { id: 'r-c', name: 'Jalkapäivä', exercises: [], updatedAt: '2026-12-01T10:00:00.000Z' },
    ];
    const sessions: TrainingSession[] = [
      makeGymSession('s1', '2026-12-01', { name: 'Vanha nimi', routineId: 'r-a', exercises: [] }),
      makeGymSession('s2', '2026-12-09', { name: 'A', routineId: 'r-a', exercises: [] }),
      makeGymSession('s3', '2026-12-07', { name: '  b  ', exercises: [] }),
      makeGymSession('s4', '2026-12-05', { name: 'B', exercises: [] }),
    ];

    const map = getRoutineLastPerformedMap(sessions, routines);
    expect(map.get('r-a')).toBe('2026-12-09');
    expect(map.get('r-b')).toBe('2026-12-07');
    expect(map.get('r-c')).toBeUndefined();
  });

  it('formats relative Finnish labels for routine last-performed dates', () => {
    const now = new Date(2026, 11, 30, 12, 0, 0);
    expect(formatRoutineLastPerformed(undefined, now)).toBe('Ei vielä tehty');
    expect(formatRoutineLastPerformed('2026-12-30', now)).toBe('Tänään');
    expect(formatRoutineLastPerformed('2026-12-29', now)).toBe('Eilen');
    expect(formatRoutineLastPerformed('2026-12-28', now)).toBe('2 päivää sitten');
    expect(formatRoutineLastPerformed('2026-12-07', now)).toBe('23 päivää sitten');
  });
});
