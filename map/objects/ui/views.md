---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-13
verified_ref: redesign/oura-whoop
description: Kuusi pää/overlay-näkymää (Tänään/Trendit, QuickLog-sheet, Techniques, Timer, History, Settings), TelemetryRing, ActivityHeatmap ja TechniqueDetailModal
entity: src/views/DashboardView.tsx
---

# Views (Näkymät & visualisoinnit)

Sovelluksen näkymät (`DashboardView` `Tänään` | `Trendit` -jaolla, overlay-sheet `QuickLogView`, `TechniquesView`, `TimerView`, `HistoryView` ja `SettingsView`), niiden jaetut alikomponentit (`TelemetryRing.tsx`, `src/components/dashboard/*`, `src/components/quicklog/*`, `src/components/SessionCard.tsx`), modaalit (`TechniqueDetailModal`, `ConfirmDialog`) sekä `ActivityHeatmap` ja `src/utils/chartTheme.ts`.

## Why this shape

Näkymät lukevat kaiken datan `useTraining()`-, `useTimer()`- ja `useAuth()`-hookeista eivätkä koske `localStorage`:en suoraan pysyvän datan osalta (vain näkymäkohtaiset suodattimet ja lomakeluonnos). `DashboardView` jakaa kotinäkymän kevyeen `Tänään`-näkymään ja laiskasti ladattavaan (`React.lazy`) `TrendsPanel`-kokonaisuuteen, jotta Recharts-kirjasto latautuu vasta `Trendit`-välilehdellä. Raskaammat laskennat on eriytetty puhtaisiin `src/utils/analytics.ts`-funktioihin ja memoisoituihin komponentteihin.

## Shape

- `DashboardView.tsx` (`today` / `Tänään` | `Trendit`): dynaaminen otsake ja yläkulman eyebrow (`Tänään` näyttää päivämäärän; `Trendit` näyttää ylätason `trendsRange`-tilaan sidotun `ANALYTIIKKA · 7 PV / 30 PV / 90 PV / KOKO HISTORIA` -eyebrow'n) + `.segmented-control`-vaihtaja (`Tänään` | `Trendit`), rauhallinen 0-treenin `.onboarding-card` (`.card-ambient-sapphire`); `Tänään`-näkymässä ilman Rechartseja: 1) `TodayHeroRings` (`TelemetryRing`-renkaat **Viikkotavoite** ja **Kuormitus ACWR** semanttisilla `sapphire`/`gold`/`emerald`/`amber`/`coral`/`slate` vyöhykkeillä + pikamuokkaus), 2) `WeekRhythmStrip` (`getCurrentWeekDays` Ma–Su pylväät ja kultainen viikkoputkipilleri), 3) `FocusBriefCard` (`Seuraava treeni`: fokushuomio + kiinnitetyt tekniikat) sekä 4) `SmartInsightsSection` (0–2 nostoa: ylennysehdotus + unohdettu tekniikka); `Trendit`-näkymä lazy-lataa `TrendsPanel.tsx`:n yksipalstaisen Oura + Whoop -narratiivin (`7d`/`30d`/`90d`/`all`-suodatin nostettuna `DashboardView`:hun ja tallennettuna `sessionStorage`:en, yhtenäinen 4-metrinen `TrendsTelemetryStrip` suuntanuolineen, kolmivälilehtinen `HeroTrendCard` (`Kuorma`, `ACWR`, `Aika & RPE`), yhdistetty `TrainingDistributionCard` (`Aihealueet`-tutka/palkkilista sekä Whoop-tyylinen `Treenityypit`-yhdistelmäpalkki), 12 viikon `ActivityHeatmap` johdonmukaisuuspillereillä ja `SessionCard`-tyylisellä päiväesikatselulla sekä kolmivälilehtinen `TechniqueOverviewCard`)
- `QuickLogView.tsx` (overlay-sheet `.modal-card-sheet`-modaalissa): kolmiosainen `.quicklog-sheet-root` (kiinnitetty `.quicklog-sheet-header` drag-kahvalla ja `Tyhjennä`/`Sulje`-napeilla, vieritettävä `.quicklog-sheet-body` sekä pohjaan ankkuroitu `StickySaveBar`); keskeiset valinnat ylhäällä (`TopicPickerSection`, päivä/kesto-rivi, `Treenityyppi`, RPE 1–10) ja siistit avattavat `.quicklog-disclosure`-osiot valinnaisille osioille (`RoundsSection`, `Tekniikat`, `Muistiinpanot & Seuraava fokus`); `localStorage`-luonnos 48 h vanhenemisella, Kumoa-tyhjennys, `beforeCloseRef` + `ConfirmDialog` tallentamattomien muokkausten peruutuksessa ja `body.keyboard-open`-mobiilinäppäimistösovitus
- `TechniquesView.tsx` (`techniques`, `.page-narrow`): monokrominen kirjastonäkymä (`KIRJASTO · N TEKNIIKKAA` -eyebrow, yläreunan `Orthodox | Southpaw` -otteluasentovalitsin `.tech-stance-bar` tallennettuna `localStorage`:en, 4-luvun `Tekniikkakirjaston yhteenveto` -telemetriakaista: `Tekniikat`, `Fokus`, korallinpunainen `Ruostumassa`, kultainen `Eliitti`), `.segmented-control`-tilavalitsin (`Kaikki`, `Fokus`, `Ruostumassa`, `Kokeilematta`), kevyt hakurivi (`sessionStorage`-pysyvyys), supistettavat aihealueittain ryhmitellyt obsidiaaniblokit (`.tech-topic-section` / `.tech-topic-group` / `.tech-row` hiusviivoilla, asentomerkki `.tech-row-stance-tag` asentoerotelluille tekniikoille, 4-osainen taitotasopalkisto, tuoreusteksti, Fokus-kiinnitys ja `+ Kirjaa` -pikatoiminto); tekniikan luonti (`AddTechniqueModal.tsx` valinnaisella asentoerottelulla) ja aihealueiden hallinta ilman värivalitsinta (`ManageTopicsModal.tsx`) modal-ikkunoissa sekä muokkaus/poisto monokromisessa kolmivälilehtisessä `TechniqueDetailModal`-ikkunassa (`Tiedot` `.segmented-control`-taitotasolla + asentoerottelulla, `Gameplan` asentokohtaisilla `.modal-list-group`-listoilla, `Historia` 3-soluisella `.modal-summary-strip`-kaistalla ja `isDirty`-suojalla)
- `TimerView.tsx` (`timer`, `.page-narrow`): esiasetusrivi (`.timer-preset-btn` & `.timer-preset-custom`), vaiheen mukaan väriä vaihtava ympyrämäinen `<TelemetryRing className="timer-hero-ring">` (`.timer-phase-badge`, kello, `Erä X / Y`, varoitusvilkunta viim. 10 s aikana), koko näytön **Salitila** (`.timer-focus-mode` `z-index: 70` pysty- ja vaakamobiiliskaalauksella), `Space`-pikanäppäin, fokushuomio/tekniikat, symmetriset askeltimet ja `Äänityyli`-äänitestit
- `HistoryView.tsx` (`history`, `.page-narrow`) + `SessionCard.tsx`: `LOKI`-eyebrow ja `.segmented-control`-aikavälivalitsin (`Kaikki`, `30 pv`, `90 pv`), suodatettujen treenien mukaan päivittyvä 4-luvun `Historian tunnusluvut` -telemetriakaista, kevyt monokrominen suodatinpalkki (`.history-filter-bar` + `.mono-filter-pill` ilman väripisteitä, `sessionStorage`-pysyvyys), `.sync-banner`, rauhalliset supistettavat viikko-otsikot (`.week-group-mono`), neutraali `.timeline-list-mono` / `.timeline-dot-mono` ilman neonhehkua sekä monokrominen `SessionCard` (`.session-card-mono`: tekstinä `RPE · kuorma` korostaen vain `RPE 8+`, avatussa `.session-item-details`-osiossa `Kopioi`, `Muokkaa` ja fokuksen säilyttävä `Poista` + Kumoa-toast)
- `SettingsView.tsx` (`settings`, `.page-narrow`): rauhalliset ryhmitellyt `.settings-section` / `.settings-group` / `.settings-row`-asetusrivit (**Pilvisynkronointi**, **Harjoitusasetukset**, **Tallennetut tiedot & varmuuskopiointi**, ja hillitty **Vaaravyöhyke**) sekä 4 `ConfirmDialog`-vahvistusvirtaa

Citations: `src/views/DashboardView.tsx:1-417`, `src/components/dashboard/TrendsPanel.tsx:1-216`, `src/components/dashboard/HeroTrendCard.tsx:1-345`, `src/components/dashboard/TodayHeroRings.tsx:1-225`, `src/components/TelemetryRing.tsx:1-106`, `src/views/QuickLogView.tsx:110-300`, `src/views/TechniquesView.tsx:139-848`, `src/components/techniques/AddTechniqueModal.tsx:1-175`, `src/components/techniques/ManageTopicsModal.tsx:1-219`, `src/components/TechniqueDetailModal.tsx:40-676`, `src/views/TimerView.tsx:54-380`, `src/views/HistoryView.tsx:100-609`, `src/components/SessionCard.tsx:50-207`, `src/views/SettingsView.tsx:35-610`

## Connected to

- **owns:** `ActivityHeatmap`, `SessionCard`, `TelemetryRing`, `TechniqueDetailModal`, `ConfirmDialog`, `src/components/dashboard/*`, `src/components/quicklog/*`, `src/components/techniques/*`, `src/utils/chartTheme.ts`
- **owned-by:** [navigation-shell](navigation-shell.md) (`src/App.tsx`)
- **joins:** [topic](../domain/topic.md), [technique](../domain/technique.md), [training-session](../domain/training-session.md), [auth-session](../sync/auth-session.md)
- **looks-like-but-is-not:** `TrainingContext` — näkymissä ei ole pysyvää dataa, vain paikallinen lomake-/suodatintila.

## If you change this

- **Hits:** vastaava `src/views/*.tsx` tai alikomponentti, mahdollisesti `src/App.tsx` (jos propsit muuttuvat) ja `src/index.css`; ajastimen ja äänien muutoksissa myös `src/context/TimerContext.tsx`, `src/utils/timerAudio.ts`, `src/assets/*.mp3` ja `src/utils/preferences.ts`
- **Does not hit:** `src/utils/sync.ts`, `src/utils/storage.ts`, `supabase/migrations/` (ellei samalla muuteta tietomallia)

## Surfaces

| Surface | Role |
| :--- | :--- |
| Käyttäjä | kirjaa treenit, hallitsee tekniikat, tarkastelee statistiikkoja ja hallitsee varmuuskopioita |

## See

- Views: [DashboardView.tsx](../../../src/views/DashboardView.tsx), [QuickLogView.tsx](../../../src/views/QuickLogView.tsx), [TechniquesView.tsx](../../../src/views/TechniquesView.tsx), [TimerView.tsx](../../../src/views/TimerView.tsx), [HistoryView.tsx](../../../src/views/HistoryView.tsx), [SettingsView.tsx](../../../src/views/SettingsView.tsx)
- Components: [ActivityHeatmap.tsx](../../../src/components/ActivityHeatmap.tsx), [TechniqueDetailModal.tsx](../../../src/components/TechniqueDetailModal.tsx), [AddTechniqueModal.tsx](../../../src/components/techniques/AddTechniqueModal.tsx), [ManageTopicsModal.tsx](../../../src/components/techniques/ManageTopicsModal.tsx), [SessionCard.tsx](../../../src/components/SessionCard.tsx), [TelemetryRing.tsx](../../../src/components/TelemetryRing.tsx), [TrendsPanel.tsx](../../../src/components/dashboard/TrendsPanel.tsx)
- Timer state & audio: [TimerContext.tsx](../../../src/context/TimerContext.tsx), [timerAudio.ts](../../../src/utils/timerAudio.ts)
