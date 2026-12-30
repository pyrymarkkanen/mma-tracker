import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AppData,
  ProficiencyLevel,
  SessionType,
  StanceData,
  Technique,
  Topic,
  TopicCategory,
  TrainingSession,
  UserPreferences,
} from '../types/training';
import { sanitizePreferences } from './preferences';
import {
  isStanceAware,
  normalizeTechniqueStanceFields,
  sanitizeRelatedIds,
} from './stance';
import { sanitizeGymWorkout, sanitizeHexColor, sanitizeSafeUrl } from './storage';
import {
  buildMetaAfterFullReplace,
  createEmptySyncMeta,
  loadSyncMeta,
  saveSyncMeta,
  SEED_EPOCH,
  SYNC_META_KEY,
  SyncMeta,
  SyncSchemaFallback,
  SyncStatus,
} from './syncMeta';

export {
  buildMetaAfterFullReplace,
  createEmptySyncMeta,
  loadSyncMeta,
  saveSyncMeta,
  SEED_EPOCH,
  SYNC_META_KEY,
};
export type { SyncMeta, SyncSchemaFallback, SyncStatus };

export function formatSyncSchemaWarning(fallbacks: readonly SyncSchemaFallback[]): string | null {
  if (fallbacks.length === 0) return null;

  const set = new Set(fallbacks);
  const migrations: string[] = [];

  if (set.has('technique_extended') || set.has('session_extended')) {
    migrations.push('20261207000000_extend_techniques_and_sessions.sql');
  }
  if (set.has('preferences_table') || set.has('session_learning')) {
    migrations.push('20261209000000_learning_loop_and_preferences.sql');
  }
  if (set.has('technique_stances')) {
    migrations.push('20261213000000_add_technique_stances.sql (tekniikoiden asennot)');
  }
  if (set.has('session_gym') || set.has('preferences_gym')) {
    migrations.push('20261216000000_add_gym_tracking.sql (kuntosaliseuranta)');
  }
  if (set.has('preferences_extended')) {
    migrations.push(
      '20261220000000_extend_user_preferences_fields.sql (oletusasetukset ja fokusteksti)'
    );
  }
  if (set.has('server_synced_at')) {
    migrations.push('20261223000000_add_server_synced_at.sql (offline-synkronoinnin vesileima)');
  }

  return `Pilvitietokannasta puuttuu uusia sarakkeita — asetukset säilyvät tällä laitteella, mutta eivät synkronoidu muihin laitteisiin ennen Supabase-migraation ajoa (${migrations.join(', ')}).`;
}

export interface RemoteTopicRow {
  user_id: string;
  id: string;
  name: string;
  color: string;
  category: string;
  sort_order: number;
  updated_at: string;
  synced_at?: string;
  deleted_at: string | null;
}

export interface RemoteTechniqueRow {
  user_id: string;
  id: string;
  name: string;
  topic_id: string;
  proficiency: string;
  notes: string;
  video_url?: string;
  position_tag?: string;
  related_technique_ids?: string[];
  stance_aware?: boolean;
  stances?: unknown;
  created_at: string;
  updated_at: string;
  synced_at?: string;
  deleted_at: string | null;
}

export interface RemoteSessionRow {
  user_id: string;
  id: string;
  date: string;
  duration_minutes: number;
  rpe: number;
  session_types: string[];
  topic_ids: string[];
  technique_ids: string[];
  notes: string;
  next_focus?: string;
  sparring_rounds?: number | null;
  round_duration_minutes?: number | null;
  gym_workout?: unknown;
  created_at: string;
  updated_at: string;
  synced_at?: string;
  deleted_at: string | null;
}

export interface RemotePreferencesRow {
  user_id: string;
  weekly_goal_mode: string;
  weekly_goal_sessions: number;
  weekly_goal_minutes: number;
  focus_technique_ids: string[];
  templates: unknown;
  custom_timer_presets: unknown;
  dismissed_proficiency_nudges: unknown;
  gym_routines?: unknown;
  custom_gym_exercises?: unknown;
  gym_exercise_notes?: unknown;
  pinned_gym_exercise_ids?: string[];
  default_duration_minutes?: number | null;
  default_rpe?: number | null;
  custom_focus_note?: string | null;
  custom_focus_updated_at?: string | null;
  dismissed_focus_session_id?: string | null;
  updated_at: string;
}

export interface RemoteDataset {
  topics: RemoteTopicRow[];
  techniques: RemoteTechniqueRow[];
  sessions: RemoteSessionRow[];
  preferences?: RemotePreferencesRow | null;
}

export interface SoftDeleteOp {
  id: string;
  deletedAt: string;
}

export interface SyncPushPlan {
  topicsToUpsert: RemoteTopicRow[];
  techniquesToUpsert: RemoteTechniqueRow[];
  sessionsToUpsert: RemoteSessionRow[];
  topicsToSoftDelete: SoftDeleteOp[];
  techniquesToSoftDelete: SoftDeleteOp[];
  sessionsToSoftDelete: SoftDeleteOp[];
  preferencesToUpsert?: RemotePreferencesRow | null;
}

export interface MergeResult {
  data: AppData;
  meta: SyncMeta;
  pushPlan: SyncPushPlan;
  preferences?: UserPreferences;
}

const VALID_SESSION_TYPES = new Set<SessionType>([
  'technique',
  'drill',
  'sparring',
  'conditioning',
  'gym',
  'other',
]);

const VALID_PROFICIENCIES = new Set<ProficiencyLevel>([
  'learning',
  'drilling',
  'sparring_ready',
  'go_to',
]);

function toMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function sanitizeCategory(value: string): TopicCategory {
  return value === 'other' ? 'other' : 'mma';
}

function sanitizeProficiency(value: string): ProficiencyLevel {
  return VALID_PROFICIENCIES.has(value as ProficiencyLevel)
    ? (value as ProficiencyLevel)
    : 'learning';
}

function sanitizeSessionTypes(values: unknown): SessionType[] {
  if (!Array.isArray(values)) return ['technique'];
  const filtered = values.filter((t): t is SessionType =>
    VALID_SESSION_TYPES.has(t as SessionType)
  );
  return filtered.length > 0 ? filtered : ['technique'];
}

function sanitizeTopicFromRemote(row: RemoteTopicRow): Topic {
  return {
    id: row.id,
    name: row.name,
    color: sanitizeHexColor(row.color),
    category: sanitizeCategory(row.category),
  };
}

function sanitizeTechniqueFromRemote(
  row: RemoteTechniqueRow,
  localTech?: Technique,
  remoteIsNewer: boolean = true
): Technique {
  const hasVideoUrl = row.video_url !== undefined;
  const hasPositionTag = row.position_tag !== undefined;
  const hasRelatedIds = row.related_technique_ids !== undefined;
  const hasStanceColumns = row.stance_aware !== undefined || row.stances !== undefined;

  const videoUrl = hasVideoUrl ? sanitizeSafeUrl(row.video_url) : localTech?.videoUrl;
  const positionTag = hasPositionTag
    ? typeof row.position_tag === 'string' && row.position_tag.trim().length > 0
      ? row.position_tag.trim()
      : undefined
    : localTech?.positionTag;
  const relatedTechniqueIds = hasRelatedIds
    ? sanitizeRelatedIds(row.related_technique_ids, row.id)
    : localTech?.relatedTechniqueIds;

  const proficiency = sanitizeProficiency(row.proficiency);
  const notes = row.notes ?? '';

  let stanceAware = false;
  let stances: Technique['stances'] | undefined;

  if (hasStanceColumns) {
    stanceAware = row.stance_aware === true;
    stances = stanceAware ? (row.stances as Technique['stances']) : undefined;
  } else if (localTech && isStanceAware(localTech) && localTech.stances) {
    stanceAware = true;
    if (remoteIsNewer) {
      const localSouthpaw = localTech.stances.southpaw;
      const southpawBranch: StanceData = {
        proficiency: localSouthpaw.proficiency,
        notes: localSouthpaw.notes,
        ...(localSouthpaw.relatedTechniqueIds && localSouthpaw.relatedTechniqueIds.length > 0
          ? { relatedTechniqueIds: [...localSouthpaw.relatedTechniqueIds] }
          : {}),
      };
      const orthodoxBranch: StanceData = {
        proficiency,
        notes,
        ...(relatedTechniqueIds ? { relatedTechniqueIds } : {}),
      };
      stances = {
        orthodox: orthodoxBranch,
        southpaw: southpawBranch,
      };
    } else {
      stances = localTech.stances;
    }
  }

  return normalizeTechniqueStanceFields({
    id: row.id,
    name: row.name,
    topicId: row.topic_id,
    proficiency,
    notes,
    createdAt: row.created_at,
    ...(videoUrl ? { videoUrl } : {}),
    ...(positionTag ? { positionTag } : {}),
    ...(relatedTechniqueIds ? { relatedTechniqueIds } : {}),
    ...(stanceAware ? { stanceAware: true, stances } : {}),
  });
}

function sanitizeSessionFromRemote(
  row: RemoteSessionRow,
  localSession?: TrainingSession
): TrainingSession {
  const durationMinutes =
    typeof row.duration_minutes === 'number' && row.duration_minutes > 0
      ? Math.round(row.duration_minutes)
      : 60;
  const rpe =
    typeof row.rpe === 'number' && row.rpe >= 1 && row.rpe <= 10 ? Math.round(row.rpe) : 5;
  const sparringRounds =
    row.sparring_rounds !== undefined
      ? typeof row.sparring_rounds === 'number' &&
        row.sparring_rounds >= 1 &&
        row.sparring_rounds <= 100
        ? Math.round(row.sparring_rounds)
        : undefined
      : localSession?.sparringRounds;
  const roundDurationMinutes =
    row.round_duration_minutes !== undefined
      ? typeof row.round_duration_minutes === 'number' &&
        row.round_duration_minutes >= 0.5 &&
        row.round_duration_minutes <= 60
        ? Math.round(row.round_duration_minutes * 10) / 10
        : undefined
      : localSession?.roundDurationMinutes;
  const nextFocus =
    row.next_focus !== undefined
      ? typeof row.next_focus === 'string' && row.next_focus.trim().length > 0
        ? row.next_focus.trim().slice(0, 280)
        : undefined
      : localSession?.nextFocus;
  const gymWorkout =
    row.gym_workout !== undefined
      ? sanitizeGymWorkout(row.gym_workout)
      : localSession?.gymWorkout;

  return {
    id: row.id,
    date: typeof row.date === 'string' ? row.date.slice(0, 10) : '',
    durationMinutes,
    rpe,
    sessionTypes: sanitizeSessionTypes(row.session_types),
    topicIds: Array.isArray(row.topic_ids)
      ? row.topic_ids.filter((id): id is string => typeof id === 'string')
      : [],
    techniqueIds: Array.isArray(row.technique_ids)
      ? row.technique_ids.filter((id): id is string => typeof id === 'string')
      : [],
    notes: row.notes ?? '',
    ...(nextFocus ? { nextFocus } : {}),
    createdAt: row.created_at,
    ...(sparringRounds !== undefined ? { sparringRounds } : {}),
    ...(roundDurationMinutes !== undefined ? { roundDurationMinutes } : {}),
    ...(gymWorkout ? { gymWorkout } : {}),
  };
}

function sanitizePreferencesFromRemote(
  row: RemotePreferencesRow,
  localPrefs?: UserPreferences
): UserPreferences {
  const gymRoutines =
    row.gym_routines !== undefined ? row.gym_routines : localPrefs?.gymRoutines;
  const customGymExercises =
    row.custom_gym_exercises !== undefined
      ? row.custom_gym_exercises
      : localPrefs?.customGymExercises;
  const gymExerciseNotes =
    row.gym_exercise_notes !== undefined
      ? row.gym_exercise_notes
      : localPrefs?.gymExerciseNotes;
  const pinnedGymExerciseIds =
    row.pinned_gym_exercise_ids !== undefined
      ? row.pinned_gym_exercise_ids
      : localPrefs?.pinnedGymExerciseIds;
  const defaultDurationMinutes =
    row.default_duration_minutes !== undefined
      ? row.default_duration_minutes ?? undefined
      : localPrefs?.defaultDurationMinutes;
  const defaultRpe =
    row.default_rpe !== undefined ? row.default_rpe ?? undefined : localPrefs?.defaultRpe;
  const customFocusNote =
    row.custom_focus_note !== undefined
      ? row.custom_focus_note ?? undefined
      : localPrefs?.customFocusNote;
  const customFocusUpdatedAt =
    row.custom_focus_updated_at !== undefined
      ? row.custom_focus_updated_at ?? undefined
      : localPrefs?.customFocusUpdatedAt;
  const dismissedFocusSessionId =
    row.dismissed_focus_session_id !== undefined
      ? row.dismissed_focus_session_id ?? undefined
      : localPrefs?.dismissedFocusSessionId;

  return sanitizePreferences({
    weeklyGoalMode: row.weekly_goal_mode,
    weeklyGoalSessions: row.weekly_goal_sessions,
    weeklyGoalMinutes: row.weekly_goal_minutes,
    focusTechniqueIds: row.focus_technique_ids,
    templates: row.templates,
    customTimerPresets: row.custom_timer_presets,
    dismissedProficiencyNudges: row.dismissed_proficiency_nudges,
    ...(gymRoutines !== undefined ? { gymRoutines } : {}),
    ...(customGymExercises !== undefined ? { customGymExercises } : {}),
    ...(gymExerciseNotes !== undefined ? { gymExerciseNotes } : {}),
    ...(pinnedGymExerciseIds !== undefined ? { pinnedGymExerciseIds } : {}),
    ...(defaultDurationMinutes !== undefined ? { defaultDurationMinutes } : {}),
    ...(defaultRpe !== undefined ? { defaultRpe } : {}),
    ...(customFocusNote !== undefined ? { customFocusNote } : {}),
    ...(customFocusUpdatedAt !== undefined ? { customFocusUpdatedAt } : {}),
    ...(dismissedFocusSessionId !== undefined ? { dismissedFocusSessionId } : {}),
  });
}

function toRemotePreferences(
  prefs: UserPreferences,
  userId: string,
  updatedAt: string
): RemotePreferencesRow {
  return {
    user_id: userId,
    weekly_goal_mode: prefs.weeklyGoalMode,
    weekly_goal_sessions: prefs.weeklyGoalSessions,
    weekly_goal_minutes: prefs.weeklyGoalMinutes,
    focus_technique_ids: prefs.focusTechniqueIds,
    templates: prefs.templates,
    custom_timer_presets: prefs.customTimerPresets,
    dismissed_proficiency_nudges: prefs.dismissedProficiencyNudges,
    gym_routines: prefs.gymRoutines ?? [],
    custom_gym_exercises: prefs.customGymExercises ?? [],
    gym_exercise_notes: prefs.gymExerciseNotes ?? {},
    pinned_gym_exercise_ids: prefs.pinnedGymExerciseIds ?? [],
    default_duration_minutes: prefs.defaultDurationMinutes ?? null,
    default_rpe: prefs.defaultRpe ?? null,
    custom_focus_note: prefs.customFocusNote ?? null,
    custom_focus_updated_at: prefs.customFocusUpdatedAt ?? null,
    dismissed_focus_session_id: prefs.dismissedFocusSessionId ?? null,
    updated_at: updatedAt,
  };
}

interface RemoteRowBase {
  id: string;
  updated_at: string;
  deleted_at: string | null;
}

interface MergeCollectionOptions<TLocal extends { id: string }, TRemote extends RemoteRowBase> {
  localItems: TLocal[];
  localUpdatedAt: Record<string, string>;
  localDeleted: Record<string, string>;
  remoteRows: TRemote[];
  toRemote: (item: TLocal, updatedAt: string) => TRemote;
  fromRemote: (row: TRemote, localItem?: TLocal, remoteIsNewer?: boolean) => TLocal;
  needsBackfillPush?: (localItem: TLocal, remoteRow: TRemote) => boolean;
  isDeltaPull?: boolean;
  lastSyncedMs?: number;
}

interface MergeCollectionResult<TLocal, TRemote> {
  items: TLocal[];
  updatedAt: Record<string, string>;
  deleted: Record<string, string>;
  toUpsert: TRemote[];
  toSoftDelete: SoftDeleteOp[];
}

function mergeEntityCollection<TLocal extends { id: string }, TRemote extends RemoteRowBase>(
  opts: MergeCollectionOptions<TLocal, TRemote>
): MergeCollectionResult<TLocal, TRemote> {
  const localMap = new Map(opts.localItems.map((item) => [item.id, item]));
  const remoteMap = new Map(opts.remoteRows.map((row) => [row.id, row]));

  const allIds = new Set<string>([
    ...localMap.keys(),
    ...Object.keys(opts.localDeleted),
    ...remoteMap.keys(),
  ]);

  const items: TLocal[] = [];
  const updatedAt: Record<string, string> = {};
  const deleted: Record<string, string> = {};
  const toUpsert: TRemote[] = [];
  const toSoftDelete: SoftDeleteOp[] = [];
  const lastSyncedMs = opts.lastSyncedMs ?? 0;

  for (const id of allIds) {
    const localTombstone = opts.localDeleted[id];
    const localItem = localMap.get(id);
    const localState = localTombstone
      ? { deleted: true as const, ts: localTombstone }
      : localItem
        ? { deleted: false as const, ts: opts.localUpdatedAt[id] ?? SEED_EPOCH, item: localItem }
        : null;

    const remoteRow = remoteMap.get(id);
    const remoteState = remoteRow
      ? {
          deleted: Boolean(remoteRow.deleted_at),
          ts: remoteRow.deleted_at ?? remoteRow.updated_at,
          row: remoteRow,
        }
      : null;

    if (localState && !remoteState) {
      const shouldPush = !opts.isDeltaPull || toMs(localState.ts) > lastSyncedMs;
      if (!localState.deleted) {
        items.push(localState.item);
        updatedAt[id] = localState.ts;
        if (shouldPush) {
          toUpsert.push(opts.toRemote(localState.item, localState.ts));
        }
      } else {
        deleted[id] = localState.ts;
        if (opts.isDeltaPull && shouldPush) {
          toSoftDelete.push({ id, deletedAt: localState.ts });
        }
      }
      continue;
    }

    if (!localState && remoteState) {
      if (!remoteState.deleted) {
        items.push(opts.fromRemote(remoteState.row));
        updatedAt[id] = remoteState.ts;
      } else {
        deleted[id] = remoteState.ts;
      }
      continue;
    }

    if (localState && remoteState) {
      const localMs = toMs(localState.ts);
      const remoteMs = toMs(remoteState.ts);

      if (localMs > remoteMs) {
        if (!localState.deleted) {
          items.push(localState.item);
          updatedAt[id] = localState.ts;
          toUpsert.push(opts.toRemote(localState.item, localState.ts));
        } else {
          deleted[id] = localState.ts;
          if (!remoteState.deleted || toMs(remoteState.row.deleted_at) < localMs) {
            toSoftDelete.push({ id, deletedAt: localState.ts });
          }
        }
      } else if (
        localMs === remoteMs &&
        !localState.deleted &&
        !remoteState.deleted &&
        localState.ts !== SEED_EPOCH
      ) {
        // Equal timestamps on live edits: keep local item (avoiding partial-column wipe on delta-pull ties)
        // and backfill if the remote row now has newly-migrated default/empty columns.
        items.push(localState.item);
        updatedAt[id] = localState.ts;
        if (opts.needsBackfillPush?.(localState.item, remoteState.row)) {
          toUpsert.push(opts.toRemote(localState.item, localState.ts));
        }
      } else {
        if (!remoteState.deleted) {
          items.push(
            opts.fromRemote(
              remoteState.row,
              localState.deleted ? undefined : localState.item,
              remoteMs > localMs
            )
          );
          updatedAt[id] = remoteState.ts;
        } else {
          deleted[id] = remoteState.ts;
        }
      }
    }
  }

  return { items, updatedAt, deleted, toUpsert, toSoftDelete };
}

export function mergeAppDataWithRemote(
  localData: AppData,
  localMeta: SyncMeta,
  remote: RemoteDataset,
  userId: string,
  now: string = new Date().toISOString(),
  localPreferences?: UserPreferences,
  options?: { isDeltaPull?: boolean }
): MergeResult {
  const isDeltaPull = Boolean(options?.isDeltaPull);
  const lastSyncedMs = toMs(localMeta.lastSyncedAt);

  const localTopicIndex = new Map(localData.topics.map((t, index) => [t.id, index]));
  const remoteTopicOrder = new Map(remote.topics.map((r) => [r.id, r.sort_order]));

  const topicMerge = mergeEntityCollection<Topic, RemoteTopicRow>({
    localItems: localData.topics,
    localUpdatedAt: localMeta.topicUpdatedAt,
    localDeleted: localMeta.deletedTopics,
    remoteRows: remote.topics,
    toRemote: (topic, updatedAt) => ({
      user_id: userId,
      id: topic.id,
      name: topic.name,
      color: topic.color,
      category: topic.category,
      sort_order: localTopicIndex.get(topic.id) ?? 0,
      updated_at: updatedAt,
      deleted_at: null,
    }),
    fromRemote: sanitizeTopicFromRemote,
    isDeltaPull,
    lastSyncedMs,
  });

  topicMerge.items.sort((a, b) => {
    const orderA =
      localTopicIndex.get(a.id) ?? remoteTopicOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER;
    const orderB =
      localTopicIndex.get(b.id) ?? remoteTopicOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name, 'fi');
  });

  const techniqueMerge = mergeEntityCollection<Technique, RemoteTechniqueRow>({
    localItems: localData.techniques,
    localUpdatedAt: localMeta.techniqueUpdatedAt,
    localDeleted: localMeta.deletedTechniques,
    remoteRows: remote.techniques,
    toRemote: (tech, updatedAt) => {
      const normalized = normalizeTechniqueStanceFields(tech);
      const stanceAware = isStanceAware(normalized);
      return {
        user_id: userId,
        id: normalized.id,
        name: normalized.name,
        topic_id: normalized.topicId,
        proficiency: normalized.proficiency,
        notes: normalized.notes,
        video_url: normalized.videoUrl ?? '',
        position_tag: normalized.positionTag ?? '',
        related_technique_ids: normalized.relatedTechniqueIds ?? [],
        stance_aware: stanceAware,
        stances: stanceAware ? normalized.stances : null,
        created_at: normalized.createdAt,
        updated_at: updatedAt,
        deleted_at: null,
      };
    },
    fromRemote: sanitizeTechniqueFromRemote,
    needsBackfillPush: (local, row) =>
      (isStanceAware(local) && row.stance_aware === false) ||
      (Boolean(local.videoUrl) && row.video_url === '') ||
      (Boolean(local.positionTag) && row.position_tag === '') ||
      (Boolean(local.relatedTechniqueIds?.length) &&
        Array.isArray(row.related_technique_ids) &&
        row.related_technique_ids.length === 0),
    isDeltaPull,
    lastSyncedMs,
  });

  techniqueMerge.items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const sessionMerge = mergeEntityCollection<TrainingSession, RemoteSessionRow>({
    localItems: localData.sessions,
    localUpdatedAt: localMeta.sessionUpdatedAt,
    localDeleted: localMeta.deletedSessions,
    remoteRows: remote.sessions,
    toRemote: (session, updatedAt) => ({
      user_id: userId,
      id: session.id,
      date: session.date,
      duration_minutes: session.durationMinutes,
      rpe: session.rpe,
      session_types: session.sessionTypes,
      topic_ids: session.topicIds,
      technique_ids: session.techniqueIds,
      notes: session.notes,
      next_focus: session.nextFocus ?? '',
      sparring_rounds: session.sparringRounds ?? null,
      round_duration_minutes: session.roundDurationMinutes ?? null,
      gym_workout: session.gymWorkout ?? null,
      created_at: session.createdAt,
      updated_at: updatedAt,
      deleted_at: null,
    }),
    fromRemote: sanitizeSessionFromRemote,
    needsBackfillPush: (local, row) =>
      (Boolean(local.gymWorkout) && row.gym_workout === null) ||
      (Boolean(local.nextFocus) && row.next_focus === '') ||
      (local.sparringRounds !== undefined && row.sparring_rounds === null) ||
      (local.roundDurationMinutes !== undefined && row.round_duration_minutes === null),
    isDeltaPull,
    lastSyncedMs,
  });

  sessionMerge.items.sort((a, b) =>
    b.date !== a.date
      ? b.date.localeCompare(a.date)
      : b.createdAt.localeCompare(a.createdAt)
  );

  let mergedPreferences: UserPreferences | undefined;
  let mergedPreferencesUpdatedAt = localMeta.preferencesUpdatedAt;
  let preferencesToUpsert: RemotePreferencesRow | null = null;

  if (localPreferences) {
    const cleanLocal = sanitizePreferences(localPreferences);
    const localPrefsMs = toMs(localMeta.preferencesUpdatedAt);
    const remotePrefs = remote.preferences ?? null;
    const remotePrefsMs = remotePrefs ? toMs(remotePrefs.updated_at) : 0;

    if (remotePrefs && remotePrefsMs > localPrefsMs) {
      mergedPreferences = sanitizePreferencesFromRemote(remotePrefs, cleanLocal);
      mergedPreferencesUpdatedAt = remotePrefs.updated_at;
    } else if (remotePrefs && remotePrefsMs === localPrefsMs && localPrefsMs > 0) {
      mergedPreferences = cleanLocal;
      mergedPreferencesUpdatedAt = localMeta.preferencesUpdatedAt;
      const needsGymPrefsBackfill =
        (Array.isArray(remotePrefs.gym_routines) &&
          remotePrefs.gym_routines.length === 0 &&
          (cleanLocal.gymRoutines?.length ?? 0) > 0) ||
        (Array.isArray(remotePrefs.custom_gym_exercises) &&
          remotePrefs.custom_gym_exercises.length === 0 &&
          (cleanLocal.customGymExercises?.length ?? 0) > 0) ||
        (remotePrefs.gym_exercise_notes !== undefined &&
          typeof remotePrefs.gym_exercise_notes === 'object' &&
          remotePrefs.gym_exercise_notes !== null &&
          !Array.isArray(remotePrefs.gym_exercise_notes) &&
          Object.keys(remotePrefs.gym_exercise_notes).length === 0 &&
          Object.keys(cleanLocal.gymExerciseNotes ?? {}).length > 0) ||
        (Array.isArray(remotePrefs.pinned_gym_exercise_ids) &&
          remotePrefs.pinned_gym_exercise_ids.length === 0 &&
          (cleanLocal.pinnedGymExerciseIds?.length ?? 0) > 0);
      const needsExtendedPrefsBackfill =
        ((remotePrefs.default_duration_minutes === null ||
          remotePrefs.default_duration_minutes === undefined) &&
          cleanLocal.defaultDurationMinutes !== undefined &&
          cleanLocal.defaultDurationMinutes !== 60) ||
        ((remotePrefs.default_rpe === null || remotePrefs.default_rpe === undefined) &&
          cleanLocal.defaultRpe !== undefined &&
          cleanLocal.defaultRpe !== 7) ||
        ((remotePrefs.custom_focus_note === null ||
          remotePrefs.custom_focus_note === undefined) &&
          Boolean(cleanLocal.customFocusNote)) ||
        ((remotePrefs.custom_focus_updated_at === null ||
          remotePrefs.custom_focus_updated_at === undefined) &&
          Boolean(cleanLocal.customFocusUpdatedAt)) ||
        ((remotePrefs.dismissed_focus_session_id === null ||
          remotePrefs.dismissed_focus_session_id === undefined) &&
          Boolean(cleanLocal.dismissedFocusSessionId));
      if (needsGymPrefsBackfill || needsExtendedPrefsBackfill) {
        preferencesToUpsert = toRemotePreferences(
          cleanLocal,
          userId,
          localMeta.preferencesUpdatedAt ?? now
        );
      }
    } else if (remotePrefs && remotePrefsMs === localPrefsMs) {
      mergedPreferences = sanitizePreferencesFromRemote(remotePrefs, cleanLocal);
      mergedPreferencesUpdatedAt = remotePrefs.updated_at;
    } else if (remotePrefs && localPrefsMs > remotePrefsMs) {
      mergedPreferences = cleanLocal;
      mergedPreferencesUpdatedAt = localMeta.preferencesUpdatedAt;
      preferencesToUpsert = toRemotePreferences(
        cleanLocal,
        userId,
        localMeta.preferencesUpdatedAt ?? now
      );
    } else {
      mergedPreferences = cleanLocal;
      const shouldPushPrefs = !isDeltaPull || localPrefsMs > lastSyncedMs;
      if (shouldPushPrefs) {
        const ts = localMeta.preferencesUpdatedAt ?? SEED_EPOCH;
        mergedPreferencesUpdatedAt = ts;
        preferencesToUpsert = toRemotePreferences(cleanLocal, userId, ts);
      }
    }
  }

  return {
    data: {
      version: 1,
      topics: topicMerge.items,
      techniques: techniqueMerge.items,
      sessions: sessionMerge.items,
    },
    meta: {
      topicUpdatedAt: topicMerge.updatedAt,
      techniqueUpdatedAt: techniqueMerge.updatedAt,
      sessionUpdatedAt: sessionMerge.updatedAt,
      deletedTopics: topicMerge.deleted,
      deletedTechniques: techniqueMerge.deleted,
      deletedSessions: sessionMerge.deleted,
      preferencesUpdatedAt: mergedPreferencesUpdatedAt,
      hasPendingChanges: false,
      lastSyncedAt: now,
      lastSyncedUserId: userId,
      lastServerSyncedAt: localMeta.lastServerSyncedAt,
      lastSignedInUserId: userId,
    },
    pushPlan: {
      topicsToUpsert: topicMerge.toUpsert,
      techniquesToUpsert: techniqueMerge.toUpsert,
      sessionsToUpsert: sessionMerge.toUpsert,
      topicsToSoftDelete: topicMerge.toSoftDelete,
      techniquesToSoftDelete: techniqueMerge.toSoftDelete,
      sessionsToSoftDelete: sessionMerge.toSoftDelete,
      preferencesToUpsert,
    },
    ...(mergedPreferences ? { preferences: mergedPreferences } : {}),
  };
}

const PAGE_SIZE = 1000;
const UPSERT_CHUNK_SIZE = 200;
const SOFT_DELETE_CHUNK_SIZE = 200;
const DELTA_CLOCK_SKEW_MS = 60_000;

class SyncQueryError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'SyncQueryError';
    this.code = code;
  }
}

function chunkArray<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function getMaxServerSyncedAt(remote: RemoteDataset): string | null {
  let maxMs = 0;
  let maxIso: string | null = null;
  const inspect = (iso: string | undefined) => {
    if (!iso || typeof iso !== 'string') return;
    const ms = toMs(iso);
    if (ms > maxMs) {
      maxMs = ms;
      maxIso = iso;
    }
  };
  for (const row of remote.topics) inspect(row.synced_at);
  for (const row of remote.techniques) inspect(row.synced_at);
  for (const row of remote.sessions) inspect(row.synced_at);
  return maxIso;
}

function isMissingTableOrColumnError(error: { code?: string; message?: string }): boolean {
  if (
    error.code === 'PGRST204' ||
    error.code === 'PGRST205' ||
    error.code === '42703' ||
    error.code === '42P01'
  ) {
    return true;
  }
  return /could not find .* (column|table)|column .* does not exist|relation .* does not exist|schema cache/i.test(
    error.message ?? ''
  );
}

async function fetchAllUserRows<T>(
  client: SupabaseClient,
  table: 'topics' | 'techniques' | 'training_sessions',
  userId: string,
  errorPrefix: string,
  watermark?: string | null
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;

  while (true) {
    let baseQuery = client.from(table).select('*').eq('user_id', userId);
    if (watermark && typeof (baseQuery as { gte?: unknown }).gte === 'function') {
      baseQuery = (baseQuery as typeof baseQuery & { gte: (col: string, val: string) => typeof baseQuery }).gte(
        'synced_at',
        watermark
      );
    }
    const query = baseQuery.order('id', { ascending: true });

    const { data, error } =
      typeof query.range === 'function'
        ? await query.range(from, from + PAGE_SIZE - 1)
        : await (query as unknown as Promise<{
            data: T[] | null;
            error: { code?: string; message: string } | null;
          }>);

    if (error) {
      throw new SyncQueryError(`${errorPrefix}: ${error.message}`, error.code);
    }

    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return rows;
}

async function fetchRemotePreferences(
  client: SupabaseClient,
  userId: string
): Promise<RemotePreferencesRow | null> {
  const query = client
    .from('user_preferences')
    .select('*')
    .eq('user_id', userId)
    .order('user_id', { ascending: true });

  const { data, error } =
    typeof query.range === 'function'
      ? await query.range(0, 0)
      : await (query as unknown as Promise<{
          data: RemotePreferencesRow[] | null;
          error: { code?: string; message?: string } | null;
        }>);

  if (error) {
    if (isMissingTableOrColumnError(error)) {
      return null;
    }
    throw new Error(`Asetusten haku epäonnistui: ${error.message}`);
  }

  return (data?.[0] as RemotePreferencesRow | undefined) ?? null;
}

export async function pullRemoteDataset(
  client: SupabaseClient,
  userId: string,
  since?: string | null,
  options?: { onSchemaFallback?: (fallback: SyncSchemaFallback) => void }
): Promise<RemoteDataset & { usedDelta: boolean }> {
  const sinceMs = toMs(since);
  const watermark =
    since && sinceMs > 0 ? new Date(Math.max(0, sinceMs - DELTA_CLOCK_SKEW_MS)).toISOString() : null;

  const preferencesPromise = fetchRemotePreferences(client, userId).then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error })
  );

  const fetchEntities = async (wm: string | null) =>
    Promise.all([
      fetchAllUserRows<RemoteTopicRow>(
        client,
        'topics',
        userId,
        'Aihealueiden haku epäonnistui',
        wm
      ),
      fetchAllUserRows<RemoteTechniqueRow>(
        client,
        'techniques',
        userId,
        'Tekniikoiden haku epäonnistui',
        wm
      ),
      fetchAllUserRows<RemoteSessionRow>(
        client,
        'training_sessions',
        userId,
        'Treenien haku epäonnistui',
        wm
      ),
    ]);

  let usedDelta = Boolean(watermark);
  let topics: RemoteTopicRow[];
  let techniques: RemoteTechniqueRow[];
  let sessions: RemoteSessionRow[];

  try {
    [topics, techniques, sessions] = await fetchEntities(watermark);
  } catch (err) {
    if (
      watermark &&
      err instanceof Error &&
      isMissingTableOrColumnError({
        code: err instanceof SyncQueryError ? err.code : undefined,
        message: err.message,
      })
    ) {
      options?.onSchemaFallback?.('server_synced_at');
      usedDelta = false;
      [topics, techniques, sessions] = await fetchEntities(null);
    } else {
      throw err;
    }
  }

  const prefResult = await preferencesPromise;
  if (!prefResult.ok) {
    throw prefResult.error;
  }
  const preferences = prefResult.value;
  return { topics, techniques, sessions, preferences, usedDelta };
}

export async function applySoftDeletes(
  client: SupabaseClient,
  table: 'topics' | 'techniques' | 'training_sessions',
  userId: string,
  ops: SoftDeleteOp[]
): Promise<void> {
  if (ops.length === 0) return;

  const byTimestamp = new Map<string, string[]>();
  for (const op of ops) {
    const list = byTimestamp.get(op.deletedAt);
    if (list) list.push(op.id);
    else byTimestamp.set(op.deletedAt, [op.id]);
  }

  for (const [deletedAt, ids] of byTimestamp.entries()) {
    for (let i = 0; i < ids.length; i += SOFT_DELETE_CHUNK_SIZE) {
      const chunk = ids.slice(i, i + SOFT_DELETE_CHUNK_SIZE);
      const { error } = await client
        .from(table)
        .update({ deleted_at: deletedAt, updated_at: deletedAt })
        .eq('user_id', userId)
        .in('id', chunk);
      if (error) {
        throw new Error(`Poiston synkronointi epäonnistui (${table}): ${error.message}`);
      }
    }
  }
}

interface ClientSchemaHints {
  techStripIdx?: number;
  sessionStripIdx?: number;
  prefStripIdx?: number;
  skipDelta?: boolean;
}

const schemaHintsCache = new WeakMap<SupabaseClient, Map<string, ClientSchemaHints>>();

function getSchemaHints(client: SupabaseClient, userId: string): ClientSchemaHints {
  let byUser = schemaHintsCache.get(client);
  if (!byUser) {
    byUser = new Map<string, ClientSchemaHints>();
    schemaHintsCache.set(client, byUser);
  }
  let hints = byUser.get(userId);
  if (!hints) {
    hints = {};
    byUser.set(userId, hints);
  }
  return hints;
}

function clearSchemaHints(client: SupabaseClient, userId: string): void {
  schemaHintsCache.get(client)?.delete(userId);
}

export async function pushSyncPlan(
  client: SupabaseClient,
  userId: string,
  plan: SyncPushPlan,
  options?: { onSchemaFallback?: (fallback: SyncSchemaFallback) => void }
): Promise<void> {
  const hints = getSchemaHints(client, userId);

  const upsertTasks: Promise<void>[] = [];

  if (plan.topicsToUpsert.length > 0) {
    upsertTasks.push(
      (async () => {
        for (const chunk of chunkArray(plan.topicsToUpsert, UPSERT_CHUNK_SIZE)) {
          const { error } = await client
            .from('topics')
            .upsert(chunk, { onConflict: 'user_id,id' });
          if (error) {
            throw new Error(`Aihealueiden tallennus epäonnistui: ${error.message}`);
          }
        }
      })()
    );
  }

  if (plan.techniquesToUpsert.length > 0) {
    upsertTasks.push(
      (async () => {
        const techStripSteps: Array<Array<keyof RemoteTechniqueRow>> = [
          [],
          ['stance_aware', 'stances'],
          ['stance_aware', 'stances', 'video_url', 'position_tag', 'related_technique_ids'],
        ];
        let techStripIdx = Math.min(hints.techStripIdx ?? 0, techStripSteps.length - 1);

        for (const chunk of chunkArray(plan.techniquesToUpsert, UPSERT_CHUNK_SIZE)) {
          let lastError: { code?: string; message?: string } | null = null;
          for (let i = techStripIdx; i < techStripSteps.length; i++) {
            const keysToStrip = techStripSteps[i];
            const stripSet = new Set<string>(keysToStrip);
            const rows =
              keysToStrip.length === 0
                ? chunk
                : chunk.map((row) =>
                    Object.fromEntries(Object.entries(row).filter(([k]) => !stripSet.has(k)))
                  );
            const { error } = await client
              .from('techniques')
              .upsert(rows, { onConflict: 'user_id,id' });
            if (!error) {
              lastError = null;
              techStripIdx = i;
              break;
            }
            lastError = error;
            if (!isMissingTableOrColumnError(error)) {
              break;
            }
          }
          if (lastError) {
            throw new Error(`Tekniikoiden tallennus epäonnistui: ${lastError.message}`);
          }
        }

        if (techStripIdx > 0) {
          hints.techStripIdx = techStripIdx;
        }
        if (techStripIdx >= 1) {
          options?.onSchemaFallback?.('technique_stances');
        }
        if (techStripIdx >= 2) {
          options?.onSchemaFallback?.('technique_extended');
        }
      })()
    );
  }

  if (plan.sessionsToUpsert.length > 0) {
    upsertTasks.push(
      (async () => {
        const stripSteps: Array<Array<keyof RemoteSessionRow>> = [
          [],
          ['gym_workout'],
          ['gym_workout', 'next_focus'],
          ['gym_workout', 'next_focus', 'sparring_rounds', 'round_duration_minutes'],
        ];
        let sessionStripIdx = Math.min(hints.sessionStripIdx ?? 0, stripSteps.length - 1);
        const usedFallbacks = new Set<SyncSchemaFallback>();

        for (const chunk of chunkArray(plan.sessionsToUpsert, UPSERT_CHUNK_SIZE)) {
          let lastUpsertError: { code?: string; message?: string } | null = null;
          let prevAttemptKeys = '';
          let succeededStripIdx = sessionStripIdx;

          for (let i = sessionStripIdx; i < stripSteps.length; i++) {
            const keysToStrip = stripSteps[i];
            const stripSet = new Set<string>(keysToStrip);
            const rows =
              keysToStrip.length === 0
                ? chunk
                : chunk.map((row) =>
                    Object.fromEntries(
                      Object.entries(row).filter(([k]) => !stripSet.has(k))
                    )
                  );

            const attemptKeys = rows[0] ? Object.keys(rows[0]).sort().join(',') : '';
            if (i > sessionStripIdx && attemptKeys === prevAttemptKeys) {
              continue;
            }
            prevAttemptKeys = attemptKeys;

            const { error } = await client
              .from('training_sessions')
              .upsert(rows, { onConflict: 'user_id,id' });
            if (!error) {
              lastUpsertError = null;
              succeededStripIdx = i;
              break;
            }
            lastUpsertError = error;
            if (!isMissingTableOrColumnError(error)) {
              break;
            }
          }

          if (lastUpsertError) {
            throw new Error(`Treenien tallennus epäonnistui: ${lastUpsertError.message}`);
          }
          sessionStripIdx = succeededStripIdx;
          const succeededWithStrip = stripSteps[succeededStripIdx];
          if (succeededWithStrip.includes('gym_workout')) {
            usedFallbacks.add('session_gym');
          }
          if (succeededWithStrip.includes('next_focus')) {
            usedFallbacks.add('session_learning');
          }
          if (succeededWithStrip.includes('sparring_rounds')) {
            usedFallbacks.add('session_extended');
          }
        }

        if (sessionStripIdx > 0) {
          hints.sessionStripIdx = sessionStripIdx;
        }
        for (const fb of usedFallbacks) {
          options?.onSchemaFallback?.(fb);
        }
      })()
    );
  }

  if (plan.preferencesToUpsert) {
    const prefsPayload = plan.preferencesToUpsert;
    upsertTasks.push(
      (async () => {
        const extKeys: Array<keyof RemotePreferencesRow> = [
          'default_duration_minutes',
          'default_rpe',
          'custom_focus_note',
          'custom_focus_updated_at',
          'dismissed_focus_session_id',
        ];
        const gymKeys: Array<keyof RemotePreferencesRow> = [
          'gym_routines',
          'custom_gym_exercises',
          'gym_exercise_notes',
          'pinned_gym_exercise_ids',
        ];
        const prefStripSteps: Array<Array<keyof RemotePreferencesRow>> = [
          [],
          extKeys,
          [...extKeys, ...gymKeys],
        ];

        const startIdx = Math.min(hints.prefStripIdx ?? 0, prefStripSteps.length - 1);
        let lastPrefError: { code?: string; message?: string } | null = null;
        let succeededPrefStrip: Array<keyof RemotePreferencesRow> | null = null;
        let succeededIdx = startIdx;

        for (let i = startIdx; i < prefStripSteps.length; i++) {
          const keysToStrip = prefStripSteps[i];
          const stripSet = new Set<string>(keysToStrip);
          const payload =
            keysToStrip.length === 0
              ? prefsPayload
              : Object.fromEntries(
                  Object.entries(prefsPayload).filter(([k]) => !stripSet.has(k))
                );
          const { error } = await client
            .from('user_preferences')
            .upsert(payload, { onConflict: 'user_id' });
          if (!error) {
            lastPrefError = null;
            succeededPrefStrip = keysToStrip;
            succeededIdx = i;
            break;
          }
          lastPrefError = error;
          if (!isMissingTableOrColumnError(error)) {
            break;
          }
        }

        if (lastPrefError) {
          if (!isMissingTableOrColumnError(lastPrefError)) {
            throw new Error(`Asetusten tallennus epäonnistui: ${lastPrefError.message}`);
          }
          options?.onSchemaFallback?.('preferences_table');
        } else if (succeededPrefStrip) {
          if (succeededIdx > 0) {
            hints.prefStripIdx = succeededIdx;
          }
          if (succeededPrefStrip.includes('default_duration_minutes')) {
            options?.onSchemaFallback?.('preferences_extended');
          }
          if (succeededPrefStrip.includes('gym_routines')) {
            options?.onSchemaFallback?.('preferences_gym');
          }
        }
      })()
    );
  }

  if (upsertTasks.length > 0) {
    await Promise.all(upsertTasks);
  }

  await Promise.all([
    applySoftDeletes(client, 'topics', userId, plan.topicsToSoftDelete),
    applySoftDeletes(client, 'techniques', userId, plan.techniquesToSoftDelete),
    applySoftDeletes(client, 'training_sessions', userId, plan.sessionsToSoftDelete),
  ]);
}

export async function syncWithSupabase(
  client: SupabaseClient,
  userId: string,
  localData: AppData,
  localMeta: SyncMeta,
  localPreferences?: UserPreferences,
  options?: { forceFull?: boolean }
): Promise<{
  data: AppData;
  meta: SyncMeta;
  preferences?: UserPreferences;
  schemaFallbacks: SyncSchemaFallback[];
  didVerifySchema: boolean;
}> {
  if (options?.forceFull) {
    clearSchemaHints(client, userId);
  }
  const hints = getSchemaHints(client, userId);
  const wantDelta =
    !options?.forceFull &&
    !hints.skipDelta &&
    Boolean(localMeta.lastServerSyncedAt) &&
    localMeta.lastSyncedUserId === userId;

  const fallbacks = new Set<SyncSchemaFallback>();
  const remote = await pullRemoteDataset(
    client,
    userId,
    wantDelta ? localMeta.lastServerSyncedAt : null,
    {
      onSchemaFallback: (fallback) => {
        fallbacks.add(fallback);
        if (fallback === 'server_synced_at') {
          hints.skipDelta = true;
        }
      },
    }
  );
  const useDelta = remote.usedDelta;
  const now = new Date().toISOString();
  const merged = mergeAppDataWithRemote(
    localData,
    localMeta,
    remote,
    userId,
    now,
    localPreferences,
    { isDeltaPull: useDelta }
  );

  const maxPulledSyncedAt = getMaxServerSyncedAt(remote);
  let nextServerSyncedAt: string | null;
  if (fallbacks.has('server_synced_at')) {
    nextServerSyncedAt = null;
  } else if (maxPulledSyncedAt !== null) {
    if (
      useDelta &&
      localMeta.lastServerSyncedAt &&
      toMs(localMeta.lastServerSyncedAt) > toMs(maxPulledSyncedAt)
    ) {
      nextServerSyncedAt = localMeta.lastServerSyncedAt;
    } else {
      nextServerSyncedAt = maxPulledSyncedAt;
    }
  } else if (useDelta) {
    nextServerSyncedAt = localMeta.lastServerSyncedAt;
  } else {
    nextServerSyncedAt = null;
  }
  merged.meta.lastServerSyncedAt = nextServerSyncedAt;
  merged.meta.lastSignedInUserId = userId;
  if (remote.techniques.length > 0) {
    const sampleTech = remote.techniques[0];
    if (sampleTech.stance_aware === undefined) {
      fallbacks.add('technique_stances');
    }
    if (sampleTech.video_url === undefined) {
      fallbacks.add('technique_extended');
    }
  }
  if (remote.sessions.length > 0) {
    const sampleSession = remote.sessions[0];
    if (sampleSession.gym_workout === undefined) {
      fallbacks.add('session_gym');
    }
    if (sampleSession.next_focus === undefined) {
      fallbacks.add('session_learning');
    }
    if (sampleSession.sparring_rounds === undefined) {
      fallbacks.add('session_extended');
    }
  }
  if (remote.preferences) {
    if (remote.preferences.gym_routines === undefined) {
      fallbacks.add('preferences_gym');
    }
    if (remote.preferences.default_duration_minutes === undefined) {
      fallbacks.add('preferences_extended');
    }
  }

  await pushSyncPlan(client, userId, merged.pushPlan, {
    onSchemaFallback: (fallback) => fallbacks.add(fallback),
  });

  const verifiedTechniques =
    remote.techniques.length > 0 || merged.pushPlan.techniquesToUpsert.length > 0;
  const verifiedSessions =
    remote.sessions.length > 0 || merged.pushPlan.sessionsToUpsert.length > 0;
  const verifiedPreferences = Boolean(remote.preferences || merged.pushPlan.preferencesToUpsert);

  const didVerifySchema =
    !useDelta || (verifiedTechniques && verifiedSessions && verifiedPreferences);

  return {
    data: merged.data,
    meta: merged.meta,
    ...(merged.preferences ? { preferences: merged.preferences } : {}),
    schemaFallbacks: Array.from(fallbacks),
    didVerifySchema,
  };
}
