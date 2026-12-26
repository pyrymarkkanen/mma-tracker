---
type: process
status: verified
verified_at: 2026-12-26
verified_ref: debug-audit-2026-12-26
description: Offline-first kaksisuuntainen pilvisynkronointi Supabasen kanssa (pull -> LWW merge -> push)
consumes: [../objects/domain/app-data.md, ../objects/sync/sync-meta.md, ../objects/sync/auth-session.md, ../objects/sync/supabase-tables.md]
produces: [../objects/domain/app-data.md, ../objects/sync/sync-meta.md, ../objects/sync/supabase-tables.md]
---

# sync-cloud

Synkronoi paikallisen `AppData`:n ja `SyncMeta`:n Supabase Postgres -taulujen kanssa Last-Write-Wins (LWW) -yhdistämisellä ja soft-delete-tombstoneilla.

## Input → Movement → Output

Syötteenä on paikallinen `AppData`, paikallinen `SyncMeta` sekä aktiivinen `user.id`. Moottori hakee kaikki käyttäjän rivit Supabasesta, yhdistää ne kohdekohtaisesti aikaleimojen perusteella (`SEED_EPOCH` oletusdatalle ilman paikallista muokkausta) ja lähettää uudemmat paikalliset kohteet upsertina sekä uudemmat paikalliset poistot `deleted_at`-päivityksinä. Lopputuloksena yhdistetty data ja puhdistettu `SyncMeta` (`hasPendingChanges: false`) korvaavat paikallisen tilan, ellei synkronoinnin aikana tapahtunut uutta paikallista mutaatiota.

## Why this shape

`mutationVersionRef` estää kilpatilanteen, jossa kesken verkkopyynnön tehty paikallinen muokkaus ylikirjoittuisi vanhentuneella pull-tuloksella — sen sijaan asetetaan `resyncQueuedRef = true` ja ajetaan uusi kierros heti perään. Tilin vaihtuessa (`lastSyncedUserId !== user.id`) paikallinen välimuisti nollataan ennen synkronointia, jotta edellisen käyttäjän treenit eivät yhdisty väärään tiliin.

## Steps

1. Laukaistaan kirjautuessa (`TrainingContext.tsx:221-240`), 600 ms mutaatiodebouncella (`243-255`), verkon palatessa (`online`), välilehden aktivoituessa ≥ 15 s tauon jälkeen (`258-290`) tai manuaalisesti `syncNow()`-napista.
2. Jos `!supabase || !user`, tilaksi jää `'local'`; jos `navigator.onLine === false`, tilaksi tulee `'offline'` (`TrainingContext.tsx:154-170`).
3. `pullRemoteDataset` hakee rinnakkain `topics`, `techniques`, `training_sessions` (inkrementaalisessa delta-haussa palvelimen `synced_at`-vesileimalla `.gte('synced_at', watermark)` 60 s kellovaralla; jos kantaan ei ole vielä ajettu `20261223000000_add_server_synced_at.sql` -migraatiota, pudotaan automaattisesti täyshakuun ja merkitään `'server_synced_at'`-varoitus) sekä `user_preferences`-rivin (`fetchRemotePreferences`, fallback puuttuvalle taululle).
4. `mergeAppDataWithRemote` yhdistää jokaisen kokoelman `mergeEntityCollection`-funktiolla sekä `user_preferences`-asetukset LWW-periaatteella (`src/utils/sync.ts`): delta-haussa muuttumattomat paikalliset rivit säilytetään työntämättä niitä turhaan takaisin, tasatunneilla (`localMs === remoteMs`) paikalliset kentät säilytetään ja mahdollisesti puuttuneet sarakkeet (sekä saliasetukset että laajennetut oletusasetukset) backfillataan migraation jälkeen, ja puuttuvien pilvisarakkeiden (`undefined`) paikalliset kentät (kuten `stanceAware`/`stances` ja `gymWorkout`) säilytetään.
5. `pushSyncPlan` ajaa kaikkien neljän toisistaan riippumattoman taulun upsertit rinnakkain (`Promise.all`, 200 rivin erissä, `onConflict: 'user_id,id'`, taaksepäin yhteensopivalla sarake-/taulu-fallbackilla ja `WeakMap<SupabaseClient, ...>`-välimuistitetuilla skeemavihjeillä, jotka nollataan `forceFull`-täyssynkronoinnissa) sekä niputetut soft-deletet rinnakkain (`applySoftDeletes` `.in('id', chunk)`).
6. Jos `mutationVersionRef` ei muuttunut pyynnön aikana, `TrainingContext` sitoo yhdistetyn datan ja asettaa `syncStatus = 'synced'` (`TrainingContext.tsx:191-200`).

## If you change this

- **Hits:** `src/utils/sync.ts`, `src/utils/sync.test.ts`, `src/context/TrainingContext.tsx`, `supabase/migrations/`
- **Does not hit:** `src/utils/analytics.ts`, `src/views/DashboardView.tsx`, `src/views/QuickLogView.tsx`

## Surfaces

| Surface | Role |
| :--- | :--- |
| `TrainingContext` | orkestroi laukaisimet, jonotuksen ja virhetilat |
| `src/utils/sync.ts` | suorittaa pull-, LWW-merge- ja push-vaiheet |
| `Layout`, `HistoryView`, `SettingsView` | näyttää synkronoinnin tilan ja manuaalisen "Synkronoi nyt" -napin (`SettingsView` tukee myös `forceFull`-täyssynkronointia) |

## See

- Objects: [sync-meta](../objects/sync/sync-meta.md), [supabase-tables](../objects/sync/supabase-tables.md), [auth-session](../objects/sync/auth-session.md)
- Source: [sync.ts](../../src/utils/sync.ts), [sync.test.ts](../../src/utils/sync.test.ts), [TrainingContext.tsx](../../src/context/TrainingContext.tsx)
