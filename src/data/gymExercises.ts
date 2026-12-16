import { GymExercise, GymRoutine } from '../types/gym';

export const DEFAULT_GYM_SETS = 2;
export const DEFAULT_GYM_REST_SECONDS = 180;

export const BUILTIN_GYM_EXERCISES: GymExercise[] = [
  // Jalat (legs)
  { id: 'ex-back-squat', name: 'Takakyykky', muscleGroup: 'legs', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-front-squat', name: 'Etukyykky', muscleGroup: 'legs', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-zercher-squat', name: 'Zercher-kyykky', muscleGroup: 'legs', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-rdl', name: 'Romanialainen maastaveto', muscleGroup: 'legs', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-bulgarian-split-squat', name: 'Bulgarialainen askelkyykky', muscleGroup: 'legs', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-leg-press', name: 'Jalkaprässi', muscleGroup: 'legs', equipment: 'machine', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-hip-thrust', name: 'Lantionnosto tangolla', muscleGroup: 'legs', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-leg-curl', name: 'Reisikoukistus', muscleGroup: 'legs', equipment: 'machine', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-leg-extension', name: 'Reisiojennus', muscleGroup: 'legs', equipment: 'machine', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-calf-raise', name: 'Pohjenousu seisten', muscleGroup: 'legs', equipment: 'machine', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Rinta (chest)
  { id: 'ex-bench-press', name: 'Penkkipunnerrus', muscleGroup: 'chest', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-incline-bench', name: 'Vinopenkkipunnerrus tangolla', muscleGroup: 'chest', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-incline-db-press', name: 'Vinopenkki käsipainoilla', muscleGroup: 'chest', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-dips', name: 'Dippi', muscleGroup: 'chest', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-push-up', name: 'Etunojapunnerrus', muscleGroup: 'chest', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-cable-fly', name: 'Ristitalja', muscleGroup: 'chest', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Selkä (back)
  { id: 'ex-deadlift', name: 'Maastaveto', muscleGroup: 'back', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-trap-bar-deadlift', name: 'Trap bar -maastaveto', muscleGroup: 'back', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-pull-up', name: 'Leuanveto', muscleGroup: 'back', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-weighted-pull-up', name: 'Lisäpainoleuanveto', muscleGroup: 'back', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-barbell-row', name: 'Kulmasoutu tangolla', muscleGroup: 'back', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-db-row', name: 'Kulmasoutu käsipainolla', muscleGroup: 'back', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-chest-supported-row', name: 'Rintatuettu soutu', muscleGroup: 'back', equipment: 'machine', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-t-bar-row', name: 'T-tankosoutu', muscleGroup: 'back', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-lat-pulldown', name: 'Ylätalja', muscleGroup: 'back', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-seated-cable-row', name: 'Alataljasoutu', muscleGroup: 'back', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Olkapäät (shoulders)
  { id: 'ex-ohp', name: 'Pystypunnerrus tangolla', muscleGroup: 'shoulders', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-db-shoulder-press', name: 'Pystypunnerrus käsipainoilla', muscleGroup: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-landmine-press', name: 'Landmine-punnerrus', muscleGroup: 'shoulders', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-lateral-raise', name: 'Vipunosto sivulle', muscleGroup: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-face-pull', name: 'Face pull', muscleGroup: 'shoulders', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-rear-delt-fly', name: 'Vipunosto taakse', muscleGroup: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Kädet (arms)
  { id: 'ex-barbell-curl', name: 'Hauiskääntö tangolla', muscleGroup: 'arms', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-hammer-curl', name: 'Hammer-kääntö', muscleGroup: 'arms', equipment: 'dumbbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-triceps-pushdown', name: 'Ojentajapunnerrus taljassa', muscleGroup: 'arms', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-skullcrusher', name: 'Ranskalainen punnerrus', muscleGroup: 'arms', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Keskivartalo (core)
  { id: 'ex-hanging-leg-raise', name: 'Jalkojen nosto riipunnasta', muscleGroup: 'core', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-pallof-press', name: 'Pallof press', muscleGroup: 'core', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-ab-wheel', name: 'Voimapyörä', muscleGroup: 'core', equipment: 'other', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-cable-crunch', name: 'Vatsarutistus taljassa', muscleGroup: 'core', equipment: 'cable', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-russian-twist', name: 'Kiertovatsat painolla', muscleGroup: 'core', equipment: 'other', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-plank', name: 'Lankkupito', muscleGroup: 'core', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },

  // Koko keho & räjähtävyys (full_body)
  { id: 'ex-kb-swing', name: 'Kahvakuulaheilautus', muscleGroup: 'full_body', equipment: 'kettlebell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-clean-and-press', name: 'Rinnalleveto + punnerrus', muscleGroup: 'full_body', equipment: 'barbell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-turkish-getup', name: 'Turkkilainen ylösnousu', muscleGroup: 'full_body', equipment: 'kettlebell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-farmers-walk', name: 'Farmarikävely', muscleGroup: 'full_body', equipment: 'kettlebell', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-box-jump', name: 'Boksihyppy', muscleGroup: 'full_body', equipment: 'bodyweight', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
  { id: 'ex-sled-push', name: 'Kelkan työntö', muscleGroup: 'full_body', equipment: 'other', defaultRestSeconds: DEFAULT_GYM_REST_SECONDS },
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
