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
}

interface NewSessionInput {
  date: string;
  durationMinutes: number;
  rpe: number;
  sessionTypes: TrainingSession['sessionTypes'];
  topicIds: string[];
  techniqueIds: string[];
  notes: string;
}

interface TrainingContextValue {
  data: AppData;
  toast: ToastMessage | null;
  showToast: (text: string, variant?: ToastMessage['variant']) => void;
  addSession: (input: NewSessionInput) => TrainingSession;
  updateSession: (id: string, input: NewSessionInput) => void;
  deleteSession: (id: string) => void;
  addTopic: (name: string, color: string, category: TopicCategory) => Topic;
  deleteTopic: (id: string) => void;
  addTechnique: (
    name: string,
    topicId: string,
    proficiency?: ProficiencyLevel,
    notes?: string
  ) => Technique;
  updateTechnique: (
    id: string,
    patch: Partial<Pick<Technique, 'name' | 'topicId' | 'proficiency' | 'notes'>>
  ) => void;
  deleteTechnique: (id: string) => void;
  loadDemoData: () => void;
  importData: (jsonString: string) => void;
  resetData: () => void;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  hasPendingChanges: boolean;
  syncNow: () => Promise<void>;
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
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback(
    (text: string, variant: ToastMessage['variant'] = 'success') => {
      setToast({ id: generateId('toast'), text, variant });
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

  const syncNow = useCallback(async () => {
    const activeUser = userRef.current;
    if (!supabase || !activeUser) {
      setSyncStatus('local');
      setSyncError(null);
      return;
    }

    if (isOffline()) {
      setSyncStatus('offline');
      return;
    }

    if (syncInFlightRef.current) {
      resyncQueuedRef.current = true;
      return;
    }

    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    setSyncError(null);

    const activeUserId = activeUser.id;
    const startedVersion = mutationVersionRef.current;

    try {
      const result = await syncWithSupabase(
        supabase,
        activeUserId,
        dataRef.current,
        metaRef.current
      );

      if (userRef.current?.id !== activeUserId) {
        return;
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
      }
    } catch (err) {
      if (userRef.current?.id !== activeUserId) {
        return;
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
        ...input,
        createdAt: new Date().toISOString(),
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
            sessions: prevData.sessions.map((s) => (s.id === id ? { ...s, ...input } : s)),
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
      showToast('Treenimerkintä poistettu.', 'info');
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

  const deleteTopic = useCallback(
    (id: string) => {
      commitLocalUpdate((prevData, prevMeta, now) => {
        const nextTopicUpdatedAt = { ...prevMeta.topicUpdatedAt };
        delete nextTopicUpdatedAt[id];

        const nextTechUpdatedAt = { ...prevMeta.techniqueUpdatedAt };
        const nextDeletedTechs = { ...prevMeta.deletedTechniques };
        for (const tech of prevData.techniques) {
          if (tech.topicId === id) {
            delete nextTechUpdatedAt[tech.id];
            nextDeletedTechs[tech.id] = now;
          }
        }

        const nextSessionUpdatedAt = { ...prevMeta.sessionUpdatedAt };
        for (const session of prevData.sessions) {
          if (session.topicIds.includes(id)) {
            nextSessionUpdatedAt[session.id] = now;
          }
        }

        return {
          data: {
            ...prevData,
            topics: prevData.topics.filter((t) => t.id !== id),
            techniques: prevData.techniques.filter((tech) => tech.topicId !== id),
            sessions: prevData.sessions.map((s) => ({
              ...s,
              topicIds: s.topicIds.filter((tid) => tid !== id),
            })),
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
      showToast('Aihealue poistettu.', 'info');
    },
    [commitLocalUpdate, showToast]
  );

  const addTechnique = useCallback(
    (
      name: string,
      topicId: string,
      proficiency: ProficiencyLevel = 'learning',
      notes: string = ''
    ): Technique => {
      const tech: Technique = {
        id: generateId('tech'),
        name: name.trim(),
        topicId,
        proficiency,
        notes: notes.trim(),
        createdAt: new Date().toISOString(),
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
      patch: Partial<Pick<Technique, 'name' | 'topicId' | 'proficiency' | 'notes'>>
    ) => {
      commitLocalUpdate((prevData, prevMeta, now) => {
        const nextDeletedTechs = { ...prevMeta.deletedTechniques };
        delete nextDeletedTechs[id];
        return {
          data: {
            ...prevData,
            techniques: prevData.techniques.map((t) => (t.id === id ? { ...t, ...patch } : t)),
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
            techniques: prevData.techniques.filter((t) => t.id !== id),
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
      showToast('Tekniikka poistettu.', 'info');
    },
    [commitLocalUpdate, showToast]
  );

  const loadDemoData = useCallback(() => {
    const nextData = createDemoAppData(new Date());
    commitLocalUpdate((prevData, prevMeta, now) => ({
      data: nextData,
      meta: buildMetaAfterFullReplace(prevData, prevMeta, nextData, now),
    }));
    showToast('Esimerkkitreenit ladattu (26 harjoitusta).');
  }, [commitLocalUpdate, showToast]);

  const importData = useCallback(
    (jsonString: string) => {
      const validated = importAppDataJson(jsonString);
      commitLocalUpdate((prevData, prevMeta, now) => ({
        data: validated,
        meta: buildMetaAfterFullReplace(prevData, prevMeta, validated, now),
      }));
      showToast(`Varmuuskopio tuotu (${validated.sessions.length} treeniä).`);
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
        addSession,
        updateSession,
        deleteSession,
        addTopic,
        deleteTopic,
        addTechnique,
        updateTechnique,
        deleteTechnique,
        loadDemoData,
        importData,
        resetData,
        syncStatus,
        lastSyncedAt: syncMeta.lastSyncedAt,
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
