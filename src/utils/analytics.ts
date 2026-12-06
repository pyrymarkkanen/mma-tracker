import {
  PROFICIENCY_ORDER,
  SessionType,
  Technique,
  TimeRange,
  Topic,
  TrainingSession,
} from '../types/training';

export const RUSTY_THRESHOLD_DAYS = 21;

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseISODate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function diffDays(earlierStr: string, laterDate: Date): number {
  const earlier = parseISODate(earlierStr);
  const later = new Date(laterDate.getFullYear(), laterDate.getMonth(), laterDate.getDate());
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((later.getTime() - earlier.getTime()) / msPerDay);
}

export function getWeekStartMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfWeek = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

export function filterSessionsByRange(
  sessions: TrainingSession[],
  range: TimeRange,
  now: Date = new Date()
): TrainingSession[] {
  if (range === 'all') {
    return [...sessions];
  }
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const cutoff = toISODate(addDays(now, -(days - 1)));
  return sessions.filter((s) => s.date >= cutoff);
}

export interface KpiStats {
  sessionCount: number;
  totalMinutes: number;
  avgRpe: number;
  totalLoad: number;
  currentWeekStreak: number;
}

export function calculateWeekStreak(
  allSessions: TrainingSession[],
  now: Date = new Date()
): number {
  if (allSessions.length === 0) return 0;

  const activeWeeks = new Set<string>();
  for (const session of allSessions) {
    const monday = getWeekStartMonday(parseISODate(session.date));
    activeWeeks.add(toISODate(monday));
  }

  let cursorMonday = getWeekStartMonday(now);
  const currentWeekKey = toISODate(cursorMonday);

  // If the user hasn't trained yet this week, allow the streak to count from last week
  if (!activeWeeks.has(currentWeekKey)) {
    cursorMonday = addDays(cursorMonday, -7);
    if (!activeWeeks.has(toISODate(cursorMonday))) {
      return 0;
    }
  }

  let streak = 0;
  while (activeWeeks.has(toISODate(cursorMonday))) {
    streak += 1;
    cursorMonday = addDays(cursorMonday, -7);
  }
  return streak;
}

export function calculateKpis(
  allSessions: TrainingSession[],
  filteredSessions: TrainingSession[],
  now: Date = new Date()
): KpiStats {
  const sessionCount = filteredSessions.length;
  if (sessionCount === 0) {
    return {
      sessionCount: 0,
      totalMinutes: 0,
      avgRpe: 0,
      totalLoad: 0,
      currentWeekStreak: calculateWeekStreak(allSessions, now),
    };
  }

  let totalMinutes = 0;
  let totalRpe = 0;
  let totalLoad = 0;

  for (const s of filteredSessions) {
    totalMinutes += s.durationMinutes;
    totalRpe += s.rpe;
    totalLoad += s.durationMinutes * s.rpe;
  }

  return {
    sessionCount,
    totalMinutes,
    avgRpe: Math.round((totalRpe / sessionCount) * 10) / 10,
    totalLoad,
    currentWeekStreak: calculateWeekStreak(allSessions, now),
  };
}

export interface TopicDistributionItem {
  topicId: string;
  name: string;
  color: string;
  category: Topic['category'];
  sessionCount: number;
  minutes: number;
}

export function getTopicDistribution(
  sessions: TrainingSession[],
  topics: Topic[]
): TopicDistributionItem[] {
  const counts = new Map<string, { sessionCount: number; minutes: number }>();
  for (const topic of topics) {
    counts.set(topic.id, { sessionCount: 0, minutes: 0 });
  }

  for (const session of sessions) {
    const uniqueTopics = new Set(session.topicIds);
    for (const tid of uniqueTopics) {
      const entry = counts.get(tid);
      if (entry) {
        entry.sessionCount += 1;
        entry.minutes += session.durationMinutes;
      }
    }
  }

  return topics.map((t) => {
    const entry = counts.get(t.id) ?? { sessionCount: 0, minutes: 0 };
    return {
      topicId: t.id,
      name: t.name,
      color: t.color,
      category: t.category,
      sessionCount: entry.sessionCount,
      minutes: entry.minutes,
    };
  });
}

export interface TechniqueStat {
  technique: Technique;
  topic: Topic | undefined;
  countInRange: number;
  totalCount: number;
  lastPracticedDate: string | null;
  daysSinceLastPracticed: number | null;
  isRusty: boolean;
  proficiencyScore: number;
}

export function getTechniqueStats(
  allSessions: TrainingSession[],
  filteredSessions: TrainingSession[],
  techniques: Technique[],
  topics: Topic[],
  now: Date = new Date()
): TechniqueStat[] {
  const topicMap = new Map(topics.map((t) => [t.id, t]));
  const totalMap = new Map<string, { count: number; lastDate: string | null }>();
  const rangeMap = new Map<string, number>();

  for (const session of allSessions) {
    const uniqueTechs = new Set(session.techniqueIds);
    for (const techId of uniqueTechs) {
      const prev = totalMap.get(techId);
      const lastDate =
        prev?.lastDate && prev.lastDate > session.date ? prev.lastDate : session.date;
      totalMap.set(techId, {
        count: (prev?.count ?? 0) + 1,
        lastDate,
      });
    }
  }

  for (const session of filteredSessions) {
    const uniqueTechs = new Set(session.techniqueIds);
    for (const techId of uniqueTechs) {
      rangeMap.set(techId, (rangeMap.get(techId) ?? 0) + 1);
    }
  }

  return techniques.map((tech) => {
    const total = totalMap.get(tech.id);
    const lastDate = total?.lastDate ?? null;
    const daysSince = lastDate !== null ? Math.max(0, diffDays(lastDate, now)) : null;
    return {
      technique: tech,
      topic: topicMap.get(tech.topicId),
      countInRange: rangeMap.get(tech.id) ?? 0,
      totalCount: total?.count ?? 0,
      lastPracticedDate: lastDate,
      daysSinceLastPracticed: daysSince,
      isRusty: daysSince !== null && daysSince >= RUSTY_THRESHOLD_DAYS,
      proficiencyScore: PROFICIENCY_ORDER[tech.proficiency],
    };
  });
}

export interface WeeklyTrendPoint {
  weekStart: string;
  weekLabel: string;
  load: number;
  minutes: number;
  sessions: number;
  technique: number;
  drill: number;
  sparring: number;
  conditioning: number;
  other: number;
}

export function getWeeklyLoadTrend(
  sessions: TrainingSession[],
  weeks: number = 8,
  now: Date = new Date()
): WeeklyTrendPoint[] {
  const currentMonday = getWeekStartMonday(now);
  const buckets = new Map<string, WeeklyTrendPoint>();

  for (let i = weeks - 1; i >= 0; i--) {
    const monday = addDays(currentMonday, -i * 7);
    const key = toISODate(monday);
    const day = monday.getDate();
    const month = monday.getMonth() + 1;
    buckets.set(key, {
      weekStart: key,
      weekLabel: `${day}.${month}.`,
      load: 0,
      minutes: 0,
      sessions: 0,
      technique: 0,
      drill: 0,
      sparring: 0,
      conditioning: 0,
      other: 0,
    });
  }

  for (const session of sessions) {
    const mondayKey = toISODate(getWeekStartMonday(parseISODate(session.date)));
    const bucket = buckets.get(mondayKey);
    if (!bucket) continue;

    bucket.sessions += 1;
    bucket.minutes += session.durationMinutes;
    bucket.load += session.durationMinutes * session.rpe;
    for (const st of session.sessionTypes) {
      bucket[st] += 1;
    }
  }

  return Array.from(buckets.values());
}

export interface SessionTypeBreakdownItem {
  type: SessionType;
  count: number;
  percentage: number;
}

export function getSessionTypeBreakdown(
  sessions: TrainingSession[]
): SessionTypeBreakdownItem[] {
  const types: SessionType[] = ['technique', 'drill', 'sparring', 'conditioning', 'other'];
  const counts: Record<SessionType, number> = {
    technique: 0,
    drill: 0,
    sparring: 0,
    conditioning: 0,
    other: 0,
  };

  let totalTags = 0;
  for (const session of sessions) {
    for (const t of new Set(session.sessionTypes)) {
      counts[t] += 1;
      totalTags += 1;
    }
  }

  return types.map((type) => ({
    type,
    count: counts[type],
    percentage: totalTags > 0 ? Math.round((counts[type] / totalTags) * 100) : 0,
  }));
}

export interface HeatmapCell {
  date: string;
  count: number;
  minutes: number;
  load: number;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
}

export interface HeatmapWeek {
  weekStart: string;
  cells: HeatmapCell[];
}

export function getHeatmapData(
  sessions: TrainingSession[],
  weeks: number = 16,
  now: Date = new Date()
): HeatmapWeek[] {
  const todayStr = toISODate(now);
  const currentMonday = getWeekStartMonday(now);
  const startMonday = addDays(currentMonday, -(weeks - 1) * 7);

  const dayMap = new Map<string, { count: number; minutes: number; load: number }>();
  for (const session of sessions) {
    const prev = dayMap.get(session.date) ?? { count: 0, minutes: 0, load: 0 };
    dayMap.set(session.date, {
      count: prev.count + 1,
      minutes: prev.minutes + session.durationMinutes,
      load: prev.load + session.durationMinutes * session.rpe,
    });
  }

  const result: HeatmapWeek[] = [];
  for (let w = 0; w < weeks; w++) {
    const weekMonday = addDays(startMonday, w * 7);
    const cells: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      const cellDate = addDays(weekMonday, d);
      const dateStr = toISODate(cellDate);
      const entry = dayMap.get(dateStr) ?? { count: 0, minutes: 0, load: 0 };
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (entry.count > 0) {
        if (entry.load >= 900 || entry.count >= 2) level = 4;
        else if (entry.load >= 550) level = 3;
        else if (entry.load >= 300) level = 2;
        else level = 1;
      }

      cells.push({
        date: dateStr,
        count: entry.count,
        minutes: entry.minutes,
        load: entry.load,
        level,
        isFuture: dateStr > todayStr,
      });
    }
    result.push({
      weekStart: toISODate(weekMonday),
      cells,
    });
  }

  return result;
}
