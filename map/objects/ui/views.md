---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-15
verified_ref: tactical-obsidian-overhaul
description: Kuusi pää/overlay-näkymää (Tänään/Trendit, QuickLog-sheet, Techniques, Timer, History, Settings), TodayHero + AcwrCalibratedGauge, ChronographRing, ActivityHeatmap ja TechniqueDetailModal
entity: src/views/DashboardView.tsx
---

# Views (Näkymät & visualisoinnit)

Sovelluksen näkymät (`DashboardView` `Tänään` | `Trendit` -jaolla, overlay-sheet `QuickLogView`, `TechniquesView`, `TimerView`, `HistoryView` ja `SettingsView`), niiden jaetut alikomponentit (`TodayHero.tsx`, `AcwrCalibratedGauge.tsx`, `ChronographRing.tsx`, `TelemetryRing.tsx`, `src/components/dashboard/*`, `src/components/quicklog/*`, `src/components/techniques/TechniqueRow.tsx`, `src/components/SessionCard.tsx`), modaalit (`TechniqueDetailModal`, `ConfirmDialog`) sekä `ActivityHeatmap` ja `src/utils/chartTheme.ts`.

## Why this shape

Näkymät lukevat kaiken datan `useTraining()`-, `useTimer()`- ja `useAuth()`-hookeista eivätkä koske `localStorage`:en suoraan pysyvän datan osalta (vain näkymäkohtaiset suodattimet ja lomakeluonnos). `DashboardView` jakaa kotinäkymän kevyeen `Tänään`-näkymään ja laiskasti ladattavaan (`React.lazy`) `TrendsPanel`-kokonaisuuteen, jotta Recharts-kirjasto latautuu vasta `Trendit`-välilehdellä. Raskaammat laskennat on eriytetty puhtaisiin `src/utils/analytics.ts`-funktioihin ja memoisoituihin komponentteihin.

## Shape

- `DashboardView.tsx` (`today` / `Tänään` | `Trendit`): dynaaminen otsake, yläkulman eyebrow ja inline `MobileHeaderActions` + `SegmentedControl`-vaihtaja (`Tänään` | `Trendit`), rauhallinen 0-treenin `.onboarding-card`; `Tänään`-näkymässä ilman Rechartseja: 1) kortiton avoin `TodayHero` (`TodayHero.tsx`) ACWR-tilan ohjaamalla yläreunan ambient-hehkulla, kalibroidulla 24-viivaisella viikkotavoitemittarilla ja toiminnallisella kontekstilla (jäljellä olevat viikon päivät + kiinnitetty focustekniikka) sekä 41-viivaisella Vernier-tyyppisellä `AcwrCalibratedGauge`-vyöhykemittarilla (`0,8–1,3` optimaalivyöhyke ja jousianimoitu neula), 2) `WeekRhythmStrip` (`getCurrentWeekDays` Ma–Su pylväät), 3) pelkistetty `FocusBriefCard` (`Seuraava treeni` ilman alaotsikkoa tai automaattisia ruostumisehdotuksia) sekä 4) `SmartInsightsSection`; `Trendit`-näkymä lazy-lataa `TrendsPanel.tsx`:n (4-metrinen `TrendsTelemetryStrip` ilman kulmakuvakkeita, `HeroTrendCard`, `TrainingDistributionCard`, monokrominen 12 viikon `ActivityHeatmap` sekä `TechniqueOverviewCard`)
- `QuickLogView.tsx` (overlay-sheet `.modal-card-sheet`-modaalissa): kolmiosainen `.quicklog-sheet-root` (kiinnitetty `.quicklog-sheet-header`, vieritettävä `.quicklog-sheet-body` sekä `StickySaveBar`), haptinen kuittaus tallennuksessa (`triggerHaptic('success')`) ja `beforeCloseRef` + `ConfirmDialog`
- `TechniquesView.tsx` (`techniques`, `.page-narrow`): tiivis otsikkorivi inline `Orthodox | Southpaw` `SegmentedControl`-valitsimella (joka pakottaa kaikki tekniikat valittuun asentoon) ja `+`-pikapainikkeella, vaakasuunnassa pyyhkäistävä 5 kortin KPI-suodatinnauha (`Kaikki`, `Focus`, `Ruostumassa`, `Eliitti`, `Kokeilematta`), yksirivinen haku + `Suodata`-alavetolaatikko (`Aihealue`, `Taitotaso`, `Järjestys`, `Hallitse aihealueita`) sekä kortittomat hiusviivoin erotetut aihealuekategoriat (oletuksena supistettuina; avautuvat klikkaamalla, haettaessa/suodatettaessa tai uuden tekniikan lisäyksessä) ja `TechniqueRow`-rivit (`TechniqueRow.tsx`) Framer Motion -pyyhkäisyeleillä (vasemmalle `+ Kirjaa`, oikealle `Focus`), rivikohtaisella asentopainikkeella (`Orthodox` / `Southpaw` yhdelle tekniikalle kerrallaan), 4-osaisella taitotasopalkistolla ja focustäplällä; `TechniqueDetailModal` sisältää otsikkorivin `Focus`-kiinnityksen sekä `SegmentedControl`-välilehdet ja asentovalitsimen
- `TimerView.tsx` (`timer`, `.page-narrow`): kortiton täysleveä `.timer-instrument`-kellotaulu tilapohjaisella taustavinjetillä (tyyni obsidiaani / työn syvä karmosiini / 10 s meripihka / levon hillitty smaragdi), 60-viivainen `ChronographRing` (`ChronographRing.tsx`) myötäpäivään himmenevillä sekuntiviivoilla ja suurennetulla `Inter Tight` -numerolla ilman sisäkkäisiä laatikkopillereitä, vaakasuorat eräviivat (`.round-dashes`), kulmien hienovaraiset ikoni-ohjaimet (`Mukauta` bottom-sheet-ikkunassa, `Äänet`, koko näytön `Salitila`) sekä haptinen palaute vaiheiden vaihtuessa (`TimerContext.tsx`)
- `HistoryView.tsx` (`history`, `.page-narrow`) + `SessionCard.tsx`: `LOKI`-eyebrow, `Aikaväli` `SegmentedControl` (`Kaikki`, `30 pv`, `90 pv`), yksirivinen haku + aihealuesuodatin-sheet + vaakasuora treenityyppinauha (`Kaikki`, `Sparri`, `Tekniikka`, `Drilli`, `Fysiikka`, `Muu`), viikko-otsikot ja `SessionCard` 3 px vasemman reunan intensiteettiväriraidalla (`data-intensity`) sekä oikealle tasatulla `RPE` / kuorma -sarakkeella
- `SettingsView.tsx` (`settings`, `.page-narrow`): `MobileHeaderActions hideSettings`, **Pilvisynkronointi** (sis. viimeisimmän synkronointiaikaleiman ja kirjautumisen), **Harjoitusasetukset**, **Tallennetut tiedot & varmuuskopiointi** ja **Vaaravyöhyke**

Citations: `src/views/DashboardView.tsx:1-417`, `src/components/dashboard/TodayHero.tsx:1-265`, `src/components/dashboard/AcwrCalibratedGauge.tsx:1-180`, `src/components/dashboard/TrendsPanel.tsx:1-216`, `src/components/dashboard/HeroTrendCard.tsx:1-345`, `src/components/ChronographRing.tsx:1-106`, `src/components/TelemetryRing.tsx:1-106`, `src/views/QuickLogView.tsx:110-300`, `src/views/TechniquesView.tsx:1-585`, `src/components/techniques/TechniqueRow.tsx:1-200`, `src/components/techniques/AddTechniqueModal.tsx:1-315`, `src/components/techniques/ManageTopicsModal.tsx:1-219`, `src/components/TechniqueDetailModal.tsx:40-870`, `src/views/TimerView.tsx:1-680`, `src/views/HistoryView.tsx:1-665`, `src/components/SessionCard.tsx:45-210`, `src/views/SettingsView.tsx:35-615`

## Connected to

- **owns:** `AcwrCalibratedGauge`, `ChronographRing`, `TodayHero`, `ActivityHeatmap`, `SessionCard`, `TelemetryRing`, `TechniqueRow`, `TechniqueDetailModal`, `ConfirmDialog`, `src/components/dashboard/*`, `src/components/quicklog/*`, `src/components/techniques/*`, `src/utils/chartTheme.ts`
- **owned-by:** [navigation-shell](navigation-shell.md) (`src/App.tsx`)
- **joins:** [topic](../domain/topic.md), [technique](../domain/technique.md), [training-session](../domain/training-session.md), [auth-session](../sync/auth-session.md)
- **looks-like-but-is-not:** `TrainingContext` — näkymissä ei ole pysyvää dataa, vain paikallinen lomake-/suodatintila.

## If you change this

- **Hits:** vastaava `src/views/*.tsx` tai alikomponentti, mahdollisesti `src/App.tsx` (jos propsit muuttuvat) ja `src/index.css`; ajastimen ja äänien muutoksissa myös `src/context/TimerContext.tsx`, `src/utils/timerAudio.ts`, `src/assets/*.mp3` ja `src/utils/preferences.ts`
- **Does not hit:** `src/utils/sync.ts`, `src/utils/storage.ts`, `supabase/migrations/` (ellei samalla muuteta tietomallia)

## Surfaces

| Surface | Role |
| :--- | :--- |
| Käyttäjä (Desktop & Mobile PWA) | kirjaa treenit, hallitsee tekniikat, tarkastelee statistiikkoja ja hallitsee varmuuskopioita |

## See

- Views: [DashboardView.tsx](../../../src/views/DashboardView.tsx), [QuickLogView.tsx](../../../src/views/QuickLogView.tsx), [TechniquesView.tsx](../../../src/views/TechniquesView.tsx), [TimerView.tsx](../../../src/views/TimerView.tsx), [HistoryView.tsx](../../../src/views/HistoryView.tsx), [SettingsView.tsx](../../../src/views/SettingsView.tsx)
- Components: [TodayHero.tsx](../../../src/components/dashboard/TodayHero.tsx), [AcwrCalibratedGauge.tsx](../../../src/components/dashboard/AcwrCalibratedGauge.tsx), [ChronographRing.tsx](../../../src/components/ChronographRing.tsx), [TechniqueRow.tsx](../../../src/components/techniques/TechniqueRow.tsx), [ActivityHeatmap.tsx](../../../src/components/ActivityHeatmap.tsx), [TechniqueDetailModal.tsx](../../../src/components/TechniqueDetailModal.tsx), [AddTechniqueModal.tsx](../../../src/components/techniques/AddTechniqueModal.tsx), [ManageTopicsModal.tsx](../../../src/components/techniques/ManageTopicsModal.tsx), [SessionCard.tsx](../../../src/components/SessionCard.tsx), [TelemetryRing.tsx](../../../src/components/TelemetryRing.tsx), [TrendsPanel.tsx](../../../src/components/dashboard/TrendsPanel.tsx)
- Timer state & audio: [TimerContext.tsx](../../../src/context/TimerContext.tsx), [timerAudio.ts](../../../src/utils/timerAudio.ts)
