export type MuscleGroup =
  | 'legs'
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'core'
  | 'full_body';

export type EquipmentType =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'kettlebell'
  | 'bodyweight'
  | 'other';

export type GymSetType = 'normal' | 'warmup' | 'drop' | 'failure';

export interface GymExercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: EquipmentType;
  defaultRestSeconds?: number;
  isCustom?: boolean;
}

export interface GymSet {
  id: string;
  weightKg: number | null;
  reps: number | null;
  type: GymSetType;
  completed: boolean;
  rpe?: number | null;
}

export type MovementPattern = 'lower' | 'push' | 'pull' | 'core' | 'other';

export const MOVEMENT_PATTERN_ORDER: MovementPattern[] = [
  'lower',
  'push',
  'pull',
  'core',
  'other',
];

export const MOVEMENT_PATTERN_LABELS: Record<MovementPattern, string> = {
  lower: 'Alakroppa',
  push: 'Työntävät',
  pull: 'Vetävät',
  core: 'Keskivartalo',
  other: 'Muu',
};

export interface GymWorkoutExercise {
  id: string;
  exerciseId: string;
  exerciseName: string;
  restSeconds: number;
  notes?: string;
  sets: GymSet[];
}

export interface GymWorkoutData {
  name: string;
  routineId?: string;
  exercises: GymWorkoutExercise[];
}

export interface GymRoutineExercise {
  exerciseId: string;
  defaultSets: number;
  targetReps?: number;
  targetWeightKg?: number;
  restSeconds?: number;
}

export interface GymRoutine {
  id: string;
  name: string;
  notes?: string;
  exercises: GymRoutineExercise[];
  updatedAt: string;
}

export const MUSCLE_GROUP_ORDER: MuscleGroup[] = [
  'legs',
  'chest',
  'back',
  'shoulders',
  'arms',
  'core',
  'full_body',
];

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  legs: 'Jalat',
  chest: 'Rinta',
  back: 'Selkä',
  shoulders: 'Olkapäät',
  arms: 'Kädet',
  core: 'Keskivartalo',
  full_body: 'Koko keho & räjähtävyys',
};

export const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  barbell: 'Levytanko',
  dumbbell: 'Käsipainot',
  machine: 'Laite',
  cable: 'Talja',
  kettlebell: 'Kahvakuula',
  bodyweight: 'Kehonpaino',
  other: 'Muu',
};

export const GYM_SET_TYPE_LABELS: Record<GymSetType, string> = {
  normal: 'Työsarja',
  warmup: 'Lämmittely',
  drop: 'Pudotussarja',
  failure: 'Failure',
};

export const GYM_SET_TYPE_SHORT: Record<GymSetType, string> = {
  normal: '',
  warmup: 'W',
  drop: 'D',
  failure: 'F',
};
