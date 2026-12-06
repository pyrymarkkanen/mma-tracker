---
type: object
cluster: sync
universe: live
status: verified
verified_at: 2026-12-06
verified_ref: main@0512a55
description: Supabase Postgres -taulut (topics, techniques, training_sessions), komposiittiavaimet ja RLS
entity: supabase/migrations/20261206000000_create_matlog_sync_tables.sql
---

# Supabase Tables (Pilvitietokanta & RLS)

Kolme normalisoitua Postgres-taulua (`public.topics`, `public.techniques`, `public.training_sessions`), jotka tallentavat kirjautuneiden käyttäjien datan pilveen käyttäjäkohtaisella Row Level Security -suojauksella.

## Why this shape

Pääavain on komposiitti `(user_id, id)` eikä pelkkä `id`, koska oletusaiheilla ja -tekniikoilla (`topic-boxing`, `tech-jab`) on samat deterministiset ID:t kaikilla käyttäjillä. Poistot tehdään soft-deletenä (`deleted_at timestamptz`), jotta muut laitteet näkevät poiston seuraavassa synkronoinnissa. `anon`-roolilta on peruttu kaikki oikeudet.

## Shape

- `public.topics`: PK `(user_id, id)`, `name`, `color`, `category` (`'mma' | 'other'`), `sort_order`, `updated_at`, `deleted_at`
- `public.techniques`: PK `(user_id, id)`, `name`, `topic_id`, `proficiency`, `notes`, `video_url`, `position_tag`, `related_technique_ids[]`, `created_at`, `updated_at`, `deleted_at`
- `public.training_sessions`: PK `(user_id, id)`, `date`, `duration_minutes > 0`, `rpe` (1..10), `session_types[]`, `topic_ids[]`, `technique_ids[]`, `notes`, `sparring_rounds`, `round_duration_minutes`, `created_at`, `updated_at`, `deleted_at`
- RLS: `select/insert/update/delete` vain `authenticated`-roolille ehdolla `(select auth.uid()) = user_id`

Citations: `supabase/migrations/20261206000000_create_matlog_sync_tables.sql:4-43`, `supabase/migrations/20261206000000_create_matlog_sync_tables.sql:52-113`, `supabase/migrations/20261207000000_extend_techniques_and_sessions.sql`

## Connected to

- **owns:** pilvikopion entiteeteistä [topic](../domain/topic.md), [technique](../domain/technique.md), [training-session](../domain/training-session.md)
- **owned-by:** Supabase `auth.users` (`user_id uuid references auth.users(id) on delete cascade`)
- **joins:** [sync-meta](sync-meta.md), [auth-session](auth-session.md)
- **looks-like-but-is-not:** `localStorage` (`matlog_data_v1`) — paikallinen data on camelCase-JSON, kun taas Postgres-taulut ovat snake_case-rivejä ilman `version`-kenttää.

## If you change this

- **Hits:** `supabase/migrations/` (uusi migraatio), `src/utils/sync.ts` (`Remote*Row`, `sanitize*FromRemote`, `toRemote`, `pushSyncPlan`), `src/utils/sync.test.ts`
- **Does not hit:** `src/utils/storage.ts`, `src/utils/analytics.ts`, paikallisen tilan (`supabase === null`) toiminta

## Surfaces

| Surface | Role |
| :--- | :--- |
| `src/utils/sync.ts` (`pullRemoteDataset`, `pushSyncPlan`) | reads / upserts (`onConflict: 'user_id,id'`) / soft-deletes |
| Supabase Auth | provides `auth.uid()` for RLS |

## See

- Source: [20261206000000_create_matlog_sync_tables.sql](../../../supabase/migrations/20261206000000_create_matlog_sync_tables.sql)
- Sync client: [sync.ts](../../../src/utils/sync.ts)
