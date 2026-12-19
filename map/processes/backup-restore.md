---
type: process
status: verified
verified_at: 2026-12-06
verified_ref: main@0512a55
description: JSON-varmuuskopion vienti/tuonti, esimerkkidatan lataus ja datan nollaus
consumes: [../objects/domain/app-data.md, ../objects/domain/default-seed.md, ../objects/sync/sync-meta.md]
produces: [../objects/domain/app-data.md, ../objects/sync/sync-meta.md]
---

# backup-restore

Vie koko `AppData`-tilan JSON-tiedostoksi tai korvaa koko paikallisen tietojoukon (JSON-tuonti, esimerkkidata tai nollaus) niin, että myös pilvisynkronointi ymmärtää kadonneet ja uudet kohteet.

## Input → Movement → Output

Syötteenä on joko nykyinen `AppData` (vienti) tai uusi kokonainen `AppData` JSON-tiedostosta / `defaultSeed.ts`:stä (tuonti, demodata, nollaus). Täydessä korvauksessa `validateAppData` tarkistaa skeeman ja `buildMetaAfterFullReplace` luo tombstonet kaikille poistuneille ID:ille sekä tuoreet aikaleimat kaikille uusille/säilyneille ID:ille. Lopputuloksena uusi data tallentuu `localStorage`:en ja synkronoituu pilveen ilman, että vanhat pilvirivit palaavat takaisin.

## Why this shape

Jos JSON-tuonti tai datan nollaus vain korvaisi `AppData`:n päivittämättä `SyncMeta`-tombstoneja, seuraava `sync-cloud`-kierros hakisi vanhat poistetut treenit takaisin pilvestä. `buildMetaAfterFullReplace` tekee täydestä korvauksesta synkronointiturvallisen.

## Steps

1. **Vienti:** `SettingsView.handleExportJson` kutsuu `exportAppDataJson(data, preferences)` ja lataa `reflexion-varmuuskopio-YYYY-MM-DD.json` (sisältäen myös viikkotavoitteen, treenipohjat, ajastinpohjat ja focustekniikat).
2. **Tuonti:** `SettingsView.handleImportFile` lukee tiedoston ja kutsuu `TrainingContext.importData(text, importMode)`, joka ajaa `importAppDataJson` → `validateAppData` (`src/utils/storage.ts:33-156`).
3. **Esimerkkidata / Nollaus:** `loadDemoData()` lataa `createDemoAppData(new Date())`:n dynaamisesti (`import('../data/demoSeed')`) ja `resetData()` kutsuu `createInitialAppData()` (`src/context/TrainingContext.tsx`).
4. Jokainen täysi korvaus kutsuu `commitLocalUpdate` + `buildMetaAfterFullReplace(prevData, prevMeta, nextData, now)` (`src/utils/syncMeta.ts`, uudelleenviety `src/utils/sync.ts`:stä).

## If you change this

- **Hits:** `src/utils/storage.ts`, `src/utils/storage.test.ts`, `src/utils/sync.ts` (`buildMetaAfterFullReplace`), `src/context/TrainingContext.tsx`, `src/views/SettingsView.tsx`
- **Does not hit:** `src/utils/analytics.ts`, `src/context/AuthContext.tsx`

## Surfaces

| Surface | Role |
| :--- | :--- |
| `SettingsView` | Vie JSON, Tuo JSON, Lataa esimerkkidata, Nollaa data (2-vaiheinen vahvistus) |
| `DashboardView` | onboarding-bannerin "Lataa esimerkkidata" -painike |

## See

- Objects: [app-data](../objects/domain/app-data.md), [default-seed](../objects/domain/default-seed.md), [sync-meta](../objects/sync/sync-meta.md)
- Source: [storage.ts](../../src/utils/storage.ts), [sync.ts](../../src/utils/sync.ts), [SettingsView.tsx](../../src/views/SettingsView.tsx)
