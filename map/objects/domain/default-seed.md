---
type: object
cluster: domain
universe: live
status: verified
verified_at: 2026-12-13
verified_ref: redesign/oura-whoop
description: Deterministiset oletusaiheet, tekniikat (positioilla ja Gameplan-ketjuilla) ja 26 esimerkkiharjoituksen demodata
entity: src/data/defaultSeed.ts
---

# defaultSeed (Oletus- ja esimerkkidata)

Tarjoaa sovelluksen aloituspohjan (`createInitialAppData`) sekä laiskasti ladattavan esimerkkidatan (`createDemoAppData` tiedostossa `src/data/demoSeed.ts`, uudelleenviety `defaultSeed.ts`:stä), jossa osa tekniikoista on tarkoituksella yli 21 päivää tauolla ja sparrimerkinnät sisältävät erämäärät (`sparringRounds`, `roundDurationMinutes`).

## Why this shape

Oletusaiheilla (`topic-boxing` jne.) ja -tekniikoilla (`tech-jab` jne.) on **deterministiset ID:t**, jotta uusi laite tunnistaa samat oletuskohteet pilvisynkronoinnissa. Koska näillä oletuskohteilla ei ole paikallista muokkausaikaleimaa, synkronointimoottori antaa niille `SEED_EPOCH` (`1970-01-01T00:00:00.000Z`), jottei uusi laite koskaan ylikirjoita käyttäjän pilvessä tekemiä muokkauksia tai poistoja.

## Shape

- `DEFAULT_TOPICS`: 7 aihetta (6 `mma`, 1 `other`)
- `DEFAULT_TECHNIQUES`: 28 tekniikkaa (sisältäen `positionTag`- ja `relatedTechniqueIds`-esimerkkiketjuja)
- `createInitialAppData()`: oletusaiheet + oletustekniikat + tyhjä `sessions: []`
- `createDemoAppData(referenceDate)` (`src/data/demoSeed.ts`, re-export `defaultSeed.ts`:stä): luo esimerkkidatan dynaamisella `import()`-latauksella suhteessa `referenceDate`-päivään

Citations: `src/data/defaultSeed.ts:4-12`, `src/data/defaultSeed.ts:16-252`, `src/data/defaultSeed.ts:254-261`, `src/data/defaultSeed.ts:273-535`

## Connected to

- **owns:** ei omista ajonaikaista tilaa
- **owned-by:** [app-data](app-data.md) (alkuarvo ja nollaus)
- **joins:** [supabase-tables](../sync/supabase-tables.md) (komposiittiavain `(user_id, id)` on olemassa juuri näiden determinististen ID:iden takia), [sync-meta](../sync/sync-meta.md) (`SEED_EPOCH`)
- **looks-like-but-is-not:** käyttäjän luomat kohteet — niille generoidaan satunnainen UUID (`generateId` tiedostossa `src/context/TrainingContext.tsx:79-84`).

## If you change this

- **Hits:** `src/utils/analytics.test.ts`, `src/utils/storage.test.ts`, `src/utils/sync.test.ts`, `src/context/TrainingContext.tsx` (toast käyttää dynaamisesti `nextData.sessions.length`-lukua)
- **Does not hit:** olemassa olevien käyttäjien jo tallennettu `localStorage`-data tai pilvidata (ellei käyttäjä paina "Nollaa data" tai "Lataa esimerkkidata")

## Surfaces

| Surface | Role |
| :--- | :--- |
| `storage.ts` (`loadAppData`) | reads (`createInitialAppData` ensikäynnistyksessä) |
| `TrainingContext` | reads (`loadDemoData`, `resetData`, tilin vaihto) |
| `DashboardView`, `SettingsView` | triggers `loadDemoData` / `resetData` |

## See

- Source: [defaultSeed.ts](../../../src/data/defaultSeed.ts)
