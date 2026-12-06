---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-06
verified_ref: main@0512a55
description: Viisi päänäkymää (Dashboard, QuickLog, Techniques, Timer, History), ActivityHeatmap ja TechniqueDetailModal
entity: src/views/DashboardView.tsx
---

# Views (Näkymät & visualisoinnit)

Sovelluksen viisi päänäkymää (`DashboardView`, `QuickLogView`, `TechniquesView`, `TimerView`, `HistoryView`) sekä modaali- ja visualisointikomponentit (`ActivityHeatmap`, `TechniqueDetailModal`, `ConfirmDialog`).

## Why this shape

Näkymät lukevat kaiken datan `useTraining()`- ja `useAuth()`-hookeista eivätkä koske `localStorage`:en tai Supabaseen suoraan. Raskaammat laskennat on eriytetty puhtaisiin `src/utils/analytics.ts`-funktioihin ja memoisoitu `useMemo`:lla.

## Shape

- `DashboardView.tsx` (`dashboard`): aikavälisuodatin (`7d`/`30d`/`90d`/`all`), onboarding-banneri, 4 KPI-korttia (+ sparrierät), viikkotavoite + ACWR-tasapaino, interaktiivinen `ActivityHeatmap`, Recharts-kaaviot (tutka/pylväs Kaikki/Kamppailu-suodatuksella, Top 8 pylväs, 8–16 vko kuormitusalue), treenityyppijakauma, Ruostumassa/Kokeilematta-nostot
- `QuickLogView.tsx` (`log`): treenipohjat + "Kopioi edellinen", `sessionStorage`-luonnoksen tallennus, sparrierät, RPE 1–10, inline-aiheen ja -tekniikan luonti
- `TechniquesView.tsx` (`techniques`): aihealueiden luonti/muokkaus/siirrollinen poisto, tekniikoiden CRUD, haku, suodatus, debouncetettu muistiinpano, `TechniqueDetailModal` (Gameplan-ketjutus, videolinkki, positio, treenihistoria)
- `TimerView.tsx` (`timer`): offline-eräajastin (MMA/Nyrkkeily/BJJ/HIIT), Web Audio -kellot (`src/utils/timerAudio.ts`), Screen Wake Lock ja suora kirjaus treeniksi
- `HistoryView.tsx` (`history`): pilvisynkronointikortti, JSON-vienti/tuonti (Yhdistä vs. Korvaa), CSV-vienti, esimerkkidata vahvistuksella, 2-vaiheinen nollaus, viikkoryhmitelty ja sivutettu treenihistoria Kumoa-poistolla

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

- Views: [DashboardView.tsx](../../../src/views/DashboardView.tsx), [QuickLogView.tsx](../../../src/views/QuickLogView.tsx), [TechniquesView.tsx](../../../src/views/TechniquesView.tsx), [TimerView.tsx](../../../src/views/TimerView.tsx), [HistoryView.tsx](../../../src/views/HistoryView.tsx)
- Components: [ActivityHeatmap.tsx](../../../src/components/ActivityHeatmap.tsx), [TechniqueDetailModal.tsx](../../../src/components/TechniqueDetailModal.tsx)
