---
type: object
cluster: sync
universe: live
status: verified
verified_at: 2026-12-26
verified_ref: debug-audit-2026-12-26
description: Supabase Postgres -taulut (topics, techniques, training_sessions), komposiittiavaimet ja RLS
entity: supabase/migrations/20261206000000_create_reflexion_sync_tables.sql
---

# Supabase Tables (Pilvitietokanta & RLS)

Kolme normalisoitua domain-taulua (`public.topics`, `public.techniques`, `public.training_sessions`) sekä käyttäjäkohtainen `public.user_preferences` -taulu, jotka tallentavat kirjautuneiden käyttäjien datan ja asetukset pilveen käyttäjäkohtaisella Row Level Security -suojauksella.

## Why this shape

Pääavain on komposiitti `(user_id, id)` eikä pelkkä `id`, koska oletusaiheilla ja -tekniikoilla (`topic-boxing`, `tech-jab`) on samat deterministiset ID:t kaikilla käyttäjillä. Poistot tehdään soft-deletenä (`deleted_at timestamptz`), jotta muut laitteet näkevät poiston seuraavassa synkronoinnissa. `anon`-roolilta on peruttu kaikki oikeudet.

## Shape

- `public.topics`: PK `(user_id, id)`, `name`, `color`, `category` (`'mma' | 'other'`), `sort_order`, `updated_at`, `synced_at` (palvelimen trigger), `deleted_at`
- `public.techniques`: PK `(user_id, id)`, `name`, `topic_id`, `proficiency`, `notes`, `video_url`, `position_tag`, `related_technique_ids[]`, `stance_aware`, `stances` (`jsonb`), `created_at`, `updated_at`, `synced_at` (palvelimen trigger), `deleted_at`
- `public.training_sessions`: PK `(user_id, id)`, `date`, `duration_minutes > 0`, `rpe` (1..10), `session_types[]`, `topic_ids[]`, `technique_ids[]`, `notes`, `next_focus`, `sparring_rounds`, `round_duration_minutes`, `gym_workout` (`jsonb`), `created_at`, `updated_at`, `synced_at` (palvelimen trigger), `deleted_at`
- `public.user_preferences`: PK `user_id`, `weekly_goal_mode`, `weekly_goal_sessions`, `weekly_goal_minutes`, `focus_technique_ids[]`, `templates` (`jsonb`), `custom_timer_presets` (`jsonb`), `dismissed_proficiency_nudges` (`jsonb`), `gym_routines` (`jsonb`), `custom_gym_exercises` (`jsonb`), `gym_exercise_notes` (`jsonb`), `pinned_gym_exercise_ids` (`text[]`), `default_duration_minutes`, `default_rpe`, `custom_focus_note`, `custom_focus_updated_at`, `dismissed_focus_session_id`, `updated_at`
- RLS: `select/insert/update/delete` vain `authenticated`-roolille ehdolla `(select auth.uid()) = user_id`

Citations: `supabase/migrations/20261206000000_create_reflexion_sync_tables.sql:4-43`, `supabase/migrations/20261206000000_create_reflexion_sync_tables.sql:52-113`, `supabase/migrations/20261207000000_extend_techniques_and_sessions.sql`, `supabase/migrations/20261209000000_learning_loop_and_preferences.sql`, `supabase/migrations/20261213000000_add_technique_stances.sql`, `supabase/migrations/20261216000000_add_gym_tracking.sql`, `supabase/migrations/20261220000000_extend_user_preferences_fields.sql`, `supabase/migrations/20261222000000_add_security_check_constraints.sql`, `supabase/migrations/20261223000000_add_server_synced_at.sql`

## Connected to

- **owns:** pilvikopion entiteeteistä [topic](../domain/topic.md), [technique](../domain/technique.md), [training-session](../domain/training-session.md)
- **owned-by:** Supabase `auth.users` (`user_id uuid references auth.users(id) on delete cascade`)
- **joins:** [sync-meta](sync-meta.md), [auth-session](auth-session.md)
- **looks-like-but-is-not:** `localStorage` (`reflexion_data_v1`) — paikallinen data on camelCase-JSON, kun taas Postgres-taulut ovat snake_case-rivejä ilman `version`-kenttää.

## If you change this

- **Hits:** `supabase/migrations/` (uusi migraatio), `src/utils/sync.ts` (`Remote*Row`, `sanitize*FromRemote`, `toRemote`, `pushSyncPlan`), `src/utils/sync.test.ts`
- **Does not hit:** `src/utils/storage.ts`, `src/utils/analytics.ts`, paikallisen tilan (`supabase === null`) toiminta

## Surfaces

| Surface | Role |
| :--- | :--- |
| `src/utils/sync.ts` (`pullRemoteDataset`, `pushSyncPlan`) | reads / upserts (`onConflict: 'user_id,id'`) / soft-deletes |
| Supabase Auth | provides `auth.uid()` for RLS |

## See

- Source: [20261206000000_create_reflexion_sync_tables.sql](../../../supabase/migrations/20261206000000_create_reflexion_sync_tables.sql)
- Sync client: [sync.ts](../../../src/utils/sync.ts)
