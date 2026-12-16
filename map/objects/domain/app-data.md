---
type: object
cluster: domain
universe: live
status: verified
verified_at: 2026-12-16
verified_ref: gym-tracking-v1
description: Juuritietorakenne (AppData v1), localStorage-tallennus ja JSON-varmuuskopio
entity: src/utils/storage.ts
---

# AppData (Paikallinen tietovarasto & JSON-skeema)

Koko käyttäjän treenidata yhtenä versioituna objektina (`AppData`, `version: 1`), joka tallennetaan selaimeen avaimella `reflexion_data_v1` ja viedään/tuodaan JSON-varmuuskopiona.

## Why this shape

Yksi versioitu juurirakenne pitää `localStorage`-tallennuksen, JSON-varmuuskopion ja synkronoinnin syötteen identtisenä. `validateAppData()` puolustautuu rikkinäistä JSON:ia tai puuttuvia kenttiä vastaan ja palauttaa `loadAppData()`-virhetilanteessa puhtaan oletustilan (`createInitialAppData`).

## Shape

- `version: 1`, `topics: Topic[]`, `techniques: Technique[]`, `sessions: TrainingSession[]`, `preferences?: UserPreferences`
- `STORAGE_KEY = 'reflexion_data_v1'` (rinnalla `PREFS_STORAGE_KEY = 'reflexion_prefs_v1'` viikkotavoitteille, treenipohjille, focustekniikoille, ajastinpohjille, salin rutiineille `gymRoutines`, omille liikkeille `customGymExercises`, liikekohtaisille muistiinpanoille `gymExerciseNotes` ja kiinnitetyille pääliikkeille `pinnedGymExerciseIds` `src/utils/preferences.ts` sekä `ACTIVE_GYM_STORAGE_KEY = 'reflexion_active_gym_v1'` keskeneräiselle salitreenille)
- Funktiot: `validateAppData`, `sanitizeGymWorkout`, `sanitizeSafeUrl`, `loadAppData`, `saveAppData`, `exportAppDataJson`, `importAppDataJson`, `exportSessionsCsv`

Citations: `src/types/training.ts:101-107`, `src/utils/storage.ts:14`, `src/utils/storage.ts:43-250`

## Connected to

- **owns:** [topic](topic.md), [technique](technique.md), [training-session](training-session.md)
- **owned-by:** `TrainingProvider` (`src/context/TrainingContext.tsx:93`, `src/context/TrainingContext.tsx:113-115`)
- **joins:** [default-seed](default-seed.md) (fallback-alkuarvo), [sync-meta](../sync/sync-meta.md) (rinnakkainen `localStorage`-avain synkronoinnin aikaleimoille)
- **looks-like-but-is-not:** `RemoteDataset` (`src/utils/sync.ts:89-94`) — Supabasen snake_case-rivit, jotka sisältävät myös `user_id`, `updated_at` ja `deleted_at`.

## If you change this

- **Hits:** `src/types/training.ts`, `src/utils/storage.ts`, `src/utils/storage.test.ts`, `src/context/TrainingContext.tsx`, `src/utils/sync.ts` (`mergeAppDataWithRemote`, `buildMetaAfterFullReplace`)
- **Does not hit:** `supabase/migrations/` (pilvitaulut ovat normalisoituja, eivät JSON-blobia)

## Surfaces

| Surface | Role |
| :--- | :--- |
| `TrainingContext` | reads on mount (`loadAppData`), writes on change (`saveAppData`) |
| `SettingsView` | exports JSON (`exportAppDataJson`) & CSV (`exportSessionsCsv`), imports JSON (`importData` merge/replace) |

## See

- Source: [storage.ts](../../../src/utils/storage.ts)
- Tests: [storage.test.ts](../../../src/utils/storage.test.ts)
