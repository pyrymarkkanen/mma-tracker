---
type: object
cluster: sync
universe: live
status: verified
verified_at: 2026-12-26
verified_ref: debug-audit-2026-12-26
description: Paikallinen synkronointimetadata (SyncMeta), aikaleimat ja tombstone-poistot
entity: src/utils/sync.ts
---

# SyncMeta (Synkronointimetadata & tombstonet)

Paikallisesti `localStorage`-avaimella `reflexion_sync_meta_v1` säilytettävä kirjanpito jokaisen kohteen viimeisimmästä muokkausajasta, poistetuista kohteista (tombstones) ja edellisestä synkronoidusta käyttäjästä.

## Why this shape

`AppData` pidetään puhtaana JSON-varmuuskopioskeemana ilman synkronointimetadataa. Erillinen `SyncMeta` mahdollistaa Last-Write-Wins (LWW) -yhdistämisen, offline-poistojen välittämisen pilveen (`deleted*`-tombstonet) sekä tilin vaihtumisen tunnistamisen (`lastSyncedUserId`), jolloin toisen käyttäjän välimuisti ei vuoda uudelle tilille.

## Shape

- `SYNC_META_KEY = 'reflexion_sync_meta_v1'`, `SEED_EPOCH = '1970-01-01T00:00:00.000Z'`
- `topicUpdatedAt`, `techniqueUpdatedAt`, `sessionUpdatedAt`: `Record<string, string>`
- `deletedTopics`, `deletedTechniques`, `deletedSessions`: `Record<string, string>`
- `preferencesUpdatedAt: string | null`, `hasPendingChanges: boolean`, `lastSyncedAt: string | null`, `lastSyncedUserId: string | null`, `lastServerSyncedAt: string | null`, `lastSignedInUserId: string | null`
- `SyncStatus`: `'local' | 'syncing' | 'synced' | 'offline' | 'error'`
- `SyncSchemaFallback` (`src/utils/syncMeta.ts`): `'technique_stances' | 'technique_extended' | 'session_gym' | 'session_learning' | 'session_extended' | 'preferences_extended' | 'preferences_gym' | 'preferences_table' | 'server_synced_at'`

Citations: `src/utils/syncMeta.ts:1-27`, `src/utils/sync.ts:42-68`

## Connected to

- **owns:** ei omista domaintietoja; kuvaa metatietoa [app-data](../domain/app-data.md):n kohteista
- **owned-by:** `TrainingProvider` (`src/context/TrainingContext.tsx:94`, `src/context/TrainingContext.tsx:117-119`, `src/context/TrainingContext.tsx:134-152`)
- **joins:** [supabase-tables](supabase-tables.md), [auth-session](auth-session.md) (`lastSyncedUserId` vertailu `user.id`:hen rivillä `src/context/TrainingContext.tsx:229`)
- **looks-like-but-is-not:** `AppData` (`reflexion_data_v1`) — `SyncMeta` ei kuulu JSON-varmuuskopioon, vaan lasketaan uudelleen `buildMetaAfterFullReplace`-funktiolla tuonnin/nollauksen yhteydessä.

## If you change this

- **Hits:** `src/utils/sync.ts`, `src/utils/sync.test.ts`, `src/context/TrainingContext.tsx` (jokainen `commitLocalUpdate`-kutsu)
- **Does not hit:** `src/utils/storage.ts`, `src/utils/analytics.ts`, `supabase/migrations/`

## Surfaces

| Surface | Role |
| :--- | :--- |
| `TrainingContext` | reads / writes (joka mutaatio ja synkronointikierros) |
| `Layout`, `HistoryView`, `SettingsView` | reads (`syncStatus`, `lastSyncedAt`, `hasPendingChanges`, `syncError`) |

## See

- Source: [sync.ts](../../../src/utils/sync.ts)
- Process: [sync-cloud](../../processes/sync-cloud.md), [backup-restore](../../processes/backup-restore.md)
