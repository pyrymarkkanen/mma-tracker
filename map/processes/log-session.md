---
type: process
status: verified
verified_at: 2026-12-13
verified_ref: redesign/oura-whoop
description: Treenin kirjaaminen, muokkaus tai poisto QuickLog-overlaysta paikalliseen tilaan ja synkronointijonoon
consumes: [../objects/domain/topic.md, ../objects/domain/technique.md, ../objects/ui/views.md]
produces: [../objects/domain/training-session.md, ../objects/domain/app-data.md, ../objects/sync/sync-meta.md]
---

# log-session

Käyttäjä kirjaa uuden treenin, muokkaa olemassa olevaa tai poistaa treenin; muutos päivittää sekä `AppData`:n että `SyncMeta`:n ja käynnistää debounced-pilvisynkronoinnin jos käyttäjä on kirjautunut.

## Input → Movement → Output

Syötteenä on käyttäjän valitsema päivämäärä (`YYYY-MM-DD`), kesto, RPE (1–10), treenityypit, aiheet, tekniikat ja muistiinpanot globaalista `QuickLogView`-liukusheetistä (tai poisto `HistoryView`:sta). `TrainingContext.commitLocalUpdate` generoi ID:n, päivittää `AppData`-tilan sekä `SyncMeta`-aikaleimat/tombstonet ja kasvattaa `mutationVersionRef`-laskuria. Lopputuloksena uusi tila tallentuu heti `localStorage`:en, overlay sulkeutuu jättäen alla olevan välilehden vierityskohdan ennalleen, käyttäjä näkee toast-ilmoituksen ja 600 ms kuluttua ajetaan `syncNow()` kirjautuneena.

## Why this shape

Jos näkymä kirjoittaisi suoraan `localStorage`:en tai ohittaisi `commitLocalUpdate`-funktion, `SyncMeta.sessionUpdatedAt` ja `deletedSessions` jäisivät päivittämättä, jolloin pilvisynkronointi ylikirjoittaisi uudet muutokset tai palauttaisi poistetut treenit. Overlay-sheet puolestaan säilyttää käyttäjän sijainnin missä tahansa välilehdessä ja keskeneräisen luonnoksen 48 h `localStorage`-tallennuksessa.

## Steps

1. Käyttäjä avaa QuickLog-sheetin mistä tahansa välilehdestä (`+ Kirjaa treeni` tai `#log`) ja täyttää lomakkeen `src/views/QuickLogView.tsx` (vaatii vähintään yhden aiheen tai tekniikan; tekniikan valinta lisää sen aiheen automaattisesti `topicIds`-listaan; valinnaiset `Sparrierät`, `Tekniikat` ja `Muistiinpanot & Seuraava fokus` on ryhmitelty avattaviin `.quicklog-disclosure`-osioihin).
2. `QuickLogView` kutsuu `addSession(payload)` tai `updateSession(id, payload)` (`src/context/TrainingContext.tsx:382-466`); poisto kulkee `HistoryView` → `deleteSession(id)` (`src/context/TrainingContext.tsx:468-515`). Muokkaus tilassa `beforeCloseRef` suojaa tallentamattomat muutokset vahvistusdialogilla (`ConfirmDialog`).
3. `commitLocalUpdate` päivittää `dataRef`, `metaRef`, `mutationVersionRef`, `data`- ja `syncMeta`-tilat sekä `mutationTick`-laskurin (`src/context/TrainingContext.tsx:202-230`).
4. `useEffect`-hookit tallentavat `AppData`:n (`reflexion_data_v1`) ja `SyncMeta`:n (`reflexion_sync_meta_v1`) `localStorage`:en (`src/context/TrainingContext.tsx:113-119`).
5. Kirjautuneena 600 ms debounce-ajastin kutsuu `syncNow()` (`src/context/TrainingContext.tsx`), ja `QuickLogView` sulkee overlayn palauttaen alla olevan välilehden hashin (`#today`/`#trends`/`#techniques`/`#timer`/`#history`/`#settings`) (`src/App.tsx`). `preselect`- tai muokkauskirjaus ei ylikirjoita keskeneräistä `localStorage`-luonnosta.

## If you change this

- **Hits:** `src/views/QuickLogView.tsx`, `src/context/TrainingContext.tsx`, `src/types/training.ts`, `src/utils/storage.ts`, `src/utils/sync.ts`
- **Does not hit:** `src/context/AuthContext.tsx`, `src/components/AuthModal.tsx`

## Surfaces

| Surface | Role |
| :--- | :--- |
| `QuickLogView` | luo ja muokkaa treenejä (+ inline-aihe/tekniikka) |
| `HistoryView` | avaa muokkauksen (`onEditSession`) tai poistaa treenin |
| `TrainingContext` | päivittää tilan, `localStorage`:n, toastin ja synkronointijonon |

## See

- Objects: [training-session](../objects/domain/training-session.md), [app-data](../objects/domain/app-data.md), [sync-meta](../objects/sync/sync-meta.md)
- Source: [QuickLogView.tsx](../../src/views/QuickLogView.tsx), [TrainingContext.tsx](../../src/context/TrainingContext.tsx)
