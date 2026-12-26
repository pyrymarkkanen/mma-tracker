import { AppData } from '../types/training';

export const SYNC_META_KEY = 'reflexion_sync_meta_v1';
export const SEED_EPOCH = '1970-01-01T00:00:00.000Z';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

export type SyncSchemaFallback =
  | 'technique_stances'
  | 'technique_extended'
  | 'session_gym'
  | 'session_learning'
  | 'session_extended'
  | 'preferences_extended'
  | 'preferences_gym'
  | 'preferences_table'
  | 'server_synced_at';

export interface SyncMeta {
  topicUpdatedAt: Record<string, string>;
  techniqueUpdatedAt: Record<string, string>;
  sessionUpdatedAt: Record<string, string>;
  deletedTopics: Record<string, string>;
  deletedTechniques: Record<string, string>;
  deletedSessions: Record<string, string>;
  preferencesUpdatedAt: string | null;
  hasPendingChanges: boolean;
  lastSyncedAt: string | null;
  lastSyncedUserId: string | null;
  lastServerSyncedAt: string | null;
  lastSignedInUserId: string | null;
}

export function createEmptySyncMeta(): SyncMeta {
  return {
    topicUpdatedAt: {},
    techniqueUpdatedAt: {},
    sessionUpdatedAt: {},
    deletedTopics: {},
    deletedTechniques: {},
    deletedSessions: {},
    preferencesUpdatedAt: null,
    hasPendingChanges: false,
    lastSyncedAt: null,
    lastSyncedUserId: null,
    lastServerSyncedAt: null,
    lastSignedInUserId: null,
  };
}

function sanitizeStringRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof key === 'string' && key && typeof value === 'string' && value) {
      result[key] = value;
    }
  }
  return result;
}

export function loadSyncMeta(): SyncMeta {
  try {
    const raw = window.localStorage.getItem(SYNC_META_KEY);
    if (!raw) {
      return createEmptySyncMeta();
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createEmptySyncMeta();
    }
    return {
      topicUpdatedAt: sanitizeStringRecord(parsed.topicUpdatedAt),
      techniqueUpdatedAt: sanitizeStringRecord(parsed.techniqueUpdatedAt),
      sessionUpdatedAt: sanitizeStringRecord(parsed.sessionUpdatedAt),
      deletedTopics: sanitizeStringRecord(parsed.deletedTopics),
      deletedTechniques: sanitizeStringRecord(parsed.deletedTechniques),
      deletedSessions: sanitizeStringRecord(parsed.deletedSessions),
      preferencesUpdatedAt:
        typeof parsed.preferencesUpdatedAt === 'string' ? parsed.preferencesUpdatedAt : null,
      hasPendingChanges: Boolean(parsed.hasPendingChanges),
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      lastSyncedUserId: typeof parsed.lastSyncedUserId === 'string' ? parsed.lastSyncedUserId : null,
      lastServerSyncedAt:
        typeof parsed.lastServerSyncedAt === 'string' ? parsed.lastServerSyncedAt : null,
      lastSignedInUserId:
        typeof parsed.lastSignedInUserId === 'string' ? parsed.lastSignedInUserId : null,
    };
  } catch {
    return createEmptySyncMeta();
  }
}

export function saveSyncMeta(meta: SyncMeta): void {
  try {
    window.localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors in restricted browser modes
  }
}

export function buildMetaAfterFullReplace(
  prevData: AppData,
  prevMeta: SyncMeta,
  nextData: AppData,
  now: string = new Date().toISOString()
): SyncMeta {
  const nextTopicIds = new Set(nextData.topics.map((t) => t.id));
  const nextTechIds = new Set(nextData.techniques.map((t) => t.id));
  const nextSessionIds = new Set(nextData.sessions.map((s) => s.id));

  const topicUpdatedAt: Record<string, string> = {};
  const techniqueUpdatedAt: Record<string, string> = {};
  const sessionUpdatedAt: Record<string, string> = {};

  const deletedTopics: Record<string, string> = { ...prevMeta.deletedTopics };
  const deletedTechniques: Record<string, string> = { ...prevMeta.deletedTechniques };
  const deletedSessions: Record<string, string> = { ...prevMeta.deletedSessions };

  for (const prev of prevData.topics) {
    if (!nextTopicIds.has(prev.id)) {
      deletedTopics[prev.id] = now;
    }
  }
  for (const prev of prevData.techniques) {
    if (!nextTechIds.has(prev.id)) {
      deletedTechniques[prev.id] = now;
    }
  }
  for (const prev of prevData.sessions) {
    if (!nextSessionIds.has(prev.id)) {
      deletedSessions[prev.id] = now;
    }
  }

  for (const item of nextData.topics) {
    topicUpdatedAt[item.id] = now;
    delete deletedTopics[item.id];
  }
  for (const item of nextData.techniques) {
    techniqueUpdatedAt[item.id] = now;
    delete deletedTechniques[item.id];
  }
  for (const item of nextData.sessions) {
    sessionUpdatedAt[item.id] = now;
    delete deletedSessions[item.id];
  }

  return {
    topicUpdatedAt,
    techniqueUpdatedAt,
    sessionUpdatedAt,
    deletedTopics,
    deletedTechniques,
    deletedSessions,
    preferencesUpdatedAt: nextData.preferences ? now : prevMeta.preferencesUpdatedAt,
    hasPendingChanges: true,
    lastSyncedAt: prevMeta.lastSyncedAt,
    lastSyncedUserId: prevMeta.lastSyncedUserId,
    lastServerSyncedAt: prevMeta.lastServerSyncedAt,
    lastSignedInUserId: prevMeta.lastSignedInUserId,
  };
}
