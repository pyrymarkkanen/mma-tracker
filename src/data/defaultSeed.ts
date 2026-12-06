import { AppData, Technique, Topic, TrainingSession } from '../types/training';
import { addDays, toISODate } from '../utils/analytics';

export const DEFAULT_TOPICS: Topic[] = [
  { id: 'topic-boxing', name: 'Nyrkkeily', color: '#ef4444', category: 'mma' },
  { id: 'topic-kicks', name: 'Potkut & Polvet', color: '#f97316', category: 'mma' },
  { id: 'topic-clinch', name: 'Pystypaini / Clinch', color: '#eab308', category: 'mma' },
  { id: 'topic-takedowns', name: 'Alasviennit', color: '#3b82f6', category: 'mma' },
  { id: 'topic-ground', name: 'Matto & Positiot', color: '#06b6d4', category: 'mma' },
  { id: 'topic-submissions', name: 'Lopetukset', color: '#a855f7', category: 'mma' },
  { id: 'topic-conditioning', name: 'Fysiikka & Kunto', color: '#10b981', category: 'other' },
];

const SEED_TIMESTAMP = '2026-10-01T10:00:00.000Z';

export const DEFAULT_TECHNIQUES: Technique[] = [
  // Nyrkkeily
  {
    id: 'tech-jab',
    name: 'Jab',
    topicId: 'topic-boxing',
    proficiency: 'go_to',
    notes: 'Pidä takakäsi leuassa ja astu kevyesti etujalalla eteen.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-cross',
    name: 'Cross',
    topicId: 'topic-boxing',
    proficiency: 'sparring_ready',
    notes: 'Lantion kierto loppuun asti, olkapää suojaa leukaa.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-lead-hook',
    name: 'Lead Hook',
    topicId: 'topic-boxing',
    proficiency: 'sparring_ready',
    notes: 'Kyynärpää vaakatasoon, painonsiirto etujalalta takajalalle.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-uppercut',
    name: 'Uppercut',
    topicId: 'topic-boxing',
    proficiency: 'drilling',
    notes: 'Toimii hyvin clinchin avauksessa ja tasonmuutoksen jälkeen.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-check-hook',
    name: 'Check Hook',
    topicId: 'topic-boxing',
    proficiency: 'drilling',
    notes: 'Pivotti etujalan päkiällä sivuun ryntäävän vastustajan alta.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-slip-counter',
    name: 'Slip & Counter',
    topicId: 'topic-boxing',
    proficiency: 'learning',
    notes: 'Väistö ulkopuolelle ja välitön vastahyökkäys vartaloon tai päähän.',
    createdAt: SEED_TIMESTAMP,
  },

  // Potkut & Polvet
  {
    id: 'tech-teep',
    name: 'Teep',
    topicId: 'topic-kicks',
    proficiency: 'go_to',
    notes: 'Etäisyydenhallinta: nosta polvi ensin ylös ja työnnä lantiolla läpi.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-low-kick',
    name: 'Alapotku (Low Kick)',
    topicId: 'topic-kicks',
    proficiency: 'sparring_ready',
    notes: 'Aseta käsillä (jab-cross) ennen potkua, käännä tukijalkaa.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-body-kick',
    name: 'Vartalopotku',
    topicId: 'topic-kicks',
    proficiency: 'drilling',
    notes: 'Hyvä ajoitus vastustajan jabiin tai kätisyyden vaihtoon.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-head-kick',
    name: 'Pääpotku',
    topicId: 'topic-kicks',
    proficiency: 'learning',
    notes: 'Piilota alapotkun tai oikean suoran taakse.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-knee',
    name: 'Polvipotku',
    topicId: 'topic-kicks',
    proficiency: 'drilling',
    notes: 'Työnnä lantio eteenpäin ja vedä niskasta tai hartioista vastaan.',
    createdAt: SEED_TIMESTAMP,
  },

  // Pystypaini / Clinch
  {
    id: 'tech-thai-clinch',
    name: 'Thai Clinch',
    topicId: 'topic-clinch',
    proficiency: 'drilling',
    notes: 'Kyynärpäät tiiviisti rintakehää vasten, riko ryhti ennen polvia.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-underhook',
    name: 'Underhook-kontrolli',
    topicId: 'topic-clinch',
    proficiency: 'sparring_ready',
    notes: 'Pää kiinni vastustajan leukaan, hallitse kulma häkkiä vasten.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-cage-wrestling',
    name: 'Häkkipaini',
    topicId: 'topic-clinch',
    proficiency: 'learning',
    notes: 'Pysy matalana ja kaiva underhook ennen kuin selkä on häkissä.',
    createdAt: SEED_TIMESTAMP,
  },

  // Alasviennit
  {
    id: 'tech-double-leg',
    name: 'Double Leg',
    topicId: 'topic-takedowns',
    proficiency: 'sparring_ready',
    notes: 'Tasonmuutos lyöntien alle, pää pystyssä, aja kulmaan eikä taakse.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-single-leg',
    name: 'Single Leg',
    topicId: 'topic-takedowns',
    proficiency: 'drilling',
    notes: 'Purista jalka tiukasti polven yläpuolelta ja käännä "run the pipe".',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-sprawl',
    name: 'Sprawl',
    topicId: 'topic-takedowns',
    proficiency: 'go_to',
    notes: 'Lantio raskaasti alas, kengännauhat mattoon, kaiva underhook.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-body-lock',
    name: 'Body Lock Takedown',
    topicId: 'topic-takedowns',
    proficiency: 'learning',
    notes: 'Lantio tiukasti kiinni ja kaato sivuttaisella tripillä.',
    createdAt: SEED_TIMESTAMP,
  },

  // Matto & Positiot
  {
    id: 'tech-guard-pass',
    name: 'Guard Pass',
    topicId: 'topic-ground',
    proficiency: 'drilling',
    notes: 'Kontrolloi ensin lantio ja polvilinja, sitten vasta ylävartalo.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-hip-escape',
    name: 'Hip Escape (Shrimp)',
    topicId: 'topic-ground',
    proficiency: 'go_to',
    notes: 'Kyljelleen ja kehykset kuntoon ennen tilan tekemistä.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-mount-escape',
    name: 'Mount Escape',
    topicId: 'topic-ground',
    proficiency: 'drilling',
    notes: 'Elbow-knee escape: pidä kyynärpäät kyljissä, älä ojenna käsiä.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-back-control',
    name: 'Back Control',
    topicId: 'topic-ground',
    proficiency: 'sparring_ready',
    notes: 'Seatbelt-ote tiukasti, pää samalle puolelle kuin yli menevä käsi.',
    createdAt: SEED_TIMESTAMP,
  },

  // Lopetukset
  {
    id: 'tech-rnc',
    name: 'RNC',
    topicId: 'topic-submissions',
    proficiency: 'sparring_ready',
    notes: 'Kyynärvarsi leuan alle, käsi hauikselle ja rinta kiinni selkään.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-guillotine',
    name: 'Guillotine',
    topicId: 'topic-submissions',
    proficiency: 'drilling',
    notes: 'High-elbow ote toimii parhaiten sparrissa; estä guard pass.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-armbar',
    name: 'Armbar',
    topicId: 'topic-submissions',
    proficiency: 'drilling',
    notes: 'Purista polvet yhteen, peukalo ylös ja nosta lantio.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-triangle',
    name: 'Triangle',
    topicId: 'topic-submissions',
    proficiency: 'learning',
    notes: 'Leikkaa kulma 90 asteeseen ennen lukon kiristämistä.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-arm-triangle',
    name: 'Arm Triangle',
    topicId: 'topic-submissions',
    proficiency: 'learning',
    notes: 'Aja olkapää kaulaan, kävele sivulle ja pudota lantio mattoon.',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'tech-kimura',
    name: 'Kimura',
    topicId: 'topic-submissions',
    proficiency: 'drilling',
    notes: 'Erinomainen myös sweep- ja selänhakukontrollina.',
    createdAt: SEED_TIMESTAMP,
  },
];

export function createInitialAppData(): AppData {
  return {
    version: 1,
    topics: DEFAULT_TOPICS.map((t) => ({ ...t })),
    techniques: DEFAULT_TECHNIQUES.map((t) => ({ ...t })),
    sessions: [],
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
  ];

  const sessions: TrainingSession[] = templates.map((tpl, index) => {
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
    };
  });

  return {
    version: 1,
    topics: DEFAULT_TOPICS.map((t) => ({ ...t })),
    techniques: DEFAULT_TECHNIQUES.map((t) => ({ ...t })),
    sessions,
  };
}
