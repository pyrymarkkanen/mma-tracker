import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createDemoAppData, createInitialAppData } from '../data/defaultSeed';
import {
  AppData,
  ProficiencyLevel,
  Topic,
  TopicCategory,
  Technique,
  TrainingSession,
} from '../types/training';
import { importAppDataJson, loadAppData, saveAppData } from '../utils/storage';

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
}

const TrainingContext = createContext<TrainingContextValue | null>(null);

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const TrainingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppData>(() => loadAppData());
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    saveAppData(data);
  }, [data]);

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

  const addSession = useCallback(
    (input: NewSessionInput): TrainingSession => {
      const created: TrainingSession = {
        id: generateId('session'),
        ...input,
        createdAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        sessions: [created, ...prev.sessions],
      }));
      showToast('Treeni tallennettu!');
      return created;
    },
    [showToast]
  );

  const updateSession = useCallback(
    (id: string, input: NewSessionInput) => {
      setData((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => (s.id === id ? { ...s, ...input } : s)),
      }));
      showToast('Treenimerkintä päivitetty.');
    },
    [showToast]
  );

  const deleteSession = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        sessions: prev.sessions.filter((s) => s.id !== id),
      }));
      showToast('Treenimerkintä poistettu.', 'info');
    },
    [showToast]
  );

  const addTopic = useCallback(
    (name: string, color: string, category: TopicCategory): Topic => {
      const topic: Topic = {
        id: generateId('topic'),
        name: name.trim(),
        color,
        category,
      };
      setData((prev) => ({
        ...prev,
        topics: [...prev.topics, topic],
      }));
      showToast(`Aihealue "${topic.name}" lisätty.`);
      return topic;
    },
    [showToast]
  );

  const deleteTopic = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        topics: prev.topics.filter((t) => t.id !== id),
        techniques: prev.techniques.filter((tech) => tech.topicId !== id),
        sessions: prev.sessions.map((s) => ({
          ...s,
          topicIds: s.topicIds.filter((tid) => tid !== id),
        })),
      }));
      showToast('Aihealue poistettu.', 'info');
    },
    [showToast]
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
      setData((prev) => ({
        ...prev,
        techniques: [tech, ...prev.techniques],
      }));
      showToast(`Tekniikka "${tech.name}" lisätty.`);
      return tech;
    },
    [showToast]
  );

  const updateTechnique = useCallback(
    (
      id: string,
      patch: Partial<Pick<Technique, 'name' | 'topicId' | 'proficiency' | 'notes'>>
    ) => {
      setData((prev) => ({
        ...prev,
        techniques: prev.techniques.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
    },
    []
  );

  const deleteTechnique = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        techniques: prev.techniques.filter((t) => t.id !== id),
        sessions: prev.sessions.map((s) => ({
          ...s,
          techniqueIds: s.techniqueIds.filter((tid) => tid !== id),
        })),
      }));
      showToast('Tekniikka poistettu.', 'info');
    },
    [showToast]
  );

  const loadDemoData = useCallback(() => {
    setData(createDemoAppData(new Date()));
    showToast('Esimerkkitreenit ladattu (26 harjoitusta).');
  }, [showToast]);

  const importData = useCallback(
    (jsonString: string) => {
      const validated = importAppDataJson(jsonString);
      setData(validated);
      showToast(`Varmuuskopio tuotu (${validated.sessions.length} treeniä).`);
    },
    [showToast]
  );

  const resetData = useCallback(() => {
    setData(createInitialAppData());
    showToast('Treenihistoria nollattu oletuspohjaan.', 'info');
  }, [showToast]);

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
