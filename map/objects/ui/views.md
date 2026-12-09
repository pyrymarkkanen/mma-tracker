---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-06
verified_ref: main@0512a55
description: Kuusi näkymää (Dashboard, QuickLog, Techniques, Timer, History, Settings), ActivityHeatmap ja TechniqueDetailModal
entity: src/views/DashboardView.tsx
---

# Views (Näkymät & visualisoinnit)

Sovelluksen kuusi näkymää (`DashboardView`, `QuickLogView`, `TechniquesView`, `TimerView`, `HistoryView`, `SettingsView`) sekä modaali- ja visualisointikomponentit (`ActivityHeatmap`, `TechniqueDetailModal`, `ConfirmDialog`).

## Why this shape

Näkymät lukevat kaiken datan `useTraining()`- ja `useAuth()`-hookeista eivätkä koske `localStorage`:en tai Supabaseen suoraan. Raskaammat laskennat on eriytetty puhtaisiin `src/utils/analytics.ts`-funktioihin ja memoisoitu `useMemo`:lla.

## Shape

- `DashboardView.tsx` (`dashboard`): `sessionStorage`-pysyvät aikaväli- ja kaaviosuodattimet (`7d`/`30d`/`90d`/`all`), tiivis 0-treenin onboarding-tila, yläreunan **Seuraava treeni** -fokuskortti (`nextFocus` + max 3 kiinnitettävää fokustekniikkaa + pikakirjaus) ja taitotason nostoehdotukset (`getProficiencyNudges`), **Aikaväli** (4 tiivistettyä KPI-korttia edellisen jakson %-vertailubadgeilla, sparrieräyhteenvedolla, RPE-kuvauksella ja viikkoputkella; Recharts-kaaviot Tutka/Palkki- ja Kerrat/Minuutit-kytkimillä, interaktiivinen Top tekniikat, kuormitustrendi 4 vko keskiarvoviivalla, treenityypit) sekä **Nyt** (viikkotavoite pikavalinnoin, 4-vyöhykkeinen ACWR-mittari, interaktiivinen `ActivityHeatmap`, oma `Tekniikkanostot`-kortti todellisilla kokonaismäärillä)
- `QuickLogView.tsx` (`log`): treenipohjat (sis. tekniikat) Kumoa-poistolla + "Kopioi edellinen", luonnossuojattu `sessionStorage`-tallennus ja "Luonnos palautettu" -palkki, `Tänään`/`Eilen`-pikapillit, 1–10 RPE-kosketusnapit, sparrierät, inline-validointi, `positionTag`-hakuinen tekniikkavalitsin ilman sisäkkäistä scroll-laatikkoa, muistiinpanojen `+ Onnistui:`/`+ Kehitettävää:`-pikapohjanapit, valinnainen `Seuraavan treenin fokus` -kenttä ja alareunan sticky-kuormitus- ja tallennuspalkki
- `TechniquesView.tsx` (`techniques`): aihealueiden hallinta 10 värillä ja siirrollisella poistolla, kategorian värillä sävytetyt ja kokonaan klikattavat tekniikkakortit fokustekniikan kiinnitysnapilla, ylänurkan harjoituskertamittarilla sekä klikattavalla 4-tasoisella taitotasopillerillä (`Aloittelija`–`Eliitti`), `Ruostumassa`- ja taitotasosuodattimet, sekä kortista suoraan avautuva kolmivälilehtinen `TechniqueDetailModal` (`Tiedot` muistiinpanoineen / klikattava `Gameplan` käänteisine linkkeineen / `Historia`, `isDirty`-suoja ja sticky-tallennuspalkki)
- `TimerView.tsx` (`timer`): globaalin `TimerContext`:n käyttämä offline-eräajastin `Date.now()`-pääteajalla ja `visibilitychange`-synkronoinnilla (jatkaa käyntiä välilehtivaihdon yli + `TimerMiniBar`), iOS-äänialustus (`unlockAudio`) + kellotesti + 10 s puuklapperi (`playWarningClap`), sisäänrakennetut ja omat tallennettavat ajastinpohjat, fokustekniikoiden näyttö, eräpallot, kokonaisaika, Wake Lock -status, vahvistussuojat ajon aikana sekä esiasetukseen ja fokustekniikoihin sidottu silta kirjaukseen
- `HistoryView.tsx` (`history`): treeniloki (`sessionStorage`-pysyvät suodattimet + `SESSION_TYPE_COLORS`-sävytetyt treenityyppipillerit, pelkistetty `Viikko X` / `n treeniä` -viikkojakopalkki, tiivistetyt ja klikkauksella avattavat treenikortit `Kopioi`/`Muokkaa`-toiminnoilla, `Seuraava fokus` -nostolla sekä kategoria-/treenityyppisävytetyillä pillereillä, ja Kumoa-poisto)
- `SettingsView.tsx` (`settings`): oma asetussivu yläkulman rataskuvakkeen ja sivupalkin takana — **Pilvisynkronointi** (täysi `forceFull`-synkronointinappi + `handleSignOut`-suojalla), **Varmuuskopiointi & vienti** (JSON sis. preferenssit / CSV sis. `Seuraava fokus` diff-esikatselulla ja kaavainjektiosuojalla) sekä erillinen **Vaaravyöhyke** `ConfirmDialog`-vahvistuksilla

Citations: `src/views/DashboardView.tsx:63-118`, `src/views/QuickLogView.tsx:23-63`, `src/views/TechniquesView.tsx:25-85`, `src/views/HistoryView.tsx:50-131`, `src/components/ActivityHeatmap.tsx:22-36`

## Connected to

- **owns:** `ActivityHeatmap` (käytössä vain `DashboardView`:ssa)
- **owned-by:** [navigation-shell](navigation-shell.md) (`src/App.tsx:45-60`)
- **joins:** [topic](../domain/topic.md), [technique](../domain/technique.md), [training-session](../domain/training-session.md), [auth-session](../sync/auth-session.md)
- **looks-like-but-is-not:** `TrainingContext` — näkymissä ei ole pysyvää tilaa, vain paikallinen lomake-/suodatintila.

## If you change this

- **Hits:** vastaava `src/views/*.tsx`, mahdollisesti `src/App.tsx` (jos propsit muuttuvat) ja `src/index.css`
- **Does not hit:** `src/utils/sync.ts`, `src/utils/storage.ts`, `supabase/migrations/` (ellei samalla muuteta tietomallia)

## Surfaces

| Surface | Role |
| :--- | :--- |
| Käyttäjä | kirjaa treenit, hallitsee tekniikat, tarkastelee statistiikkoja ja hallitsee varmuuskopioita |

## See

- Views: [DashboardView.tsx](../../../src/views/DashboardView.tsx), [QuickLogView.tsx](../../../src/views/QuickLogView.tsx), [TechniquesView.tsx](../../../src/views/TechniquesView.tsx), [TimerView.tsx](../../../src/views/TimerView.tsx), [HistoryView.tsx](../../../src/views/HistoryView.tsx), [SettingsView.tsx](../../../src/views/SettingsView.tsx)
- Components: [ActivityHeatmap.tsx](../../../src/components/ActivityHeatmap.tsx), [TechniqueDetailModal.tsx](../../../src/components/TechniqueDetailModal.tsx)
