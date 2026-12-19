import { AppData, GymSetType, GymWorkoutData, GymWorkoutExercise, TrainingSession } from '../types/training';
import { addDays, toISODate } from '../utils/analytics';
import { createInitialAppData } from './defaultSeed';

type DemoSetTuple = [weightKg: number, reps: number, type?: GymSetType];

function makeGymExercise(
  key: string,
  exerciseId: string,
  exerciseName: string,
  restSeconds: number,
  sets: DemoSetTuple[]
): GymWorkoutExercise {
  return {
    id: `${key}-ex`,
    exerciseId,
    exerciseName,
    restSeconds,
    sets: sets.map(([weightKg, reps, type = 'normal'], index) => ({
      id: `${key}-s${index + 1}`,
      weightKg,
      reps,
      type,
      completed: true,
    })),
  };
}

interface DemoTemplate {
  daysAgo: number;
  durationMinutes: number;
  rpe: number;
  sessionTypes: TrainingSession['sessionTypes'];
  topicIds: string[];
  techniqueIds: string[];
  notes: string;
  sparringRounds?: number;
  roundDurationMinutes?: number;
  gymWorkout?: GymWorkoutData;
}

export function createDemoAppData(referenceDate: Date = new Date()): AppData {
  // Deliberately leave a few techniques (e.g. tech-head-kick, tech-triangle, tech-arm-triangle, tech-body-lock)
  // last practiced >25 days ago so the "Ruostumassa" tracker showcases real data.
  const templates: DemoTemplate[] = [
    {
      daysAgo: 1,
      durationMinutes: 90,
      rpe: 8,
      sessionTypes: ['technique', 'sparring'],
      topicIds: ['topic-boxing', 'topic-takedowns'],
      techniqueIds: ['tech-jab', 'tech-cross', 'tech-double-leg', 'tech-sprawl'],
      notes: 'Hyvä rytmi pysty-alasvienti-yhdistelmissä. Jabista double leg toimi sparrissa.',
      sparringRounds: 5,
      roundDurationMinutes: 5,
    },
    {
      daysAgo: 3,
      durationMinutes: 75,
      rpe: 7,
      sessionTypes: ['technique', 'drill'],
      topicIds: ['topic-ground', 'topic-submissions'],
      techniqueIds: ['tech-guard-pass', 'tech-back-control', 'tech-rnc'],
      notes: 'Guardin ohituksesta suoraan selän hakuun ja RNC-viimeistelyyn.',
    },
    {
      daysAgo: 4,
      durationMinutes: 60,
      rpe: 8,
      sessionTypes: ['conditioning'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: '5x5 min eräsimulaatio säkillä ja kuntopyörällä, kova syke.',
    },
    {
      daysAgo: 6,
      durationMinutes: 90,
      rpe: 9,
      sessionTypes: ['sparring'],
      topicIds: ['topic-boxing', 'topic-kicks', 'topic-clinch'],
      techniqueIds: ['tech-jab', 'tech-teep', 'tech-low-kick', 'tech-underhook'],
      notes: 'Kovat sparrierät. Teep piti etäisyyden hyvin, low kickejä täytyy alustaa paremmin.',
      sparringRounds: 6,
      roundDurationMinutes: 5,
    },
    {
      daysAgo: 8,
      durationMinutes: 60,
      rpe: 6,
      sessionTypes: ['technique', 'drill'],
      topicIds: ['topic-kicks'],
      techniqueIds: ['tech-teep', 'tech-low-kick', 'tech-body-kick', 'tech-knee'],
      notes: 'Teknistä potkudrilliä padeihin, lantion kiertoon huomiota.',
    },
    {
      daysAgo: 10,
      durationMinutes: 75,
      rpe: 7,
      sessionTypes: ['technique', 'drill'],
      topicIds: ['topic-clinch', 'topic-takedowns'],
      techniqueIds: ['tech-thai-clinch', 'tech-underhook', 'tech-cage-wrestling', 'tech-single-leg'],
      notes: 'Häkkipainia ja single leg -jatkoja underhookin kautta.',
    },
    {
      daysAgo: 12,
      durationMinutes: 90,
      rpe: 8,
      sessionTypes: ['drill', 'sparring'],
      topicIds: ['topic-ground', 'topic-submissions'],
      techniqueIds: ['tech-hip-escape', 'tech-mount-escape', 'tech-guillotine', 'tech-kimura'],
      notes: 'Positiosparria mountin alta, kimura-kontrolli toimi sweeppinä.',
      sparringRounds: 6,
      roundDurationMinutes: 5,
    },
    {
      daysAgo: 14,
      durationMinutes: 60,
      rpe: 6,
      sessionTypes: ['technique'],
      topicIds: ['topic-boxing'],
      techniqueIds: ['tech-jab', 'tech-lead-hook', 'tech-check-hook', 'tech-slip-counter'],
      notes: 'Vastaiskut ja liike kulmista ulos.',
    },
    {
      daysAgo: 16,
      durationMinutes: 45,
      rpe: 7,
      sessionTypes: ['conditioning'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Voimaharjoitus: maastaveto, leuanvedot, keskivartalo.',
    },
    {
      daysAgo: 18,
      durationMinutes: 90,
      rpe: 8,
      sessionTypes: ['technique', 'sparring'],
      topicIds: ['topic-takedowns', 'topic-submissions'],
      techniqueIds: ['tech-double-leg', 'tech-sprawl', 'tech-armbar', 'tech-rnc'],
      notes: 'Sprawlista kaulakontrolliin ja selkään.',
    },
    {
      daysAgo: 20,
      durationMinutes: 75,
      rpe: 7,
      sessionTypes: ['drill', 'sparring'],
      topicIds: ['topic-boxing', 'topic-kicks'],
      techniqueIds: ['tech-jab', 'tech-cross', 'tech-teep', 'tech-low-kick'],
      notes: 'Pystydrillit ja kevyt tekninen sparri.',
      sparringRounds: 6,
      roundDurationMinutes: 3,
    },
    {
      daysAgo: 23,
      durationMinutes: 60,
      rpe: 6,
      sessionTypes: ['technique'],
      topicIds: ['topic-boxing'],
      techniqueIds: ['tech-uppercut', 'tech-lead-hook', 'tech-slip-counter'],
      notes: 'Lähietäisyyden koukut ja uppari.',
    },
    {
      daysAgo: 26,
      durationMinutes: 90,
      rpe: 8,
      sessionTypes: ['technique', 'sparring'],
      topicIds: ['topic-ground', 'topic-submissions'],
      techniqueIds: ['tech-guard-pass', 'tech-arm-triangle', 'tech-triangle'],
      notes: 'Sulkugardista triangeli ja mountista arm triangle.',
    },
    {
      daysAgo: 29,
      durationMinutes: 60,
      rpe: 7,
      sessionTypes: ['drill'],
      topicIds: ['topic-kicks', 'topic-clinch'],
      techniqueIds: ['tech-head-kick', 'tech-knee', 'tech-thai-clinch'],
      notes: 'Pääpotku setupit ja thai-clinchin polvet.',
    },
    {
      daysAgo: 32,
      durationMinutes: 75,
      rpe: 8,
      sessionTypes: ['technique', 'sparring'],
      topicIds: ['topic-takedowns', 'topic-clinch'],
      techniqueIds: ['tech-body-lock', 'tech-underhook', 'tech-single-leg'],
      notes: 'Body lock -kaadot ja pystypainin tasapaino.',
    },
    {
      daysAgo: 35,
      durationMinutes: 50,
      rpe: 7,
      sessionTypes: ['conditioning'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Kestävyysjuoksu + liikkuvuus 50 min.',
    },
    {
      daysAgo: 38,
      durationMinutes: 90,
      rpe: 9,
      sessionTypes: ['sparring'],
      topicIds: ['topic-boxing', 'topic-kicks', 'topic-takedowns'],
      techniqueIds: ['tech-jab', 'tech-cross', 'tech-teep', 'tech-sprawl'],
      notes: 'Kovat MMA-sparrit, alasvientipuolustus piti hyvin.',
      sparringRounds: 5,
      roundDurationMinutes: 5,
    },
    {
      daysAgo: 41,
      durationMinutes: 60,
      rpe: 6,
      sessionTypes: ['technique', 'drill'],
      topicIds: ['topic-submissions'],
      techniqueIds: ['tech-rnc', 'tech-guillotine', 'tech-kimura'],
      notes: 'Lopetusten viimeistelymekaniikat.',
    },
    {
      daysAgo: 45,
      durationMinutes: 75,
      rpe: 7,
      sessionTypes: ['technique', 'drill'],
      topicIds: ['topic-ground'],
      techniqueIds: ['tech-hip-escape', 'tech-mount-escape', 'tech-guard-pass'],
      notes: 'Perusliikkuminen matossa ja pakenemiset.',
    },
    {
      daysAgo: 48,
      durationMinutes: 60,
      rpe: 7,
      sessionTypes: ['technique', 'sparring'],
      topicIds: ['topic-boxing', 'topic-kicks'],
      techniqueIds: ['tech-jab', 'tech-low-kick', 'tech-body-kick'],
      notes: 'Pystyottelun yhdistelmät.',
    },
    {
      daysAgo: 52,
      durationMinutes: 60,
      rpe: 8,
      sessionTypes: ['conditioning'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Intervallit ja räjähtävyys.',
    },
    {
      daysAgo: 56,
      durationMinutes: 90,
      rpe: 8,
      sessionTypes: ['technique', 'sparring'],
      topicIds: ['topic-takedowns', 'topic-ground', 'topic-submissions'],
      techniqueIds: ['tech-double-leg', 'tech-back-control', 'tech-rnc'],
      notes: 'Alasviennistä selän kontrolliin.',
    },
    {
      daysAgo: 61,
      durationMinutes: 75,
      rpe: 7,
      sessionTypes: ['technique', 'drill'],
      topicIds: ['topic-boxing', 'topic-clinch'],
      techniqueIds: ['tech-jab', 'tech-cross', 'tech-check-hook', 'tech-underhook'],
      notes: 'Etäisyyden sulkeminen lyönneillä clinchiin.',
    },
    {
      daysAgo: 66,
      durationMinutes: 60,
      rpe: 6,
      sessionTypes: ['technique'],
      topicIds: ['topic-kicks'],
      techniqueIds: ['tech-teep', 'tech-low-kick'],
      notes: 'Tekniikkatreeni, rento tahti.',
    },
    {
      daysAgo: 71,
      durationMinutes: 90,
      rpe: 8,
      sessionTypes: ['drill', 'sparring'],
      topicIds: ['topic-boxing', 'topic-submissions'],
      techniqueIds: ['tech-jab', 'tech-guillotine', 'tech-armbar'],
      notes: 'Sparri ja maton lopetukset.',
    },
    {
      daysAgo: 76,
      durationMinutes: 45,
      rpe: 6,
      sessionTypes: ['conditioning'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Kehonhuolto ja kuntopiiri.',
    },
    {
      daysAgo: 74,
      durationMinutes: 58,
      rpe: 7,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Perusvoimajakson alku: rauhalliset toistot ja tekniikan hakeminen.',
      gymWorkout: {
        name: 'Voima A — Perusvoima',
        routineId: 'routine-strength-a',
        exercises: [
          makeGymExercise('demo-g1-e1', 'ex-back-squat', 'Back Squat', 180, [
            [60, 8, 'warmup'],
            [82.5, 5],
            [82.5, 5],
            [82.5, 5],
          ]),
          makeGymExercise('demo-g1-e2', 'ex-bench-press', 'Bench Press', 150, [
            [50, 8, 'warmup'],
            [70, 6],
            [70, 6],
            [70, 6],
          ]),
          makeGymExercise('demo-g1-e3', 'ex-barbell-row', 'Barbell Row', 120, [
            [60, 8],
            [60, 8],
            [60, 8],
          ]),
          makeGymExercise('demo-g1-e4', 'ex-pallof-press', 'Pallof Press', 60, [
            [15, 12],
            [15, 12],
            [15, 12],
          ]),
        ],
      },
    },
    {
      daysAgo: 68,
      durationMinutes: 54,
      rpe: 7,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Terävä veto lattiasta, leuanvetoihin maltillinen lisäpaino.',
      gymWorkout: {
        name: 'Voima B — Veto & räjähtävyys',
        routineId: 'routine-strength-b',
        exercises: [
          makeGymExercise('demo-g2-e1', 'ex-trap-bar-deadlift', 'Trap Bar Deadlift', 180, [
            [80, 5, 'warmup'],
            [110, 5],
            [110, 5],
            [110, 5],
          ]),
          makeGymExercise('demo-g2-e2', 'ex-ohp', 'Barbell Overhead Press', 120, [
            [45, 6],
            [45, 6],
            [45, 6],
          ]),
          makeGymExercise('demo-g2-e3', 'ex-weighted-pull-up', 'Weighted Pull-Up', 150, [
            [5, 6],
            [5, 6],
            [5, 5],
          ]),
          makeGymExercise('demo-g2-e4', 'ex-kb-swing', 'Kettlebell Swing', 90, [
            [20, 12],
            [20, 12],
            [20, 12],
          ]),
        ],
      },
    },
    {
      daysAgo: 63,
      durationMinutes: 60,
      rpe: 7,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Tasainen 2,5 kg korotus kyykkyyn ja penkkiin.',
      gymWorkout: {
        name: 'Voima A — Perusvoima',
        routineId: 'routine-strength-a',
        exercises: [
          makeGymExercise('demo-g3-e1', 'ex-back-squat', 'Back Squat', 180, [
            [60, 8, 'warmup'],
            [85, 5],
            [85, 5],
            [85, 5],
          ]),
          makeGymExercise('demo-g3-e2', 'ex-bench-press', 'Bench Press', 150, [
            [50, 8, 'warmup'],
            [72.5, 6],
            [72.5, 6],
            [72.5, 6],
          ]),
          makeGymExercise('demo-g3-e3', 'ex-barbell-row', 'Barbell Row', 120, [
            [62.5, 8],
            [62.5, 8],
            [62.5, 8],
          ]),
          makeGymExercise('demo-g3-e4', 'ex-bulgarian-split-squat', 'Bulgarian Split Squat', 90, [
            [16, 8],
            [16, 8],
            [16, 8],
          ]),
        ],
      },
    },
    {
      daysAgo: 58,
      durationMinutes: 50,
      rpe: 7,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Yläkropan tukilihaksistoa ja olkapäiden huoltoa painin tueksi.',
      gymWorkout: {
        name: 'Yläkroppa & apuliikkeet',
        exercises: [
          makeGymExercise('demo-g4-e1', 'ex-incline-db-press', 'Incline Dumbbell Press', 90, [
            [24, 10],
            [24, 10],
            [24, 9],
          ]),
          makeGymExercise('demo-g4-e2', 'ex-lat-pulldown', 'Lat Pulldown', 90, [
            [60, 10],
            [60, 10],
            [60, 10],
          ]),
          makeGymExercise('demo-g4-e3', 'ex-dips', 'Dips', 120, [
            [10, 8],
            [10, 8],
            [10, 8],
          ]),
          makeGymExercise('demo-g4-e4', 'ex-face-pull', 'Face Pull', 60, [
            [20, 15],
            [20, 15],
            [20, 15],
          ]),
          makeGymExercise('demo-g4-e5', 'ex-barbell-curl', 'Barbell Curl', 75, [
            [32.5, 10],
            [32.5, 10],
            [30, 10, 'drop'],
          ]),
        ],
      },
    },
    {
      daysAgo: 54,
      durationMinutes: 56,
      rpe: 8,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Trap bar 115 kg liikkui räjähtävästi, raskaampi kuula heilautuksiin.',
      gymWorkout: {
        name: 'Voima B — Veto & räjähtävyys',
        routineId: 'routine-strength-b',
        exercises: [
          makeGymExercise('demo-g5-e1', 'ex-trap-bar-deadlift', 'Trap Bar Deadlift', 180, [
            [80, 5, 'warmup'],
            [115, 5],
            [115, 5],
            [115, 5],
          ]),
          makeGymExercise('demo-g5-e2', 'ex-ohp', 'Barbell Overhead Press', 120, [
            [47.5, 6],
            [47.5, 6],
            [47.5, 6],
          ]),
          makeGymExercise('demo-g5-e3', 'ex-weighted-pull-up', 'Weighted Pull-Up', 150, [
            [7.5, 6],
            [7.5, 6],
            [7.5, 6],
          ]),
          makeGymExercise('demo-g5-e4', 'ex-kb-swing', 'Kettlebell Swing', 90, [
            [24, 12],
            [24, 12],
            [24, 12],
          ]),
        ],
      },
    },
    {
      daysAgo: 49,
      durationMinutes: 60,
      rpe: 8,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Penkissä ensimmäiset työsarjat 75 kilolla, kyykyn syvyys hyvä.',
      gymWorkout: {
        name: 'Voima A — Perusvoima',
        routineId: 'routine-strength-a',
        exercises: [
          makeGymExercise('demo-g6-e1', 'ex-back-squat', 'Back Squat', 180, [
            [60, 8, 'warmup'],
            [87.5, 5],
            [87.5, 5],
            [87.5, 5],
          ]),
          makeGymExercise('demo-g6-e2', 'ex-bench-press', 'Bench Press', 150, [
            [50, 6, 'warmup'],
            [72.5, 6],
            [75, 6],
            [75, 5],
          ]),
          makeGymExercise('demo-g6-e3', 'ex-barbell-row', 'Barbell Row', 120, [
            [65, 8],
            [65, 8],
            [65, 8],
          ]),
          makeGymExercise('demo-g6-e4', 'ex-pallof-press', 'Pallof Press', 60, [
            [17.5, 12],
            [17.5, 12],
            [17.5, 12],
          ]),
        ],
      },
    },
    {
      daysAgo: 43,
      durationMinutes: 55,
      rpe: 8,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Perinteinen maastaveto pääliikkeenä ja takaketjun apuliikkeet.',
      gymWorkout: {
        name: 'Alakroppa & maastaveto',
        exercises: [
          makeGymExercise('demo-g7-e1', 'ex-deadlift', 'Deadlift', 180, [
            [80, 5, 'warmup'],
            [115, 5],
            [120, 5],
            [120, 5],
          ]),
          makeGymExercise('demo-g7-e2', 'ex-rdl', 'Romanian Deadlift', 150, [
            [80, 8],
            [80, 8],
            [80, 8],
          ]),
          makeGymExercise('demo-g7-e3', 'ex-bulgarian-split-squat', 'Bulgarian Split Squat', 90, [
            [18, 8],
            [18, 8],
            [18, 8],
          ]),
          makeGymExercise('demo-g7-e4', 'ex-cable-crunch', 'Cable Crunch', 60, [
            [35, 15],
            [35, 15],
            [35, 15],
          ]),
        ],
      },
    },
    {
      daysAgo: 37,
      durationMinutes: 45,
      rpe: 6,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Kevyt palauttava viikko kovempien sparrien ohessa.',
      gymWorkout: {
        name: 'Voima B — Veto & räjähtävyys',
        routineId: 'routine-strength-b',
        exercises: [
          makeGymExercise('demo-g8-e1', 'ex-trap-bar-deadlift', 'Trap Bar Deadlift', 180, [
            [70, 5, 'warmup'],
            [105, 5],
            [105, 5],
          ]),
          makeGymExercise('demo-g8-e2', 'ex-ohp', 'Barbell Overhead Press', 120, [
            [45, 6],
            [45, 6],
            [45, 6],
          ]),
          makeGymExercise('demo-g8-e3', 'ex-weighted-pull-up', 'Weighted Pull-Up', 150, [
            [7.5, 6],
            [7.5, 6],
          ]),
          makeGymExercise('demo-g8-e4', 'ex-kb-swing', 'Kettlebell Swing', 90, [
            [24, 12],
            [24, 12],
            [24, 12],
          ]),
        ],
      },
    },
    {
      daysAgo: 30,
      durationMinutes: 60,
      rpe: 7,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Takaisin raskaampaan nousuun, kyykyssä tasainen 90 kg.',
      gymWorkout: {
        name: 'Voima A — Perusvoima',
        routineId: 'routine-strength-a',
        exercises: [
          makeGymExercise('demo-g9-e1', 'ex-back-squat', 'Back Squat', 180, [
            [60, 8, 'warmup'],
            [90, 5],
            [90, 5],
            [90, 5],
          ]),
          makeGymExercise('demo-g9-e2', 'ex-bench-press', 'Bench Press', 150, [
            [50, 6, 'warmup'],
            [75, 6],
            [75, 6],
            [75, 6],
          ]),
          makeGymExercise('demo-g9-e3', 'ex-barbell-row', 'Barbell Row', 120, [
            [65, 8],
            [65, 8],
            [65, 8],
          ]),
          makeGymExercise('demo-g9-e4', 'ex-pallof-press', 'Pallof Press', 60, [
            [17.5, 12],
            [17.5, 12],
            [17.5, 12],
          ]),
        ],
      },
    },
    {
      daysAgo: 25,
      durationMinutes: 52,
      rpe: 7,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Hyvä tuntuma vinopenkissä ja ylätaljassa.',
      gymWorkout: {
        name: 'Yläkroppa & apuliikkeet',
        exercises: [
          makeGymExercise('demo-g10-e1', 'ex-incline-db-press', 'Incline Dumbbell Press', 90, [
            [26, 10],
            [26, 10],
            [26, 9],
          ]),
          makeGymExercise('demo-g10-e2', 'ex-lat-pulldown', 'Lat Pulldown', 90, [
            [65, 10],
            [65, 10],
            [65, 10],
          ]),
          makeGymExercise('demo-g10-e3', 'ex-dips', 'Dips', 120, [
            [12.5, 8],
            [12.5, 8],
            [12.5, 8],
          ]),
          makeGymExercise('demo-g10-e4', 'ex-face-pull', 'Face Pull', 60, [
            [22.5, 15],
            [22.5, 15],
            [22.5, 15],
          ]),
          makeGymExercise('demo-g10-e5', 'ex-barbell-curl', 'Barbell Curl', 75, [
            [35, 10],
            [35, 10],
            [30, 12, 'drop'],
          ]),
        ],
      },
    },
    {
      daysAgo: 21,
      durationMinutes: 55,
      rpe: 8,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Hyvä räjähtävyys vedoissa, 50 kg pystypunnerrus puhtaasti.',
      gymWorkout: {
        name: 'Voima B — Veto & räjähtävyys',
        routineId: 'routine-strength-b',
        exercises: [
          makeGymExercise('demo-g11-e1', 'ex-trap-bar-deadlift', 'Trap Bar Deadlift', 180, [
            [80, 5, 'warmup'],
            [120, 5],
            [120, 5],
            [120, 5],
          ]),
          makeGymExercise('demo-g11-e2', 'ex-ohp', 'Barbell Overhead Press', 120, [
            [50, 6],
            [50, 6],
            [50, 6],
          ]),
          makeGymExercise('demo-g11-e3', 'ex-weighted-pull-up', 'Weighted Pull-Up', 150, [
            [10, 6],
            [10, 6],
            [10, 5],
          ]),
          makeGymExercise('demo-g11-e4', 'ex-kb-swing', 'Kettlebell Swing', 90, [
            [24, 15],
            [24, 15],
            [24, 15],
          ]),
        ],
      },
    },
    {
      daysAgo: 17,
      durationMinutes: 56,
      rpe: 8,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Maastavedossa vahva ote, alaselkä pysyi hyvin paketissa.',
      gymWorkout: {
        name: 'Alakroppa & maastaveto',
        exercises: [
          makeGymExercise('demo-g12-e1', 'ex-deadlift', 'Deadlift', 180, [
            [80, 5, 'warmup'],
            [125, 5],
            [127.5, 5],
            [127.5, 5],
          ]),
          makeGymExercise('demo-g12-e2', 'ex-rdl', 'Romanian Deadlift', 150, [
            [85, 8],
            [85, 8],
            [85, 8],
          ]),
          makeGymExercise('demo-g12-e3', 'ex-bulgarian-split-squat', 'Bulgarian Split Squat', 90, [
            [20, 8],
            [20, 8],
            [20, 8],
          ]),
          makeGymExercise('demo-g12-e4', 'ex-cable-crunch', 'Cable Crunch', 60, [
            [37.5, 15],
            [37.5, 15],
            [37.5, 15],
          ]),
        ],
      },
    },
    {
      daysAgo: 13,
      durationMinutes: 62,
      rpe: 8,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Kyykky ja penkki kevyesti ylöspäin.',
      gymWorkout: {
        name: 'Voima A — Perusvoima',
        routineId: 'routine-strength-a',
        exercises: [
          makeGymExercise('demo-g13-e1', 'ex-back-squat', 'Back Squat', 180, [
            [60, 6, 'warmup'],
            [95, 5],
            [95, 5],
            [95, 5],
          ]),
          makeGymExercise('demo-g13-e2', 'ex-bench-press', 'Bench Press', 150, [
            [55, 6, 'warmup'],
            [77.5, 6],
            [77.5, 6],
            [77.5, 6],
          ]),
          makeGymExercise('demo-g13-e3', 'ex-barbell-row', 'Barbell Row', 120, [
            [70, 8],
            [70, 8],
            [70, 8],
          ]),
          makeGymExercise('demo-g13-e4', 'ex-pallof-press', 'Pallof Press', 60, [
            [20, 12],
            [20, 12],
            [20, 12],
          ]),
        ],
      },
    },
    {
      daysAgo: 9,
      durationMinutes: 52,
      rpe: 7,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Vinopenkki 28 kg käsipainoilla meni täydet sarjat.',
      gymWorkout: {
        name: 'Yläkroppa & apuliikkeet',
        exercises: [
          makeGymExercise('demo-g14-e1', 'ex-incline-db-press', 'Incline Dumbbell Press', 90, [
            [28, 10],
            [28, 10],
            [28, 10],
          ]),
          makeGymExercise('demo-g14-e2', 'ex-lat-pulldown', 'Lat Pulldown', 90, [
            [67.5, 10],
            [67.5, 10],
            [67.5, 10],
          ]),
          makeGymExercise('demo-g14-e3', 'ex-dips', 'Dips', 120, [
            [15, 8],
            [15, 8],
            [15, 8],
          ]),
          makeGymExercise('demo-g14-e4', 'ex-face-pull', 'Face Pull', 60, [
            [25, 15],
            [25, 15],
            [25, 15],
          ]),
          makeGymExercise('demo-g14-e5', 'ex-barbell-curl', 'Barbell Curl', 75, [
            [37.5, 10],
            [37.5, 10],
            [32.5, 10, 'drop'],
          ]),
        ],
      },
    },
    {
      daysAgo: 7,
      durationMinutes: 58,
      rpe: 8,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Terävä veto ja hyvä pystypunnerrus, 28 kg kuula hallitusti.',
      gymWorkout: {
        name: 'Voima B — Veto & räjähtävyys',
        routineId: 'routine-strength-b',
        exercises: [
          makeGymExercise('demo-g15-e1', 'ex-trap-bar-deadlift', 'Trap Bar Deadlift', 180, [
            [80, 5, 'warmup'],
            [130, 5],
            [130, 5],
            [130, 5],
          ]),
          makeGymExercise('demo-g15-e2', 'ex-ohp', 'Barbell Overhead Press', 120, [
            [52.5, 6],
            [52.5, 6],
            [52.5, 6],
          ]),
          makeGymExercise('demo-g15-e3', 'ex-weighted-pull-up', 'Weighted Pull-Up', 150, [
            [12.5, 6],
            [12.5, 6],
            [12.5, 6],
          ]),
          makeGymExercise('demo-g15-e4', 'ex-kb-swing', 'Kettlebell Swing', 90, [
            [28, 12],
            [28, 12],
            [28, 12],
          ]),
        ],
      },
    },
    {
      daysAgo: 2,
      durationMinutes: 64,
      rpe: 8,
      sessionTypes: ['gym'],
      topicIds: ['topic-conditioning'],
      techniqueIds: [],
      notes: 'Kyykky 100 kilolla kevyesti, penkissä uusi toistoennätys.',
      gymWorkout: {
        name: 'Voima A — Perusvoima',
        routineId: 'routine-strength-a',
        exercises: [
          makeGymExercise('demo-g16-e1', 'ex-back-squat', 'Back Squat', 180, [
            [60, 5, 'warmup'],
            [100, 5],
            [100, 5],
            [100, 5],
          ]),
          makeGymExercise('demo-g16-e2', 'ex-bench-press', 'Bench Press', 150, [
            [60, 5, 'warmup'],
            [80, 6],
            [80, 6],
            [80, 7, 'failure'],
          ]),
          makeGymExercise('demo-g16-e3', 'ex-barbell-row', 'Barbell Row', 120, [
            [72.5, 8],
            [72.5, 8],
            [72.5, 8],
          ]),
          makeGymExercise('demo-g16-e4', 'ex-pallof-press', 'Pallof Press', 60, [
            [20, 15],
            [20, 15],
            [20, 15],
          ]),
        ],
      },
    },
  ];

  const sortedTemplates = [...templates].sort((a, b) => a.daysAgo - b.daysAgo);
  const sessions: TrainingSession[] = sortedTemplates.map((tpl, index) => {
    const d = addDays(referenceDate, -tpl.daysAgo);
    const dateStr = toISODate(d);
    return {
      id: `demo-session-${index + 1}`,
      date: dateStr,
      durationMinutes: tpl.durationMinutes,
      rpe: tpl.rpe,
      sessionTypes: [...tpl.sessionTypes],
      topicIds: [...tpl.topicIds],
      techniqueIds: [...tpl.techniqueIds],
      notes: tpl.notes,
      createdAt: `${dateStr}T18:30:00.000Z`,
      ...(tpl.sparringRounds !== undefined ? { sparringRounds: tpl.sparringRounds } : {}),
      ...(tpl.roundDurationMinutes !== undefined
        ? { roundDurationMinutes: tpl.roundDurationMinutes }
        : {}),
      ...(tpl.gymWorkout ? { gymWorkout: tpl.gymWorkout } : {}),
    };
  });

  return {
    ...createInitialAppData(),
    sessions,
  };
}
