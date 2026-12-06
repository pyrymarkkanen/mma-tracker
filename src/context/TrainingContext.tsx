import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createDemoAppData, createInitialAppData } from '../data/defaultSeed';
import { supabase } from '../lib/supabase';
import {
  AppData,
  ProficiencyLevel,
  Technique,
  Topic,
  TopicCategory,
  TrainingSession,
} from '../types/training';
import { importAppDataJson, loadAppData, saveAppData } from '../utils/storage';
import {
  buildMetaAfterFullReplace,
  createEmptySyncMeta,
  loadSyncMeta,
  saveSyncMeta,
  SyncMeta,
  SyncStatus,
  syncWithSupabase,
} from '../utils/sync';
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
  sparringRounds?: number;
  roundDurationMinutes?: number;
}

interface TrainingContextValue {
  data: AppData;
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
    extra?: Partial<Pick<Technique, 'videoUrl' | 'positionTag' | 'relatedTechniqueIds'>>
  ) => Technique;
  updateTechnique: (
    id: string,
    patch: Partial<
      Pick<
        Technique,
        'name' | 'topicId' | 'proficiency' | 'notes' | 'videoUrl' | 'positionTag' | 'relatedTechniqueIds'
      >
    >
  ) => void;
  deleteTechnique: (id: string) => void;
  loadDemoData: () => void;
  importData: (jsonString: string, mode?: 'replace' | 'merge') => void;
  resetData: () => void;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  lastSyncedUserId: string | null;
  syncError: string | null;
  hasPendingChanges: boolean;
  syncNow: () => Promise<boolean>;
}

const TrainingContext = createContext<TrainingContextValue | null>(null);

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
  const [syncMeta, setSyncMeta] = useState<SyncMeta>(() => loadSyncMeta());
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [toastPaused, setToastPaused] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => {
    if (!user) return 'local';
    return isOffline() ? 'offline' : 'syncing';
  });
  const [syncError, setSyncError] = useState<string | null>(null);
  const [mutationTick, setMutationTick] = useState(0);

  const dataRef = useRef<AppData>(data);
  const metaRef = useRef<SyncMeta>(syncMeta);
  const userRef = useRef(user);
  userRef.current = user;

  const mutationVersionRef = useRef(0);
  const syncInFlightRef = useRef(false);
  const resyncQueuedRef = useRef(false);
  const lastSyncCompletedAtRef = useRef(0);

  useEffect(() => {
    saveAppData(data);
  }, [data]);

  useEffect(() => {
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
        now: string
      ) => { data: AppData; meta: SyncMeta }
    ) => {
      const now = new Date().toISOString();
      const { data: nextData, meta: nextMeta } = updater(dataRef.current, metaRef.current, now);
      dataRef.current = nextData;
      metaRef.current = nextMeta;
      mutationVersionRef.current += 1;
      setData(nextData);
      setSyncMeta(nextMeta);
      setMutationTick((tick) => tick + 1);
    },
    []
  );

  const syncNow = useCallback(async (): Promise<boolean> => {
    const activeUser = userRef.current;
    if (!supabase || !activeUser) {
      setSyncStatus('local');
      setSyncError(null);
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
      const result = await syncWithSupabase(
        supabase,
        activeUserId,
        dataRef.current,
        metaRef.current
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
      return;
    }

    if (metaRef.current.lastSyncedUserId && metaRef.current.lastSyncedUserId !== user.id) {
      const freshData = createInitialAppData();
      const freshMeta = createEmptySyncMeta();
      dataRef.current = freshData;
      metaRef.current = freshMeta;
      mutationVersionRef.current += 1;
      setData(freshData);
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
      const created: TrainingSession = {
        id: generateId('session'),
        date: input.date,
        durationMinutes: input.durationMinutes,
        rpe: input.rpe,
        sessionTypes: input.sessionTypes,
        topicIds: input.topicIds,
        techniqueIds: input.techniqueIds,
        notes: input.notes,
        createdAt: new Date().toISOString(),
        ...(input.sparringRounds !== undefined ? { sparringRounds: input.sparringRounds } : {}),
        ...(input.roundDurationMinutes !== undefined
          ? { roundDurationMinutes: input.roundDurationMinutes }
          : {}),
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
      showToast('Treeni tallennettu!');
      return created;
    },
    [commitLocalUpdate, showToast]
  );

  const updateSession = useCallback(
    (id: string, input: NewSessionInput) => {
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
                ...(input.sparringRounds !== undefined
                  ? { sparringRounds: input.sparringRounds }
                  : {}),
                ...(input.roundDurationMinutes !== undefined
                  ? { roundDurationMinutes: input.roundDurationMinutes }
                  : {}),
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
      commitLocalUpdate((prevData, prevMeta, now) => {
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

        return {
          data: {
            ...prevData,
            topics: prevData.topics.filter((t) => t.id !== id),
            techniques: nextTechniques,
            sessions: nextSessions,
          },
          meta: {
            ...prevMeta,
            topicUpdatedAt: nextTopicUpdatedAt,
            techniqueUpdatedAt: nextTechUpdatedAt,
            sessionUpdatedAt: nextSessionUpdatedAt,
            deletedTopics: { ...prevMeta.deletedTopics, [id]: now },
            deletedTechniques: nextDeletedTechs,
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
      extra?: Partial<Pick<Technique, 'videoUrl' | 'positionTag' | 'relatedTechniqueIds'>>
    ): Technique => {
      const tech: Technique = {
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
      };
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
          'name' | 'topicId' | 'proficiency' | 'notes' | 'videoUrl' | 'positionTag' | 'relatedTechniqueIds'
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
              return merged;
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

      commitLocalUpdate((prevData, prevMeta, now) => {
        const nextTechUpdatedAt = { ...prevMeta.techniqueUpdatedAt };
        delete nextTechUpdatedAt[id];

        const nextSessionUpdatedAt = { ...prevMeta.sessionUpdatedAt };
        for (const session of prevData.sessions) {
          if (session.techniqueIds.includes(id)) {
            nextSessionUpdatedAt[session.id] = now;
          }
        }

        return {
          data: {
            ...prevData,
            techniques: prevData.techniques
              .filter((t) => t.id !== id)
              .map((t) =>
                t.relatedTechniqueIds?.includes(id)
                  ? {
                      ...t,
                      relatedTechniqueIds: t.relatedTechniqueIds.filter((rid) => rid !== id),
                    }
                  : t
              ),
            sessions: prevData.sessions.map((s) => ({
              ...s,
              techniqueIds: s.techniqueIds.filter((tid) => tid !== id),
            })),
          },
          meta: {
            ...prevMeta,
            techniqueUpdatedAt: nextTechUpdatedAt,
            sessionUpdatedAt: nextSessionUpdatedAt,
            deletedTechniques: { ...prevMeta.deletedTechniques, [id]: now },
            hasPendingChanges: true,
          },
        };
      });

      showToast('Tekniikka poistettu.', 'info', {
        label: 'Kumoa',
        onAction: () => {
          commitLocalUpdate((prevData, prevMeta, now) => {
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

            return {
              data: {
                ...prevData,
                techniques: [removed, ...prevData.techniques],
                sessions: restoredSessions,
              },
              meta: {
                ...prevMeta,
                techniqueUpdatedAt: { ...prevMeta.techniqueUpdatedAt, [removed.id]: now },
                sessionUpdatedAt: nextSessionUpdatedAt,
                deletedTechniques: nextDeletedTechs,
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

  const loadDemoData = useCallback(() => {
    const nextData = createDemoAppData(new Date());
    commitLocalUpdate((prevData, prevMeta, now) => ({
      data: nextData,
      meta: buildMetaAfterFullReplace(prevData, prevMeta, nextData, now),
    }));
    showToast(`Esimerkkitreenit ladattu (${nextData.sessions.length} harjoitusta).`);
  }, [commitLocalUpdate, showToast]);

  const importData = useCallback(
    (jsonString: string, mode: 'replace' | 'merge' = 'replace') => {
      const validated = importAppDataJson(jsonString);
      if (mode === 'replace') {
        commitLocalUpdate((prevData, prevMeta, now) => ({
          data: validated,
          meta: buildMetaAfterFullReplace(prevData, prevMeta, validated, now),
        }));
        showToast(`Varmuuskopio tuotu (${validated.sessions.length} treeniä).`);
        return;
      }

      commitLocalUpdate((prevData, prevMeta, now) => {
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

        return {
          data: {
            version: 1,
            topics: Array.from(topicMap.values()),
            techniques: Array.from(techMap.values()),
            sessions: mergedSessions,
          },
          meta: {
            ...prevMeta,
            topicUpdatedAt: nextTopicUpdatedAt,
            techniqueUpdatedAt: nextTechUpdatedAt,
            sessionUpdatedAt: nextSessionUpdatedAt,
            deletedTopics: nextDeletedTopics,
            deletedTechniques: nextDeletedTechs,
            deletedSessions: nextDeletedSessions,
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
    commitLocalUpdate((prevData, prevMeta, now) => ({
      data: nextData,
      meta: buildMetaAfterFullReplace(prevData, prevMeta, nextData, now),
    }));
    showToast('Treenihistoria nollattu oletuspohjaan.', 'info');
  }, [commitLocalUpdate, showToast]);

  return (
    <TrainingContext.Provider
      value={{
        data,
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
        loadDemoData,
        importData,
        resetData,
        syncStatus,
        lastSyncedAt: syncMeta.lastSyncedAt,
        lastSyncedUserId: syncMeta.lastSyncedUserId,
        syncError,
        hasPendingChanges: syncMeta.hasPendingChanges,
        syncNow,
      }}
    >
      {children}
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
