---
type: process
status: verified
verified_at: 2026-12-06
verified_ref: main@0512a55
description: Paikallisen päivämäärälaskennan, KPI-lukujen, viikkoputken, heatmapin ja ruostumisen laskenta
consumes: [../objects/domain/training-session.md, ../objects/domain/technique.md, ../objects/domain/topic.md]
produces: [../objects/ui/views.md]
---

# compute-analytics

Laskee puhtaasti treenihistoriasta kaikki statistiikat, kaaviosarjat, 12 viikon RPE-aktiivisuus-heatmapin, 28 päivän ACWR-kuormitustrendin ja yli 21 päivää tauolla olleet ("ruostumassa") tekniikat.

## Input → Movement → Output

Syötteenä on `AppData`:n `sessions`, `techniques`, `topics` sekä valittu aikaväli (`7d` | `30d` | `90d` | `all`). `src/utils/analytics.ts` tulkitsee päivämäärät paikallisina ilman UTC-siirtymää, suodattaa aikavälin ja laskee KPI-luvut, viikkoputken, aihealuejakauman, 8 viikon kuormitustrendin, 28 päivän ACWR-trendin (`getAcwrTrend`), treenityyppijakauman, 12/16 viikon heatmap-ruudut (sis. `maxRpe` / `rpeLevel`) ja tekniikkastatistiikat. Lopputuloksena näkymät saavat memoisoituja näyttövalmiita tietorakenteita ilman sivuvaikutuksia.

## Why this shape

Kaikki laskenta on eristetty puhtaisiin, `now: Date`-parametrilla testattaviin funktioihin, jolloin yksikkötestit ovat deterministisiä eikä aikavyöhykevirheitä synny. `calculateWeekStreak` antaa kuluvan viikon "armoajan" (jos tällä viikolla ei ole vielä treenattu, putki lasketaan edellisestä viikosta taaksepäin).

## Steps

1. Paikallinen päivämääräkäsittely: `toISODate`, `parseISODate`, `addDays`, `diffDays`, `getWeekStartMonday` (`src/utils/analytics.ts:12-43`).
2. Aikavälisuodatus: `filterSessionsByRange(sessions, range, now)` (`src/utils/analytics.ts:45-56`).
3. KPI, vertailudeltat & viikkoputki: `calculateKpis`, `calculateKpiDeltas` + `calculateWeekStreak` (`src/utils/analytics.ts`); kuormitus on aina `durationMinutes * rpe`.
4. Jakaumat, trendit & kehitysehdotukset: `getTopicDistribution` (jakaa keston tasan treenin kelvollisten aihealueiden kesken), `getTechniqueStats` (`RUSTY_THRESHOLD_DAYS = 21`), `getProficiencyNudges`, `getWeeklyLoadTrend`, `getSessionTypeBreakdown`.
5. Heatmap: `getHeatmapData(sessions, weeks, now)` luokittelee päivät kuormatasoille (`level` 0–4) sekä RPE-intensiteettitasoille (`rpeLevel` 0–4 `maxRpe`:n mukaan); `ActivityHeatmap` käyttää viimeistä 12 viikkoa (`weeks = 12`).
6. ACWR, viikkotavoite, sparrierät & viikkoryhmittely: `calculateAcwr`, `getAcwrTrend`, `getCurrentWeekProgress`, `getSparringStats`, `groupSessionsByWeek` (`src/utils/analytics.ts`).

## If you change this

- **Hits:** `src/utils/analytics.ts`, `src/utils/analytics.test.ts`, `src/views/DashboardView.tsx`, `src/views/TechniquesView.tsx`, `src/components/ActivityHeatmap.tsx`
- **Does not hit:** `src/utils/storage.ts`, `src/utils/sync.ts`, `supabase/migrations/`

## Surfaces

| Surface | Role |
| :--- | :--- |
| `DashboardView` | kuluttaa kaikki analytiikkafunktiot `useMemo`:lla |
| `ActivityHeatmap` | kuluttaa `getHeatmapData` ja `parseISODate` |
| `TechniquesView` | kuluttaa `getTechniqueStats` (lukumäärät, tuoreus, `isRusty`) |

## See

- Objects: [training-session](../objects/domain/training-session.md), [technique](../objects/domain/technique.md), [topic](../objects/domain/topic.md)
- Source: [analytics.ts](../../src/utils/analytics.ts), [analytics.test.ts](../../src/utils/analytics.test.ts)
