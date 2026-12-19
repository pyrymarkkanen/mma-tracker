import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createInitialAppData } from '../data/defaultSeed';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import {
  AppData,
  GymExercise,
  GymRoutine,
  GymWorkoutData,
  ProficiencyLevel,
  Technique,
  TimerPreset,
  Topic,
  TopicCategory,
  TrainingSession,
  TrainingTemplate,
  UserPreferences,
} from '../types/training';
import {
  createDefaultPreferences,
  loadPreferences,
  MAX_FOCUS_TECHNIQUES,
  MAX_PINNED_GYM_EXERCISES,
  sanitizePreferences,
  savePreferences,
} from '../utils/preferences';
import { importAppDataJson, loadAppData, saveAppData } from '../utils/storage';
import {
  normalizeTechniqueStanceFields,
  removeRelatedTechniqueId,
} from '../utils/stance';
import {
  buildMetaAfterFullReplace,
  createEmptySyncMeta,
  loadSyncMeta,
  saveSyncMeta,
  SyncMeta,
  SyncStatus,
} from '../utils/syncMeta';
import { useAuth } from './AuthContext';

export interface ToastMessage {
  id: string;
  text: string;
  variant: 'success' | 'info' | 'error';
  actionLabel?: string;
  onAction?: () => void;
  durationMs: number;
}

interface NewSessionInput {
  date: string;
  durationMinutes: number;
  rpe: number;
  sessionTypes: TrainingSession['sessionTypes'];
  topicIds: string[];
  techniqueIds: string[];
  notes: string;
  nextFocus?: string;
  sparringRounds?: number;
  roundDurationMinutes?: number;
  gymWorkout?: GymWorkoutData;
}

interface TrainingContextValue {
  data: AppData;
  preferences: UserPreferences;
  toast: ToastMessage | null;
  showToast: (
    text: string,
    variant?: ToastMessage['variant'],
    action?: { label: string; onAction: () => void }
  ) => void;
  dismissToast: () => void;
  setToastPaused: (paused: boolean) => void;
  addSession: (input: NewSessionInput) => TrainingSession;
  updateSession: (id: string, input: NewSessionInput) => void;
  deleteSession: (id: string) => void;
  addTopic: (name: string, color: string, category: TopicCategory) => Topic;
  updateTopic: (id: string, patch: Partial<Pick<Topic, 'name' | 'color' | 'category'>>) => void;
  deleteTopic: (id: string, reassignToTopicId?: string) => void;
  addTechnique: (
    name: string,
    topicId: string,
    proficiency?: ProficiencyLevel,
    notes?: string,
    extra?: Partial<
      Pick<
        Technique,
        'videoUrl' | 'positionTag' | 'relatedTechniqueIds' | 'stanceAware' | 'stances'
      >
    >
  ) => Technique;
  updateTechnique: (
    id: string,
    patch: Partial<
      Pick<
        Technique,
        | 'name'
        | 'topicId'
        | 'proficiency'
        | 'notes'
        | 'videoUrl'
        | 'positionTag'
        | 'relatedTechniqueIds'
        | 'stanceAware'
        | 'stances'
      >
    >
  ) => void;
  deleteTechnique: (id: string) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  toggleFocusTechnique: (techId: string) => void;
  dismissProficiencyNudge: (techId: string, currentLevel: ProficiencyLevel) => void;
  saveTemplate: (tpl: Omit<TrainingTemplate, 'id'>) => TrainingTemplate;
  deleteTemplate: (id: string) => void;
  saveTimerPreset: (preset: Omit<TimerPreset, 'id' | 'isCustom'>) => TimerPreset;
  deleteTimerPreset: (id: string) => void;
  saveGymRoutine: (
    routine: Omit<GymRoutine, 'id' | 'updatedAt'> & { id?: string }
  ) => GymRoutine;
  deleteGymRoutine: (id: string) => void;
  addCustomGymExercise: (input: Omit<GymExercise, 'id' | 'isCustom'>) => GymExercise;
  updateCustomGymExercise: (
    id: string,
    patch: Partial<Pick<GymExercise, 'name' | 'muscleGroup' | 'equipment' | 'defaultRestSeconds'>>
  ) => void;
  deleteCustomGymExercise: (id: string) => void;
  setGymExerciseNote: (exerciseId: string, note: string) => void;
  togglePinnedGymExercise: (exerciseId: string) => void;
  loadDemoData: () => void;
  importData: (jsonString: string, mode?: 'replace' | 'merge') => void;
  resetData: () => void;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  lastSyncedUserId: string | null;
  syncError: string | null;
  syncSchemaWarning: string | null;
  hasPendingChanges: boolean;
  syncNow: (opts?: { forceFull?: boolean }) => Promise<boolean>;
}

export interface ToastContextValue {
  toast: ToastMessage | null;
  showToast: (
    text: string,
    variant?: ToastMessage['variant'],
    action?: { label: string; onAction: () => void }
  ) => void;
  dismissToast: () => void;
  setToastPaused: (paused: boolean) => void;
}

export interface SyncStatusContextValue {
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  lastSyncedUserId: string | null;
  syncError: string | null;
  syncSchemaWarning: string | null;
  hasPendingChanges: boolean;
  syncNow: (opts?: { forceFull?: boolean }) => Promise<boolean>;
}

const TrainingContext = createContext<TrainingContextValue | null>(null);
const TrainingToastContext = createContext<ToastContextValue | null>(null);
const TrainingSyncContext = createContext<SyncStatusContextValue | null>(null);

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export const TrainingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  const [data, setData] = useState<AppData>(() => loadAppData());
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [syncMeta, setSyncMeta] = useState<SyncMeta>(() => loadSyncMeta());
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [toastPaused, setToastPaused] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => {
    if (!user) return 'local';
    return isOffline() ? 'offline' : 'syncing';
  });
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSchemaWarning, setSyncSchemaWarning] = useState<string | null>(null);
  const [mutationTick, setMutationTick] = useState(0);

  const dataRef = useRef<AppData>(data);
  const prefsRef = useRef<UserPreferences>(preferences);
  const metaRef = useRef<SyncMeta>(syncMeta);
  const userRef = useRef(user);
  userRef.current = user;

  const mutationVersionRef = useRef(0);
  const syncInFlightRef = useRef(false);
  const resyncQueuedRef = useRef(false);
  const lastSyncCompletedAtRef = useRef(0);

  const didMountDataRef = useRef(false);
  const didMountPrefsRef = useRef(false);
  const didMountMetaRef = useRef(false);

  useEffect(() => {
    if (!didMountDataRef.current) {
      didMountDataRef.current = true;
      return;
    }
    saveAppData(data);
  }, [data]);

  useEffect(() => {
    if (!didMountPrefsRef.current) {
      didMountPrefsRef.current = true;
      return;
    }
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    if (!didMountMetaRef.current) {
      didMountMetaRef.current = true;
      return;
    }
    saveSyncMeta(syncMeta);
  }, [syncMeta]);

  useEffect(() => {
    if (!toast || toastPaused) return;
    const timer = window.setTimeout(() => setToast(null), toast.durationMs);
    return () => window.clearTimeout(timer);
  }, [toast, toastPaused]);

  const dismissToast = useCallback(() => {
    setToastPaused(false);
    setToast(null);
  }, []);

  const showToast = useCallback(
    (
      text: string,
      variant: ToastMessage['variant'] = 'success',
      action?: { label: string; onAction: () => void }
    ) => {
      const durationMs = action ? 7000 : variant === 'error' ? 5000 : 3400;
      setToastPaused(false);
      setToast((prev) => {
        if (prev?.actionLabel && !action && variant !== 'error') {
          return prev;
        }
        return {
          id: generateId('toast'),
          text,
          variant,
          actionLabel: action?.label,
          onAction: action?.onAction,
          durationMs,
        };
      });
    },
    []
  );

  const commitLocalUpdate = useCallback(
    (
      updater: (
        prevData: AppData,
        prevMeta: SyncMeta,
        now: string,
        prevPrefs: UserPreferences
      ) => { data: AppData; meta: SyncMeta; prefs?: UserPreferences }
    ) => {
      const now = new Date().toISOString();
      const { data: nextData, meta: nextMeta, prefs: nextPrefs } = updater(
        dataRef.current,
        metaRef.current,
        now,
        prefsRef.current
      );
      dataRef.current = nextData;
      metaRef.current = nextMeta;
      if (nextPrefs !== undefined) {
        prefsRef.current = nextPrefs;
        setPreferences(nextPrefs);
      }
      mutationVersionRef.current += 1;
      setData(nextData);
      setSyncMeta(nextMeta);
      setMutationTick((tick) => tick + 1);
    },
    []
  );

  const syncNow = useCallback(async (opts?: { forceFull?: boolean }): Promise<boolean> => {
    const activeUser = userRef.current;
    if (!isSupabaseConfigured || !activeUser) {
      setSyncStatus('local');
      setSyncError(null);
      setSyncSchemaWarning(null);
      return true;
    }

    if (isOffline()) {
      setSyncStatus('offline');
      return false;
    }

    if (syncInFlightRef.current) {
      resyncQueuedRef.current = true;
      return false;
    }

    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    setSyncError(null);

    const activeUserId = activeUser.id;
    const startedVersion = mutationVersionRef.current;
    let succeeded = false;

    try {
      const [supabaseClient, syncMod] = await Promise.all([
        getSupabase(),
        import('../utils/sync'),
      ]);
      if (!supabaseClient) {
        setSyncStatus('local');
        return true;
      }

      const result = await syncMod.syncWithSupabase(
        supabaseClient,
        activeUserId,
        dataRef.current,
        metaRef.current,
        prefsRef.current,
        opts
      );

      if (userRef.current?.id !== activeUserId) {
        return false;
      }

      if (mutationVersionRef.current !== startedVersion) {
        resyncQueuedRef.current = true;
      } else {
        dataRef.current = result.data;
        metaRef.current = result.meta;
        setData(result.data);
        setSyncMeta(result.meta);
        if (result.preferences) {
          prefsRef.current = result.preferences;
          setPreferences(result.preferences);
        }
        if (result.schemaFallbacks.length > 0) {
          setSyncSchemaWarning(syncMod.formatSyncSchemaWarning(result.schemaFallbacks));
        } else if (opts?.forceFull || result.didVerifySchema) {
          setSyncSchemaWarning(null);
        }
        setSyncStatus('synced');
        lastSyncCompletedAtRef.current = Date.now();
        succeeded = true;
      }
    } catch (err) {
      if (userRef.current?.id !== activeUserId) {
        return false;
      }
      if (isOffline()) {
        setSyncStatus('offline');
      } else {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Synkronointi epäonnistui.');
      }
    } finally {
      syncInFlightRef.current = false;
      if (resyncQueuedRef.current && userRef.current?.id === activeUserId) {
        resyncQueuedRef.current = false;
        void syncNow();
      }
    }
    return succeeded;
  }, []);

  // Trigger sync on sign-in and reset local cache if switching to a different account
  useEffect(() => {
    if (!user) {
      resyncQueuedRef.current = false;
      setSyncStatus('local');
      setSyncError(null);
      setSyncSchemaWarning(null);
      return;
    }

    if (metaRef.current.lastSyncedUserId && metaRef.current.lastSyncedUserId !== user.id) {
      const freshData = createInitialAppData();
      const freshPrefs = createDefaultPreferences();
      const freshMeta = createEmptySyncMeta();
      dataRef.current = freshData;
      prefsRef.current = freshPrefs;
      metaRef.current = freshMeta;
      mutationVersionRef.current += 1;
      setData(freshData);
      setPreferences(freshPrefs);
      setSyncMeta(freshMeta);
    }

    void syncNow();
  }, [user, syncNow]);

  // Debounced sync after local mutations when signed in
  useEffect(() => {
    if (!user || mutationTick === 0) return;
    if (isOffline()) {
      setSyncStatus('offline');
      return;
    }

    const timer = window.setTimeout(() => {
      void syncNow();
    }, 600);

    return () => window.clearTimeout(timer);
  }, [user, mutationTick, syncNow]);

  // Sync on network reconnect and tab focus
  useEffect(() => {
    const handleOnline = () => {
      if (userRef.current) {
        void syncNow();
      }
    };

    const handleOffline = () => {
      if (userRef.current) {
        setSyncStatus('offline');
      }
    };

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        userRef.current &&
        Date.now() - lastSyncCompletedAtRef.current >= 15_000
      ) {
        void syncNow();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [syncNow]);

  const addSession = useCallback(
    (input: NewSessionInput): TrainingSession => {
      const trimmedFocus = input.nextFocus?.trim().slice(0, 280);
      const created: TrainingSession = {
        id: generateId('session'),
        date: input.date,
        durationMinutes: input.durationMinutes,
        rpe: input.rpe,
        sessionTypes: input.sessionTypes,
        topicIds: input.topicIds,
        techniqueIds: input.techniqueIds,
        notes: input.notes,
        ...(trimmedFocus ? { nextFocus: trimmedFocus } : {}),
        createdAt: new Date().toISOString(),
        ...(input.sparringRounds !== undefined ? { sparringRounds: input.sparringRounds } : {}),
        ...(input.roundDurationMinutes !== undefined
          ? { roundDurationMinutes: input.roundDurationMinutes }
          : {}),
        ...(input.gymWorkout ? { gymWorkout: input.gymWorkout } : {}),
      };
      commitLocalUpdate((prevData, prevMeta, now) => {
        const nextDeletedSessions = { ...prevMeta.deletedSessions };
        delete nextDeletedSessions[created.id];
        return {
          data: {
            ...prevData,
            sessions: [created, ...prevData.sessions],
          },
          meta: {
            ...prevMeta,
            sessionUpdatedAt: { ...prevMeta.sessionUpdatedAt, [created.id]: now },
            deletedSessions: nextDeletedSessions,
            hasPendingChanges: true,
          },
        };
      });
      showToast('Treeni tallennettu.');
      return created;
    },
    [commitLocalUpdate, showToast]
  );

  const updateSession = useCallback(
    (id: string, input: NewSessionInput) => {
      const trimmedFocus = input.nextFocus?.trim().slice(0, 280);
      commitLocalUpdate((prevData, prevMeta, now) => {
        const nextDeletedSessions = { ...prevMeta.deletedSessions };
        delete nextDeletedSessions[id];
        return {
          data: {
            ...prevData,
            sessions: prevData.sessions.map((s) => {
              if (s.id !== id) return s;
              const next: TrainingSession = {
                id: s.id,
                createdAt: s.createdAt,
                date: input.date,
                durationMinutes: input.durationMinutes,
                rpe: input.rpe,
                sessionTypes: input.sessionTypes,
                topicIds: input.topicIds,
                techniqueIds: input.techniqueIds,
                notes: input.notes,
                ...(trimmedFocus ? { nextFocus: trimmedFocus } : {}),
                ...(input.sparringRounds !== undefined
                  ? { sparringRounds: input.sparringRounds }
                  : {}),
                ...(input.roundDurationMinutes !== undefined
                  ? { roundDurationMinutes: input.roundDurationMinutes }
                  : {}),
                ...(input.gymWorkout ? { gymWorkout: input.gymWorkout } : {}),
              };
              return next;
            }),
          },
          meta: {
            ...prevMeta,
            sessionUpdatedAt: { ...prevMeta.sessionUpdatedAt, [id]: now },
            deletedSessions: nextDeletedSessions,
            hasPendingChanges: true,
          },
        };
      });
      showToast('Treenimerkintä päivitetty.');
    },
    [commitLocalUpdate, showToast]
  );

  const deleteSession = useCallback(
    (id: string) => {
      const removed = dataRef.current.sessions.find((s) => s.id === id);
      if (!removed) return;

      commitLocalUpdate((prevData, prevMeta, now) => {
        const nextSessionUpdatedAt = { ...prevMeta.sessionUpdatedAt };
        delete nextSessionUpdatedAt[id];
        return {
          data: {
            ...prevData,
            sessions: prevData.sessions.filter((s) => s.id !== id),
          },
          meta: {
            ...prevMeta,
            sessionUpdatedAt: nextSessionUpdatedAt,
            deletedSessions: { ...prevMeta.deletedSessions, [id]: now },
            hasPendingChanges: true,
          },
        };
      });

      showToast('Treenimerkintä poistettu.', 'info', {
        label: 'Kumoa',
        onAction: () => {
          commitLocalUpdate((prevData, prevMeta, now) => {
            if (prevData.sessions.some((s) => s.id === removed.id)) {
              return { data: prevData, meta: prevMeta };
            }
            const nextDeleted = { ...prevMeta.deletedSessions };
            delete nextDeleted[removed.id];
            return {
              data: {
                ...prevData,
                sessions: [removed, ...prevData.sessions],
              },
              meta: {
                ...prevMeta,
                sessionUpdatedAt: { ...prevMeta.sessionUpdatedAt, [removed.id]: now },
                deletedSessions: nextDeleted,
                hasPendingChanges: true,
              },
            };
          });
          setToast(null);
        },
      });
    },
    [commitLocalUpdate, showToast]
  );

  const addTopic = useCallback(
    (name: string, color: string, category: TopicCategory): Topic => {
      const topic: Topic = {
        id: generateId('topic'),
        name: name.trim(),
        color,
        category,
      };
      commitLocalUpdate((prevData, prevMeta, now) => {
        const nextDeletedTopics = { ...prevMeta.deletedTopics };
        delete nextDeletedTopics[topic.id];
        return {
          data: {
            ...prevData,
            topics: [...prevData.topics, topic],
          },
          meta: {
            ...prevMeta,
            topicUpdatedAt: { ...prevMeta.topicUpdatedAt, [topic.id]: now },
            deletedTopics: nextDeletedTopics,
            hasPendingChanges: true,
          },
        };
      });
      showToast(`Aihealue "${topic.name}" lisätty.`);
      return topic;
    },
    [commitLocalUpdate, showToast]
  );

  const updateTopic = useCallback(
    (id: string, patch: Partial<Pick<Topic, 'name' | 'color' | 'category'>>) => {
      commitLocalUpdate((prevData, prevMeta, now) => {
        const nextDeletedTopics = { ...prevMeta.deletedTopics };
        delete nextDeletedTopics[id];
        return {
          data: {
            ...prevData,
            topics: prevData.topics.map((t) => {
              if (t.id !== id) return t;
              return {
                ...t,
                ...patch,
                name: patch.name !== undefined ? patch.name.trim() : t.name,
              };
            }),
          },
          meta: {
            ...prevMeta,
            topicUpdatedAt: { ...prevMeta.topicUpdatedAt, [id]: now },
            deletedTopics: nextDeletedTopics,
            hasPendingChanges: true,
          },
        };
      });
      showToast('Aihealue päivitetty.', 'info');
    },
    [commitLocalUpdate, showToast]
  );

  const deleteTopic = useCallback(
    (id: string, reassignToTopicId?: string) => {
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => {
        const nextTopicUpdatedAt = { ...prevMeta.topicUpdatedAt };
        delete nextTopicUpdatedAt[id];

        const validTargetTopic =
          reassignToTopicId &&
          reassignToTopicId !== id &&
          prevData.topics.some((t) => t.id === reassignToTopicId)
            ? reassignToTopicId
            : undefined;

        const nextTechUpdatedAt = { ...prevMeta.techniqueUpdatedAt };
        const nextDeletedTechs = { ...prevMeta.deletedTechniques };
        const removedTechIds = new Set<string>();
        let nextTechniques: Technique[];

        if (validTargetTopic) {
          nextTechniques = prevData.techniques.map((tech) => {
            if (tech.topicId !== id) return tech;
            nextTechUpdatedAt[tech.id] = now;
            delete nextDeletedTechs[tech.id];
            return { ...tech, topicId: validTargetTopic };
          });
        } else {
          for (const tech of prevData.techniques) {
            if (tech.topicId === id) {
              removedTechIds.add(tech.id);
              delete nextTechUpdatedAt[tech.id];
              nextDeletedTechs[tech.id] = now;
            }
          }
          nextTechniques = prevData.techniques.filter((tech) => tech.topicId !== id);
        }

        const nextSessionUpdatedAt = { ...prevMeta.sessionUpdatedAt };
        const nextSessions = prevData.sessions.map((s) => {
          if (!s.topicIds.includes(id)) return s;
          nextSessionUpdatedAt[s.id] = now;
          const replaced = validTargetTopic
            ? Array.from(new Set(s.topicIds.map((tid) => (tid === id ? validTargetTopic : tid))))
            : s.topicIds.filter((tid) => tid !== id);
          return { ...s, topicIds: replaced };
        });

        let nextPrefs = prevPrefs;
        let prefsChanged = false;
        if (removedTechIds.size > 0) {
          const nextFocus = prevPrefs.focusTechniqueIds.filter((tid) => !removedTechIds.has(tid));
          if (nextFocus.length !== prevPrefs.focusTechniqueIds.length) {
            nextPrefs = { ...nextPrefs, focusTechniqueIds: nextFocus };
            prefsChanged = true;
          }
        }

        return {
          data: {
            ...prevData,
            topics: prevData.topics.filter((t) => t.id !== id),
            techniques: nextTechniques,
            sessions: nextSessions,
          },
          ...(prefsChanged ? { prefs: nextPrefs } : {}),
          meta: {
            ...prevMeta,
            topicUpdatedAt: nextTopicUpdatedAt,
            techniqueUpdatedAt: nextTechUpdatedAt,
            sessionUpdatedAt: nextSessionUpdatedAt,
            deletedTopics: { ...prevMeta.deletedTopics, [id]: now },
            deletedTechniques: nextDeletedTechs,
            ...(prefsChanged ? { preferencesUpdatedAt: now } : {}),
            hasPendingChanges: true,
          },
        };
      });
      showToast(
        reassignToTopicId ? 'Aihealue poistettu ja tekniikat siirretty.' : 'Aihealue poistettu.',
        'info'
      );
    },
    [commitLocalUpdate, showToast]
  );

  const addTechnique = useCallback(
    (
      name: string,
      topicId: string,
      proficiency: ProficiencyLevel = 'learning',
      notes: string = '',
      extra?: Partial<
        Pick<
          Technique,
          'videoUrl' | 'positionTag' | 'relatedTechniqueIds' | 'stanceAware' | 'stances'
        >
      >
    ): Technique => {
      const tech = normalizeTechniqueStanceFields({
        id: generateId('tech'),
        name: name.trim(),
        topicId,
        proficiency,
        notes: notes.trim(),
        createdAt: new Date().toISOString(),
        ...(extra?.videoUrl ? { videoUrl: extra.videoUrl } : {}),
        ...(extra?.positionTag ? { positionTag: extra.positionTag } : {}),
        ...(extra?.relatedTechniqueIds && extra.relatedTechniqueIds.length > 0
          ? { relatedTechniqueIds: extra.relatedTechniqueIds }
          : {}),
        ...(extra?.stanceAware ? { stanceAware: true, stances: extra.stances } : {}),
      });
      commitLocalUpdate((prevData, prevMeta, now) => {
        const nextDeletedTechs = { ...prevMeta.deletedTechniques };
        delete nextDeletedTechs[tech.id];
        return {
          data: {
            ...prevData,
            techniques: [tech, ...prevData.techniques],
          },
          meta: {
            ...prevMeta,
            techniqueUpdatedAt: { ...prevMeta.techniqueUpdatedAt, [tech.id]: now },
            deletedTechniques: nextDeletedTechs,
            hasPendingChanges: true,
          },
        };
      });
      showToast(`Tekniikka "${tech.name}" lisätty.`);
      return tech;
    },
    [commitLocalUpdate, showToast]
  );

  const updateTechnique = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          Technique,
          | 'name'
          | 'topicId'
          | 'proficiency'
          | 'notes'
          | 'videoUrl'
          | 'positionTag'
          | 'relatedTechniqueIds'
          | 'stanceAware'
          | 'stances'
        >
      >
    ) => {
      commitLocalUpdate((prevData, prevMeta, now) => {
        const nextDeletedTechs = { ...prevMeta.deletedTechniques };
        delete nextDeletedTechs[id];
        return {
          data: {
            ...prevData,
            techniques: prevData.techniques.map((t) => {
              if (t.id !== id) return t;
              const merged: Technique = { ...t, ...patch };
              if (patch.name !== undefined) {
                merged.name = patch.name.trim();
              }
              if (!merged.videoUrl) delete merged.videoUrl;
              if (!merged.positionTag) delete merged.positionTag;
              if (!merged.relatedTechniqueIds || merged.relatedTechniqueIds.length === 0) {
                delete merged.relatedTechniqueIds;
              }
              return normalizeTechniqueStanceFields(merged);
            }),
          },
          meta: {
            ...prevMeta,
            techniqueUpdatedAt: { ...prevMeta.techniqueUpdatedAt, [id]: now },
            deletedTechniques: nextDeletedTechs,
            hasPendingChanges: true,
          },
        };
      });
    },
    [commitLocalUpdate]
  );

  const deleteTechnique = useCallback(
    (id: string) => {
      const removed = dataRef.current.techniques.find((t) => t.id === id);
      if (!removed) return;
      const affectedSessionIds = dataRef.current.sessions
        .filter((s) => s.techniqueIds.includes(id))
        .map((s) => s.id);
      const wasFocused = prefsRef.current.focusTechniqueIds.includes(id);

      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => {
        const nextTechUpdatedAt = { ...prevMeta.techniqueUpdatedAt };
        delete nextTechUpdatedAt[id];

        const nextSessionUpdatedAt = { ...prevMeta.sessionUpdatedAt };
        for (const session of prevData.sessions) {
          if (session.techniqueIds.includes(id)) {
            nextSessionUpdatedAt[session.id] = now;
          }
        }

        const nextFocusIds = prevPrefs.focusTechniqueIds.filter((fid) => fid !== id);
        let templatesChanged = false;
        const nextTemplates = prevPrefs.templates.map((tpl) => {
          if (!tpl.techniqueIds?.includes(id)) return tpl;
          templatesChanged = true;
          const remaining = tpl.techniqueIds.filter((tid) => tid !== id);
          const copy = { ...tpl };
          if (remaining.length > 0) copy.techniqueIds = remaining;
          else delete copy.techniqueIds;
          return copy;
        });
        const hadDismissed = id in prevPrefs.dismissedProficiencyNudges;
        const nextDismissed = { ...prevPrefs.dismissedProficiencyNudges };
        delete nextDismissed[id];

        const prefsChanged =
          nextFocusIds.length !== prevPrefs.focusTechniqueIds.length ||
          templatesChanged ||
          hadDismissed;

        const nextPrefs: UserPreferences | undefined = prefsChanged
          ? {
              ...prevPrefs,
              focusTechniqueIds: nextFocusIds,
              templates: nextTemplates,
              dismissedProficiencyNudges: nextDismissed,
            }
          : undefined;

        const nextTechniques = prevData.techniques
          .filter((t) => t.id !== id)
          .map((t) => {
            const cleaned = removeRelatedTechniqueId(t, id);
            if (cleaned.changed) {
              nextTechUpdatedAt[t.id] = now;
            }
            return cleaned.tech;
          });

        return {
          data: {
            ...prevData,
            techniques: nextTechniques,
            sessions: prevData.sessions.map((s) => ({
              ...s,
              techniqueIds: s.techniqueIds.filter((tid) => tid !== id),
            })),
          },
          ...(nextPrefs ? { prefs: nextPrefs } : {}),
          meta: {
            ...prevMeta,
            techniqueUpdatedAt: nextTechUpdatedAt,
            sessionUpdatedAt: nextSessionUpdatedAt,
            deletedTechniques: { ...prevMeta.deletedTechniques, [id]: now },
            ...(prefsChanged ? { preferencesUpdatedAt: now } : {}),
            hasPendingChanges: true,
          },
        };
      });

      showToast('Tekniikka poistettu.', 'info', {
        label: 'Kumoa',
        onAction: () => {
          commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => {
            if (prevData.techniques.some((t) => t.id === removed.id)) {
              return { data: prevData, meta: prevMeta };
            }
            const nextDeletedTechs = { ...prevMeta.deletedTechniques };
            delete nextDeletedTechs[removed.id];

            const affectedSet = new Set(affectedSessionIds);
            const nextSessionUpdatedAt = { ...prevMeta.sessionUpdatedAt };
            const restoredSessions = prevData.sessions.map((s) => {
              if (!affectedSet.has(s.id) || s.techniqueIds.includes(removed.id)) return s;
              nextSessionUpdatedAt[s.id] = now;
              return { ...s, techniqueIds: [...s.techniqueIds, removed.id] };
            });

            const restoreFocus =
              wasFocused &&
              !prevPrefs.focusTechniqueIds.includes(removed.id) &&
              prevPrefs.focusTechniqueIds.length < MAX_FOCUS_TECHNIQUES;

            const nextPrefs = restoreFocus
              ? {
                  ...prevPrefs,
                  focusTechniqueIds: [...prevPrefs.focusTechniqueIds, removed.id],
                }
              : undefined;

            return {
              data: {
                ...prevData,
                techniques: [removed, ...prevData.techniques],
                sessions: restoredSessions,
              },
              ...(nextPrefs ? { prefs: nextPrefs } : {}),
              meta: {
                ...prevMeta,
                techniqueUpdatedAt: { ...prevMeta.techniqueUpdatedAt, [removed.id]: now },
                sessionUpdatedAt: nextSessionUpdatedAt,
                deletedTechniques: nextDeletedTechs,
                ...(nextPrefs ? { preferencesUpdatedAt: now } : {}),
                hasPendingChanges: true,
              },
            };
          });
          setToast(null);
        },
      });
    },
    [commitLocalUpdate, showToast]
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
        data: prevData,
        prefs: sanitizePreferences({ ...prevPrefs, ...patch }),
        meta: {
          ...prevMeta,
          preferencesUpdatedAt: now,
          hasPendingChanges: true,
        },
      }));
    },
    [commitLocalUpdate]
  );

  const toggleFocusTechnique = useCallback(
    (techId: string) => {
      const current = prefsRef.current.focusTechniqueIds;
      const isFocused = current.includes(techId);
      if (!isFocused && current.length >= MAX_FOCUS_TECHNIQUES) {
        showToast(
          `Enintään ${MAX_FOCUS_TECHNIQUES} focustekniikkaa kerrallaan — poista yksi ensin.`,
          'info'
        );
        return;
      }

      const techName = dataRef.current.techniques.find((t) => t.id === techId)?.name ?? 'Tekniikka';
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => {
        const exists = prevPrefs.focusTechniqueIds.includes(techId);
        const nextIds = exists
          ? prevPrefs.focusTechniqueIds.filter((id) => id !== techId)
          : [...prevPrefs.focusTechniqueIds, techId].slice(0, MAX_FOCUS_TECHNIQUES);
        return {
          data: prevData,
          prefs: { ...prevPrefs, focusTechniqueIds: nextIds },
          meta: {
            ...prevMeta,
            preferencesUpdatedAt: now,
            hasPendingChanges: true,
          },
        };
      });

      showToast(
        isFocused
          ? `"${techName}" poistettu treenifocuksesta.`
          : `"${techName}" kiinnitetty seuraavan treenin focukseen.`,
        'info'
      );
    },
    [commitLocalUpdate, showToast]
  );

  const dismissProficiencyNudge = useCallback(
    (techId: string, currentLevel: ProficiencyLevel) => {
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
        data: prevData,
        prefs: {
          ...prevPrefs,
          dismissedProficiencyNudges: {
            ...prevPrefs.dismissedProficiencyNudges,
            [techId]: currentLevel,
          },
        },
        meta: {
          ...prevMeta,
          preferencesUpdatedAt: now,
          hasPendingChanges: true,
        },
      }));
    },
    [commitLocalUpdate]
  );

  const saveTemplate = useCallback(
    (tplInput: Omit<TrainingTemplate, 'id'>): TrainingTemplate => {
      const created: TrainingTemplate = {
        ...tplInput,
        id: generateId('tpl'),
        name: tplInput.name.trim(),
      };
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
        data: prevData,
        prefs: sanitizePreferences({
          ...prevPrefs,
          templates: [created, ...prevPrefs.templates],
        }),
        meta: {
          ...prevMeta,
          preferencesUpdatedAt: now,
          hasPendingChanges: true,
        },
      }));
      showToast(`Treenipohja "${created.name}" tallennettu.`);
      return created;
    },
    [commitLocalUpdate, showToast]
  );

  const deleteTemplate = useCallback(
    (id: string) => {
      const removed = prefsRef.current.templates.find((t) => t.id === id);
      if (!removed) return;
      const prevTemplatesSnapshot = prefsRef.current.templates;

      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
        data: prevData,
        prefs: {
          ...prevPrefs,
          templates: prevPrefs.templates.filter((t) => t.id !== id),
        },
        meta: {
          ...prevMeta,
          preferencesUpdatedAt: now,
          hasPendingChanges: true,
        },
      }));

      showToast(`Pohja "${removed.name}" poistettu.`, 'info', {
        label: 'Kumoa',
        onAction: () => {
          commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
            data: prevData,
            prefs: {
              ...prevPrefs,
              templates: prevTemplatesSnapshot,
            },
            meta: {
              ...prevMeta,
              preferencesUpdatedAt: now,
              hasPendingChanges: true,
            },
          }));
          setToast(null);
        },
      });
    },
    [commitLocalUpdate, showToast]
  );

  const saveTimerPreset = useCallback(
    (presetInput: Omit<TimerPreset, 'id' | 'isCustom'>): TimerPreset => {
      const created: TimerPreset = {
        ...presetInput,
        id: generateId('timer'),
        label: presetInput.label.trim(),
        isCustom: true,
      };
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
        data: prevData,
        prefs: sanitizePreferences({
          ...prevPrefs,
          customTimerPresets: [...prevPrefs.customTimerPresets, created],
        }),
        meta: {
          ...prevMeta,
          preferencesUpdatedAt: now,
          hasPendingChanges: true,
        },
      }));
      showToast(`Ajastinpohja "${created.label}" tallennettu.`);
      return created;
    },
    [commitLocalUpdate, showToast]
  );

  const deleteTimerPreset = useCallback(
    (id: string) => {
      const removed = prefsRef.current.customTimerPresets.find((p) => p.id === id);
      if (!removed) return;
      const prevPresetsSnapshot = prefsRef.current.customTimerPresets;

      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
        data: prevData,
        prefs: {
          ...prevPrefs,
          customTimerPresets: prevPrefs.customTimerPresets.filter((p) => p.id !== id),
        },
        meta: {
          ...prevMeta,
          preferencesUpdatedAt: now,
          hasPendingChanges: true,
        },
      }));

      showToast(`Ajastinpohja "${removed.label}" poistettu.`, 'info', {
        label: 'Kumoa',
        onAction: () => {
          commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
            data: prevData,
            prefs: {
              ...prevPrefs,
              customTimerPresets: prevPresetsSnapshot,
            },
            meta: {
              ...prevMeta,
              preferencesUpdatedAt: now,
              hasPendingChanges: true,
            },
          }));
          setToast(null);
        },
      });
    },
    [commitLocalUpdate, showToast]
  );

  const saveGymRoutine = useCallback(
    (routineInput: Omit<GymRoutine, 'id' | 'updatedAt'> & { id?: string }): GymRoutine => {
      const nowIso = new Date().toISOString();
      const targetId = routineInput.id ?? generateId('routine');
      const saved: GymRoutine = {
        id: targetId,
        name: routineInput.name.trim() || 'Treenipohja',
        ...(routineInput.notes?.trim() ? { notes: routineInput.notes.trim().slice(0, 280) } : {}),
        exercises: routineInput.exercises,
        updatedAt: nowIso,
      };
      const isUpdate = Boolean(
        routineInput.id && (prefsRef.current.gymRoutines ?? []).some((r) => r.id === routineInput.id)
      );
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => {
        const existing = prevPrefs.gymRoutines ?? [];
        const nextRoutines = isUpdate
          ? existing.map((r) => (r.id === saved.id ? saved : r))
          : [saved, ...existing];
        return {
          data: prevData,
          prefs: sanitizePreferences({
            ...prevPrefs,
            gymRoutines: nextRoutines,
          }),
          meta: {
            ...prevMeta,
            preferencesUpdatedAt: now,
            hasPendingChanges: true,
          },
        };
      });
      showToast(
        isUpdate ? `Rutiini "${saved.name}" päivitetty.` : `Rutiini "${saved.name}" tallennettu.`
      );
      return saved;
    },
    [commitLocalUpdate, showToast]
  );

  const deleteGymRoutine = useCallback(
    (id: string) => {
      const existing = prefsRef.current.gymRoutines ?? [];
      const removed = existing.find((r) => r.id === id);
      if (!removed) return;
      const snapshot = existing;
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
        data: prevData,
        prefs: sanitizePreferences({
          ...prevPrefs,
          gymRoutines: (prevPrefs.gymRoutines ?? []).filter((r) => r.id !== id),
        }),
        meta: {
          ...prevMeta,
          preferencesUpdatedAt: now,
          hasPendingChanges: true,
        },
      }));
      showToast(`Rutiini "${removed.name}" poistettu.`, 'info', {
        label: 'Kumoa',
        onAction: () => {
          commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
            data: prevData,
            prefs: sanitizePreferences({
              ...prevPrefs,
              gymRoutines: snapshot,
            }),
            meta: {
              ...prevMeta,
              preferencesUpdatedAt: now,
              hasPendingChanges: true,
            },
          }));
          setToast(null);
        },
      });
    },
    [commitLocalUpdate, showToast]
  );

  const addCustomGymExercise = useCallback(
    (input: Omit<GymExercise, 'id' | 'isCustom'>): GymExercise => {
      const created: GymExercise = {
        ...input,
        id: generateId('ex-custom'),
        name: input.name.trim().slice(0, 80),
        isCustom: true,
      };
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
        data: prevData,
        prefs: sanitizePreferences({
          ...prevPrefs,
          customGymExercises: [...(prevPrefs.customGymExercises ?? []), created],
        }),
        meta: {
          ...prevMeta,
          preferencesUpdatedAt: now,
          hasPendingChanges: true,
        },
      }));
      showToast(`Liike "${created.name}" lisätty kirjastoon.`);
      return created;
    },
    [commitLocalUpdate, showToast]
  );

  const updateCustomGymExercise = useCallback(
    (
      id: string,
      patch: Partial<Pick<GymExercise, 'name' | 'muscleGroup' | 'equipment' | 'defaultRestSeconds'>>
    ) => {
      const existing = (prefsRef.current.customGymExercises ?? []).find((ex) => ex.id === id);
      if (!existing) return;

      const nextName =
        patch.name !== undefined ? patch.name.trim().slice(0, 80) : existing.name;
      if (!nextName) return;

      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => {
        const nextCustomExercises = (prevPrefs.customGymExercises ?? []).map((ex) =>
          ex.id === id
            ? {
                ...ex,
                ...patch,
                name: nextName,
                isCustom: true,
              }
            : ex
        );

        let sessionsChanged = false;
        const nextSessionUpdatedAt = { ...prevMeta.sessionUpdatedAt };
        const nextSessions =
          nextName !== existing.name
            ? prevData.sessions.map((session) => {
                if (!session.gymWorkout) return session;
                let workoutChanged = false;
                const nextExercises = session.gymWorkout.exercises.map((ex) => {
                  if (ex.exerciseId === id && ex.exerciseName !== nextName) {
                    workoutChanged = true;
                    return { ...ex, exerciseName: nextName };
                  }
                  return ex;
                });
                if (!workoutChanged) return session;
                sessionsChanged = true;
                nextSessionUpdatedAt[session.id] = now;
                return {
                  ...session,
                  gymWorkout: {
                    ...session.gymWorkout,
                    exercises: nextExercises,
                  },
                };
              })
            : prevData.sessions;

        return {
          data: sessionsChanged ? { ...prevData, sessions: nextSessions } : prevData,
          prefs: sanitizePreferences({
            ...prevPrefs,
            customGymExercises: nextCustomExercises,
          }),
          meta: {
            ...prevMeta,
            preferencesUpdatedAt: now,
            ...(sessionsChanged ? { sessionUpdatedAt: nextSessionUpdatedAt } : {}),
            hasPendingChanges: true,
          },
        };
      });

      showToast(`Liike "${nextName}" päivitetty.`);
    },
    [commitLocalUpdate, showToast]
  );

  const deleteCustomGymExercise = useCallback(
    (id: string) => {
      const prevCustomExercises = prefsRef.current.customGymExercises ?? [];
      const removed = prevCustomExercises.find((ex) => ex.id === id);
      if (!removed) return;

      const prevPinnedIds = prefsRef.current.pinnedGymExerciseIds ?? [];
      const prevNote = prefsRef.current.gymExerciseNotes?.[id];
      const prevRoutines = prefsRef.current.gymRoutines ?? [];

      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => {
        const nextNotes = { ...(prevPrefs.gymExerciseNotes ?? {}) };
        delete nextNotes[id];

        const nextRoutines = (prevPrefs.gymRoutines ?? []).map((routine) => {
          const filtered = routine.exercises.filter((ex) => ex.exerciseId !== id);
          if (filtered.length === routine.exercises.length) return routine;
          return {
            ...routine,
            exercises: filtered,
            updatedAt: now,
          };
        });

        return {
          data: prevData,
          prefs: sanitizePreferences({
            ...prevPrefs,
            customGymExercises: (prevPrefs.customGymExercises ?? []).filter((ex) => ex.id !== id),
            pinnedGymExerciseIds: (prevPrefs.pinnedGymExerciseIds ?? []).filter(
              (pid) => pid !== id
            ),
            gymExerciseNotes: nextNotes,
            gymRoutines: nextRoutines,
          }),
          meta: {
            ...prevMeta,
            preferencesUpdatedAt: now,
            hasPendingChanges: true,
          },
        };
      });

      showToast(`Oma liike "${removed.name}" poistettu.`, 'info', {
        label: 'Kumoa',
        onAction: () => {
          commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => {
            const nextNotes = { ...(prevPrefs.gymExerciseNotes ?? {}) };
            if (prevNote) {
              nextNotes[id] = prevNote;
            }
            return {
              data: prevData,
              prefs: sanitizePreferences({
                ...prevPrefs,
                customGymExercises: prevCustomExercises,
                pinnedGymExerciseIds: prevPinnedIds,
                gymExerciseNotes: nextNotes,
                gymRoutines: prevRoutines,
              }),
              meta: {
                ...prevMeta,
                preferencesUpdatedAt: now,
                hasPendingChanges: true,
              },
            };
          });
          setToast(null);
        },
      });
    },
    [commitLocalUpdate, showToast]
  );

  const setGymExerciseNote = useCallback(
    (exerciseId: string, note: string) => {
      const trimmed = note.trim().slice(0, 500);
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => {
        const nextNotes = { ...(prevPrefs.gymExerciseNotes ?? {}) };
        if (trimmed) {
          nextNotes[exerciseId] = trimmed;
        } else {
          delete nextNotes[exerciseId];
        }
        return {
          data: prevData,
          prefs: sanitizePreferences({
            ...prevPrefs,
            gymExerciseNotes: nextNotes,
          }),
          meta: {
            ...prevMeta,
            preferencesUpdatedAt: now,
            hasPendingChanges: true,
          },
        };
      });
    },
    [commitLocalUpdate]
  );

  const togglePinnedGymExercise = useCallback(
    (exerciseId: string) => {
      const current = prefsRef.current.pinnedGymExerciseIds ?? [];
      const isPinned = current.includes(exerciseId);
      if (!isPinned && current.length >= MAX_PINNED_GYM_EXERCISES) {
        showToast(
          `Voit kiinnittää enintään ${MAX_PINNED_GYM_EXERCISES} pääliikettä Trendeihin.`,
          'info'
        );
        return;
      }
      const next = isPinned
        ? current.filter((id) => id !== exerciseId)
        : [...current, exerciseId];
      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => ({
        data: prevData,
        prefs: sanitizePreferences({
          ...prevPrefs,
          pinnedGymExerciseIds: next,
        }),
        meta: {
          ...prevMeta,
          preferencesUpdatedAt: now,
          hasPendingChanges: true,
        },
      }));
      showToast(isPinned ? 'Kiinnitys poistettu.' : 'Liike kiinnitetty Trendeihin.', 'info');
    },
    [commitLocalUpdate, showToast]
  );

  const loadDemoData = useCallback(() => {
    void import('../data/demoSeed').then(({ createDemoAppData }) => {
      const nextData = createDemoAppData(new Date());
      commitLocalUpdate((prevData, prevMeta, now) => ({
        data: nextData,
        meta: buildMetaAfterFullReplace(prevData, prevMeta, nextData, now),
      }));
      showToast(`Esimerkkitreenit ladattu (${nextData.sessions.length} harjoitusta).`);
    });
  }, [commitLocalUpdate, showToast]);

  const importData = useCallback(
    (jsonString: string, mode: 'replace' | 'merge' = 'replace') => {
      const validated = importAppDataJson(jsonString);
      if (mode === 'replace') {
        const cleanData: AppData = {
          version: 1,
          topics: validated.topics,
          techniques: validated.techniques,
          sessions: validated.sessions,
        };
        commitLocalUpdate((prevData, prevMeta, now) => ({
          data: cleanData,
          ...(validated.preferences ? { prefs: validated.preferences } : {}),
          meta: buildMetaAfterFullReplace(prevData, prevMeta, validated, now),
        }));
        showToast(`Varmuuskopio tuotu (${validated.sessions.length} treeniä).`);
        return;
      }

      commitLocalUpdate((prevData, prevMeta, now, prevPrefs) => {
        const topicMap = new Map(prevData.topics.map((t) => [t.id, t]));
        const techMap = new Map(prevData.techniques.map((t) => [t.id, t]));
        const sessionMap = new Map(prevData.sessions.map((s) => [s.id, s]));

        const nextTopicUpdatedAt = { ...prevMeta.topicUpdatedAt };
        const nextTechUpdatedAt = { ...prevMeta.techniqueUpdatedAt };
        const nextSessionUpdatedAt = { ...prevMeta.sessionUpdatedAt };
        const nextDeletedTopics = { ...prevMeta.deletedTopics };
        const nextDeletedTechs = { ...prevMeta.deletedTechniques };
        const nextDeletedSessions = { ...prevMeta.deletedSessions };

        for (const t of validated.topics) {
          topicMap.set(t.id, t);
          nextTopicUpdatedAt[t.id] = now;
          delete nextDeletedTopics[t.id];
        }
        for (const tech of validated.techniques) {
          techMap.set(tech.id, tech);
          nextTechUpdatedAt[tech.id] = now;
          delete nextDeletedTechs[tech.id];
        }
        for (const s of validated.sessions) {
          sessionMap.set(s.id, s);
          nextSessionUpdatedAt[s.id] = now;
          delete nextDeletedSessions[s.id];
        }

        const mergedSessions = Array.from(sessionMap.values()).sort((a, b) =>
          b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
        );

        let mergedPrefs: UserPreferences | undefined;
        if (validated.preferences) {
          const tplMap = new Map(prevPrefs.templates.map((t) => [t.id, t]));
          for (const t of validated.preferences.templates) {
            tplMap.set(t.id, t);
          }
          const presetMap = new Map(prevPrefs.customTimerPresets.map((p) => [p.id, p]));
          for (const p of validated.preferences.customTimerPresets) {
            presetMap.set(p.id, p);
          }
          const focusSet = new Set([
            ...prevPrefs.focusTechniqueIds,
            ...validated.preferences.focusTechniqueIds,
          ]);
          const routineMap = new Map(
            (prevPrefs.gymRoutines ?? []).map((r) => [r.id, r])
          );
          for (const r of validated.preferences.gymRoutines ?? []) {
            routineMap.set(r.id, r);
          }
          const customExMap = new Map(
            (prevPrefs.customGymExercises ?? []).map((ex) => [ex.id, ex])
          );
          for (const ex of validated.preferences.customGymExercises ?? []) {
            customExMap.set(ex.id, ex);
          }
          const pinnedSet = new Set([
            ...(prevPrefs.pinnedGymExerciseIds ?? []),
            ...(validated.preferences.pinnedGymExerciseIds ?? []),
          ]);
          mergedPrefs = sanitizePreferences({
            weeklyGoalMode: validated.preferences.weeklyGoalMode,
            weeklyGoalSessions: validated.preferences.weeklyGoalSessions,
            weeklyGoalMinutes: validated.preferences.weeklyGoalMinutes,
            templates: Array.from(tplMap.values()),
            customTimerPresets: Array.from(presetMap.values()),
            focusTechniqueIds: Array.from(focusSet).slice(0, MAX_FOCUS_TECHNIQUES),
            dismissedProficiencyNudges: {
              ...prevPrefs.dismissedProficiencyNudges,
              ...validated.preferences.dismissedProficiencyNudges,
            },
            gymRoutines: Array.from(routineMap.values()),
            customGymExercises: Array.from(customExMap.values()),
            gymExerciseNotes: {
              ...(prevPrefs.gymExerciseNotes ?? {}),
              ...(validated.preferences.gymExerciseNotes ?? {}),
            },
            pinnedGymExerciseIds: Array.from(pinnedSet).slice(0, MAX_PINNED_GYM_EXERCISES),
          });
        }

        return {
          data: {
            version: 1,
            topics: Array.from(topicMap.values()),
            techniques: Array.from(techMap.values()),
            sessions: mergedSessions,
          },
          ...(mergedPrefs ? { prefs: mergedPrefs } : {}),
          meta: {
            ...prevMeta,
            topicUpdatedAt: nextTopicUpdatedAt,
            techniqueUpdatedAt: nextTechUpdatedAt,
            sessionUpdatedAt: nextSessionUpdatedAt,
            deletedTopics: nextDeletedTopics,
            deletedTechniques: nextDeletedTechs,
            deletedSessions: nextDeletedSessions,
            ...(mergedPrefs ? { preferencesUpdatedAt: now } : {}),
            hasPendingChanges: true,
          },
        };
      });
      showToast(`Varmuuskopio yhdistetty (+${validated.sessions.length} treeniä tiedostosta).`);
    },
    [commitLocalUpdate, showToast]
  );

  const resetData = useCallback(() => {
    const nextData = createInitialAppData();
    const nextPrefs = createDefaultPreferences();
    commitLocalUpdate((prevData, prevMeta, now) => ({
      data: nextData,
      prefs: nextPrefs,
      meta: {
        ...buildMetaAfterFullReplace(prevData, prevMeta, nextData, now),
        preferencesUpdatedAt: now,
      },
    }));
    showToast('Treenihistoria nollattu oletuspohjaan.', 'info');
  }, [commitLocalUpdate, showToast]);

  const toastContextValue = useMemo<ToastContextValue>(
    () => ({
      toast,
      showToast,
      dismissToast,
      setToastPaused,
    }),
    [toast, showToast, dismissToast]
  );

  const syncContextValue = useMemo<SyncStatusContextValue>(
    () => ({
      syncStatus,
      lastSyncedAt: syncMeta.lastSyncedAt,
      lastSyncedUserId: syncMeta.lastSyncedUserId,
      syncError,
      syncSchemaWarning,
      hasPendingChanges: syncMeta.hasPendingChanges,
      syncNow,
    }),
    [
      syncStatus,
      syncMeta.lastSyncedAt,
      syncMeta.lastSyncedUserId,
      syncError,
      syncSchemaWarning,
      syncMeta.hasPendingChanges,
      syncNow,
    ]
  );

  const trainingContextValue = useMemo<TrainingContextValue>(
    () => ({
      data,
      preferences,
      toast,
      showToast,
      dismissToast,
      setToastPaused,
      addSession,
      updateSession,
      deleteSession,
      addTopic,
      updateTopic,
      deleteTopic,
      addTechnique,
      updateTechnique,
      deleteTechnique,
      updatePreferences,
      toggleFocusTechnique,
      dismissProficiencyNudge,
      saveTemplate,
      deleteTemplate,
      saveTimerPreset,
      deleteTimerPreset,
      saveGymRoutine,
      deleteGymRoutine,
      addCustomGymExercise,
      updateCustomGymExercise,
      deleteCustomGymExercise,
      setGymExerciseNote,
      togglePinnedGymExercise,
      loadDemoData,
      importData,
      resetData,
      syncStatus,
      lastSyncedAt: syncMeta.lastSyncedAt,
      lastSyncedUserId: syncMeta.lastSyncedUserId,
      syncError,
      syncSchemaWarning,
      hasPendingChanges: syncMeta.hasPendingChanges,
      syncNow,
    }),
    [
      data,
      preferences,
      toast,
      showToast,
      dismissToast,
      addSession,
      updateSession,
      deleteSession,
      addTopic,
      updateTopic,
      deleteTopic,
      addTechnique,
      updateTechnique,
      deleteTechnique,
      updatePreferences,
      toggleFocusTechnique,
      dismissProficiencyNudge,
      saveTemplate,
      deleteTemplate,
      saveTimerPreset,
      deleteTimerPreset,
      saveGymRoutine,
      deleteGymRoutine,
      addCustomGymExercise,
      updateCustomGymExercise,
      deleteCustomGymExercise,
      setGymExerciseNote,
      togglePinnedGymExercise,
      loadDemoData,
      importData,
      resetData,
      syncStatus,
      syncMeta.lastSyncedAt,
      syncMeta.lastSyncedUserId,
      syncError,
      syncSchemaWarning,
      syncMeta.hasPendingChanges,
      syncNow,
    ]
  );

  return (
    <TrainingContext.Provider value={trainingContextValue}>
      <TrainingSyncContext.Provider value={syncContextValue}>
        <TrainingToastContext.Provider value={toastContextValue}>
          {children}
        </TrainingToastContext.Provider>
      </TrainingSyncContext.Provider>
    </TrainingContext.Provider>
  );
};

export function useTraining(): TrainingContextValue {
  const ctx = useContext(TrainingContext);
  if (!ctx) {
    throw new Error('useTraining must be used within TrainingProvider');
  }
  return ctx;
}

export function useToast(): ToastContextValue {
  const ctx = useContext(TrainingToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within TrainingProvider');
  }
  return ctx;
}

export function useSyncStatus(): SyncStatusContextValue {
  const ctx = useContext(TrainingSyncContext);
  if (!ctx) {
    throw new Error('useSyncStatus must be used within TrainingProvider');
  }
  return ctx;
}
