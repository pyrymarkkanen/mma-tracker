---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-09
verified_ref: local
description: Kuusi näkymää (Dashboard, QuickLog, Techniques, Timer, History, Settings), alikomponentit, ActivityHeatmap ja TechniqueDetailModal
entity: src/views/DashboardView.tsx
---

# Views (Näkymät & visualisoinnit)

Sovelluksen kuusi näkymää (`DashboardView`, `QuickLogView`, `TechniquesView`, `TimerView`, `HistoryView`, `SettingsView`), niiden pilkotut alikomponentit (`src/components/dashboard/*`, `src/components/quicklog/*`, `src/components/SessionCard.tsx`), modaalit (`TechniqueDetailModal`, `ConfirmDialog`) sekä `ActivityHeatmap` ja `src/utils/chartTheme.ts`.

## Why this shape

Näkymät lukevat kaiken datan `useTraining()`-, `useTimer()`- ja `useAuth()`-hookeista eivätkä koske `localStorage`:en suoraan pysyvän datan osalta (vain näkymäkohtaiset suodattimet ja lomakeluonnos). Raskaammat laskennat on eriytetty puhtaisiin `src/utils/analytics.ts`-funktioihin ja memoituihin alikomponentteihin, jotta paikallinen lomaketila ei uudelleenrenderöi kaavioita ja heatmappia.

## Shape

- `DashboardView.tsx` (`dashboard` / `Tilastot`): `sessionStorage`-pysyvät aikaväli- ja kaaviosuodattimet (`7d`/`30d`/`90d`/`all`), tiivis 0-treenin onboarding-tila, **Nyt**-osio kärjessä (`FocusBriefCard` vanhenemissuojatulla `getActiveFocusNote`-fokuksella, suoralla muokkauksella, Kumoa-kuittauksella sekä tuoreusmerkityillä ja yksittäin kirjattavilla fokustekniikoilla, enintään 1 kerrallaan näkyvä `NudgeStack`, rinnakkaiset `WeeklyGoalCard` omalla tilalla ja `AcwrCard` asteikkokohdistetulla `role="meter"`-mittarilla), **Valittu jakso** -osio (`KpiGrid` responsiivisilla yksiköillä ja neutraaleilla deltoilla, `TopicDistributionCard` `chartTheme.ts`-teemalla ja dynaamisella palkkikorkeudella, `TopTechniquesCard` `Eniten harjoitellut` suoralla pikakirjausikonilla, `WeeklyLoadCard` 4 vko ka -labelilla, `SessionTypeCard`) sekä **Aktiivisuus & tekniikat** (`ActivityHeatmap` roving-tabindex-nuolinavigoinnilla ja `TechniqueHighlightsCard`)
- `QuickLogView.tsx` (`log`): pilkottu komponenteiksi `TemplateBar` (piilotettu kun pohjia 0), `TopicPickerSection` (pakollinen kenttä lomakkeen kärjessä, `.pill-btn-topic`, `<fieldset>`), `RoundsSection` (auki oletuksena vain sparrissa tai eräsyötteellä, kestoennusteen varoitus), `TechniquePickerSection` (järjestetty valitut → viimeksi harjoitellut, diakriitti-/heittomerkkinormalisoitu haku, suora luontinappi 0 osumassa), `StickySaveBar`; aktiivisen fokuksen muistutuskortti (`+ Onnistui` / `+ Jatkoon` -pikapainikkeilla), `localStorage`-luonnos 48 h vanhenemisella, Kumoa-tyhjennys, `ConfirmDialog` tallentamattomien muokkausten peruutuksessa, mobiilinäppäimistön tunnistus (`body.keyboard-open`) ja kontrastikorjatut RPE-napit
- `TechniquesView.tsx` (`techniques`): aihealueiden hallinta 10 nimetyllä värillä ja siirrollisella poistolla, suodatinpillerit (`Kaikki`, `Ruostumassa`, `Kokeilematta`, aihealueet, `sessionStorage`-pysyvyys, osumalaskuri), kortit tekstimuotoisella aihealueella, fokustekniikan kiinnitysnapilla, taitotasonäytöllä ja pikakirjauksella; poisto keskitetty kolmivälilehtiseen `TechniqueDetailModal`-ikkunaan (`role="tablist"`/`tab`/`tabpanel`, inline-validointi, `isDirty`-suoja)
- `TimerView.tsx` (`timer`): `TimerContext`-pohjainen offline-eräajastin, koko näytön **Salitila** (`focusMode`), korostetut vaihevärit, 56 px pääpainike, `Space`-pikanäppäin, aktiivisen fokushuomion ja fokustekniikoiden näyttö kellokortissa, erälaskuri aina näkyvissä, min:sek-syöttö ja pikakestoasetukset, vahvistusdialogi pohjan poistossa ja `10 s varoitusääni`
- `HistoryView.tsx` (`history`) + `SessionCard.tsx`: `sessionStorage`-pysyvät suodattimet vaakavieritettävillä pillereillä, viikkoryhmittely päivämäärävälillä ja kokonaisajalla (`Vko X • 1.–7.12.`), tiivis suljettu kortti kompakteilla päivämäärillä, RPE-pillerillä ja 1 rivin muistiinpanokatkelmalla, avattava täysi näkymä, fokuksen säilyttävä poisto ja Kumoa-toast
- `SettingsView.tsx` (`settings`): **Pilvisynkronointi**, **Harjoitusasetukset & tiedot** (viikkotavoite, uuden treenin oletuskesto & oletus-RPE, paikallisen datan yhteenveto), **Varmuuskopiointi & vienti** sekä **Vaaravyöhyke**

Citations: `src/views/DashboardView.tsx:1-120`, `src/views/QuickLogView.tsx:1-120`, `src/views/TechniquesView.tsx:1-120`, `src/views/TimerView.tsx:1-120`, `src/views/HistoryView.tsx:1-120`, `src/views/SettingsView.tsx:1-120`, `src/components/ActivityHeatmap.tsx:1-120`

## Connected to

- **owns:** `ActivityHeatmap`, `SessionCard`, `src/components/dashboard/*`, `src/components/quicklog/*`, `src/utils/chartTheme.ts`
- **owned-by:** [navigation-shell](navigation-shell.md) (`src/App.tsx`)
- **joins:** [topic](../domain/topic.md), [technique](../domain/technique.md), [training-session](../domain/training-session.md), [auth-session](../sync/auth-session.md)
- **looks-like-but-is-not:** `TrainingContext` — näkymissä ei ole pysyvää dataa, vain paikallinen lomake-/suodatintila.

## If you change this

- **Hits:** vastaava `src/views/*.tsx` tai alikomponentti, mahdollisesti `src/App.tsx` (jos propsit muuttuvat) ja `src/index.css`
- **Does not hit:** `src/utils/sync.ts`, `src/utils/storage.ts`, `supabase/migrations/` (ellei samalla muuteta tietomallia)

## Surfaces

| Surface | Role |
| :--- | :--- |
| Käyttäjä | kirjaa treenit, hallitsee tekniikat, tarkastelee statistiikkoja ja hallitsee varmuuskopioita |

## See

- Views: [DashboardView.tsx](../../../src/views/DashboardView.tsx), [QuickLogView.tsx](../../../src/views/QuickLogView.tsx), [TechniquesView.tsx](../../../src/views/TechniquesView.tsx), [TimerView.tsx](../../../src/views/TimerView.tsx), [HistoryView.tsx](../../../src/views/HistoryView.tsx), [SettingsView.tsx](../../../src/views/SettingsView.tsx)
- Components: [ActivityHeatmap.tsx](../../../src/components/ActivityHeatmap.tsx), [TechniqueDetailModal.tsx](../../../src/components/TechniqueDetailModal.tsx), [SessionCard.tsx](../../../src/components/SessionCard.tsx)
