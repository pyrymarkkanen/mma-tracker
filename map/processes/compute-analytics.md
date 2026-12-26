---
type: process
status: verified
verified_at: 2026-12-16
verified_ref: gym-tracking-v1
description: Paikallisen päivämäärälaskennan, KPI-lukujen, viikon rytmin, heatmapin, ruostumisen sekä saliliikkeiden 1RM/volyymi/PR-laskennan prosessi
consumes: [../objects/domain/training-session.md, ../objects/domain/technique.md, ../objects/domain/topic.md]
produces: [../objects/ui/views.md]
---

# compute-analytics

Laskee puhtaasti treenihistoriasta kaikki statistiikat, kuluvan viikon päiväkohtaisen harjoitusrytmin (`getCurrentWeekDays`), kaaviosarjat, 12 viikon RPE-aktiivisuus-heatmapin, 28 päivän ACWR-kuormitustrendin ja yli 21 päivää tauolla olleet ("ruostumassa") tekniikat.

## Input → Movement → Output

Syötteenä on `AppData`:n `sessions`, `techniques`, `topics` sekä valittu aikaväli (`7d` | `30d` | `90d` | `all`). `src/utils/analytics.ts` tulkitsee päivämäärät paikallisina ilman UTC-siirtymää, suodattaa aikavälin ja laskee `Tänään`-näkymän tiedot (`getCurrentWeekProgress`, `getCurrentWeekDays`, `calculateAcwr`, `calculateWeekStreak`, `getActiveFocusNote`, `getProficiencyNudges`) sekä `Trendit`-näkymän KPI-luvut, aihealuejakauman, kuormitustrendin, treenityyppijakauman, 12/16 viikon heatmap-ruudut ja tekniikkastatistiikat. Lopputuloksena näkymät saavat memoisoituja näyttövalmiita tietorakenteita ilman sivuvaikutuksia.

## Why this shape

Kaikki laskenta on eristetty puhtaisiin, `now: Date`-parametrilla testattaviin funktioihin, jolloin yksikkötestit ovat deterministisiä eikä aikavyöhykevirheitä synny. `calculateWeekStreak` antaa kuluvan viikon "armoajan" (jos tällä viikolla ei ole vielä treenattu, putki lasketaan edellisestä viikosta taaksepäin).

## Steps

1. Paikallinen päivämääräkäsittely: `toISODate`, `parseISODate`, `addDays`, `diffDays`, `getWeekStartMonday` (`src/utils/analytics.ts:34-65`).
2. Aikavälisuodatus: `filterSessionsByRange(sessions, range, now)` (`src/utils/analytics.ts:67-78`).
3. KPI, vertailudeltat & viikkoputki: `calculateKpis`, `calculateKpiDeltas` (ml. `totalLoadPct` kuorman vertailuun) + `calculateWeekStreak` (`src/utils/analytics.ts`); kuormitus on aina `durationMinutes * rpe`.
4. Jakaumat, trendit & kehitysehdotukset: `getTopicDistribution` (jakaa keston tasan treenin kelvollisten aihealueiden kesken), `getTechniqueStats` (`RUSTY_THRESHOLD_DAYS = 21`), `getProficiencyNudges`, `getWeeklyLoadTrend` (laskee viikkokuorman ja minuuttien lisäksi viikoittaisen `avgRpe`-keskiarvon), `getSessionTypeBreakdown`.
5. Heatmap: `getHeatmapData(sessions, weeks, now)` luokittelee päivät kuormatasoille (`level` 0–4) sekä RPE-intensiteettitasoille (`rpeLevel` 0–4 `maxRpe`:n mukaan); `ActivityHeatmap` käyttää viimeistä 12 viikkoa (`weeks = 12`).
6. ACWR, viikkotavoite, kuluvan viikon rytmi (`getCurrentWeekDays` / `WeekDayActivity`), sparrierät & viikkoryhmittely: `calculateAcwr`, `getAcwrTrend` (O(days) liukuva ikkuna; kuluttaa `HeroTrendCard`:n ACWR-käyrä 14–90 pv jaksoilla), `getCurrentWeekProgress`, `getCurrentWeekDays`, `getSparringStats`, `groupSessionsByWeek` (`src/utils/analytics.ts`). Esilaskettu `WeakMap`-välimuisti `src/utils/sessionIndex.ts` (`getSessionIndex`, `getGymHistoryIndex`, `getCachedWeekStartIso`, `compareSessionsDesc`) jakaa yhden lajittelun ja PR-läpikäynnin kaikkien näkymien kesken.
7. Voima-analytiikka (`src/utils/gymAnalytics.ts`): `isHardWorkingSet` (RPE ≥ 7 tai kaikki työsarjat jos RPE puuttuu), `classifyMovementPattern` (`Alakroppa` / `Työntävät` / `Vetävät` / `Keskivartalo` / `Muu`, regex-luokittelu välimuistitettu), `summarizeStrengthPeriod`, `calculateStrengthComparison` (rehellinen tasamittainen vertailu & väsymysmerkki), `getExerciseOverloadRow` (`Progressive Overload`), `getGymExerciseSummaries` (yksivaiheinen O(S)-yhteenveto kirjastolle), `getPreviousExerciseSetsMap` (välimuistitettu haku salitilalle), `getHistoricalBest1RmMap` (yksivaiheinen paras 1RM -haku salitilan live-PR-ilmaisimelle), `getWeeklyGymLoadTrend` (8 vko pinotut kovat sarjat & tonnit, keskiarvo ilman kuluvaa viikkoa) ja `getMovementPatternBalance` (liikesuuntien jakauma ja Työntö/Veto-suhde).

## If you change this

- **Hits:** `src/utils/analytics.ts`, `src/utils/analytics.test.ts`, `src/utils/gymAnalytics.ts`, `src/utils/gymAnalytics.test.ts`, `src/views/DashboardView.tsx`, `src/components/dashboard/TrendsPanel.tsx`, `src/components/dashboard/StrengthTrendsSection.tsx`, `src/components/gym/ExerciseDetailModal.tsx`, `src/components/dashboard/TrendsTelemetryStrip.tsx`, `src/components/dashboard/HeroTrendCard.tsx`, `src/components/dashboard/TrainingDistributionCard.tsx`, `src/components/dashboard/WeekRhythmStrip.tsx`, `src/components/dashboard/SmartInsightsSection.tsx`, `src/components/dashboard/TechniqueOverviewCard.tsx`, `src/views/TechniquesView.tsx`, `src/views/HistoryView.tsx`, `src/components/ActivityHeatmap.tsx`
- **Does not hit:** `src/utils/storage.ts`, `src/utils/sync.ts`, `supabase/migrations/`

## Surfaces

| Surface | Role |
| :--- | :--- |
| `DashboardView` | kuluttaa nykyhetken (`Tänään`) metriikat `useMemo`:lla |
| `TrendsPanel` | kuluttaa aikavälikohtaiset KPI-, jakauma- ja trendisarjat alikortteihin |
| `HeroTrendCard` | kuluttaa `getWeeklyLoadTrend`- ja `getAcwrTrend`-sarjat |
| `WeekRhythmStrip` | kuluttaa `getCurrentWeekDays`-listan |
| `ActivityHeatmap` | kuluttaa `getHeatmapData` ja `parseISODate` |
| `TechniquesView` | kuluttaa `getTechniqueStats` (lukumäärät, tuoreus, `isRusty`) |

## See

- Objects: [training-session](../objects/domain/training-session.md), [technique](../objects/domain/technique.md), [topic](../objects/domain/topic.md)
- Source: [analytics.ts](../../src/utils/analytics.ts), [analytics.test.ts](../../src/utils/analytics.test.ts)
