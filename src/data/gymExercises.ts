import { GymExercise, GymRoutine } from '../types/gym';

export const DEFAULT_GYM_SETS = 2;
export const DEFAULT_GYM_REST_SECONDS = 180;

export const BUILTIN_GYM_EXERCISES: GymExercise[] = [
  // Jalat (legs)
  { id: 'ex-back-squat', name: 'Back Squat', muscleGroup: 'legs', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-front-squat', name: 'Front Squat', muscleGroup: 'legs', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-zercher-squat', name: 'Zercher Squat', muscleGroup: 'legs', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-rdl', name: 'Romanian Deadlift', muscleGroup: 'legs', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-bulgarian-split-squat', name: 'Bulgarian Split Squat', muscleGroup: 'legs', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-leg-press', name: 'Leg Press', muscleGroup: 'legs', equipment: 'machine', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-hip-thrust', name: 'Barbell Hip Thrust', muscleGroup: 'legs', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-leg-curl', name: 'Leg Curl', muscleGroup: 'legs', equipment: 'machine', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-leg-extension', name: 'Leg Extension', muscleGroup: 'legs', equipment: 'machine', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-calf-raise', name: 'Standing Calf Raise', muscleGroup: 'legs', equipment: 'machine', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Rinta (chest)
  { id: 'ex-bench-press', name: 'Bench Press', muscleGroup: 'chest', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-incline-bench', name: 'Incline Barbell Bench Press', muscleGroup: 'chest', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-incline-db-press', name: 'Incline Dumbbell Press', muscleGroup: 'chest', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-dips', name: 'Dips', muscleGroup: 'chest', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-push-up', name: 'Push-Up', muscleGroup: 'chest', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-cable-fly', name: 'Cable Fly', muscleGroup: 'chest', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Selkä (back)
  { id: 'ex-deadlift', name: 'Deadlift', muscleGroup: 'back', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-trap-bar-deadlift', name: 'Trap Bar Deadlift', muscleGroup: 'back', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-pull-up', name: 'Pull-Up', muscleGroup: 'back', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-weighted-pull-up', name: 'Weighted Pull-Up', muscleGroup: 'back', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-barbell-row', name: 'Barbell Row', muscleGroup: 'back', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-db-row', name: 'Dumbbell Row', muscleGroup: 'back', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-chest-supported-row', name: 'Chest-Supported Row', muscleGroup: 'back', equipment: 'machine', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-t-bar-row', name: 'T-Bar Row', muscleGroup: 'back', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-lat-pulldown', name: 'Lat Pulldown', muscleGroup: 'back', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-seated-cable-row', name: 'Seated Cable Row', muscleGroup: 'back', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Olkapäät (shoulders)
  { id: 'ex-ohp', name: 'Barbell Overhead Press', muscleGroup: 'shoulders', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-db-shoulder-press', name: 'Dumbbell Shoulder Press', muscleGroup: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-landmine-press', name: 'Landmine Press', muscleGroup: 'shoulders', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-lateral-raise', name: 'Lateral Raise', muscleGroup: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-face-pull', name: 'Face Pull', muscleGroup: 'shoulders', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-rear-delt-fly', name: 'Rear Delt Fly', muscleGroup: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Kädet (arms)
  { id: 'ex-barbell-curl', name: 'Barbell Curl', muscleGroup: 'arms', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-hammer-curl', name: 'Hammer Curl', muscleGroup: 'arms', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-triceps-pushdown', name: 'Triceps Pushdown', muscleGroup: 'arms', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-skullcrusher', name: 'Skullcrusher', muscleGroup: 'arms', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Keskivartalo (core)
  { id: 'ex-hanging-leg-raise', name: 'Hanging Leg Raise', muscleGroup: 'core', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-pallof-press', name: 'Pallof Press', muscleGroup: 'core', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-ab-wheel', name: 'Ab Wheel Rollout', muscleGroup: 'core', equipment: 'other', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-cable-crunch', name: 'Cable Crunch', muscleGroup: 'core', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-russian-twist', name: 'Weighted Russian Twist', muscleGroup: 'core', equipment: 'other', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-plank', name: 'Plank', muscleGroup: 'core', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Koko keho & räjähtävyys (full_body)
  { id: 'ex-kb-swing', name: 'Kettlebell Swing', muscleGroup: 'full_body', equipment: 'kettlebell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-clean-and-press', name: 'Clean and Press', muscleGroup: 'full_body', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-turkish-getup', name: 'Turkish Get-Up', muscleGroup: 'full_body', equipment: 'kettlebell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-farmers-walk', name: "Farmer's Walk", muscleGroup: 'full_body', equipment: 'kettlebell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-box-jump', name: 'Box Jump', muscleGroup: 'full_body', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-sled-push', name: 'Sled Push', muscleGroup: 'full_body', equipment: 'other', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
];

const DEFAULT_ROUTINE_UPDATED_AT = '2026-10-01T10:00:00.000Z';

export const DEFAULT_GYM_ROUTINES: GymRoutine[] = [
  {
    id: 'routine-strength-a',
    name: 'Voima A — Perusvoima',
    notes: 'Perusvoimatreeni kamppailijalle: kyykky, punnerrus, soutu ja keskivartalo.',
    updatedAt: DEFAULT_ROUTINE_UPDATED_AT,
    exercises: [
      { exerciseId: 'ex-back-squat', defaultSets: 4, targetReps: 5, restSeconds: 180 },
      { exerciseId: 'ex-bench-press', defaultSets: 4, targetReps: 6, restSeconds: 150 },
      { exerciseId: 'ex-barbell-row', defaultSets: 3, targetReps: 8, restSeconds: 120 },
      { exerciseId: 'ex-pallof-press', defaultSets: 3, targetReps: 12, restSeconds: 60 },
    ],
  },
  {
    id: 'routine-strength-b',
    name: 'Voima B — Veto & räjähtävyys',
    notes: 'Lantion ojennus, pystysuuntainen työntö/veto ja kiertovakaus.',
    updatedAt: DEFAULT_ROUTINE_UPDATED_AT,
    exercises: [
      { exerciseId: 'ex-trap-bar-deadlift', defaultSets: 4, targetReps: 5, restSeconds: 180 },
      { exerciseId: 'ex-ohp', defaultSets: 3, targetReps: 6, restSeconds: 120 },
      { exerciseId: 'ex-weighted-pull-up', defaultSets: 3, targetReps: 6, restSeconds: 120 },
      { exerciseId: 'ex-kb-swing', defaultSets: 4, targetReps: 12, restSeconds: 90 },
    ],
  },
];

export function getAllGymExercises(customExercises: GymExercise[] = []): GymExercise[] {
  const seen = new Set<string>();
  const merged: GymExercise[] = [];
  for (const ex of BUILTIN_GYM_EXERCISES) {
    if (!seen.has(ex.id)) {
      seen.add(ex.id);
      merged.push(ex);
    }
  }
  for (const ex of customExercises) {
    if (!seen.has(ex.id)) {
      seen.add(ex.id);
      merged.push({ ...ex, isCustom: true });
    }
  }
  return merged;
}

export function buildGymExerciseMap(customExercises: GymExercise[] = []): Map<string, GymExercise> {
  return new Map(getAllGymExercises(customExercises).map((ex) => [ex.id, ex]));
}
