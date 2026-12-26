import {
  PROFICIENCY_ORDER,
  ProficiencyLevel,
  SessionType,
  Technique,
  TimeRange,
  Topic,
  TrainingSession,
  UserPreferences,
} from '../types/training';
import { isStanceAware } from './stance';

export const RUSTY_THRESHOLD_DAYS = 21;
export const FOCUS_STALE_DAYS = 14;
export const FOCUS_STALE_AFTER_SESSIONS = 3;

export function getSessionLoad(session: Pick<TrainingSession, 'durationMinutes' | 'rpe'>): number {
  return session.durationMinutes * session.rpe;
}

const DECIMAL_FORMATTERS = new Map<number, Intl.NumberFormat>();
const FI_DATE_FORMATTER = new Intl.DateTimeFormat('fi-FI', {
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
});
const FI_DATE_NO_YEAR_FORMATTER = new Intl.DateTimeFormat('fi-FI', {
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
});

export function formatDecimalFi(value: number, fractionDigits = 1): string {
  let formatter = DECIMAL_FORMATTERS.get(fractionDigits);
  if (!formatter) {
    formatter = new Intl.NumberFormat('fi-FI', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    DECIMAL_FORMATTERS.set(fractionDigits, formatter);
  }
  return formatter.format(value);
}

export function formatFiDate(dateStr: string, includeYear = true): string {
  const date = parseISODate(dateStr);
  return includeYear ? FI_DATE_FORMATTER.format(date) : FI_DATE_NO_YEAR_FORMATTER.format(date);
}

export function formatDurationHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseISODate(dateStr: string): Date {
  // Fast integer parse for standard YYYY-MM-DD strings without split/map allocations
  if (dateStr.length >= 10 && dateStr.charCodeAt(4) === 45 && dateStr.charCodeAt(7) === 45) {
    const year =
      (dateStr.charCodeAt(0) - 48) * 1000 +
      (dateStr.charCodeAt(1) - 48) * 100 +
      (dateStr.charCodeAt(2) - 48) * 10 +
      (dateStr.charCodeAt(3) - 48);
    const month = (dateStr.charCodeAt(5) - 48) * 10 + (dateStr.charCodeAt(6) - 48);
    const day = (dateStr.charCodeAt(8) - 48) * 10 + (dateStr.charCodeAt(9) - 48);
    if (year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(year, month - 1, day);
    }
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

function isoDateToDayIndex(dateStr: string): number {
  if (dateStr.length >= 10 && dateStr.charCodeAt(4) === 45 && dateStr.charCodeAt(7) === 45) {
    const year =
      (dateStr.charCodeAt(0) - 48) * 1000 +
      (dateStr.charCodeAt(1) - 48) * 100 +
      (dateStr.charCodeAt(2) - 48) * 10 +
      (dateStr.charCodeAt(3) - 48);
    const month = (dateStr.charCodeAt(5) - 48) * 10 + (dateStr.charCodeAt(6) - 48);
    const day = (dateStr.charCodeAt(8) - 48) * 10 + (dateStr.charCodeAt(9) - 48);
    if (year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
    }
  }
  const d = parseISODate(dateStr);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

function dateToDayIndex(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function diffDays(earlierStr: string, laterDate: Date): number {
  return dateToDayIndex(laterDate) - isoDateToDayIndex(earlierStr);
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
  const todayIso = toISODate(now);
  return sessions.filter((s) => s.date >= cutoff && s.date <= todayIso);
}

export interface KpiStats {
  sessionCount: number;
  totalMinutes: number;
  avgRpe: number;
  totalLoad: number;
  currentWeekStreak: number;
}

export function filterSessionsByPreviousRange(
  sessions: TrainingSession[],
  range: TimeRange,
  now: Date = new Date()
): TrainingSession[] | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const prevEndIso = toISODate(addDays(now, -days));
  const prevStartIso = toISODate(addDays(now, -(days * 2 - 1)));
  return sessions.filter((s) => s.date >= prevStartIso && s.date <= prevEndIso);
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
    totalLoad += getSessionLoad(s);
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
    const validTopicIds = Array.from(new Set(session.topicIds)).filter((tid) => counts.has(tid));
    if (validTopicIds.length === 0) continue;
    const sharedMinutes = session.durationMinutes / validTopicIds.length;
    for (const tid of validTopicIds) {
      const entry = counts.get(tid);
      if (entry) {
        entry.sessionCount += 1;
        entry.minutes += sharedMinutes;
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
      minutes: Math.round(entry.minutes),
    };
  });
}

export interface KpiDeltas {
  sessionCountPct: number | null;
  totalMinutesPct: number | null;
  totalLoadPct: number | null;
  avgRpeDiff: number | null;
  previousSessionCount: number;
}

export function calculateKpiDeltas(
  current: KpiStats,
  previous: KpiStats | null
): KpiDeltas | null {
  if (!previous || previous.sessionCount === 0) {
    return null;
  }

  const sessionCountPct = Math.round(
    ((current.sessionCount - previous.sessionCount) / previous.sessionCount) * 100
  );
  const totalMinutesPct =
    previous.totalMinutes > 0
      ? Math.round(((current.totalMinutes - previous.totalMinutes) / previous.totalMinutes) * 100)
      : null;
  const totalLoadPct =
    previous.totalLoad > 0
      ? Math.round(((current.totalLoad - previous.totalLoad) / previous.totalLoad) * 100)
      : null;
  const avgRpeDiff =
    current.avgRpe > 0 && previous.avgRpe > 0
      ? Math.round((current.avgRpe - previous.avgRpe) * 10) / 10
      : null;

  return {
    sessionCountPct,
    totalMinutesPct,
    totalLoadPct,
    avgRpeDiff,
    previousSessionCount: previous.sessionCount,
  };
}

export interface ProficiencyNudge {
  technique: Technique;
  topic: Topic | undefined;
  currentLevel: ProficiencyLevel;
  suggestedLevel: ProficiencyLevel;
  totalCount: number;
}

const NEXT_PROFICIENCY_THRESHOLD: Partial<
  Record<ProficiencyLevel, { next: ProficiencyLevel; minSessions: number }>
> = {
  learning: { next: 'drilling', minSessions: 5 },
  drilling: { next: 'sparring_ready', minSessions: 12 },
  sparring_ready: { next: 'go_to', minSessions: 25 },
};

export function getProficiencyNudges(
  techStats: TechniqueStat[],
  dismissed: Record<string, ProficiencyLevel> = {}
): ProficiencyNudge[] {
  const nudges: ProficiencyNudge[] = [];

  for (const stat of techStats) {
    if (isStanceAware(stat.technique)) continue;
    const rule = NEXT_PROFICIENCY_THRESHOLD[stat.technique.proficiency];
    if (!rule) continue;
    if (stat.totalCount < rule.minSessions) continue;
    if (dismissed[stat.technique.id] === stat.technique.proficiency) continue;

    nudges.push({
      technique: stat.technique,
      topic: stat.topic,
      currentLevel: stat.technique.proficiency,
      suggestedLevel: rule.next,
      totalCount: stat.totalCount,
    });
  }

  return nudges.sort((a, b) => b.totalCount - a.totalCount).slice(0, 2);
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
  avgRpe: number | null;
  technique: number;
  drill: number;
  sparring: number;
  conditioning: number;
  gym: number;
  other: number;
}

export function getWeeklyLoadTrend(
  sessions: TrainingSession[],
  weeks: number = 8,
  now: Date = new Date()
): WeeklyTrendPoint[] {
  const currentMonday = getWeekStartMonday(now);
  const buckets = new Map<string, WeeklyTrendPoint>();
  const rpeSums = new Map<string, number>();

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
      avgRpe: null,
      technique: 0,
      drill: 0,
      sparring: 0,
      conditioning: 0,
      gym: 0,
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
    rpeSums.set(mondayKey, (rpeSums.get(mondayKey) ?? 0) + session.rpe);
    for (const st of session.sessionTypes) {
      bucket[st] += 1;
    }
  }

  for (const bucket of buckets.values()) {
    bucket.avgRpe =
      bucket.sessions > 0
        ? Math.round(((rpeSums.get(bucket.weekStart) ?? 0) / bucket.sessions) * 10) / 10
        : null;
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
  const types: SessionType[] = ['technique', 'drill', 'sparring', 'conditioning', 'gym', 'other'];
  const counts: Record<SessionType, number> = {
    technique: 0,
    drill: 0,
    sparring: 0,
    conditioning: 0,
    gym: 0,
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
  maxRpe: number;
  rpeLevel: 0 | 1 | 2 | 3 | 4;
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

  const dayMap = new Map<string, { count: number; minutes: number; load: number; maxRpe: number }>();
  for (const session of sessions) {
    const prev = dayMap.get(session.date) ?? { count: 0, minutes: 0, load: 0, maxRpe: 0 };
    dayMap.set(session.date, {
      count: prev.count + 1,
      minutes: prev.minutes + session.durationMinutes,
      load: prev.load + session.durationMinutes * session.rpe,
      maxRpe: Math.max(prev.maxRpe, session.rpe),
    });
  }

  const result: HeatmapWeek[] = [];
  for (let w = 0; w < weeks; w++) {
    const weekMonday = addDays(startMonday, w * 7);
    const cells: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      const cellDate = addDays(weekMonday, d);
      const dateStr = toISODate(cellDate);
      const entry = dayMap.get(dateStr) ?? { count: 0, minutes: 0, load: 0, maxRpe: 0 };
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (entry.count > 0) {
        if (entry.load >= 900) level = 4;
        else if (entry.load >= 550) level = 3;
        else if (entry.load >= 300) level = 2;
        else level = 1;
      }

      let rpeLevel: 0 | 1 | 2 | 3 | 4 = 0;
      if (entry.count > 0) {
        if (entry.maxRpe >= 9) rpeLevel = 4;
        else if (entry.maxRpe >= 7) rpeLevel = 3;
        else if (entry.maxRpe >= 5) rpeLevel = 2;
        else rpeLevel = 1;
      }

      cells.push({
        date: dateStr,
        count: entry.count,
        minutes: entry.minutes,
        load: entry.load,
        level,
        maxRpe: entry.maxRpe,
        rpeLevel,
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

export type AcwrStatus = 'insufficient' | 'low' | 'optimal' | 'elevated' | 'high';

export interface AcwrResult {
  ratio: number | null;
  acuteLoad: number;
  chronicWeeklyLoad: number;
  status: AcwrStatus;
}

export function calculateAcwr(
  sessions: TrainingSession[],
  now: Date = new Date()
): AcwrResult {
  let acuteLoad = 0;
  let chronicTotal = 0;
  let maxDiffDays = -1;
  let sessionsIn28d = 0;

  for (const s of sessions) {
    const daysAgo = diffDays(s.date, now);
    if (daysAgo < 0) continue;
    if (daysAgo > maxDiffDays) {
      maxDiffDays = daysAgo;
    }
    const load = getSessionLoad(s);
    if (daysAgo <= 6) {
      acuteLoad += load;
    }
    if (daysAgo <= 27) {
      chronicTotal += load;
      sessionsIn28d += 1;
    }
  }

  const chronicWeeklyLoad = chronicTotal / 4;
  if (maxDiffDays < 13 || sessionsIn28d < 4 || chronicWeeklyLoad <= 0) {
    return {
      ratio: null,
      acuteLoad,
      chronicWeeklyLoad: Math.round(chronicWeeklyLoad),
      status: 'insufficient',
    };
  }

  const ratio = Math.round((acuteLoad / chronicWeeklyLoad) * 100) / 100;
  let status: AcwrStatus;
  if (ratio < 0.8) status = 'low';
  else if (ratio <= 1.3) status = 'optimal';
  else if (ratio <= 1.5) status = 'elevated';
  else status = 'high';

  return {
    ratio,
    acuteLoad,
    chronicWeeklyLoad: Math.round(chronicWeeklyLoad),
    status,
  };
}

export interface AcwrTrendPoint {
  date: string;
  label: string;
  acuteLoad: number;
  chronicLoad: number;
  ratio: number | null;
}

export function getAcwrTrend(
  sessions: TrainingSession[],
  days: number = 28,
  now: Date = new Date()
): AcwrTrendPoint[] {
  const dailyLoadMap = new Map<string, number>();
  for (const s of sessions) {
    dailyLoadMap.set(s.date, (dailyLoadMap.get(s.date) ?? 0) + getSessionLoad(s));
  }

  // Build one contiguous array of (days + 27) daily loads for O(days) sliding-window sums
  const lookback = 27;
  const totalSpan = days + lookback;
  const loads = new Float64Array(totalSpan);
  const startDate = addDays(now, -(totalSpan - 1));
  const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

  const labels: string[] = new Array(days);
  const dates: string[] = new Array(days);

  for (let i = 0; i < totalSpan; i += 1) {
    const iso = toISODate(cursor);
    loads[i] = dailyLoadMap.get(iso) ?? 0;
    if (i >= lookback) {
      const outIdx = i - lookback;
      dates[outIdx] = iso;
      labels[outIdx] = `${cursor.getDate()}.${cursor.getMonth() + 1}.`;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  let acuteSum = 0;
  let chronicSum = 0;
  for (let i = 0; i < lookback; i += 1) {
    chronicSum += loads[i];
    if (i >= lookback - 6) {
      acuteSum += loads[i];
    }
  }

  const points: AcwrTrendPoint[] = new Array(days);
  for (let outIdx = 0; outIdx < days; outIdx += 1) {
    const idx = lookback + outIdx;
    const entering = loads[idx];
    acuteSum += entering;
    chronicSum += entering;

    const chronicWeekly = chronicSum / 4;
    const chronicLoad = Math.round(chronicWeekly);
    const ratio = chronicWeekly > 0 ? Math.round((acuteSum / chronicWeekly) * 100) / 100 : null;

    points[outIdx] = {
      date: dates[outIdx],
      label: labels[outIdx],
      acuteLoad: acuteSum,
      chronicLoad,
      ratio,
    };

    acuteSum -= loads[idx - 6];
    chronicSum -= loads[idx - 27];
  }

  return points;
}

export interface WeekProgress {
  weekStart: string;
  sessions: number;
  minutes: number;
  load: number;
}

export function getCurrentWeekProgress(
  sessions: TrainingSession[],
  now: Date = new Date()
): WeekProgress {
  const monday = getWeekStartMonday(now);
  const currentMondayKey = toISODate(monday);
  const weekEndKey = toISODate(addDays(monday, 6));
  let count = 0;
  let minutes = 0;
  let load = 0;

  for (const s of sessions) {
    if (s.date >= currentMondayKey && s.date <= weekEndKey) {
      count += 1;
      minutes += s.durationMinutes;
      load += getSessionLoad(s);
    }
  }

  return {
    weekStart: currentMondayKey,
    sessions: count,
    minutes,
    load,
  };
}

const WEEKDAY_SHORT_FI = ['Ma', 'Ti', 'Ke', 'To', 'Pe', 'La', 'Su'] as const;

export interface WeekDayActivity {
  date: string;
  shortLabel: string;
  sessionCount: number;
  minutes: number;
  load: number;
  maxRpe: number;
  isToday: boolean;
  isFuture: boolean;
}

/** Returns Monday–Sunday daily training activity for the calendar week containing `now`. */
export function getCurrentWeekDays(
  sessions: TrainingSession[],
  now: Date = new Date()
): WeekDayActivity[] {
  const todayIso = toISODate(now);
  const monday = getWeekStartMonday(now);
  const weekStartIso = toISODate(monday);
  const weekEndIso = toISODate(addDays(monday, 6));

  const byDate = new Map<
    string,
    { sessionCount: number; minutes: number; load: number; maxRpe: number }
  >();

  for (const s of sessions) {
    if (s.date < weekStartIso || s.date > weekEndIso) continue;
    const existing = byDate.get(s.date);
    const sessionLoad = getSessionLoad(s);
    if (existing) {
      existing.sessionCount += 1;
      existing.minutes += s.durationMinutes;
      existing.load += sessionLoad;
      existing.maxRpe = Math.max(existing.maxRpe, s.rpe);
    } else {
      byDate.set(s.date, {
        sessionCount: 1,
        minutes: s.durationMinutes,
        load: sessionLoad,
        maxRpe: s.rpe,
      });
    }
  }

  return WEEKDAY_SHORT_FI.map((shortLabel, index) => {
    const dateIso = toISODate(addDays(monday, index));
    const stats = byDate.get(dateIso);
    return {
      date: dateIso,
      shortLabel,
      sessionCount: stats?.sessionCount ?? 0,
      minutes: stats?.minutes ?? 0,
      load: stats?.load ?? 0,
      maxRpe: stats?.maxRpe ?? 0,
      isToday: dateIso === todayIso,
      isFuture: dateIso > todayIso,
    };
  });
}

export interface SparringStats {
  totalRounds: number;
  sparringSessions: number;
}

export function getSparringStats(sessions: TrainingSession[]): SparringStats {
  let totalRounds = 0;
  let sparringSessions = 0;

  for (const s of sessions) {
    if (typeof s.sparringRounds === 'number' && s.sparringRounds > 0) {
      totalRounds += s.sparringRounds;
      sparringSessions += 1;
    }
  }

  return { totalRounds, sparringSessions };
}

export function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export interface WeeklySessionGroup {
  weekStart: string;
  weekNumber: number;
  rangeLabel: string;
  sessions: TrainingSession[];
  totalMinutes: number;
  totalLoad: number;
}

export function groupSessionsByWeek(sessions: TrainingSession[]): WeeklySessionGroup[] {
  const sorted = [...sessions].sort((a, b) =>
    b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
  );

  const groups = new Map<string, WeeklySessionGroup>();

  for (const s of sorted) {
    const monday = getWeekStartMonday(parseISODate(s.date));
    const weekStart = toISODate(monday);
    let group = groups.get(weekStart);

    if (!group) {
      const sunday = addDays(monday, 6);
      const rangeLabel = `${monday.getDate()}.${monday.getMonth() + 1}.–${sunday.getDate()}.${sunday.getMonth() + 1}.`;
      group = {
        weekStart,
        weekNumber: getISOWeekNumber(monday),
        rangeLabel,
        sessions: [],
        totalMinutes: 0,
        totalLoad: 0,
      };
      groups.set(weekStart, group);
    }

    group.sessions.push(s);
    group.totalMinutes += s.durationMinutes;
    group.totalLoad += getSessionLoad(s);
  }

  return Array.from(groups.values());
}

export interface ActiveFocusNote {
  text: string;
  source: 'custom' | 'session';
  date?: string;
  sessionId?: string;
}

function isNewerSession(a: TrainingSession, b: TrainingSession): boolean {
  if (a.date !== b.date) return a.date > b.date;
  return a.createdAt > b.createdAt;
}

export function getLatestSessionWithFocusId(sessions: TrainingSession[]): string | undefined {
  let latest: TrainingSession | undefined;
  for (const s of sessions) {
    if (!s.nextFocus || s.nextFocus.trim().length === 0) continue;
    if (!latest || isNewerSession(s, latest)) {
      latest = s;
    }
  }
  return latest?.id;
}

export function getActiveFocusNote(
  sessions: TrainingSession[],
  preferences: Pick<
    UserPreferences,
    'customFocusNote' | 'customFocusUpdatedAt' | 'dismissedFocusSessionId'
  >,
  now: Date = new Date()
): ActiveFocusNote | null {
  let hit: TrainingSession | null = null;
  for (const s of sessions) {
    if (!s.nextFocus || s.nextFocus.trim().length === 0) continue;
    if (!hit || isNewerSession(s, hit)) {
      hit = s;
    }
  }

  let newerSessionsCount = 0;
  if (hit) {
    for (const s of sessions) {
      if (s !== hit && isNewerSession(s, hit)) {
        newerSessionsCount += 1;
        if (newerSessionsCount >= FOCUS_STALE_AFTER_SESSIONS) break;
      }
    }
  }

  const isSessionFocusActive = Boolean(
    hit &&
      preferences.dismissedFocusSessionId !== hit.id &&
      newerSessionsCount < FOCUS_STALE_AFTER_SESSIONS &&
      diffDays(hit.date, now) <= FOCUS_STALE_DAYS
  );

  const customTs = preferences.customFocusUpdatedAt
    ? Date.parse(preferences.customFocusUpdatedAt)
    : Number.NaN;
  const hitTs = hit ? Date.parse(hit.createdAt) : Number.NaN;
  const isCustomSuperseded = Boolean(
    hit &&
      (Number.isFinite(customTs) && Number.isFinite(hitTs)
        ? customTs < hitTs
        : (preferences.customFocusUpdatedAt ?? '') < hit.createdAt)
  );
  const customText = preferences.customFocusNote?.trim() ?? '';
  if (customText && !isCustomSuperseded) {
    let customDate: string | undefined;
    if (preferences.customFocusUpdatedAt) {
      const parsed = new Date(preferences.customFocusUpdatedAt);
      if (Number.isFinite(parsed.getTime())) {
        customDate = toISODate(parsed);
      }
    }
    return {
      text: customText,
      source: 'custom',
      ...(customDate ? { date: customDate } : {}),
    };
  }

  if (isSessionFocusActive && hit && hit.nextFocus) {
    return {
      text: hit.nextFocus.trim(),
      source: 'session',
      date: hit.date,
      sessionId: hit.id,
    };
  }

  return null;
}
