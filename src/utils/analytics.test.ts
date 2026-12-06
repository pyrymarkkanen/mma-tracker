import { describe, expect, it } from 'vitest';
import { createDemoAppData, DEFAULT_TECHNIQUES, DEFAULT_TOPICS } from '../data/defaultSeed';
import { TrainingSession } from '../types/training';
import {
  calculateKpis,
  calculateWeekStreak,
  filterSessionsByRange,
  getHeatmapData,
  getSessionTypeBreakdown,
  getTechniqueStats,
  getTopicDistribution,
  getWeeklyLoadTrend,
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
  };
}

describe('analytics', () => {
  const now = new Date(2026, 11, 6); // 2026-12-06 (Sunday)

  it('formats local ISO dates without UTC drift', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toISODate(now)).toBe('2026-12-06');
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
});
