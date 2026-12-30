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
import { calculateWorkoutVolume, countCompletedSets } from './gymAnalytics';
import { sanitizePreferences } from './preferences';
import { compareSessionsDesc } from './sessionIndex';
import { normalizeTechniqueStanceFields, sanitizeRelatedIds } from './stance';

export const STORAGE_KEY = 'reflexion_data_v1';
const STORAGE_SIG_KEY = 'reflexion_data_v1_sig';
export const QUICKLOG_DRAFT_STORAGE_KEY = 'reflexion_quicklog_draft_v1';
export const ACTIVE_GYM_DRAFT_STORAGE_KEY = 'reflexion_active_gym_v1';
export const LOCAL_CACHE_CLEARED_EVENT = 'reflexion:clear-local-cache';

function computeFastHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function makeTrustedSig(rawJson: string): string {
  return `v1:${rawJson.length}:${computeFastHash(rawJson)}`;
}

const SESSION_STORAGE_FILTER_KEYS = [
  'reflexion_history_filters_v1',
  'reflexion_techniques_filters_v1',
  'reflexion_gym_library_filters_v1',
  'reflexion_dashboard_filters_v1',
  'reflexion_home_subview_v1',
];

export function clearLocalDrafts(): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(QUICKLOG_DRAFT_STORAGE_KEY);
    window.localStorage.removeItem(ACTIVE_GYM_DRAFT_STORAGE_KEY);
    window.localStorage.removeItem(STORAGE_SIG_KEY);
    try {
      for (const key of SESSION_STORAGE_FILTER_KEYS) {
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // Ignore sessionStorage errors
    }
    window.dispatchEvent(new Event(LOCAL_CACHE_CLEARED_EVENT));
  } catch {
    // Ignore storage errors in restricted browser modes
  }
}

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

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ID_LENGTH = 128;
const MAX_IMPORT_TOPICS = 500;
const MAX_IMPORT_TECHNIQUES = 2_000;
const MAX_IMPORT_SESSIONS = 10_000;
const MAX_NOTES_LENGTH = 10_000;
const MAX_NAME_LENGTH = 120;
const MAX_VIDEO_URL_LENGTH = 2_048;
const MAX_DURATION_MINUTES = 1_440;
const MAX_SESSION_TYPES = 10;
const MAX_SESSION_TOPIC_IDS = 100;
const MAX_SESSION_TECHNIQUE_IDS = 200;
const MAX_GYM_EXERCISES_PER_WORKOUT = 100;
const MAX_GYM_SETS_PER_EXERCISE = 50;
export const MAX_GYM_WORKOUT_JSON_BYTES = 65_536;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function utf8ByteLength(value: string): number {
  if (utf8Encoder) {
    return utf8Encoder.encode(value).byteLength;
  }
  let bytes = 0;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

export function sanitizeHexColor(raw: unknown, fallback: string = '#3b82f6'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

export function sanitizeSafeUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_VIDEO_URL_LENGTH) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      const normalized = parsed.toString();
      return normalized.length <= MAX_VIDEO_URL_LENGTH ? normalized : undefined;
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
  const exLimit = Math.min(raw.exercises.length, MAX_GYM_EXERCISES_PER_WORKOUT);
  for (let i = 0; i < exLimit; i += 1) {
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
      const setLimit = Math.min(rawEx.sets.length, MAX_GYM_SETS_PER_EXERCISE);
      for (let j = 0; j < setLimit; j += 1) {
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

  const result: GymWorkoutData = {
    name,
    ...(routineId ? { routineId } : {}),
    exercises,
  };

  if (utf8ByteLength(JSON.stringify(result)) > MAX_GYM_WORKOUT_JSON_BYTES) {
    // First strip exercise notes from the end
    for (let i = result.exercises.length - 1; i >= 0; i -= 1) {
      if (result.exercises[i].notes) {
        delete result.exercises[i].notes;
        if (utf8ByteLength(JSON.stringify(result)) <= MAX_GYM_WORKOUT_JSON_BYTES) {
          return result;
        }
      }
    }
    // Then trim sets / exercises from the end until serialized JSON fits Postgres CHECK limit
    for (let i = result.exercises.length - 1; i >= 0; i -= 1) {
      const ex = result.exercises[i];
      while (ex.sets.length > 0 && utf8ByteLength(JSON.stringify(result)) > MAX_GYM_WORKOUT_JSON_BYTES) {
        ex.sets.pop();
      }
      if (utf8ByteLength(JSON.stringify(result)) <= MAX_GYM_WORKOUT_JSON_BYTES) {
        return result;
      }
      if (ex.sets.length === 0) {
        result.exercises.pop();
      }
    }
  }

  return result;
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

  if (
    raw.topics.length > MAX_IMPORT_TOPICS ||
    raw.techniques.length > MAX_IMPORT_TECHNIQUES ||
    raw.sessions.length > MAX_IMPORT_SESSIONS
  ) {
    throw new Error('Varmuuskopiotiedosto ylittää sallitun tietuemäärän.');
  }

  const topics: Topic[] = raw.topics.map((item, idx) => {
    if (!isRecord(item) || !isNonEmptyString(item.id) || !isNonEmptyString(item.name)) {
      throw new Error(`Virheellinen aihe indeksissä ${idx}.`);
    }
    return {
      id: item.id.trim().slice(0, MAX_ID_LENGTH),
      name: item.name.trim().slice(0, MAX_NAME_LENGTH),
      color: sanitizeHexColor(item.color),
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
    const techId = item.id.trim().slice(0, MAX_ID_LENGTH);
    const proficiency = VALID_PROFICIENCIES.has(item.proficiency as ProficiencyLevel)
      ? (item.proficiency as ProficiencyLevel)
      : 'learning';

    const videoUrl = sanitizeSafeUrl(item.videoUrl);
    const positionTag =
      typeof item.positionTag === 'string' && item.positionTag.trim().length > 0
        ? item.positionTag.trim().slice(0, 80)
        : undefined;
    const relatedTechniqueIds = sanitizeRelatedIds(item.relatedTechniqueIds, techId);
    const notes = typeof item.notes === 'string' ? item.notes.slice(0, MAX_NOTES_LENGTH) : '';
    const stanceAware = item.stanceAware === true;

    return normalizeTechniqueStanceFields({
      id: techId,
      name: item.name.trim().slice(0, MAX_NAME_LENGTH),
      topicId: item.topicId.trim().slice(0, MAX_ID_LENGTH),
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
        ? Math.min(MAX_DURATION_MINUTES, Math.max(1, Math.round(item.durationMinutes)))
        : 60;
    const rpe =
      typeof item.rpe === 'number' &&
      Number.isFinite(item.rpe) &&
      item.rpe >= 1 &&
      item.rpe <= 10
        ? Math.round(item.rpe)
        : 5;

    const sessionTypes = Array.isArray(item.sessionTypes)
      ? item.sessionTypes
          .filter((t): t is SessionType => VALID_SESSION_TYPES.has(t as SessionType))
          .slice(0, MAX_SESSION_TYPES)
      : [];

    const sparringRounds = sanitizeSparringRounds(item.sparringRounds);
    const roundDurationMinutes = sanitizeRoundDuration(item.roundDurationMinutes);
    const nextFocus =
      typeof item.nextFocus === 'string' && item.nextFocus.trim().length > 0
        ? item.nextFocus.trim().slice(0, 280)
        : undefined;
    const gymWorkout = sanitizeGymWorkout(item.gymWorkout);

    return {
      id: item.id.trim().slice(0, MAX_ID_LENGTH),
      date: item.date,
      durationMinutes,
      rpe,
      sessionTypes: sessionTypes.length > 0 ? sessionTypes : gymWorkout ? ['gym'] : ['technique'],
      topicIds: Array.isArray(item.topicIds)
        ? item.topicIds.filter((id): id is string => typeof id === 'string').slice(0, MAX_SESSION_TOPIC_IDS)
        : [],
      techniqueIds: Array.isArray(item.techniqueIds)
        ? item.techniqueIds
            .filter((id): id is string => typeof id === 'string')
            .slice(0, MAX_SESSION_TECHNIQUE_IDS)
        : [],
      notes: typeof item.notes === 'string' ? item.notes.slice(0, MAX_NOTES_LENGTH) : '',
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
    topics: dedupeById(topics),
    techniques: dedupeById(techniques),
    sessions: dedupeById(sessions),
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
    const savedSig = window.localStorage.getItem(STORAGE_SIG_KEY);
    if (
      savedSig &&
      savedSig === makeTrustedSig(raw) &&
      isRecord(parsed) &&
      parsed.version === 1 &&
      Array.isArray(parsed.topics) &&
      Array.isArray(parsed.techniques) &&
      Array.isArray(parsed.sessions)
    ) {
      return parsed as unknown as AppData;
    }
    const validated = validateAppData(parsed);
    saveAppData(validated);
    return validated;
  } catch {
    try {
      window.localStorage.removeItem(STORAGE_SIG_KEY);
    } catch {
      // Ignore storage errors
    }
    return createInitialAppData();
  }
}

export function saveAppData(data: AppData): void {
  try {
    const serialized = JSON.stringify(data);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    window.localStorage.setItem(STORAGE_SIG_KEY, makeTrustedSig(serialized));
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
  if (jsonString.length > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Varmuuskopiotiedosto on liian suuri (enintään 5 Mt).');
  }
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
    'Salitreeni',
    'Sarjat',
    'Volyymi (kg)',
  ];

  const sorted = [...data.sessions].sort(compareSessionsDesc);

  const lines = [headers.map(escapeCsvCell).join(';')];
  for (const session of sorted) {
    const gym = session.gymWorkout;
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
      gym ? gym.name : '',
      gym ? String(countCompletedSets(gym)) : '',
      gym ? String(calculateWorkoutVolume(gym)) : '',
    ];
    lines.push(row.map(escapeCsvCell).join(';'));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
