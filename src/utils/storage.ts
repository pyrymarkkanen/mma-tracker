import { createInitialAppData } from '../data/defaultSeed';
import { DEFAULT_GYM_REST_SECONDS } from '../data/gymExercises';
import {
  AppData,
  GymSet,
  GymSetType,
  GymWorkoutData,
  GymWorkoutExercise,
  ProficiencyLevel,
  SESSION_TYPE_LABELS,
  SessionType,
  Technique,
  Topic,
  TrainingSession,
  UserPreferences,
} from '../types/training';
import { sanitizePreferences } from './preferences';
import { normalizeTechniqueStanceFields, sanitizeRelatedIds } from './stance';

export const STORAGE_KEY = 'reflexion_data_v1';

const VALID_SESSION_TYPES = new Set<SessionType>([
  'technique',
  'drill',
  'sparring',
  'conditioning',
  'gym',
  'other',
]);

const VALID_GYM_SET_TYPES = new Set<GymSetType>(['normal', 'warmup', 'drop', 'failure']);

const VALID_PROFICIENCIES = new Set<ProficiencyLevel>([
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isISODateString(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
  );
}

function sanitizeCreatedAt(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim().length > 0 && !Number.isNaN(Date.parse(raw))) {
    return raw;
  }
  return new Date().toISOString();
}

export function sanitizeSafeUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function sanitizeSparringRounds(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  const rounded = Math.round(raw);
  return rounded >= 1 && rounded <= 100 ? rounded : undefined;
}

function sanitizeRoundDuration(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  const rounded = Math.round(raw * 10) / 10;
  return rounded >= 0.5 && rounded <= 60 ? rounded : undefined;
}

export function sanitizeGymWorkout(raw: unknown): GymWorkoutData | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.exercises)) return undefined;

  const exercises: GymWorkoutExercise[] = [];
  for (let i = 0; i < raw.exercises.length; i += 1) {
    const rawEx = raw.exercises[i];
    if (!isRecord(rawEx) || !isNonEmptyString(rawEx.exerciseId)) continue;
    const exerciseId = rawEx.exerciseId.trim();
    const exerciseName = isNonEmptyString(rawEx.exerciseName)
      ? rawEx.exerciseName.trim().slice(0, 80)
      : exerciseId;
    const restSeconds =
      typeof rawEx.restSeconds === 'number' && Number.isFinite(rawEx.restSeconds)
        ? Math.min(600, Math.max(0, Math.round(rawEx.restSeconds)))
        : DEFAULT_GYM_REST_SECONDS;
    const notes =
      typeof rawEx.notes === 'string' && rawEx.notes.trim().length > 0
        ? rawEx.notes.trim().slice(0, 280)
        : undefined;

    const sets: GymSet[] = [];
    if (Array.isArray(rawEx.sets)) {
      for (let j = 0; j < rawEx.sets.length; j += 1) {
        const rawSet = rawEx.sets[j];
        if (!isRecord(rawSet)) continue;
        const id = isNonEmptyString(rawSet.id) ? rawSet.id.trim() : `set-${i}-${j}`;
        const weightKg =
          typeof rawSet.weightKg === 'number' &&
          Number.isFinite(rawSet.weightKg) &&
          rawSet.weightKg >= 0
            ? Math.min(1000, Math.round(rawSet.weightKg * 10) / 10)
            : null;
        const reps =
          typeof rawSet.reps === 'number' && Number.isFinite(rawSet.reps) && rawSet.reps >= 0
            ? Math.min(500, Math.round(rawSet.reps))
            : null;
        const type: GymSetType = VALID_GYM_SET_TYPES.has(rawSet.type as GymSetType)
          ? (rawSet.type as GymSetType)
          : 'normal';
        const rpe =
          typeof rawSet.rpe === 'number' &&
          Number.isFinite(rawSet.rpe) &&
          rawSet.rpe >= 1 &&
          rawSet.rpe <= 10
            ? Math.round(rawSet.rpe * 10) / 10
            : undefined;
        sets.push({
          id,
          weightKg,
          reps,
          type,
          completed: Boolean(rawSet.completed),
          ...(rpe !== undefined ? { rpe } : {}),
        });
      }
    }

    exercises.push({
      id: isNonEmptyString(rawEx.id) ? rawEx.id.trim() : `gex-${i}`,
      exerciseId,
      exerciseName,
      restSeconds,
      ...(notes ? { notes } : {}),
      sets,
    });
  }

  const name = isNonEmptyString(raw.name) ? raw.name.trim().slice(0, 80) : 'Kuntosalitreeni';
  const routineId = isNonEmptyString(raw.routineId) ? raw.routineId.trim() : undefined;

  return {
    name,
    ...(routineId ? { routineId } : {}),
    exercises,
  };
}

export function validateAppData(raw: unknown): AppData {
  if (!isRecord(raw)) {
    throw new Error('Virheellinen varmuuskopio: juurielementin täytyy olla JSON-objekti.');
  }

  if (raw.version !== 1) {
    throw new Error('Tuntematon tai puuttuva tiedostoversio (odotettiin version: 1).');
  }

  if (!Array.isArray(raw.topics) || !Array.isArray(raw.techniques) || !Array.isArray(raw.sessions)) {
    throw new Error('Varmuuskopiosta puuttuu topics-, techniques- tai sessions-taulukko.');
  }

  const topics: Topic[] = raw.topics.map((item, idx) => {
    if (!isRecord(item) || !isNonEmptyString(item.id) || !isNonEmptyString(item.name)) {
      throw new Error(`Virheellinen aihe indeksissä ${idx}.`);
    }
    return {
      id: item.id,
      name: item.name.trim(),
      color: typeof item.color === 'string' && item.color ? item.color : '#3b82f6',
      category: item.category === 'other' ? 'other' : 'mma',
    };
  });

  const techniques: Technique[] = raw.techniques.map((item, idx) => {
    if (
      !isRecord(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.name) ||
      !isNonEmptyString(item.topicId)
    ) {
      throw new Error(`Virheellinen tekniikka indeksissä ${idx}.`);
    }
    const proficiency = VALID_PROFICIENCIES.has(item.proficiency as ProficiencyLevel)
      ? (item.proficiency as ProficiencyLevel)
      : 'learning';

    const videoUrl = sanitizeSafeUrl(item.videoUrl);
    const positionTag =
      typeof item.positionTag === 'string' && item.positionTag.trim().length > 0
        ? item.positionTag.trim()
        : undefined;
    const relatedTechniqueIds = sanitizeRelatedIds(item.relatedTechniqueIds, item.id);
    const notes = typeof item.notes === 'string' ? item.notes : '';
    const stanceAware = item.stanceAware === true;

    return normalizeTechniqueStanceFields({
      id: item.id,
      name: item.name.trim(),
      topicId: item.topicId,
      proficiency,
      notes,
      createdAt: sanitizeCreatedAt(item.createdAt),
      ...(videoUrl ? { videoUrl } : {}),
      ...(positionTag ? { positionTag } : {}),
      ...(relatedTechniqueIds ? { relatedTechniqueIds } : {}),
      ...(stanceAware ? { stanceAware: true, stances: item.stances as Technique['stances'] } : {}),
    });
  });

  const sessions: TrainingSession[] = raw.sessions.map((item, idx) => {
    if (!isRecord(item) || !isNonEmptyString(item.id) || !isISODateString(item.date)) {
      throw new Error(`Virheellinen treenimerkintä indeksissä ${idx}.`);
    }
    const durationMinutes =
      typeof item.durationMinutes === 'number' &&
      Number.isFinite(item.durationMinutes) &&
      item.durationMinutes > 0
        ? Math.max(1, Math.round(item.durationMinutes))
        : 60;
    const rpe =
      typeof item.rpe === 'number' &&
      Number.isFinite(item.rpe) &&
      item.rpe >= 1 &&
      item.rpe <= 10
        ? Math.round(item.rpe)
        : 5;

    const sessionTypes = Array.isArray(item.sessionTypes)
      ? item.sessionTypes.filter((t): t is SessionType => VALID_SESSION_TYPES.has(t as SessionType))
      : [];

    const sparringRounds = sanitizeSparringRounds(item.sparringRounds);
    const roundDurationMinutes = sanitizeRoundDuration(item.roundDurationMinutes);
    const nextFocus =
      typeof item.nextFocus === 'string' && item.nextFocus.trim().length > 0
        ? item.nextFocus.trim().slice(0, 280)
        : undefined;
    const gymWorkout = sanitizeGymWorkout(item.gymWorkout);

    return {
      id: item.id,
      date: item.date,
      durationMinutes,
      rpe,
      sessionTypes: sessionTypes.length > 0 ? sessionTypes : gymWorkout ? ['gym'] : ['technique'],
      topicIds: Array.isArray(item.topicIds)
        ? item.topicIds.filter((id): id is string => typeof id === 'string')
        : [],
      techniqueIds: Array.isArray(item.techniqueIds)
        ? item.techniqueIds.filter((id): id is string => typeof id === 'string')
        : [],
      notes: typeof item.notes === 'string' ? item.notes : '',
      ...(nextFocus ? { nextFocus } : {}),
      createdAt: sanitizeCreatedAt(item.createdAt),
      ...(sparringRounds !== undefined ? { sparringRounds } : {}),
      ...(roundDurationMinutes !== undefined ? { roundDurationMinutes } : {}),
      ...(gymWorkout ? { gymWorkout } : {}),
    };
  });

  const preferences =
    raw.preferences !== undefined && raw.preferences !== null
      ? sanitizePreferences(raw.preferences)
      : undefined;

  return {
    version: 1,
    topics,
    techniques,
    sessions,
    ...(preferences ? { preferences } : {}),
  };
}

export function loadAppData(): AppData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createInitialAppData();
    }
    const parsed: unknown = JSON.parse(raw);
    return validateAppData(parsed);
  } catch {
    return createInitialAppData();
  }
}

export function saveAppData(data: AppData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in restricted browser modes
  }
}

export function exportAppDataJson(data: AppData, preferences?: UserPreferences): string {
  const effectivePrefs = preferences ?? data.preferences;
  const payload: AppData = {
    version: 1,
    topics: data.topics,
    techniques: data.techniques,
    sessions: data.sessions,
    ...(effectivePrefs ? { preferences: sanitizePreferences(effectivePrefs) } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function importAppDataJson(jsonString: string): AppData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('Tiedosto ei ole kelvollista JSON-muotoa.');
  }
  return validateAppData(parsed);
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[;"\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportSessionsCsv(data: AppData): string {
  const topicMap = new Map(data.topics.map((t) => [t.id, t.name]));
  const techMap = new Map(data.techniques.map((t) => [t.id, t.name]));

  const headers = [
    'Päivämäärä',
    'Kesto (min)',
    'RPE',
    'Kuorma',
    'Sparrierät',
    'Erän kesto (min)',
    'Tyypit',
    'Aihealueet',
    'Tekniikat',
    'Muistiinpanot',
    'Seuraava focus',
  ];

  const sorted = [...data.sessions].sort((a, b) =>
    b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
  );

  const lines = [headers.map(escapeCsvCell).join(';')];
  for (const session of sorted) {
    const row = [
      session.date,
      String(session.durationMinutes),
      String(session.rpe),
      String(session.durationMinutes * session.rpe),
      session.sparringRounds !== undefined ? String(session.sparringRounds) : '',
      session.roundDurationMinutes !== undefined ? String(session.roundDurationMinutes) : '',
      session.sessionTypes.map((st) => SESSION_TYPE_LABELS[st] ?? st).join(', '),
      session.topicIds.map((id) => topicMap.get(id)).filter(Boolean).join(', '),
      session.techniqueIds.map((id) => techMap.get(id)).filter(Boolean).join(', '),
      session.notes ?? '',
      session.nextFocus ?? '',
    ];
    lines.push(row.map(escapeCsvCell).join(';'));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
