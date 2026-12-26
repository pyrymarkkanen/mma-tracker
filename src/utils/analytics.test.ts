import { describe, expect, it } from 'vitest';
import { createDemoAppData, DEFAULT_TECHNIQUES, DEFAULT_TOPICS } from '../data/defaultSeed';
import { TrainingSession } from '../types/training';
import { createDefaultPreferences } from './preferences';
import {
  calculateAcwr,
  calculateKpiDeltas,
  calculateKpis,
  calculateWeekStreak,
  filterSessionsByPreviousRange,
  filterSessionsByRange,
  getActiveFocusNote,
  getAcwrTrend,
  getCurrentWeekDays,
  getCurrentWeekProgress,
  getHeatmapData,
  getProficiencyNudges,
  getSessionLoad,
  getSessionTypeBreakdown,
  getSparringStats,
  getTechniqueStats,
  getTopicDistribution,
  getWeeklyLoadTrend,
  groupSessionsByWeek,
  toISODate,
} from './analytics';

function makeSession(overrides: Partial<TrainingSession>): TrainingSession {
  return {
    id: overrides.id ?? 's-1',
    date: overrides.date ?? '2026-12-06',
    durationMinutes: overrides.durationMinutes ?? 60,
    rpe: overrides.rpe ?? 7,
    sessionTypes: overrides.sessionTypes ?? ['technique'],
    topicIds: overrides.topicIds ?? ['topic-boxing'],
    techniqueIds: overrides.techniqueIds ?? ['tech-jab'],
    notes: overrides.notes ?? '',
    createdAt: overrides.createdAt ?? '2026-12-06T18:00:00.000Z',
    ...overrides,
  };
}

describe('analytics', () => {
  const now = new Date(2026, 11, 6); // 2026-12-06 (Sunday)

  it('formats local ISO dates without UTC drift and computes session load', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toISODate(now)).toBe('2026-12-06');
    expect(getSessionLoad(makeSession({ durationMinutes: 75, rpe: 8 }))).toBe(600);
  });

  it('filters sessions accurately by range', () => {
    const sessions = [
      makeSession({ id: 'today', date: '2026-12-06' }),
      makeSession({ id: '6d-ago', date: '2026-11-30' }),
      makeSession({ id: '8d-ago', date: '2026-11-28' }),
      makeSession({ id: '40d-ago', date: '2026-10-27' }),
    ];

    expect(filterSessionsByRange(sessions, '7d', now).map((s) => s.id)).toEqual([
      'today',
      '6d-ago',
    ]);
    expect(filterSessionsByRange(sessions, '30d', now).map((s) => s.id)).toEqual([
      'today',
      '6d-ago',
      '8d-ago',
    ]);
    expect(filterSessionsByRange(sessions, 'all', now)).toHaveLength(4);
  });

  it('calculates KPIs and weekly streaks including grace for current week', () => {
    const sessions = [
      // Previous week (Mon Nov 23 .. Sun Nov 29)
      makeSession({ id: 'w1', date: '2026-11-25', durationMinutes: 60, rpe: 8 }),
      // Two weeks ago (Mon Nov 16 .. Sun Nov 22)
      makeSession({ id: 'w2', date: '2026-11-18', durationMinutes: 90, rpe: 6 }),
      // Gap week (Nov 9..15 skipped)
      makeSession({ id: 'old', date: '2026-11-05', durationMinutes: 60, rpe: 5 }),
    ];

    // Current week (Nov 30 .. Dec 6) has no sessions yet, so streak still counts 2 consecutive past weeks
    expect(calculateWeekStreak(sessions, now)).toBe(2);

    const kpis = calculateKpis(sessions, sessions, now);
    expect(kpis.sessionCount).toBe(3);
    expect(kpis.totalMinutes).toBe(210);
    expect(kpis.avgRpe).toBe(6.3);
    expect(kpis.totalLoad).toBe(60 * 8 + 90 * 6 + 60 * 5);
    expect(kpis.currentWeekStreak).toBe(2);
  });

  it('detects rusty techniques (>= 21 days since last practice)', () => {
    const sessions = [
      makeSession({ id: 'recent', date: '2026-12-01', techniqueIds: ['tech-jab'] }),
      makeSession({ id: 'rusty', date: '2026-11-10', techniqueIds: ['tech-triangle'] }), // 26 days ago
    ];

    const stats = getTechniqueStats(sessions, sessions, DEFAULT_TECHNIQUES, DEFAULT_TOPICS, now);
    const jab = stats.find((s) => s.technique.id === 'tech-jab')!;
    const triangle = stats.find((s) => s.technique.id === 'tech-triangle')!;
    const rnc = stats.find((s) => s.technique.id === 'tech-rnc')!;

    expect(jab.daysSinceLastPracticed).toBe(5);
    expect(jab.isRusty).toBe(false);

    expect(triangle.daysSinceLastPracticed).toBe(26);
    expect(triangle.isRusty).toBe(true);

    expect(rnc.daysSinceLastPracticed).toBeNull();
    expect(rnc.isRusty).toBe(false);
  });

  it('computes topic distribution, session type breakdown, weekly trend, and heatmap', () => {
    const demo = createDemoAppData(now);
    const dist = getTopicDistribution(demo.sessions, demo.topics);
    expect(dist).toHaveLength(DEFAULT_TOPICS.length);
    expect(dist.some((d) => d.sessionCount > 0)).toBe(true);

    const breakdown = getSessionTypeBreakdown(demo.sessions);
    expect(breakdown.find((b) => b.type === 'sparring')?.count).toBeGreaterThan(0);

    const weekly = getWeeklyLoadTrend(demo.sessions, 8, now);
    expect(weekly).toHaveLength(8);
    expect(weekly[weekly.length - 1].load).toBeGreaterThan(0);

    const heatmap = getHeatmapData(demo.sessions, 16, now);
    expect(heatmap).toHaveLength(16);
    expect(heatmap[0].cells).toHaveLength(7);
  });

  it('computes ACWR across insufficient, low, optimal, elevated, and high load states', () => {
    expect(calculateAcwr([], now).status).toBe('insufficient');

    // Only 5 days of history -> insufficient (< 13 days span)
    const shortHistory = [
      makeSession({ id: 's1', date: '2026-12-06', durationMinutes: 60, rpe: 8 }),
      makeSession({ id: 's2', date: '2026-12-02', durationMinutes: 60, rpe: 8 }),
    ];
    expect(calculateAcwr(shortHistory, now).status).toBe('insufficient');

    // Baseline 28d history (3 weeks earlier each 400 load -> chronic sum = 1200 + acute)
    const baseline = [
      makeSession({ id: 'w2', date: '2026-11-26', durationMinutes: 50, rpe: 8 }), // 400 (10d ago)
      makeSession({ id: 'w3', date: '2026-11-19', durationMinutes: 50, rpe: 8 }), // 400 (17d ago)
      makeSession({ id: 'w4', date: '2026-11-12', durationMinutes: 50, rpe: 8 }), // 400 (24d ago)
    ];

    // Low: acute = 200, chronicTotal = 1400 -> chronicWeekly = 350 -> ratio = 0.57
    expect(
      calculateAcwr([...baseline, makeSession({ id: 'w1', date: '2026-12-05', durationMinutes: 40, rpe: 5 })], now)
        .status
    ).toBe('low');

    // Optimal: acute = 400, chronicTotal = 1600 -> chronicWeekly = 400 -> ratio = 1.0
    const optimal = calculateAcwr(
      [...baseline, makeSession({ id: 'w1', date: '2026-12-05', durationMinutes: 50, rpe: 8 })],
      now
    );
    expect(optimal.status).toBe('optimal');
    expect(optimal.ratio).toBe(1);

    // Elevated: acute = 700, chronicTotal = 1900 -> chronicWeekly = 475 -> ratio = 1.47
    expect(
      calculateAcwr([...baseline, makeSession({ id: 'w1', date: '2026-12-05', durationMinutes: 100, rpe: 7 })], now)
        .status
    ).toBe('elevated');

    // High: acute = 1000, chronicTotal = 2200 -> chronicWeekly = 550 -> ratio = 1.82
    expect(
      calculateAcwr([...baseline, makeSession({ id: 'w1', date: '2026-12-05', durationMinutes: 100, rpe: 10 })], now)
        .status
    ).toBe('high');
  });

  it('computes current week progress, sparring stats, and weekly session groups', () => {
    const sessions = [
      makeSession({
        id: 's1',
        date: '2026-12-06',
        durationMinutes: 90,
        rpe: 8,
        sparringRounds: 5,
        roundDurationMinutes: 5,
      }),
      makeSession({ id: 's2', date: '2026-12-03', durationMinutes: 60, rpe: 6 }),
      makeSession({
        id: 's3',
        date: '2026-11-26',
        durationMinutes: 75,
        rpe: 7,
        sparringRounds: 6,
        roundDurationMinutes: 3,
      }),
    ];

    const weekProg = getCurrentWeekProgress(sessions, now);
    expect(weekProg.weekStart).toBe('2026-11-30');
    expect(weekProg.sessions).toBe(2);
    expect(weekProg.minutes).toBe(150);
    expect(weekProg.load).toBe(90 * 8 + 60 * 6);

    const sparring = getSparringStats(sessions);
    expect(sparring.totalRounds).toBe(11);
    expect(sparring.sparringSessions).toBe(2);

    const groups = groupSessionsByWeek(sessions);
    expect(groups).toHaveLength(2);
    expect(groups[0].weekStart).toBe('2026-11-30');
    expect(groups[0].sessions).toHaveLength(2);
    expect(groups[1].weekStart).toBe('2026-11-23');
    expect(groups[1].totalMinutes).toBe(75);
  });

  it('splits session minutes equally across selected topics in getTopicDistribution', () => {
    const topics = DEFAULT_TOPICS.slice(0, 3);
    const sessions = [
      makeSession({
        id: 'multi',
        durationMinutes: 90,
        topicIds: topics.map((t) => t.id),
      }),
    ];

    const dist = getTopicDistribution(sessions, topics);
    expect(dist.map((d) => d.sessionCount)).toEqual([1, 1, 1]);
    expect(dist.map((d) => d.minutes)).toEqual([30, 30, 30]);
  });

  it('calculates KPI deltas against previous range and detects proficiency nudges', () => {
    const sessions = [
      makeSession({ id: 'cur-1', date: '2026-12-06', durationMinutes: 90, rpe: 8, techniqueIds: ['tech-jab'] }),
      makeSession({ id: 'cur-2', date: '2026-12-04', durationMinutes: 60, rpe: 8, techniqueIds: ['tech-jab'] }),
      makeSession({ id: 'cur-3', date: '2026-12-02', durationMinutes: 60, rpe: 7, techniqueIds: ['tech-jab'] }),
      makeSession({ id: 'cur-4', date: '2026-12-01', durationMinutes: 30, rpe: 5, techniqueIds: ['tech-jab'] }),
      makeSession({ id: 'prev-1', date: '2026-11-26', durationMinutes: 60, rpe: 6, techniqueIds: ['tech-jab'] }),
      makeSession({ id: 'prev-2', date: '2026-11-24', durationMinutes: 60, rpe: 6, techniqueIds: ['tech-jab'] }),
    ];

    const curFiltered = filterSessionsByRange(sessions, '7d', now);
    const prevFiltered = filterSessionsByPreviousRange(sessions, '7d', now);
    const curKpi = calculateKpis(sessions, curFiltered, now);
    const prevKpi = prevFiltered ? calculateKpis(sessions, prevFiltered, now) : null;

    const deltas = calculateKpiDeltas(curKpi, prevKpi);
    expect(deltas).not.toBeNull();
    expect(deltas?.sessionCountPct).toBe(100);
    expect(deltas?.totalMinutesPct).toBe(100);
    expect(deltas?.totalLoadPct).toBe(146);
    expect(deltas?.avgRpeDiff).toBe(1);

    const zeroLoadDeltas = calculateKpiDeltas(curKpi, {
      ...prevKpi!,
      totalMinutes: 0,
      totalLoad: 0,
      avgRpe: 0,
    });
    expect(zeroLoadDeltas?.totalLoadPct).toBeNull();
    expect(zeroLoadDeltas?.totalMinutesPct).toBeNull();
    expect(zeroLoadDeltas?.avgRpeDiff).toBeNull();

    const jabTech = {
      ...DEFAULT_TECHNIQUES[0],
      id: 'tech-jab',
      proficiency: 'learning' as const,
      stanceAware: false,
      stances: undefined,
    };
    const techStats = getTechniqueStats(sessions, curFiltered, [jabTech], DEFAULT_TOPICS, now);
    const nudges = getProficiencyNudges(techStats, {});
    expect(nudges).toHaveLength(1);
    expect(nudges[0].suggestedLevel).toBe('drilling');

    expect(getProficiencyNudges(techStats, { 'tech-jab': 'learning' })).toHaveLength(0);

    // Stance-aware techniques are excluded from automatic proficiency nudges
    const stanceAwareTech = {
      ...DEFAULT_TECHNIQUES[0],
      id: 'tech-jab',
      stanceAware: true,
      stances: {
        orthodox: { proficiency: 'learning' as const, notes: '' },
        southpaw: { proficiency: 'learning' as const, notes: '' },
      },
    };
    const stanceStats = getTechniqueStats(
      sessions,
      curFiltered,
      [stanceAwareTech],
      DEFAULT_TOPICS,
      now
    );
    expect(getProficiencyNudges(stanceStats, {})).toHaveLength(0);
  });

  it('computes active focus note with staleness, dismissal, and custom override', () => {
    const s1 = makeSession({
      id: 's1',
      date: '2026-12-05',
      createdAt: '2026-12-05T18:00:00.000Z',
      nextFocus: 'Pidä etukäsi ylhäällä',
    });

    // Active when fresh
    const active = getActiveFocusNote([s1], {}, now);
    expect(active).toEqual({
      text: 'Pidä etukäsi ylhäällä',
      source: 'session',
      date: '2026-12-05',
      sessionId: 's1',
    });

    // Hidden when dismissed
    expect(getActiveFocusNote([s1], { dismissedFocusSessionId: 's1' }, now)).toBeNull();

    // Hidden when >= 3 newer sessions logged after it
    const newer = [
      makeSession({ id: 'n1', date: '2026-12-06', createdAt: '2026-12-06T10:00:00.000Z' }),
      makeSession({ id: 'n2', date: '2026-12-06', createdAt: '2026-12-06T11:00:00.000Z' }),
      makeSession({ id: 'n3', date: '2026-12-06', createdAt: '2026-12-06T12:00:00.000Z' }),
    ];
    expect(getActiveFocusNote([...newer, s1], {}, now)).toBeNull();

    // Hidden when > 14 days old
    const oldSession = makeSession({
      id: 'old',
      date: '2026-11-15',
      createdAt: '2026-11-15T18:00:00.000Z',
      nextFocus: 'Vanha focus',
    });
    expect(getActiveFocusNote([oldSession], {}, now)).toBeNull();

    // Newer custom note overrides older session focus
    const withCustom = getActiveFocusNote(
      [s1],
      {
        customFocusNote: 'Oma focus salimatkalta',
        customFocusUpdatedAt: '2026-12-06T09:00:00.000Z',
      },
      now
    );
    expect(withCustom?.source).toBe('custom');
    expect(withCustom?.text).toBe('Oma focus salimatkalta');

    // Newer session nextFocus overrides older custom note
    const s2 = makeSession({
      id: 's2',
      date: '2026-12-06',
      createdAt: '2026-12-06T18:00:00.000Z',
      nextFocus: 'Uusi treenifocus',
    });
    const overriddenBySession = getActiveFocusNote(
      [s1, s2],
      {
        customFocusNote: 'Oma focus salimatkalta',
        customFocusUpdatedAt: '2026-12-06T09:00:00.000Z',
      },
      now
    );
    expect(overriddenBySession?.source).toBe('session');
    expect(overriddenBySession?.text).toBe('Uusi treenifocus');
  });

  it('computes 28-day ACWR trend and RPE-based 12-week heatmap levels', () => {
    const sessions = [
      makeSession({ id: 's1', date: '2026-12-06', durationMinutes: 60, rpe: 9 }), // load 540, maxRpe 9 -> rpeLevel 4
      makeSession({ id: 's2', date: '2026-11-29', durationMinutes: 50, rpe: 6 }), // load 300, maxRpe 6 -> rpeLevel 2
      makeSession({ id: 's3', date: '2026-11-22', durationMinutes: 40, rpe: 4 }), // load 160, maxRpe 4 -> rpeLevel 1
      makeSession({ id: 's4', date: '2026-11-15', durationMinutes: 60, rpe: 8 }), // load 480, maxRpe 8 -> rpeLevel 3
    ];

    const trend = getAcwrTrend(sessions, 28, now);
    expect(trend).toHaveLength(28);
    const latest = trend[trend.length - 1];
    expect(latest.date).toBe('2026-12-06');
    expect(latest.acuteLoad).toBe(540);
    expect(latest.chronicLoad).toBe(Math.round((540 + 300 + 160 + 480) / 4));
    expect(latest.ratio).toBe(Math.round((540 / latest.chronicLoad) * 100) / 100);

    const hm12 = getHeatmapData(sessions, 12, now);
    expect(hm12).toHaveLength(12);
    const allCells = hm12.flatMap((w) => w.cells);
    expect(allCells.find((c) => c.date === '2026-12-06')?.rpeLevel).toBe(4);
    expect(allCells.find((c) => c.date === '2026-11-29')?.rpeLevel).toBe(2);
    expect(allCells.find((c) => c.date === '2026-11-22')?.rpeLevel).toBe(1);
    expect(allCells.find((c) => c.date === '2026-11-15')?.rpeLevel).toBe(3);
  });

  it('builds Monday-Sunday week days with local dates, future flags, and daily aggregation', () => {
    const wednesday = new Date(2026, 11, 2); // 2026-12-02 (Ke)
    const sessions = [
      // Outside current week (prior Sunday & next Monday) -> excluded
      makeSession({ id: 'prev-sun', date: '2026-11-29', durationMinutes: 60, rpe: 9 }),
      makeSession({ id: 'next-mon', date: '2026-12-07', durationMinutes: 60, rpe: 9 }),
      // Monday: 2 sessions -> aggregate minutes, load, maxRpe
      makeSession({ id: 'mon-am', date: '2026-11-30', durationMinutes: 45, rpe: 6 }),
      makeSession({ id: 'mon-pm', date: '2026-11-30', durationMinutes: 75, rpe: 9 }),
      // Wednesday (today)
      makeSession({ id: 'wed', date: '2026-12-02', durationMinutes: 60, rpe: 7 }),
    ];

    const days = getCurrentWeekDays(sessions, wednesday);
    expect(days).toHaveLength(7);
    expect(days.map((d) => d.shortLabel)).toEqual(['Ma', 'Ti', 'Ke', 'To', 'Pe', 'La', 'Su']);
    expect(days[0]).toEqual({
      date: '2026-11-30',
      shortLabel: 'Ma',
      sessionCount: 2,
      minutes: 120,
      load: 45 * 6 + 75 * 9,
      maxRpe: 9,
      isToday: false,
      isFuture: false,
    });
    expect(days[1]).toMatchObject({
      date: '2026-12-01',
      shortLabel: 'Ti',
      sessionCount: 0,
      minutes: 0,
      load: 0,
      maxRpe: 0,
      isToday: false,
      isFuture: false,
    });
    expect(days[2]).toMatchObject({
      date: '2026-12-02',
      shortLabel: 'Ke',
      sessionCount: 1,
      minutes: 60,
      load: 420,
      maxRpe: 7,
      isToday: true,
      isFuture: false,
    });
    expect(days[3].isFuture).toBe(true);
    expect(days[6]).toMatchObject({
      date: '2026-12-06',
      shortLabel: 'Su',
      isToday: false,
      isFuture: true,
    });

    // When `now` is Sunday, Monday must still be Nov 30 and no days are future
    const sundayDays = getCurrentWeekDays(sessions, now);
    expect(sundayDays[0].date).toBe('2026-11-30');
    expect(sundayDays[6]).toMatchObject({
      date: '2026-12-06',
      shortLabel: 'Su',
      isToday: true,
      isFuture: false,
    });
    expect(sundayDays.some((d) => d.isFuture)).toBe(false);
  });

  it('computes rounded weekly avgRpe and null for empty weeks in getWeeklyLoadTrend', () => {
    const sessions = [
      // Current week (2026-11-30 .. 2026-12-06): 3 sessions, RPE 8 + 7 + 7 = 22 -> 7.3
      makeSession({ id: 'w0-1', date: '2026-12-06', durationMinutes: 60, rpe: 8 }),
      makeSession({ id: 'w0-2', date: '2026-12-04', durationMinutes: 45, rpe: 7 }),
      makeSession({ id: 'w0-3', date: '2026-12-01', durationMinutes: 30, rpe: 7 }),
      // 2 weeks prior (2026-11-16 .. 2026-11-22): 2 sessions, RPE 6 + 9 = 15 -> 7.5
      makeSession({ id: 'w2-1', date: '2026-11-20', durationMinutes: 50, rpe: 6 }),
      makeSession({ id: 'w2-2', date: '2026-11-18', durationMinutes: 50, rpe: 9 }),
    ];

    const trend = getWeeklyLoadTrend(sessions, 4, now);
    expect(trend).toHaveLength(4);
    expect(trend[0].sessions).toBe(0);
    expect(trend[0].avgRpe).toBeNull();
    expect(trend[1].avgRpe).toBe(7.5);
    expect(trend[2].sessions).toBe(0);
    expect(trend[2].avgRpe).toBeNull();
    expect(trend[3].sessions).toBe(3);
    expect(trend[3].avgRpe).toBe(7.3);
  });

  it('does not resurrect superseded customFocusNote after newer nextFocus expires', () => {
    const prefs = {
      ...createDefaultPreferences(),
      customFocusNote: 'Vanha muistiinpano',
      customFocusUpdatedAt: '2026-11-01T10:00:00.000Z',
    };
    const sessions = [
      makeSession({
        id: 'stale-focus',
        date: '2026-11-10', // > 14 days before 2026-12-06
        nextFocus: 'Uudempi focus',
        createdAt: '2026-11-10T18:00:00.000Z',
      }),
    ];
    expect(getActiveFocusNote(sessions, prefs, now)).toBeNull();
  });

  it('matches calculateAcwr ratio when chronicSum is not divisible by 4', () => {
    const sessions = [
      makeSession({ id: 'a1', date: '2026-12-05', durationMinutes: 16, rpe: 5 }), // 80
      makeSession({ id: 'c1', date: '2026-11-26', durationMinutes: 20, rpe: 5 }), // 100
      makeSession({ id: 'c2', date: '2026-11-20', durationMinutes: 20, rpe: 6 }), // 120
      makeSession({ id: 'c3', date: '2026-11-15', durationMinutes: 17, rpe: 6 }), // 102 -> total 402
    ];
    const acwr = calculateAcwr(sessions, now);
    const trend = getAcwrTrend(sessions, 7, now);
    expect(acwr.ratio).not.toBeNull();
    expect(trend[trend.length - 1].ratio).toBe(acwr.ratio);
  });

  it('compares +00:00 and .000Z timestamps numerically in getActiveFocusNote', () => {
    const prefs = {
      ...createDefaultPreferences(),
      customFocusNote: 'Oma fokus',
      customFocusUpdatedAt: '2026-12-06T12:00:00+00:00',
    };
    const sessions = [
      makeSession({
        id: 'older-z',
        date: '2026-12-06',
        nextFocus: 'Vanha treenifokus',
        createdAt: '2026-12-06T11:59:59.000Z',
      }),
    ];
    expect(getActiveFocusNote(sessions, prefs, now)?.source).toBe('custom');
  });

  it('excludes future-dated sessions from rolling 7d/30d/90d ranges while keeping them in all', () => {
    const sessions = [
      makeSession({ id: 'past', date: '2026-12-05' }),
      makeSession({ id: 'future', date: '2026-12-10' }),
    ];
    expect(filterSessionsByRange(sessions, '7d', now).map((s) => s.id)).toEqual(['past']);
    expect(filterSessionsByRange(sessions, '30d', now).map((s) => s.id)).toEqual(['past']);
    expect(filterSessionsByRange(sessions, '90d', now).map((s) => s.id)).toEqual(['past']);
    expect(filterSessionsByRange(sessions, 'all', now).map((s) => s.id)).toEqual(['past', 'future']);
  });
});
