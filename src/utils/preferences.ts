import { DEFAULT_GYM_ROUTINES, DEFAULT_GYM_SETS } from '../data/gymExercises';
import {
  EquipmentType,
  GymExercise,
  GymRoutine,
  GymRoutineExercise,
  MuscleGroup,
  ProficiencyLevel,
  SessionType,
  TimerPreset,
  TimerSoundStyle,
  TrainingTemplate,
  UserPreferences,
} from '../types/training';
import { sanitizeGymWorkout } from './storage';

export const PREFS_STORAGE_KEY = 'reflexion_prefs_v1';
export const MAX_FOCUS_TECHNIQUES = 3;
export const MAX_PINNED_GYM_EXERCISES = 5;
export const DEFAULT_SESSION_DURATION = 60;
export const DEFAULT_SESSION_RPE = 7;

const VALID_SESSION_TYPES = new Set<SessionType>([
  'technique',
  'drill',
  'sparring',
  'conditioning',
  'gym',
  'other',
]);

const VALID_MUSCLE_GROUPS = new Set<MuscleGroup>([
  'legs',
  'chest',
  'back',
  'shoulders',
  'arms',
  'core',
  'full_body',
]);

const VALID_EQUIPMENT = new Set<EquipmentType>([
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'kettlebell',
  'bodyweight',
  'other',
]);

const VALID_PROFICIENCIES = new Set<ProficiencyLevel>([
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
]);

export const BUILTIN_TIMER_PRESETS: TimerPreset[] = [
  {
    id: 'mma',
    label: 'MMA (5 × 5:00)',
    rounds: 5,
    workSeconds: 300,
    restSeconds: 60,
    prepSeconds: 5,
    sessionTypes: ['sparring'],
    suggestedTopicId: 'topic-boxing',
    soundStyle: 'airhorn',
  },
  {
    id: 'boxing',
    label: 'Nyrkkeily (6 × 3:00)',
    rounds: 6,
    workSeconds: 180,
    restSeconds: 60,
    prepSeconds: 5,
    sessionTypes: ['sparring'],
    suggestedTopicId: 'topic-boxing',
    soundStyle: 'airhorn',
  },
  {
    id: 'bjj',
    label: 'BJJ / Paini (6 × 6:00)',
    rounds: 6,
    workSeconds: 360,
    restSeconds: 60,
    prepSeconds: 5,
    sessionTypes: ['sparring'],
    suggestedTopicId: 'topic-ground',
    soundStyle: 'airhorn',
  },
  {
    id: 'alactic',
    label: 'Alactic (4 × 8s, 90s lepo)',
    rounds: 4,
    workSeconds: 8,
    restSeconds: 90,
    prepSeconds: 5,
    sessionTypes: ['conditioning'],
    suggestedTopicId: 'topic-conditioning',
    soundStyle: 'digital',
  },
  {
    id: 'lactic',
    label: 'Lactic (6 × 60s, 60s lepo)',
    rounds: 6,
    workSeconds: 60,
    restSeconds: 60,
    prepSeconds: 5,
    sessionTypes: ['conditioning'],
    suggestedTopicId: 'topic-conditioning',
    soundStyle: 'digital',
  },
];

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
    defaultDurationMinutes: DEFAULT_SESSION_DURATION,
    defaultRpe: DEFAULT_SESSION_RPE,
    templates: DEFAULT_TEMPLATES.map((t) => ({
      ...t,
      sessionTypes: [...t.sessionTypes],
      topicIds: [...t.topicIds],
    })),
    focusTechniqueIds: [],
    customTimerPresets: [],
    dismissedProficiencyNudges: {},
    gymRoutines: DEFAULT_GYM_ROUTINES.map((r) => ({
      ...r,
      exercises: r.exercises.map((ex) => ({ ...ex })),
    })),
    customGymExercises: [],
    gymExerciseNotes: {},
    pinnedGymExerciseIds: [],
  };
}

function sanitizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
    )
  );
}

function sanitizeSessionTypes(raw: unknown, fallback: SessionType[] = ['technique']): SessionType[] {
  if (!Array.isArray(raw)) return fallback;
  const filtered = raw.filter((item): item is SessionType =>
    VALID_SESSION_TYPES.has(item as SessionType)
  );
  return filtered.length > 0 ? Array.from(new Set(filtered)) : fallback;
}

function sanitizeTemplates(raw: unknown, fallback: TrainingTemplate[]): TrainingTemplate[] {
  if (!Array.isArray(raw)) return fallback;
  const result: TrainingTemplate[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const t = item as Record<string, unknown>;
    if (
      typeof t.id !== 'string' ||
      !t.id.trim() ||
      typeof t.name !== 'string' ||
      !t.name.trim() ||
      typeof t.durationMinutes !== 'number' ||
      !Number.isFinite(t.durationMinutes) ||
      typeof t.rpe !== 'number' ||
      !Number.isFinite(t.rpe)
    ) {
      continue;
    }
    const techniqueIds = sanitizeStringArray(t.techniqueIds);
    const sparringRounds =
      typeof t.sparringRounds === 'number' &&
      Number.isFinite(t.sparringRounds) &&
      t.sparringRounds >= 1 &&
      t.sparringRounds <= 100
        ? Math.round(t.sparringRounds)
        : undefined;
    const roundDurationMinutes =
      typeof t.roundDurationMinutes === 'number' &&
      Number.isFinite(t.roundDurationMinutes) &&
      t.roundDurationMinutes >= 0.5 &&
      t.roundDurationMinutes <= 60
        ? Math.round(t.roundDurationMinutes * 10) / 10
        : undefined;

    const gymWorkout = sanitizeGymWorkout(t.gymWorkout);

    result.push({
      id: t.id.trim(),
      name: t.name.trim(),
      durationMinutes: Math.min(480, Math.max(5, Math.round(t.durationMinutes))),
      rpe: Math.min(10, Math.max(1, Math.round(t.rpe))),
      sessionTypes: sanitizeSessionTypes(t.sessionTypes),
      topicIds: sanitizeStringArray(t.topicIds),
      ...(techniqueIds.length > 0 ? { techniqueIds } : {}),
      ...(sparringRounds !== undefined ? { sparringRounds } : {}),
      ...(roundDurationMinutes !== undefined ? { roundDurationMinutes } : {}),
      ...(gymWorkout ? { gymWorkout } : {}),
    });
  }
  return result;
}

function sanitizeCustomTimerPresets(raw: unknown): TimerPreset[] {
  if (!Array.isArray(raw)) return [];
  const result: TimerPreset[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const p = item as Record<string, unknown>;
    if (
      typeof p.id !== 'string' ||
      !p.id.trim() ||
      typeof p.label !== 'string' ||
      !p.label.trim() ||
      typeof p.rounds !== 'number' ||
      !Number.isFinite(p.rounds) ||
      typeof p.workSeconds !== 'number' ||
      !Number.isFinite(p.workSeconds) ||
      typeof p.restSeconds !== 'number' ||
      !Number.isFinite(p.restSeconds)
    ) {
      continue;
    }
    const prepSeconds =
      typeof p.prepSeconds === 'number' && Number.isFinite(p.prepSeconds)
        ? Math.min(30, Math.max(0, Math.round(p.prepSeconds)))
        : 5;
    const suggestedTopicId =
      typeof p.suggestedTopicId === 'string' && p.suggestedTopicId.trim()
        ? p.suggestedTopicId.trim()
        : undefined;
    const rawStyle = p.soundStyle ?? p.roundEndSound;
    const soundStyle: TimerSoundStyle | undefined =
      rawStyle === 'airhorn'
        ? 'airhorn'
        : rawStyle === 'bell'
          ? 'bell'
          : rawStyle === 'digital' || rawStyle === 'chime'
            ? 'digital'
            : undefined;

    result.push({
      id: p.id.trim(),
      label: p.label.trim().slice(0, 60),
      rounds: Math.min(30, Math.max(1, Math.round(p.rounds))),
      workSeconds: Math.min(900, Math.max(5, Math.round(p.workSeconds))),
      restSeconds: Math.min(300, Math.max(0, Math.round(p.restSeconds))),
      prepSeconds,
      sessionTypes: sanitizeSessionTypes(p.sessionTypes, ['sparring']),
      ...(suggestedTopicId ? { suggestedTopicId } : {}),
      ...(soundStyle ? { soundStyle } : {}),
      isCustom: true,
    });
  }
  return result;
}

function sanitizeDismissedNudges(raw: unknown): Record<string, ProficiencyLevel> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, ProficiencyLevel> = {};
  for (const [techId, level] of Object.entries(raw as Record<string, unknown>)) {
    if (techId && VALID_PROFICIENCIES.has(level as ProficiencyLevel)) {
      result[techId] = level as ProficiencyLevel;
    }
  }
  return result;
}

function sanitizeCustomGymExercises(raw: unknown): GymExercise[] {
  if (!Array.isArray(raw)) return [];
  const result: GymExercise[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const ex = item as Record<string, unknown>;
    if (typeof ex.id !== 'string' || !ex.id.trim() || typeof ex.name !== 'string' || !ex.name.trim()) {
      continue;
    }
    const id = ex.id.trim();
    if (seen.has(id)) continue;
    seen.add(id);

    const muscleGroup: MuscleGroup = VALID_MUSCLE_GROUPS.has(ex.muscleGroup as MuscleGroup)
      ? (ex.muscleGroup as MuscleGroup)
      : 'full_body';
    const equipment: EquipmentType = VALID_EQUIPMENT.has(ex.equipment as EquipmentType)
      ? (ex.equipment as EquipmentType)
      : 'other';
    const defaultRestSeconds =
      typeof ex.defaultRestSeconds === 'number' && Number.isFinite(ex.defaultRestSeconds)
        ? Math.min(600, Math.max(0, Math.round(ex.defaultRestSeconds)))
        : undefined;

    result.push({
      id,
      name: ex.name.trim().slice(0, 80),
      muscleGroup,
      equipment,
      ...(defaultRestSeconds !== undefined ? { defaultRestSeconds } : {}),
      isCustom: true,
    });
  }
  return result;
}

function sanitizeGymRoutines(raw: unknown, fallback: GymRoutine[]): GymRoutine[] {
  if (!Array.isArray(raw)) return fallback;
  const result: GymRoutine[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim() || typeof r.name !== 'string' || !r.name.trim()) {
      continue;
    }
    const id = r.id.trim();
    if (seen.has(id)) continue;
    seen.add(id);

    const exercises: GymRoutineExercise[] = [];
    if (Array.isArray(r.exercises)) {
      for (const rawEx of r.exercises) {
        if (!rawEx || typeof rawEx !== 'object' || Array.isArray(rawEx)) continue;
        const ex = rawEx as Record<string, unknown>;
        if (typeof ex.exerciseId !== 'string' || !ex.exerciseId.trim()) continue;
        const defaultSets =
          typeof ex.defaultSets === 'number' && Number.isFinite(ex.defaultSets)
            ? Math.min(20, Math.max(1, Math.round(ex.defaultSets)))
            : DEFAULT_GYM_SETS;
        const targetReps =
          typeof ex.targetReps === 'number' && Number.isFinite(ex.targetReps) && ex.targetReps > 0
            ? Math.min(200, Math.round(ex.targetReps))
            : undefined;
        const targetWeightKg =
          typeof ex.targetWeightKg === 'number' &&
          Number.isFinite(ex.targetWeightKg) &&
          ex.targetWeightKg >= 0
            ? Math.min(1000, Math.round(ex.targetWeightKg * 10) / 10)
            : undefined;
        const restSeconds =
          typeof ex.restSeconds === 'number' && Number.isFinite(ex.restSeconds)
            ? Math.min(600, Math.max(0, Math.round(ex.restSeconds)))
            : undefined;

        exercises.push({
          exerciseId: ex.exerciseId.trim(),
          defaultSets,
          ...(targetReps !== undefined ? { targetReps } : {}),
          ...(targetWeightKg !== undefined ? { targetWeightKg } : {}),
          ...(restSeconds !== undefined ? { restSeconds } : {}),
        });
      }
    }

    const notes =
      typeof r.notes === 'string' && r.notes.trim().length > 0
        ? r.notes.trim().slice(0, 280)
        : undefined;
    const updatedAt =
      typeof r.updatedAt === 'string' && r.updatedAt.trim().length > 0
        ? r.updatedAt.trim()
        : new Date().toISOString();

    result.push({
      id,
      name: r.name.trim().slice(0, 60),
      ...(notes ? { notes } : {}),
      exercises,
      updatedAt,
    });
  }
  return result;
}

function sanitizeGymExerciseNotes(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [exerciseId, note] of Object.entries(raw as Record<string, unknown>)) {
    if (exerciseId.trim() && typeof note === 'string' && note.trim().length > 0) {
      result[exerciseId.trim()] = note.trim().slice(0, 500);
    }
  }
  return result;
}

export function sanitizePreferences(raw: unknown): UserPreferences {
  const defaults = createDefaultPreferences();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }

  const parsed = raw as Partial<UserPreferences>;
  const weeklyGoalMode = parsed.weeklyGoalMode === 'minutes' ? 'minutes' : 'sessions';
  const weeklyGoalSessions =
    typeof parsed.weeklyGoalSessions === 'number' &&
    Number.isFinite(parsed.weeklyGoalSessions) &&
    parsed.weeklyGoalSessions >= 1
      ? Math.min(21, Math.round(parsed.weeklyGoalSessions))
      : defaults.weeklyGoalSessions;
  const weeklyGoalMinutes =
    typeof parsed.weeklyGoalMinutes === 'number' &&
    Number.isFinite(parsed.weeklyGoalMinutes) &&
    parsed.weeklyGoalMinutes >= 15
      ? Math.min(2400, Math.round(parsed.weeklyGoalMinutes))
      : defaults.weeklyGoalMinutes;
  const defaultDurationMinutes =
    typeof parsed.defaultDurationMinutes === 'number' &&
    Number.isFinite(parsed.defaultDurationMinutes) &&
    parsed.defaultDurationMinutes > 0
      ? Math.min(480, Math.max(5, Math.round(parsed.defaultDurationMinutes)))
      : DEFAULT_SESSION_DURATION;
  const defaultRpe =
    typeof parsed.defaultRpe === 'number' &&
    Number.isFinite(parsed.defaultRpe) &&
    parsed.defaultRpe >= 1
      ? Math.min(10, Math.round(parsed.defaultRpe))
      : DEFAULT_SESSION_RPE;

  const customFocusNote =
    typeof parsed.customFocusNote === 'string' && parsed.customFocusNote.trim().length > 0
      ? parsed.customFocusNote.trim().slice(0, 280)
      : undefined;
  const customFocusUpdatedAt =
    customFocusNote &&
    typeof parsed.customFocusUpdatedAt === 'string' &&
    parsed.customFocusUpdatedAt.trim().length > 0 &&
    parsed.customFocusUpdatedAt.trim().length <= 64 &&
    !Number.isNaN(Date.parse(parsed.customFocusUpdatedAt.trim()))
      ? parsed.customFocusUpdatedAt.trim()
      : undefined;
  const dismissedFocusSessionId =
    typeof parsed.dismissedFocusSessionId === 'string' &&
    parsed.dismissedFocusSessionId.trim().length > 0
      ? parsed.dismissedFocusSessionId.trim().slice(0, 128)
      : undefined;

  return {
    weeklyGoalMode,
    weeklyGoalSessions,
    weeklyGoalMinutes,
    defaultDurationMinutes,
    defaultRpe,
    templates: sanitizeTemplates(parsed.templates, defaults.templates),
    focusTechniqueIds: sanitizeStringArray(parsed.focusTechniqueIds).slice(0, MAX_FOCUS_TECHNIQUES),
    customTimerPresets: sanitizeCustomTimerPresets(parsed.customTimerPresets),
    dismissedProficiencyNudges: sanitizeDismissedNudges(parsed.dismissedProficiencyNudges),
    gymRoutines: sanitizeGymRoutines(parsed.gymRoutines, defaults.gymRoutines ?? []),
    customGymExercises: sanitizeCustomGymExercises(parsed.customGymExercises),
    gymExerciseNotes: sanitizeGymExerciseNotes(parsed.gymExerciseNotes),
    pinnedGymExerciseIds: sanitizeStringArray(parsed.pinnedGymExerciseIds).slice(
      0,
      MAX_PINNED_GYM_EXERCISES
    ),
    ...(customFocusNote ? { customFocusNote } : {}),
    ...(customFocusUpdatedAt ? { customFocusUpdatedAt } : {}),
    ...(dismissedFocusSessionId ? { dismissedFocusSessionId } : {}),
  };
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return createDefaultPreferences();
    return sanitizePreferences(JSON.parse(raw));
  } catch {
    return createDefaultPreferences();
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(sanitizePreferences(prefs)));
  } catch {
    // Ignore storage quota errors in restricted browser modes
  }
}
