import { AppData, Technique, Topic } from '../types/training';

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

export { createDemoAppData } from './demoSeed';
