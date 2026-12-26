# Reflexion System Map

Kevyt, käveltävä kartta `mma-tracker`-koodipohjasta (`src/`, `supabase/`, infra). Lähdekoodi on aina totuuden lähde — tämä kartta viittaa siihen, ei korvaa sitä.

## Kartan rakenne

| Polku | Rooli |
| :--- | :--- |
| [CONTEXT.md](CONTEXT.md) | Kävelyohje, universumit (`live` / `leftover` / `ghost`) ja päivityssäännöt |
| [_meta/schema.md](_meta/schema.md) | Suljetut korttityypit ja varmennussäännöt |
| [objects/CONTEXT.md](objects/CONTEXT.md) | Substantiivikortit klustereittain (`domain/`, `sync/`, `ui/`) |
| [processes/_index.md](processes/_index.md) | Prosessikortit (toistuvat tiedonkulut) |
| [effects/CONTEXT.md](effects/CONTEXT.md) | Muutosvaikutushakemisto ("jos muutat X, avaa nämä") |

## Tuotekieli vs. koodinimet

| Tuotetermi (UI) | Koodi / Tietokanta | Kortti |
| :--- | :--- | :--- |
| Aihealue / Laji | `Topic` / `public.topics` | [topic](objects/domain/topic.md) |
| Tekniikka | `Technique` / `public.techniques` | [technique](objects/domain/technique.md) |
| Treeni / Harjoitus | `TrainingSession` / `public.training_sessions` | [training-session](objects/domain/training-session.md) |
| Taitotaso | `ProficiencyLevel` (`learning`..`go_to`) | [technique](objects/domain/technique.md) |
| Kuorma / Kuormitus | `durationMinutes * rpe` (laskennallinen) | [compute-analytics](processes/compute-analytics.md) |
| Ruostumassa (≥ 21 pv) | `isRusty` / `RUSTY_THRESHOLD_DAYS = 21` | [compute-analytics](processes/compute-analytics.md) |
| Synkronointimetadata | `SyncMeta` (`reflexion_sync_meta_v1`) | [sync-meta](objects/sync/sync-meta.md) |
| Tänään / Trendit (kotinäkymä) | `DashboardView` + lazy `TrendsPanel` (`#today` / `#trends`) | [views](objects/ui/views.md) |
| Pikakirjaus (`+ Kirjaa treeni`) | `QuickLogView`-overlay (`Modal`-sheet, `#log`) | [views](objects/ui/views.md) |
| Kirjasto (Laji / Voima) | `LibraryView` (`#library`, `TechniquesView` + lazy `GymLibraryPanel`) | [views](objects/ui/views.md) |
| Salitreeni / Salitila | `GymWorkoutData` (`gym_workout`) + `GymWorkoutOverlay` | [training-session](objects/domain/training-session.md) |
| Saliliike / Rutiini | `GymExercise` / `GymRoutine` (`public.user_preferences`) | [views](objects/ui/views.md) |

## Reititys

| Kysymys | Avaa ensin |
| :--- | :--- |
| Mikä on entiteetti X ja mikä rikkoutuu jos sitä muuttaa? | [objects/CONTEXT.md](objects/CONTEXT.md) → klusterin `_index.md` → kortti |
| Miten jokin toiminto kulkee läpi sovelluksen? | [processes/_index.md](processes/_index.md) → prosessikortti |
| Olen muuttamassa X:ää — mitä minun pitää tarkistaa? | [effects/CONTEXT.md](effects/CONTEXT.md) |
