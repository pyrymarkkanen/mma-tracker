import { createInitialAppData } from '../data/defaultSeed';
import { AppData, ProficiencyLevel, SessionType, Technique, Topic, TrainingSession } from '../types/training';

export const STORAGE_KEY = 'matlog_data_v1';

const VALID_SESSION_TYPES = new Set<SessionType>([
  'technique',
  'drill',
  'sparring',
  'conditioning',
  'other',
]);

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
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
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

    return {
      id: item.id,
      name: item.name.trim(),
      topicId: item.topicId,
      proficiency,
      notes: typeof item.notes === 'string' ? item.notes : '',
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    };
  });

  const sessions: TrainingSession[] = raw.sessions.map((item, idx) => {
    if (!isRecord(item) || !isNonEmptyString(item.id) || !isISODateString(item.date)) {
      throw new Error(`Virheellinen treenimerkintä indeksissä ${idx}.`);
    }
    const durationMinutes =
      typeof item.durationMinutes === 'number' && item.durationMinutes > 0
        ? Math.round(item.durationMinutes)
        : 60;
    const rpe =
      typeof item.rpe === 'number' && item.rpe >= 1 && item.rpe <= 10
        ? Math.round(item.rpe)
        : 5;

    const sessionTypes = Array.isArray(item.sessionTypes)
      ? item.sessionTypes.filter((t): t is SessionType => VALID_SESSION_TYPES.has(t as SessionType))
      : [];

    return {
      id: item.id,
      date: item.date,
      durationMinutes,
      rpe,
      sessionTypes: sessionTypes.length > 0 ? sessionTypes : ['technique'],
      topicIds: Array.isArray(item.topicIds)
        ? item.topicIds.filter((id): id is string => typeof id === 'string')
        : [],
      techniqueIds: Array.isArray(item.techniqueIds)
        ? item.techniqueIds.filter((id): id is string => typeof id === 'string')
        : [],
      notes: typeof item.notes === 'string' ? item.notes : '',
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    };
  });

  return {
    version: 1,
    topics,
    techniques,
    sessions,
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

export function exportAppDataJson(data: AppData): string {
  return JSON.stringify(data, null, 2);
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
