---
type: object
cluster: domain
universe: live
status: verified
verified_at: 2026-12-16
verified_ref: gym-tracking-v1
description: Yksittäinen treenimerkintä (TrainingSession) päivämäärällä, kestolla, RPE:llä ja valinnaisella salitreenidatalla
entity: src/types/training.ts
---

# TrainingSession (Treeni / Harjoitus)

Yksittäinen kirjattu harjoitus (`TrainingSession` koodissa, "Treeni" käyttöliittymässä, `public.training_sessions` tietokannassa).

## Why this shape

`date` on paikallinen `YYYY-MM-DD`-merkkijono (ei UTC-aikaleima), jotta illan treenit eivät siirry seuraavalle päivälle aikavyöhykemuunnoksessa. Kuormitus (`durationMinutes * rpe`) lasketaan aina lennossa, jolloin keston tai RPE:n muokkaus ei voi jättää johdettua lukua epäsynkkaan.

## Shape

- `id: string`, `date: string` (`YYYY-MM-DD`), `durationMinutes: number` (> 0), `rpe: number` (1–10)
- `sessionTypes: SessionType[]` (`'technique' | 'drill' | 'sparring' | 'conditioning' | 'gym' | 'other'`)
- `topicIds: string[]`, `techniqueIds: string[]`, `notes: string`, `nextFocus?: string`, `createdAt: string` (ISO-8601)
- Valinnaiset sparri-/erätiedot: `sparringRounds?: number` (1–100), `roundDurationMinutes?: number` (0.5–60)
- Valinnainen salitreeni: `gymWorkout?: GymWorkoutData` (`name`, `routineId?`, `exercises[]` ja sarjat `weightKg`, `reps`, `type`, `completed`; `src/types/gym.ts`)
- UI-vakiot: `SESSION_TYPE_LABELS`, `SESSION_TYPE_COLORS`, `RPE_LABELS`

Citations: `src/types/training.ts:1`, `src/types/training.ts:28-41`, `src/types/training.ts:109-123`, `src/types/training.ts:139-150`

## Connected to

- **owns:** ei omista muita entiteettejä
- **owned-by:** [app-data](app-data.md)
- **joins:** [topic](topic.md) (`topicIds[]`), [technique](technique.md) (`techniqueIds[]`), [supabase-tables](../sync/supabase-tables.md) (`public.training_sessions`)
- **looks-like-but-is-not:** `NewSessionInput` (`src/context/TrainingContext.tsx:37-45`) — lomakkeen syötetyyppi ilman `id`- ja `createdAt`-kenttiä.

## If you change this

- **Hits:** `src/types/training.ts`, `src/types/gym.ts`, `src/context/TrainingContext.tsx` (`NewSessionInput`, `addSession`, `updateSession`, `deleteSession`), `src/context/GymWorkoutContext.tsx`, `src/utils/storage.ts` (`validateAppData`, `sanitizeGymWorkout`), `src/utils/sync.ts` (`RemoteSessionRow`, `sanitizeSessionFromRemote`, `toRemote`), `supabase/migrations/`, `src/utils/analytics.ts`, `src/utils/gymAnalytics.ts`, `src/views/QuickLogView.tsx`, `src/views/HistoryView.tsx`, `src/data/defaultSeed.ts`
- **Does not hit:** `src/context/AuthContext.tsx`, `src/components/AuthModal.tsx`

## Surfaces

| Surface | Role |
| :--- | :--- |
| `TrainingContext` | reads / writes (`addSession`, `updateSession`, `deleteSession`) |
| `QuickLogView` | writes (luonti, pohjat, luonnoksen tallennus ja muokkaus) |
| `TimerView` | syöttää kuluneet sparrierät, keston ja focustekniikat `QuickLogView`-esivalinnaksi |
| `HistoryView` | reads / deletes (listaus, haku, suodatus, muokkauslaukaisu) |
| `DashboardView`, `TrendsPanel`, `ActivityHeatmap` | reads (KPI, kaaviot, heatmap, ruostuminen) |

## See

- Source: [training.ts](../../../src/types/training.ts)
- Process: [log-session](../../processes/log-session.md), [compute-analytics](../../processes/compute-analytics.md)
