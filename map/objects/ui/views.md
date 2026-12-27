---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-17
verified_ref: gym-tracking-v1
description: Pää- ja overlay-näkymät (Tänään/Trendit Yhteenveto|Laji|Voima, Kirjasto Laji|Voima, QuickLog, Salitila, Timer, Historia Kaikki|Laji|Voima, Settings) sekä ExerciseDetailModal ja TechniqueDetailModal
entity: src/views/DashboardView.tsx
---

# Views (Näkymät & visualisoinnit)

Sovelluksen näkymät (`DashboardView` `Tänään` | `Trendit` -jaolla, overlay-sheet `QuickLogView`, `TechniquesView`, `TimerView`, `HistoryView` ja `SettingsView`), niiden jaetut alikomponentit (`TodayHero.tsx`, `AcwrCalibratedGauge.tsx`, `ChronographRing.tsx`, `TelemetryRing.tsx`, `src/components/dashboard/*`, `src/components/quicklog/*`, `src/components/techniques/TechniqueRow.tsx`, `src/components/SessionCard.tsx`), modaalit (`TechniqueDetailModal`, `ConfirmDialog`) sekä `ActivityHeatmap` ja `src/utils/chartTheme.ts`.

## Why this shape

Näkymät lukevat datan kapeista kontekstihookeista (`useTrainingData`, `useTrainingPreferences`, `useTrainingActions`, `useTimerState`, `useTimerClock`, `useGymWorkoutState`, `useAuth`) eivätkä koske `localStorage`:en suoraan pysyvän datan osalta (vain näkymäkohtaiset debouncatut suodattimet ja lomakeluonnos). `DashboardView` jakaa kotinäkymän kevyeen `Tänään`-näkymään (viivästetty `TodayHero`/ACWR-neulan vapautus `180ms` overlayn sulkeutumisen jälkeen, interaktiivinen `WeekRhythmStrip` kosketuspyyhkäisyllä ja inline-päivälaatikolla) ja laiskasti ladattavaan (`React.lazy`) `TrendsPanel`-kokonaisuuteen; kaikki kaaviot on toteutettu kevyinä riippuvuudettomina SVG-komponentteina (`src/components/charts/SvgCharts.tsx`, yhdistetty `useChartDimensions`, yhtenäinen SVG-tason `useChartPointerScrub`-kosketuspyyhkäisy haptisella `'selection'`-pulssilla, GPU-liukuva tooltip/ristikko, fokus-himmennys, ACWR-vyöhykkeiden mukainen kursori, huippu/PR-rengas, aikavälien yli morffaava 32-pisteen spline-interpolointi ja pylväiden uudelleennäytteistys, ensi-maalauksen laser-piirtoviiva, kahden pisteen aikavälivertailu `Shift+Drag`/2-sormikosketuksella ja klikattavat viikkopylväiden `Viikkoerittely`-laatikot) ja instrumenttilukemat (ml. `TrendsTelemetryStrip` ja `StrengthTrendsSection`) käyttävät mekaanista `RollingNumber`-rullausta, `SmoothCollapse`-haitariavauksia, porrastettua sisääntuloa (`.stagger-item` + `.instrument-boot-rim`), kortti- ja modaalitason `.subpanel-slide`-mikroliukuja (`HeroTrendCard`, `TrainingDistributionCard`, `TechniqueOverviewCard`, `ExerciseDetailModal`), `ActivityHeatmap`-päiväesikatselun `150ms`-ristihäivytystä, `SessionCard`-jousipyyhkäisyraitoja (`Kopioi`/`Muokkaa`), rivien ja ruutujen taktiilia `:active`-painallusta sekä kronografin sweep-reset-, shockwave-, 3-2-1 clapper-, ambient-aura-, reunavälähdys- ja salin kultaista live-PR-leimaefektiä. Raskaat modaalit ja osionäkymät (`GymWorkoutOverlay`, `GymStartSheet`, `ExerciseDetailModal`, `TechniqueDetailModal`, `AddTechniqueModal`, `ManageTopicsModal`, `GymExercisePickerModal`, `GymRoutineEditorModal`, `GymLibraryPanel`) ladataan laiskasti vasta avattaessa. Raskaammat laskennat on eriytetty puhtaisiin `src/utils/sessionIndex.ts`-, `src/utils/analytics.ts`- ja `src/utils/gymAnalytics.ts`-funktioihin ja memoisoituihin komponentteihin.

## Shape

- `DashboardView.tsx` (`today` / `Tänään` | `Trendit`): `Tänään`-näkymä käyttää työpöydällä 2-sarakkeista `TodayHero`-instrumenttipaneelia (`>= 840px`, viikkotavoite + ACWR-noniusmittari pystysuoralla hiusviivalla) sekä sen alla 2-sarakkeista `.today-secondary-grid`-riviä (`>= 960px`, `WeekRhythmStrip` + `FocusBriefCard`). `TrendsPanel.tsx` käyttää `Yhteenveto | Laji | Voima` -valitsinta: `Yhteenveto` näyttää yhdistetyn kokonaiskuorman (`TrendsTelemetryStrip`, `HeroTrendCard` `312px` lukitulla työpöytäkorkeudella, `ActivityHeatmap`), `Laji` suodattaa lajitreenit (`TrainingDistributionCard`, `TechniqueOverviewCard`) ja `Voima` (`StrengthTrendsSection.tsx`, oletusjakso `30 pv`) näyttää 4-korttisen `.telemetry-strip`-tunnuslukunauhan (Salitreenit, Kovat sarjat, Keskim. RPE + Stimulus/Väsymys-tulkinta, PR:t jaksolla + rehellinen ≥ 2 treenin vertailu), kompaktin Voimakehitys-listan (huippusarja, `48×18` inline `e1RM`-sparkline viimeisestä 8 työtreenistä, session-to-session-muutos, `PR`/`Nousussa`/`Tasanne`-badge, klikkaus avaa `ExerciseDetailModal`:n) sekä alarivin `65/35`-jaon (`Viikkokuormitus` kiinteällä 8 viikon pinotulla/tonnikohtaisella pylväskaaviolla + `Liikesuuntien tasapaino` horisontaalisilla vertailupalkeilla ja Työntö/Veto-suhteella)
- `LibraryView.tsx` (`library`, `.page-narrow`): `Kirjasto` `Laji | Voima` -valitsimella: `Laji` upottaa `TechniquesView`:n (`embedded`) ja `Voima` lataa laiskasti `GymLibraryPanel.tsx`:n, joka hallinnoi 48+ saliliikettä samanlaisella rakenteella (pyyhkäistävä KPI-suodatinnauha `Kaikki | Kiinnitetyt | Treenatut | Omat`, yksirivinen haku + `Suodata`-sheet, oletuksena suljetut lihasryhmäryhmät hiusviivarivein) sekä avaa `ExerciseDetailModal`-kortin ja `CustomGymExerciseModal`-ikkunan (omien saliliikkeiden luonti, muokkaus ja poisto)
- `GymWorkoutOverlay` (lazy) + `GymMiniBar` + `GymStartSheet` (lazy `GymRoutineEditorModal`) + `WorkoutTypePickerModal` + `GymFinishModal` + `ExerciseDetailModal` (lazy) + `CustomGymExerciseModal` (`src/components/gym/*`, `src/context/GymWorkoutContext.tsx`): Spotify-tyylinen monokrominen salitila, lepoajastin (`playRestCompleteCue`), eristetty sekuntikellokonteksti (`GymWorkoutClockContext`), rutiinit treenin aloituksessa/lopetuksessa, omien liikkeiden muokkaus ja poisto, liikekohtaiset 1RM/volyymikäyrät (`SvgCharts.tsx`), PR-ennätykset, historia ja pysyvät muistiinpanot
- `HistoryView.tsx` (`history`, `.page-narrow`) + `SessionCard.tsx`: `Kaikki | Laji | Voima` -valitsin, salitreenien sarja- ja volyymiyhteenveto sekä klikattavat liikerivit (`ExerciseDetailModal`) ja salitreenin muokkaus/kopiointi suoraan salitilaan
- `SettingsView.tsx` (`settings`, `.page-narrow`): `MobileHeaderActions hideSettings`, **Pilvisynkronointi** (sis. viimeisimmän synkronointiaikaleiman ja kirjautumisen), **Ulkoasu** (`Grafiitti | AMOLED` -teemavalitsin `useTheme`-hookin kautta; Fight-Night Matte Ink `#0B0B0D` / Pure AMOLED `#000000`), **Harjoitusasetukset**, **Tallennetut tiedot & varmuuskopiointi** ja **Vaaravyöhyke**

Citations: `src/views/DashboardView.tsx:1-417`, `src/components/dashboard/TodayHero.tsx:1-265`, `src/components/dashboard/AcwrCalibratedGauge.tsx:1-180`, `src/components/dashboard/TrendsPanel.tsx:1-216`, `src/components/dashboard/HeroTrendCard.tsx:1-345`, `src/components/ChronographRing.tsx:1-106`, `src/components/TelemetryRing.tsx:1-106`, `src/views/QuickLogView.tsx:110-300`, `src/views/TechniquesView.tsx:1-585`, `src/components/techniques/TechniqueRow.tsx:1-200`, `src/components/techniques/AddTechniqueModal.tsx:1-315`, `src/components/techniques/ManageTopicsModal.tsx:1-219`, `src/components/TechniqueDetailModal.tsx:40-870`, `src/views/TimerView.tsx:1-680`, `src/views/HistoryView.tsx:1-665`, `src/components/SessionCard.tsx:45-210`, `src/views/SettingsView.tsx:35-615`

## Connected to

- **owns:** `SvgCharts`, `AcwrCalibratedGauge`, `ChronographRing`, `TodayHero`, `ActivityHeatmap`, `SessionCard`, `TelemetryRing`, `TechniqueRow`, `TechniqueDetailModal`, `ConfirmDialog`, `src/components/dashboard/*`, `src/components/quicklog/*`, `src/components/techniques/*`, `src/utils/chartTheme.ts`
- **owned-by:** [navigation-shell](navigation-shell.md) (`src/App.tsx`)
- **joins:** [topic](../domain/topic.md), [technique](../domain/technique.md), [training-session](../domain/training-session.md), [auth-session](../sync/auth-session.md)
- **looks-like-but-is-not:** `TrainingContext` — näkymissä ei ole pysyvää dataa, vain paikallinen lomake-/suodatintila.

## If you change this

- **Hits:** vastaava `src/views/*.tsx` tai alikomponentti, mahdollisesti `src/App.tsx` (jos propsit muuttuvat) ja `src/index.css`; ajastimen ja äänien muutoksissa myös `src/context/TimerContext.tsx`, `src/utils/timerAudio.ts`, `src/assets/airhorn.mp3` ja `src/utils/preferences.ts`
- **Does not hit:** `src/utils/sync.ts`, `src/utils/storage.ts`, `supabase/migrations/` (ellei samalla muuteta tietomallia)

## Surfaces

| Surface | Role |
| :--- | :--- |
| Käyttäjä (Desktop & Mobile PWA) | kirjaa treenit, hallitsee tekniikat, tarkastelee statistiikkoja ja hallitsee varmuuskopioita |

## See

- Views: [DashboardView.tsx](../../../src/views/DashboardView.tsx), [QuickLogView.tsx](../../../src/views/QuickLogView.tsx), [TechniquesView.tsx](../../../src/views/TechniquesView.tsx), [TimerView.tsx](../../../src/views/TimerView.tsx), [HistoryView.tsx](../../../src/views/HistoryView.tsx), [SettingsView.tsx](../../../src/views/SettingsView.tsx)
- Components: [TodayHero.tsx](../../../src/components/dashboard/TodayHero.tsx), [AcwrCalibratedGauge.tsx](../../../src/components/dashboard/AcwrCalibratedGauge.tsx), [ChronographRing.tsx](../../../src/components/ChronographRing.tsx), [TechniqueRow.tsx](../../../src/components/techniques/TechniqueRow.tsx), [ActivityHeatmap.tsx](../../../src/components/ActivityHeatmap.tsx), [TechniqueDetailModal.tsx](../../../src/components/TechniqueDetailModal.tsx), [AddTechniqueModal.tsx](../../../src/components/techniques/AddTechniqueModal.tsx), [ManageTopicsModal.tsx](../../../src/components/techniques/ManageTopicsModal.tsx), [SessionCard.tsx](../../../src/components/SessionCard.tsx), [TelemetryRing.tsx](../../../src/components/TelemetryRing.tsx), [TrendsPanel.tsx](../../../src/components/dashboard/TrendsPanel.tsx)
- Timer state & audio: [TimerContext.tsx](../../../src/context/TimerContext.tsx), [timerAudio.ts](../../../src/utils/timerAudio.ts)
