import type { GymExercise, GymRoutine, GymWorkoutData } from './gym';

export type {
  EquipmentType,
  GymExercise,
  GymRoutine,
  GymRoutineExercise,
  GymSet,
  GymSetType,
  GymWorkoutData,
  GymWorkoutExercise,
  MovementPattern,
  MuscleGroup,
} from './gym';
export {
  EQUIPMENT_LABELS,
  GYM_SET_TYPE_LABELS,
  GYM_SET_TYPE_SHORT,
  MOVEMENT_PATTERN_LABELS,
  MOVEMENT_PATTERN_ORDER,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUP_ORDER,
} from './gym';

export type SessionType = 'technique' | 'drill' | 'sparring' | 'conditioning' | 'gym' | 'other';

export type ProficiencyLevel = 'learning' | 'drilling' | 'sparring_ready' | 'go_to';

export type Stance = 'orthodox' | 'southpaw';

export const STANCE_LABELS: Record<Stance, string> = {
  orthodox: 'Orthodox',
  southpaw: 'Southpaw',
};

export interface StanceData {
  proficiency: ProficiencyLevel;
  notes: string;
  relatedTechniqueIds?: string[];
}

export type TechniqueStances = Record<Stance, StanceData>;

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
  stanceAware?: boolean;
  stances?: TechniqueStances;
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
  gymWorkout?: GymWorkoutData;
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
  gymWorkout?: GymWorkoutData;
}

export type TimerSoundStyle = 'digital' | 'bell' | 'airhorn';

export interface TimerPreset {
  id: string;
  label: string;
  rounds: number;
  workSeconds: number;
  restSeconds: number;
  prepSeconds?: number;
  sessionTypes: SessionType[];
  suggestedTopicId?: string;
  soundStyle?: TimerSoundStyle;
  isCustom?: boolean;
}

export interface QuickLogPreselect {
  topicId?: string;
  topicIds?: string[];
  techniqueId?: string;
  techniqueIds?: string[];
  date?: string;
  durationMinutes?: number;
  rpe?: number;
  notes?: string;
  sessionTypes?: TrainingSession['sessionTypes'];
  sparringRounds?: number;
  roundDurationMinutes?: number;
  gymWorkout?: GymWorkoutData;
}

export type WeeklyGoalMode = 'sessions' | 'minutes';

export interface UserPreferences {
  weeklyGoalMode: WeeklyGoalMode;
  weeklyGoalSessions: number;
  weeklyGoalMinutes: number;
  defaultDurationMinutes?: number;
  defaultRpe?: number;
  templates: TrainingTemplate[];
  focusTechniqueIds: string[];
  customTimerPresets: TimerPreset[];
  dismissedProficiencyNudges: Record<string, ProficiencyLevel>;
  customFocusNote?: string;
  customFocusUpdatedAt?: string;
  dismissedFocusSessionId?: string;
  gymRoutines?: GymRoutine[];
  customGymExercises?: GymExercise[];
  gymExerciseNotes?: Record<string, string>;
  pinnedGymExerciseIds?: string[];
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
  gym: 'Kuntosali',
  other: 'Muu',
};

export const SESSION_TYPE_COLORS: Record<SessionType, string> = {
  technique: '#6A94B8',
  drill: '#5A9E98',
  sparring: '#D99A2E',
  conditioning: '#4CC38A',
  gym: '#D6D4CC',
  other: '#7E7D78',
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

export const RPE_LABELS: Record<number, { label: string; color: string; textColor: string }> = {
  1: { label: 'Palauttava', color: '#6A94B8', textColor: '#111113' },
  2: { label: 'Todella kevyt', color: '#6A94B8', textColor: '#111113' },
  3: { label: 'Kevyt', color: '#5AA382', textColor: '#111113' },
  4: { label: 'Kohtalainen', color: '#5AA382', textColor: '#111113' },
  5: { label: 'Sopiva', color: '#8BAA6B', textColor: '#111113' },
  6: { label: 'Haastava', color: '#C7A94B', textColor: '#111113' },
  7: { label: 'Kova', color: '#D99A2E', textColor: '#111113' },
  8: { label: 'Erittäin kova', color: '#CF7E40', textColor: '#111113' },
  9: { label: 'Lähes maksimaalinen', color: '#D66468', textColor: '#111113' },
  10: { label: 'Maksimaalinen', color: '#C7494E', textColor: '#EFEEE9' },
};

export const TOPIC_COLOR_PRESETS = [
  '#C25D6A',
  '#C27D52',
  '#B89B54',
  '#54967D',
  '#569099',
  '#5E83A8',
  '#7A78B0',
  '#8B75A8',
  '#B06E8D',
  '#38BDF8',
];

export const TOPIC_COLOR_NAMES: Record<string, string> = {
  '#C25D6A': 'Murrettu punainen',
  '#C27D52': 'Murrettu oranssi',
  '#B89B54': 'Okra',
  '#54967D': 'Salvia',
  '#569099': 'Petroli',
  '#5E83A8': 'Liuskesininen',
  '#7A78B0': 'Indigo',
  '#8B75A8': 'Laventeli',
  '#B06E8D': 'Vanha roosa',
  '#38BDF8': 'Safiirinsininen',
  '#E11D48': 'Karmiininpunainen',
};
