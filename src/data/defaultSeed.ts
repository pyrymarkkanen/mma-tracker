import { AppData, GymSetType, GymWorkoutData, GymWorkoutExercise, Technique, Topic, TrainingSession } from '../types/training';
import { addDays, toISODate } from '../utils/analytics';

export const DEFAULT_TOPICS: Topic[] = [
  { id: 'topic-boxing', name: 'Nyrkkeily', color: '#C25D6A', category: 'mma' },
  { id: 'topic-kicks', name: 'Potkut & Polvet', color: '#C27D52', category: 'mma' },
  { id: 'topic-clinch', name: 'Pystypaini / Clinch', color: '#B89B54', category: 'mma' },
  { id: 'topic-takedowns', name: 'Alasviennit', color: '#5E83A8', category: 'mma' },
  { id: 'topic-ground', name: 'Matto & Positiot', color: '#569099', category: 'mma' },
  { id: 'topic-submissions', name: 'Lopetukset', color: '#8B75A8', category: 'mma' },
  { id: 'topic-conditioning', name: 'Fysiikka & Kunto', color: '#54967D', category: 'other' },
];

const SEED_TIMESTAMP = '2026-10-01T10:00:00.000Z';

export const DEFAULT_TECHNIQUES: Technique[] = [
  // Nyrkkeily
  {
    id: 'tech-jab',
    name: 'Jab',
    topicId: 'topic-boxing',
    proficiency: 'go_to',
    positionTag: 'Pysty / Etäisyys',
    relatedTechniqueIds: ['tech-cross', 'tech-low-kick', 'tech-double-leg'],
    notes: 'Pidä takakäsi leuassa ja astu kevyesti etujalalla eteen.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'go_to',
        notes: 'Pidä takakäsi leuassa ja astu kevyesti etujalalla eteen.',
        relatedTechniqueIds: ['tech-cross', 'tech-low-kick', 'tech-double-leg'],
      },
      southpaw: {
        proficiency: 'drilling',
        notes: 'Taistele etujalan ulkopuolen kulmasta ortodoksia vastaan ja avaa linja takasuoralle.',
        relatedTechniqueIds: ['tech-cross', 'tech-body-kick'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-cross',
    name: 'Cross',
    topicId: 'topic-boxing',
    proficiency: 'sparring_ready',
    positionTag: 'Pysty / Etäisyys',
    relatedTechniqueIds: ['tech-lead-hook', 'tech-low-kick', 'tech-head-kick'],
    notes: 'Lantion kierto loppuun asti, olkapää suojaa leukaa.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'sparring_ready',
        notes: 'Lantion kierto loppuun asti, olkapää suojaa leukaa.',
        relatedTechniqueIds: ['tech-lead-hook', 'tech-low-kick', 'tech-head-kick'],
      },
      southpaw: {
        proficiency: 'drilling',
        notes: 'Suora linja etukäsien välistä keskelle, pidä oikea käsi ylhäällä vastaiskujen varalta.',
        relatedTechniqueIds: ['tech-lead-hook', 'tech-body-kick'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-lead-hook',
    name: 'Lead Hook',
    topicId: 'topic-boxing',
    proficiency: 'sparring_ready',
    positionTag: 'Lähietäisyys',
    relatedTechniqueIds: ['tech-low-kick', 'tech-double-leg'],
    notes: 'Kyynärpää vaakatasoon, painonsiirto etujalalta takajalalle.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'sparring_ready',
        notes: 'Kyynärpää vaakatasoon, painonsiirto etujalalta takajalalle.',
        relatedTechniqueIds: ['tech-low-kick', 'tech-double-leg'],
      },
      southpaw: {
        proficiency: 'learning',
        notes: 'Keskity oikean käden tiiviiseen kiertoon ja vartalon käyttöön vasemman jatkoksi.',
        relatedTechniqueIds: ['tech-low-kick'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-uppercut',
    name: 'Uppercut',
    topicId: 'topic-boxing',
    proficiency: 'drilling',
    positionTag: 'Lähietäisyys',
    relatedTechniqueIds: ['tech-lead-hook', 'tech-thai-clinch'],
    notes: 'Toimii hyvin clinchin avauksessa ja tasonmuutoksen jälkeen.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'drilling',
        notes: 'Toimii hyvin clinchin avauksessa ja tasonmuutoksen jälkeen.',
        relatedTechniqueIds: ['tech-lead-hook', 'tech-thai-clinch'],
      },
      southpaw: {
        proficiency: 'learning',
        notes: 'Lyhyt nosto polvista etujalan puolelta suojausten välistä.',
        relatedTechniqueIds: ['tech-lead-hook'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-check-hook',
    name: 'Check Hook',
    topicId: 'topic-boxing',
    proficiency: 'drilling',
    positionTag: 'Pysty / Vastaisku',
    relatedTechniqueIds: ['tech-cross', 'tech-low-kick'],
    notes: 'Pivotti etujalan päkiällä sivuun ryntäävän vastustajan alta.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'drilling',
        notes: 'Pivotti etujalan päkiällä sivuun ryntäävän vastustajan alta.',
        relatedTechniqueIds: ['tech-cross', 'tech-low-kick'],
      },
      southpaw: {
        proficiency: 'learning',
        notes: 'Astu oikealla jalalla ulos linjalta vastustajan takakäden alta.',
        relatedTechniqueIds: ['tech-cross'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-slip-counter',
    name: 'Slip & Counter',
    topicId: 'topic-boxing',
    proficiency: 'learning',
    positionTag: 'Pysty / Vastaisku',
    relatedTechniqueIds: ['tech-cross', 'tech-double-leg'],
    notes: 'Väistö ulkopuolelle ja välitön vastahyökkäys vartaloon tai päähän.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'learning',
        notes: 'Väistö ulkopuolelle ja välitön vastahyökkäys vartaloon tai päähän.',
        relatedTechniqueIds: ['tech-cross', 'tech-double-leg'],
      },
      southpaw: {
        proficiency: 'learning',
        notes: 'Pidä pää pois keskiviivalta ja kuittaa vasemmalla suoralla tai vartalokoukulla.',
        relatedTechniqueIds: ['tech-cross'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },

  // Potkut & Polvet
  {
    id: 'tech-teep',
    name: 'Teep',
    topicId: 'topic-kicks',
    proficiency: 'go_to',
    positionTag: 'Pysty / Etäisyys',
    relatedTechniqueIds: ['tech-jab', 'tech-body-kick'],
    notes: 'Etäisyydenhallinta: nosta polvi ensin ylös ja työnnä lantiolla läpi.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'go_to',
        notes: 'Etäisyydenhallinta: nosta polvi ensin ylös ja työnnä lantiolla läpi.',
        relatedTechniqueIds: ['tech-jab', 'tech-body-kick'],
      },
      southpaw: {
        proficiency: 'sparring_ready',
        notes: 'Etujalan teep pitää ortodoksin takakäden kurissa, takajalan teep avaa vartalon.',
        relatedTechniqueIds: ['tech-jab', 'tech-cross'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-low-kick',
    name: 'Alapotku (Low Kick)',
    topicId: 'topic-kicks',
    proficiency: 'sparring_ready',
    positionTag: 'Pysty / Etäisyys',
    relatedTechniqueIds: ['tech-head-kick', 'tech-cross'],
    notes: 'Aseta käsillä (jab-cross) ennen potkua, käännä tukijalkaa.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'sparring_ready',
        notes: 'Aseta käsillä (jab-cross) ennen potkua, käännä tukijalkaa.',
        relatedTechniqueIds: ['tech-head-kick', 'tech-cross'],
      },
      southpaw: {
        proficiency: 'drilling',
        notes: 'Sisäalapotku etujalalla etujalkaan tai vasen potku pohkeeseen.',
        relatedTechniqueIds: ['tech-cross'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-body-kick',
    name: 'Vartalopotku',
    topicId: 'topic-kicks',
    proficiency: 'drilling',
    positionTag: 'Pysty / Etäisyys',
    relatedTechniqueIds: ['tech-head-kick', 'tech-thai-clinch'],
    notes: 'Hyvä ajoitus vastustajan jabiin tai kätisyyden vaihtoon.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'drilling',
        notes: 'Hyvä ajoitus vastustajan jabiin tai kätisyyden vaihtoon.',
        relatedTechniqueIds: ['tech-head-kick', 'tech-thai-clinch'],
      },
      southpaw: {
        proficiency: 'sparring_ready',
        notes: 'Vasen takajalan vartalopotku suoraan ortodoksin avoimeen kylkeen.',
        relatedTechniqueIds: ['tech-head-kick', 'tech-cross'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-head-kick',
    name: 'Pääpotku',
    topicId: 'topic-kicks',
    proficiency: 'learning',
    positionTag: 'Pysty / Etäisyys',
    notes: 'Piilota alapotkun tai oikean suoran taakse.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'learning',
        notes: 'Piilota alapotkun tai oikean suoran taakse.',
      },
      southpaw: {
        proficiency: 'learning',
        notes: 'Piilota vasen pääpotku saman puolen vartalopotkun tai etukäden koukun taakse.',
        relatedTechniqueIds: ['tech-body-kick'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-knee',
    name: 'Polvipotku',
    topicId: 'topic-kicks',
    proficiency: 'drilling',
    positionTag: 'Clinch / Lähietäisyys',
    relatedTechniqueIds: ['tech-underhook', 'tech-body-lock'],
    notes: 'Työnnä lantio eteenpäin ja vedä niskasta tai hartioista vastaan.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'drilling',
        notes: 'Työnnä lantio eteenpäin ja vedä niskasta tai hartioista vastaan.',
        relatedTechniqueIds: ['tech-underhook', 'tech-body-lock'],
      },
      southpaw: {
        proficiency: 'learning',
        notes: 'Harjoittele step-up-polvea myös vasemmalla jalalla suoraan clinchistä.',
        relatedTechniqueIds: ['tech-underhook'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },

  // Pystypaini / Clinch
  {
    id: 'tech-thai-clinch',
    name: 'Thai Clinch',
    topicId: 'topic-clinch',
    proficiency: 'drilling',
    positionTag: 'Clinch',
    relatedTechniqueIds: ['tech-knee', 'tech-underhook'],
    notes: 'Kyynärpäät tiiviisti rintakehää vasten, riko ryhti ennen polvia.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-underhook',
    name: 'Underhook-kontrolli',
    topicId: 'topic-clinch',
    proficiency: 'sparring_ready',
    positionTag: 'Clinch / Häkki',
    relatedTechniqueIds: ['tech-single-leg', 'tech-body-lock', 'tech-knee'],
    notes: 'Pää kiinni vastustajan leukaan, hallitse kulma häkkiä vasten.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-cage-wrestling',
    name: 'Häkkipaini',
    topicId: 'topic-clinch',
    proficiency: 'learning',
    positionTag: 'Häkki',
    relatedTechniqueIds: ['tech-underhook', 'tech-single-leg'],
    notes: 'Pysy matalana ja kaiva underhook ennen kuin selkä on häkissä.',
    createdAt: SEED_TIMESTAMP,
  },

  // Alasviennit
  {
    id: 'tech-double-leg',
    name: 'Double Leg',
    topicId: 'topic-takedowns',
    proficiency: 'sparring_ready',
    positionTag: 'Pysty / Tasonmuutos',
    relatedTechniqueIds: ['tech-guard-pass', 'tech-back-control'],
    notes: 'Tasonmuutos lyöntien alle, pää pystyssä, aja kulmaan eikä taakse.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'sparring_ready',
        notes: 'Tasonmuutos lyöntien alle, pää pystyssä, aja kulmaan eikä taakse.',
        relatedTechniqueIds: ['tech-guard-pass', 'tech-back-control'],
      },
      southpaw: {
        proficiency: 'learning',
        notes: 'Penetraatioaskel oikealla jalalla, varmista pään puoli ulkopuolelle.',
        relatedTechniqueIds: ['tech-guard-pass'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-single-leg',
    name: 'Single Leg',
    topicId: 'topic-takedowns',
    proficiency: 'drilling',
    positionTag: 'Pysty / Häkki',
    relatedTechniqueIds: ['tech-guard-pass', 'tech-double-leg'],
    notes: 'Purista jalka tiukasti polven yläpuolelta ja käännä "run the pipe".',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'drilling',
        notes: 'Purista jalka tiukasti polven yläpuolelta ja käännä "run the pipe".',
        relatedTechniqueIds: ['tech-guard-pass', 'tech-double-leg'],
      },
      southpaw: {
        proficiency: 'learning',
        notes: 'Poimi oikealla puolella etujalka avoimesta asennosta ja käännä kulmaan.',
        relatedTechniqueIds: ['tech-guard-pass'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-sprawl',
    name: 'Sprawl',
    topicId: 'topic-takedowns',
    proficiency: 'go_to',
    positionTag: 'Alasvientipuolustus',
    relatedTechniqueIds: ['tech-guillotine', 'tech-back-control', 'tech-underhook'],
    notes: 'Lantio raskaasti alas, kengännauhat mattoon, kaiva underhook.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'go_to',
        notes: 'Lantio raskaasti alas, kengännauhat mattoon, kaiva underhook.',
        relatedTechniqueIds: ['tech-guillotine', 'tech-back-control', 'tech-underhook'],
      },
      southpaw: {
        proficiency: 'sparring_ready',
        notes: 'Heitä oikea etujalka nopeasti taakse shootin tieltä ja lukitse front headlock.',
        relatedTechniqueIds: ['tech-guillotine', 'tech-underhook'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-body-lock',
    name: 'Body Lock Takedown',
    topicId: 'topic-takedowns',
    proficiency: 'learning',
    positionTag: 'Clinch / Häkki',
    relatedTechniqueIds: ['tech-guard-pass', 'tech-back-control'],
    notes: 'Lantio tiukasti kiinni ja kaato sivuttaisella tripillä.',
    stanceAware: true,
    stances: {
      orthodox: {
        proficiency: 'learning',
        notes: 'Lantio tiukasti kiinni ja kaato sivuttaisella tripillä.',
        relatedTechniqueIds: ['tech-guard-pass', 'tech-back-control'],
      },
      southpaw: {
        proficiency: 'learning',
        notes: 'Hae pää ulkopuolelle tai rintakehään ja trippaa oikealta puolelta.',
        relatedTechniqueIds: ['tech-guard-pass'],
      },
    },
    createdAt: SEED_TIMESTAMP,
  },

  // Matto & Positiot
  {
    id: 'tech-guard-pass',
    name: 'Guard Pass',
    topicId: 'topic-ground',
    proficiency: 'drilling',
    positionTag: 'Matto / Päältä',
    relatedTechniqueIds: ['tech-back-control', 'tech-arm-triangle', 'tech-kimura'],
    notes: 'Kontrolloi ensin lantio ja polvilinja, sitten vasta ylävartalo.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-hip-escape',
    name: 'Hip Escape (Shrimp)',
    topicId: 'topic-ground',
    proficiency: 'go_to',
    positionTag: 'Matto / Alta',
    relatedTechniqueIds: ['tech-triangle', 'tech-kimura'],
    notes: 'Kyljelleen ja kehykset kuntoon ennen tilan tekemistä.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-mount-escape',
    name: 'Mount Escape',
    topicId: 'topic-ground',
    proficiency: 'drilling',
    positionTag: 'Mount alta',
    relatedTechniqueIds: ['tech-hip-escape'],
    notes: 'Elbow-knee escape: pidä kyynärpäät kyljissä, älä ojenna käsiä.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-back-control',
    name: 'Back Control',
    topicId: 'topic-ground',
    proficiency: 'sparring_ready',
    positionTag: 'Selkäkontrolli',
    relatedTechniqueIds: ['tech-rnc', 'tech-armbar'],
    notes: 'Seatbelt-ote tiukasti, pää samalle puolelle kuin yli menevä käsi.',
    createdAt: SEED_TIMESTAMP,
  },

  // Lopetukset
  {
    id: 'tech-rnc',
    name: 'RNC',
    topicId: 'topic-submissions',
    proficiency: 'sparring_ready',
    positionTag: 'Selkäkontrolli',
    notes: 'Kyynärvarsi leuan alle, käsi hauikselle ja rinta kiinni selkään.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-guillotine',
    name: 'Guillotine',
    topicId: 'topic-submissions',
    proficiency: 'drilling',
    positionTag: 'Front Headlock / Guard',
    relatedTechniqueIds: ['tech-back-control'],
    notes: 'High-elbow ote toimii parhaiten sparrissa; estä guard pass.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-armbar',
    name: 'Armbar',
    topicId: 'topic-submissions',
    proficiency: 'drilling',
    positionTag: 'Mount / Closed Guard',
    relatedTechniqueIds: ['tech-triangle'],
    notes: 'Purista polvet yhteen, peukalo ylös ja nosta lantio.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-triangle',
    name: 'Triangle',
    topicId: 'topic-submissions',
    proficiency: 'learning',
    positionTag: 'Closed Guard',
    relatedTechniqueIds: ['tech-armbar', 'tech-kimura'],
    notes: 'Leikkaa kulma 90 asteeseen ennen lukon kiristämistä.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-arm-triangle',
    name: 'Arm Triangle',
    topicId: 'topic-submissions',
    proficiency: 'learning',
    positionTag: 'Mount / Side Control',
    notes: 'Aja olkapää kaulaan, kävele sivulle ja pudota lantio mattoon.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-kimura',
    name: 'Kimura',
    topicId: 'topic-submissions',
    proficiency: 'drilling',
    positionTag: 'Side Control / Half Guard',
    relatedTechniqueIds: ['tech-back-control', 'tech-armbar'],
    notes: 'Erinomainen myös sweep- ja selänhakukontrollina.',
    createdAt: SEED_TIMESTAMP,
  },
];

function cloneDefaultTechniques(): Technique[] {
  return DEFAULT_TECHNIQUES.map((t) => ({
    ...t,
    ...(t.relatedTechniqueIds ? { relatedTechniqueIds: [...t.relatedTechniqueIds] } : {}),
    ...(t.stances
      ? {
          stances: {
            orthodox: {
              ...t.stances.orthodox,
              ...(t.stances.orthodox.relatedTechniqueIds
                ? { relatedTechniqueIds: [...t.stances.orthodox.relatedTechniqueIds] }
                : {}),
            },
            southpaw: {
              ...t.stances.southpaw,
              ...(t.stances.southpaw.relatedTechniqueIds
                ? { relatedTechniqueIds: [...t.stances.southpaw.relatedTechniqueIds] }
                : {}),
            },
          },
        }
      : {}),
  }));
}

export function createInitialAppData(): AppData {
  return {
    version: 1,
    topics: DEFAULT_TOPICS.map((t) => ({ ...t })),
    techniques: cloneDefaultTechniques(),
    sessions: [],
  };
}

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
          makeGymExercise('demo-g1-e1', 'ex-back-squat', 'Takakyykky', 180, [
            [60, 8, 'warmup'],
            [82.5, 5],
            [82.5, 5],
            [82.5, 5],
          ]),
          makeGymExercise('demo-g1-e2', 'ex-bench-press', 'Penkkipunnerrus', 150, [
            [50, 8, 'warmup'],
            [70, 6],
            [70, 6],
            [70, 6],
          ]),
          makeGymExercise('demo-g1-e3', 'ex-barbell-row', 'Kulmasoutu tangolla', 120, [
            [60, 8],
            [60, 8],
            [60, 8],
          ]),
          makeGymExercise('demo-g1-e4', 'ex-pallof-press', 'Pallof press', 60, [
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
          makeGymExercise('demo-g2-e1', 'ex-trap-bar-deadlift', 'Trap bar -maastaveto', 180, [
            [80, 5, 'warmup'],
            [110, 5],
            [110, 5],
            [110, 5],
          ]),
          makeGymExercise('demo-g2-e2', 'ex-ohp', 'Pystypunnerrus tangolla', 120, [
            [45, 6],
            [45, 6],
            [45, 6],
          ]),
          makeGymExercise('demo-g2-e3', 'ex-weighted-pull-up', 'Lisäpainoleuanveto', 150, [
            [5, 6],
            [5, 6],
            [5, 5],
          ]),
          makeGymExercise('demo-g2-e4', 'ex-kb-swing', 'Kahvakuulaheilautus', 90, [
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
          makeGymExercise('demo-g3-e1', 'ex-back-squat', 'Takakyykky', 180, [
            [60, 8, 'warmup'],
            [85, 5],
            [85, 5],
            [85, 5],
          ]),
          makeGymExercise('demo-g3-e2', 'ex-bench-press', 'Penkkipunnerrus', 150, [
            [50, 8, 'warmup'],
            [72.5, 6],
            [72.5, 6],
            [72.5, 6],
          ]),
          makeGymExercise('demo-g3-e3', 'ex-barbell-row', 'Kulmasoutu tangolla', 120, [
            [62.5, 8],
            [62.5, 8],
            [62.5, 8],
          ]),
          makeGymExercise('demo-g3-e4', 'ex-bulgarian-split-squat', 'Bulgarialainen askelkyykky', 90, [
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
          makeGymExercise('demo-g4-e1', 'ex-incline-db-press', 'Vinopenkki käsipainoilla', 90, [
            [24, 10],
            [24, 10],
            [24, 9],
          ]),
          makeGymExercise('demo-g4-e2', 'ex-lat-pulldown', 'Ylätalja', 90, [
            [60, 10],
            [60, 10],
            [60, 10],
          ]),
          makeGymExercise('demo-g4-e3', 'ex-dips', 'Dippi', 120, [
            [10, 8],
            [10, 8],
            [10, 8],
          ]),
          makeGymExercise('demo-g4-e4', 'ex-face-pull', 'Face pull', 60, [
            [20, 15],
            [20, 15],
            [20, 15],
          ]),
          makeGymExercise('demo-g4-e5', 'ex-barbell-curl', 'Hauiskääntö tangolla', 75, [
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
          makeGymExercise('demo-g5-e1', 'ex-trap-bar-deadlift', 'Trap bar -maastaveto', 180, [
            [80, 5, 'warmup'],
            [115, 5],
            [115, 5],
            [115, 5],
          ]),
          makeGymExercise('demo-g5-e2', 'ex-ohp', 'Pystypunnerrus tangolla', 120, [
            [47.5, 6],
            [47.5, 6],
            [47.5, 6],
          ]),
          makeGymExercise('demo-g5-e3', 'ex-weighted-pull-up', 'Lisäpainoleuanveto', 150, [
            [7.5, 6],
            [7.5, 6],
            [7.5, 6],
          ]),
          makeGymExercise('demo-g5-e4', 'ex-kb-swing', 'Kahvakuulaheilautus', 90, [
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
          makeGymExercise('demo-g6-e1', 'ex-back-squat', 'Takakyykky', 180, [
            [60, 8, 'warmup'],
            [87.5, 5],
            [87.5, 5],
            [87.5, 5],
          ]),
          makeGymExercise('demo-g6-e2', 'ex-bench-press', 'Penkkipunnerrus', 150, [
            [50, 6, 'warmup'],
            [72.5, 6],
            [75, 6],
            [75, 5],
          ]),
          makeGymExercise('demo-g6-e3', 'ex-barbell-row', 'Kulmasoutu tangolla', 120, [
            [65, 8],
            [65, 8],
            [65, 8],
          ]),
          makeGymExercise('demo-g6-e4', 'ex-pallof-press', 'Pallof press', 60, [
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
          makeGymExercise('demo-g7-e1', 'ex-deadlift', 'Maastaveto', 180, [
            [80, 5, 'warmup'],
            [115, 5],
            [120, 5],
            [120, 5],
          ]),
          makeGymExercise('demo-g7-e2', 'ex-rdl', 'Romanialainen maastaveto', 150, [
            [80, 8],
            [80, 8],
            [80, 8],
          ]),
          makeGymExercise('demo-g7-e3', 'ex-bulgarian-split-squat', 'Bulgarialainen askelkyykky', 90, [
            [18, 8],
            [18, 8],
            [18, 8],
          ]),
          makeGymExercise('demo-g7-e4', 'ex-cable-crunch', 'Vatsarutistus taljassa', 60, [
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
          makeGymExercise('demo-g8-e1', 'ex-trap-bar-deadlift', 'Trap bar -maastaveto', 180, [
            [70, 5, 'warmup'],
            [105, 5],
            [105, 5],
          ]),
          makeGymExercise('demo-g8-e2', 'ex-ohp', 'Pystypunnerrus tangolla', 120, [
            [45, 6],
            [45, 6],
            [45, 6],
          ]),
          makeGymExercise('demo-g8-e3', 'ex-weighted-pull-up', 'Lisäpainoleuanveto', 150, [
            [7.5, 6],
            [7.5, 6],
          ]),
          makeGymExercise('demo-g8-e4', 'ex-kb-swing', 'Kahvakuulaheilautus', 90, [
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
          makeGymExercise('demo-g9-e1', 'ex-back-squat', 'Takakyykky', 180, [
            [60, 8, 'warmup'],
            [90, 5],
            [90, 5],
            [90, 5],
          ]),
          makeGymExercise('demo-g9-e2', 'ex-bench-press', 'Penkkipunnerrus', 150, [
            [50, 6, 'warmup'],
            [75, 6],
            [75, 6],
            [75, 6],
          ]),
          makeGymExercise('demo-g9-e3', 'ex-barbell-row', 'Kulmasoutu tangolla', 120, [
            [65, 8],
            [65, 8],
            [65, 8],
          ]),
          makeGymExercise('demo-g9-e4', 'ex-pallof-press', 'Pallof press', 60, [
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
          makeGymExercise('demo-g10-e1', 'ex-incline-db-press', 'Vinopenkki käsipainoilla', 90, [
            [26, 10],
            [26, 10],
            [26, 9],
          ]),
          makeGymExercise('demo-g10-e2', 'ex-lat-pulldown', 'Ylätalja', 90, [
            [65, 10],
            [65, 10],
            [65, 10],
          ]),
          makeGymExercise('demo-g10-e3', 'ex-dips', 'Dippi', 120, [
            [12.5, 8],
            [12.5, 8],
            [12.5, 8],
          ]),
          makeGymExercise('demo-g10-e4', 'ex-face-pull', 'Face pull', 60, [
            [22.5, 15],
            [22.5, 15],
            [22.5, 15],
          ]),
          makeGymExercise('demo-g10-e5', 'ex-barbell-curl', 'Hauiskääntö tangolla', 75, [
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
          makeGymExercise('demo-g11-e1', 'ex-trap-bar-deadlift', 'Trap bar -maastaveto', 180, [
            [80, 5, 'warmup'],
            [120, 5],
            [120, 5],
            [120, 5],
          ]),
          makeGymExercise('demo-g11-e2', 'ex-ohp', 'Pystypunnerrus tangolla', 120, [
            [50, 6],
            [50, 6],
            [50, 6],
          ]),
          makeGymExercise('demo-g11-e3', 'ex-weighted-pull-up', 'Lisäpainoleuanveto', 150, [
            [10, 6],
            [10, 6],
            [10, 5],
          ]),
          makeGymExercise('demo-g11-e4', 'ex-kb-swing', 'Kahvakuulaheilautus', 90, [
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
          makeGymExercise('demo-g12-e1', 'ex-deadlift', 'Maastaveto', 180, [
            [80, 5, 'warmup'],
            [125, 5],
            [127.5, 5],
            [127.5, 5],
          ]),
          makeGymExercise('demo-g12-e2', 'ex-rdl', 'Romanialainen maastaveto', 150, [
            [85, 8],
            [85, 8],
            [85, 8],
          ]),
          makeGymExercise('demo-g12-e3', 'ex-bulgarian-split-squat', 'Bulgarialainen askelkyykky', 90, [
            [20, 8],
            [20, 8],
            [20, 8],
          ]),
          makeGymExercise('demo-g12-e4', 'ex-cable-crunch', 'Vatsarutistus taljassa', 60, [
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
          makeGymExercise('demo-g13-e1', 'ex-back-squat', 'Takakyykky', 180, [
            [60, 6, 'warmup'],
            [95, 5],
            [95, 5],
            [95, 5],
          ]),
          makeGymExercise('demo-g13-e2', 'ex-bench-press', 'Penkkipunnerrus', 150, [
            [55, 6, 'warmup'],
            [77.5, 6],
            [77.5, 6],
            [77.5, 6],
          ]),
          makeGymExercise('demo-g13-e3', 'ex-barbell-row', 'Kulmasoutu tangolla', 120, [
            [70, 8],
            [70, 8],
            [70, 8],
          ]),
          makeGymExercise('demo-g13-e4', 'ex-pallof-press', 'Pallof press', 60, [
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
          makeGymExercise('demo-g14-e1', 'ex-incline-db-press', 'Vinopenkki käsipainoilla', 90, [
            [28, 10],
            [28, 10],
            [28, 10],
          ]),
          makeGymExercise('demo-g14-e2', 'ex-lat-pulldown', 'Ylätalja', 90, [
            [67.5, 10],
            [67.5, 10],
            [67.5, 10],
          ]),
          makeGymExercise('demo-g14-e3', 'ex-dips', 'Dippi', 120, [
            [15, 8],
            [15, 8],
            [15, 8],
          ]),
          makeGymExercise('demo-g14-e4', 'ex-face-pull', 'Face pull', 60, [
            [25, 15],
            [25, 15],
            [25, 15],
          ]),
          makeGymExercise('demo-g14-e5', 'ex-barbell-curl', 'Hauiskääntö tangolla', 75, [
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
          makeGymExercise('demo-g15-e1', 'ex-trap-bar-deadlift', 'Trap bar -maastaveto', 180, [
            [80, 5, 'warmup'],
            [130, 5],
            [130, 5],
            [130, 5],
          ]),
          makeGymExercise('demo-g15-e2', 'ex-ohp', 'Pystypunnerrus tangolla', 120, [
            [52.5, 6],
            [52.5, 6],
            [52.5, 6],
          ]),
          makeGymExercise('demo-g15-e3', 'ex-weighted-pull-up', 'Lisäpainoleuanveto', 150, [
            [12.5, 6],
            [12.5, 6],
            [12.5, 6],
          ]),
          makeGymExercise('demo-g15-e4', 'ex-kb-swing', 'Kahvakuulaheilautus', 90, [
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
          makeGymExercise('demo-g16-e1', 'ex-back-squat', 'Takakyykky', 180, [
            [60, 5, 'warmup'],
            [100, 5],
            [100, 5],
            [100, 5],
          ]),
          makeGymExercise('demo-g16-e2', 'ex-bench-press', 'Penkkipunnerrus', 150, [
            [60, 5, 'warmup'],
            [80, 6],
            [80, 6],
            [80, 7, 'failure'],
          ]),
          makeGymExercise('demo-g16-e3', 'ex-barbell-row', 'Kulmasoutu tangolla', 120, [
            [72.5, 8],
            [72.5, 8],
            [72.5, 8],
          ]),
          makeGymExercise('demo-g16-e4', 'ex-pallof-press', 'Pallof press', 60, [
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
    version: 1,
    topics: DEFAULT_TOPICS.map((t) => ({ ...t })),
    techniques: cloneDefaultTechniques(),
    sessions,
  };
}
