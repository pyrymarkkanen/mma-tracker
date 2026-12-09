export type SessionType = 'technique' | 'drill' | 'sparring' | 'conditioning' | 'other';

export type ProficiencyLevel = 'learning' | 'drilling' | 'sparring_ready' | 'go_to';

export type TimeRange = '7d' | '30d' | '90d' | 'all';

export type TopicCategory = 'mma' | 'other';

export interface Topic {
  id: string;
  name: string;
  color: string;
  category: TopicCategory;
}

export interface Technique {
  id: string;
  name: string;
  topicId: string;
  proficiency: ProficiencyLevel;
  notes: string;
  createdAt: string;
  videoUrl?: string;
  positionTag?: string;
  relatedTechniqueIds?: string[];
}

export interface TrainingSession {
  id: string;
  date: string; // YYYY-MM-DD (local date)
  durationMinutes: number;
  rpe: number; // 1–10
  sessionTypes: SessionType[];
  topicIds: string[];
  techniqueIds: string[];
  notes: string;
  nextFocus?: string;
  createdAt: string;
  sparringRounds?: number;
  roundDurationMinutes?: number;
}

export interface TrainingTemplate {
  id: string;
  name: string;
  durationMinutes: number;
  rpe: number;
  sessionTypes: SessionType[];
  topicIds: string[];
  techniqueIds?: string[];
  sparringRounds?: number;
  roundDurationMinutes?: number;
}

export interface TimerPreset {
  id: string;
  label: string;
  rounds: number;
  workSeconds: number;
  restSeconds: number;
  prepSeconds?: number;
  sessionTypes: SessionType[];
  suggestedTopicId?: string;
  isCustom?: boolean;
}

export type WeeklyGoalMode = 'sessions' | 'minutes';

export interface UserPreferences {
  weeklyGoalMode: WeeklyGoalMode;
  weeklyGoalSessions: number;
  weeklyGoalMinutes: number;
  templates: TrainingTemplate[];
  focusTechniqueIds: string[];
  customTimerPresets: TimerPreset[];
  dismissedProficiencyNudges: Record<string, ProficiencyLevel>;
}

export interface AppData {
  version: 1;
  topics: Topic[];
  techniques: Technique[];
  sessions: TrainingSession[];
  preferences?: UserPreferences;
}

export const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  technique: 'Tekniikka',
  drill: 'Drilli',
  sparring: 'Sparri',
  conditioning: 'Fysiikka',
  other: 'Muu',
};

export const SESSION_TYPE_COLORS: Record<SessionType, string> = {
  technique: '#3b82f6',
  drill: '#06b6d4',
  sparring: '#f43f5e',
  conditioning: '#10b981',
  other: '#94a3b8',
};

export const PROFICIENCY_LABELS: Record<ProficiencyLevel, string> = {
  learning: 'Aloittelija',
  drilling: 'Keskiverto',
  sparring_ready: 'Edistynyt',
  go_to: 'Eliitti',
};

export const PROFICIENCY_ORDER: Record<ProficiencyLevel, number> = {
  learning: 0,
  drilling: 1,
  sparring_ready: 2,
  go_to: 3,
};

export const RPE_LABELS: Record<number, { label: string; color: string }> = {
  1: { label: 'Palauttava', color: '#38bdf8' },
  2: { label: 'Todella kevyt', color: '#38bdf8' },
  3: { label: 'Kevyt', color: '#34d399' },
  4: { label: 'Kohtalainen', color: '#34d399' },
  5: { label: 'Sopiva', color: '#a3e635' },
  6: { label: 'Haastava', color: '#facc15' },
  7: { label: 'Kova', color: '#fb923c' },
  8: { label: 'Erittäin kova', color: '#f97316' },
  9: { label: 'Lähes maksimaalinen', color: '#f43f5e' },
  10: { label: 'Maksimaalinen', color: '#e11d48' },
};

export const TOPIC_COLOR_PRESETS = [
  '#ef4444',
  '#f97316',
  '#eab308',
  '#10b981',
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#a855f7',
  '#ec4899',
  '#f43f5e',
];
