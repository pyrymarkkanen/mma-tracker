import { UserPreferences, TrainingTemplate } from '../types/training';

export const PREFS_STORAGE_KEY = 'matlog_prefs_v1';

export const DEFAULT_TEMPLATES: TrainingTemplate[] = [
  {
    id: 'tpl-mma',
    name: 'MMA-treeni (90 min)',
    durationMinutes: 90,
    rpe: 8,
    sessionTypes: ['technique', 'sparring'],
    topicIds: ['topic-boxing', 'topic-takedowns'],
    sparringRounds: 5,
    roundDurationMinutes: 5,
  },
  {
    id: 'tpl-grappling',
    name: 'Lukkopaini / Matto (75 min)',
    durationMinutes: 75,
    rpe: 7,
    sessionTypes: ['technique', 'drill'],
    topicIds: ['topic-ground', 'topic-submissions'],
  },
  {
    id: 'tpl-conditioning',
    name: 'Fysiikka & Kunto (60 min)',
    durationMinutes: 60,
    rpe: 8,
    sessionTypes: ['conditioning'],
    topicIds: ['topic-conditioning'],
  },
];

export function createDefaultPreferences(): UserPreferences {
  return {
    weeklyGoalMode: 'sessions',
    weeklyGoalSessions: 3,
    weeklyGoalMinutes: 180,
    templates: DEFAULT_TEMPLATES.map((t) => ({
      ...t,
      sessionTypes: [...t.sessionTypes],
      topicIds: [...t.topicIds],
    })),
  };
}

export function loadPreferences(): UserPreferences {
  const defaults = createDefaultPreferences();
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserPreferences> | null;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const weeklyGoalMode = parsed.weeklyGoalMode === 'minutes' ? 'minutes' : 'sessions';
    const weeklyGoalSessions =
      typeof parsed.weeklyGoalSessions === 'number' && parsed.weeklyGoalSessions >= 1
        ? Math.min(21, Math.round(parsed.weeklyGoalSessions))
        : defaults.weeklyGoalSessions;
    const weeklyGoalMinutes =
      typeof parsed.weeklyGoalMinutes === 'number' && parsed.weeklyGoalMinutes >= 15
        ? Math.min(2400, Math.round(parsed.weeklyGoalMinutes))
        : defaults.weeklyGoalMinutes;

    const templates = Array.isArray(parsed.templates)
      ? parsed.templates.filter(
          (t): t is TrainingTemplate =>
            Boolean(t) &&
            typeof t === 'object' &&
            typeof t.id === 'string' &&
            typeof t.name === 'string' &&
            t.name.trim().length > 0 &&
            typeof t.durationMinutes === 'number' &&
            typeof t.rpe === 'number' &&
            Array.isArray(t.sessionTypes) &&
            Array.isArray(t.topicIds)
        )
      : defaults.templates;

    return {
      weeklyGoalMode,
      weeklyGoalSessions,
      weeklyGoalMinutes,
      templates,
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors in restricted browser modes
  }
}
