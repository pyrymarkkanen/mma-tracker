---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-12
verified_ref: local
description: Kuusi näkymää (Dashboard, QuickLog, Techniques, Timer, History, Settings), alikomponentit, ActivityHeatmap ja TechniqueDetailModal
entity: src/views/DashboardView.tsx
---

# Views (Näkymät & visualisoinnit)

Sovelluksen kuusi näkymää (`DashboardView`, `QuickLogView`, `TechniquesView`, `TimerView`, `HistoryView`, `SettingsView`, joista neljä keskitetty `.page-narrow`-leveyteen `840px`), niiden pilkotut alikomponentit (`src/components/dashboard/*`, `src/components/quicklog/*`, `src/components/SessionCard.tsx`), modaalit (`TechniqueDetailModal`, `ConfirmDialog`) sekä `ActivityHeatmap` ja `src/utils/chartTheme.ts`.

## Why this shape

Näkymät lukevat kaiken datan `useTraining()`-, `useTimer()`- ja `useAuth()`-hookeista eivätkä koske `localStorage`:en suoraan pysyvän datan osalta (vain näkymäkohtaiset suodattimet ja lomakeluonnos). Raskaammat laskennat on eriytetty puhtaisiin `src/utils/analytics.ts`-funktioihin ja memoituihin alikomponentteihin, jotta paikallinen lomaketila ei uudelleenrenderöi kaavioita ja heatmappia. Kaikki näkymät noudattavat yhtenäistä gradientitonta OLED-pintajärjestelmää ilman sisäkkäisiä kortteja tai koristeellisia otsikkokuvakkeita.

## Shape

- `DashboardView.tsx` (`dashboard` / `Tilastot`): `sessionStorage`-pysyvät aikaväli- ja kaaviosuodattimet (`7d`/`30d`/`90d`/`all`), rauhallinen 0-treenin `.onboarding-card`-tila, 4-portainen hierarkia ilman ylimääräisiä uppercase-väliotsikoita: 1) rullaava nykyhetki (`FocusBriefCard` `2px` korostusreunalla ja rungon toimintorivillä, enintään 1 `NudgeStack`-nosto, rinnakkaiset `WeeklyGoalCard` ja `AcwrCard` asteikkokohdistetulla `role="meter"`-mittarilla), 2) valitun jakson `.dashboard-scope-header` ja `KpiGrid` (`Viikkoputki` merkitty koko historiaksi), 3) `.charts-grid` (`TopicDistributionCard` yhtenäisellä `.segmented-control-sm`-työkalupalkilla ja `chartTheme.ts`-teemalla, `WeeklyLoadCard` 4 vko ka -legendalla, `TopTechniquesCard` semanttisilla taitotasopillereillä ja pikakirjauksella, `SessionTypeCard`) sekä 4) `ActivityHeatmap` roving-tabindex-nuolinavigoinnilla ja `TechniqueHighlightsCard`
- `QuickLogView.tsx` (`log`, `.page-narrow`): kortiton `.template-bar-strip`-pohjarivi (`TemplateBar`), rauhallinen `--bg-elevated` `.active-focus-reminder` (`3px` korostusreuna), `TopicPickerSection` (pakollinen kenttä lomakkeen kärjessä, `.pill-btn-topic`, `<fieldset>`), symmetrinen `.quicklog-datetime-grid`-päivämäärä- ja kestorivi, yhtenäiset `.pill-btn-type`-tyyppipillerit (`.color-dot`), `RoundsSection` (auki oletuksena vain sparrissa tai eräsyötteellä), `TechniquePickerSection` (järjestetty valitut → viimeksi harjoitellut, suora luontinappi 0 osumassa), `StickySaveBar`; `localStorage`-luonnos 48 h vanhenemisella, Kumoa-tyhjennys, `ConfirmDialog` tallentamattomien muokkausten peruutuksessa ja `body.keyboard-open`-mobiilinäppäimistösovitus
- `TechniquesView.tsx` (`techniques`): suljettavissa olevat `Aihealueet`- ja `Uusi tekniikka` -hallintapaneelit (`Sulje`-nappi, 10 nimettyä väriä ja siirrollinen poisto `#reassign-topic-select`-valinnalla), suodatinpillerit (`Kaikki`, `Ruostumassa`, `Kokeilematta`, `.pill-btn-topic` väripisteellä, `sessionStorage`-pysyvyys, osumalaskuri), rauhalliset `--bg-surface` `.tech-card`-kortit `3px` aihevärisellä vasemmalla reunalla, fokustekniikan kiinnitysnapilla, taitotasonäytöllä ja pikakirjauksella; poisto keskitetty kolmivälilehtiseen `TechniqueDetailModal`-ikkunaan (`.segmented-control`-välilehdet, `.gameplan-link-pill`, inline-validointi, `isDirty`-suoja)
- `TimerView.tsx` (`timer`, `.page-narrow`): siisti otsikkorivi (`Eräajastin` + yksi äänenvoimakkuuskytkin), yhtenäisen korkuinen esiasetusrivi (`.timer-preset-btn` & `.timer-preset-custom` `40px`/`42px`), vaihekohtaisesti `--phase-color`-reunalla ja -palkilla korostuva `.timer-display-card` (ei radiaalisia liukuvärejä), koko näytön **Salitila** (`.timer-focus-mode` `z-index: 70` ja vaakasuuntainen mobiiliskaalaus), `Space`-pikanäppäin, aktiivinen fokushuomio ja fokustekniikat kellokortissa, symmetriset `Erän kesto`- ja `Lepoaika`-askeltimet (`min:sek` + pikavalinnat), `Äänityyli`-valitsin (`Digitaalinen` / `Kello` / `Ilmatorvi`, oletuksena `Ilmatorvi` lajimalleissa MMA, nyrkkeily ja BJJ ja `Digitaalinen` muissa) sekä kompakti `.timer-audio-row` (`Alkuääni`, `10 s varoitus`, `Lopetusääni`) `Mukauta aikoja` -kortissa
- `HistoryView.tsx` (`history`, `.page-narrow`) + `SessionCard.tsx`: `sessionStorage`-pysyvät suodattimet vaakavieritettävillä pillereillä (`.pill-btn-type` väripisteellä), `.sync-banner` semanttisilla `--danger`/`--warning`-korostuksilla, rauhallinen aikajanaotsikko (`.week-group-header`: `Vko X · 1.–7.12.` ja himmennetty yhteenveto), tiivis suljettu `SessionCard` (kompakti päivämäärä, kevyesti sävytetty RPE-pilleri väripisteellä, `40×40px` Kopioi/Muokkaa-napit, neutraalit aihealuepillerit `.color-dot`-pisteellä, hillityt tyyppipillerit ja 1 rivin muistiinpanokatkelma), avattava `--bg-elevated`-lisätietoalue (`RPE X/10 · Kuorma Y`, `Seuraava fokus` ilman liukuväriä, `Poista`-painike vain avattuna), fokuksen säilyttävä poisto ja Kumoa-toast
- `SettingsView.tsx` (`settings`, `.page-narrow`): **Pilvisynkronointi**, **Harjoitusasetukset & tiedot** (viikkotavoite, uuden treenin oletuskesto & oletus-RPE, paikallisen datan yhteenveto), **Varmuuskopiointi & vienti** sekä rauhallinen **Vaaravyöhyke** (`.danger-zone-card`, `--bg-surface` ja `rgba(239, 68, 68, 0.3)` -reuna ilman raskaita otsikkokuvakkeita), sekä 4 `ConfirmDialog`-vahvistusvirtaa (`.import-mode-option`)

Citations: `src/views/DashboardView.tsx:41-250`, `src/views/QuickLogView.tsx:110-204`, `src/views/TechniquesView.tsx:101-205`, `src/views/TimerView.tsx:39-225`, `src/views/HistoryView.tsx:93-280`, `src/components/SessionCard.tsx:45-205`, `src/views/SettingsView.tsx:38-175`, `src/components/ActivityHeatmap.tsx:1-120`

## Connected to

- **owns:** `ActivityHeatmap`, `SessionCard`, `src/components/dashboard/*`, `src/components/quicklog/*`, `src/utils/chartTheme.ts`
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
- Components: [ActivityHeatmap.tsx](../../../src/components/ActivityHeatmap.tsx), [TechniqueDetailModal.tsx](../../../src/components/TechniqueDetailModal.tsx), [SessionCard.tsx](../../../src/components/SessionCard.tsx)
- Timer state & audio: [TimerContext.tsx](../../../src/context/TimerContext.tsx), [timerAudio.ts](../../../src/utils/timerAudio.ts)
