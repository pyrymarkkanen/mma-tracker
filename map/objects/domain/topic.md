---
type: object
cluster: domain
universe: live
status: verified
verified_at: 2026-12-13
verified_ref: redesign/oura-whoop
description: Aihealue tai laji (Topic), johon tekniikat ja treenit ryhmitellään
entity: src/types/training.ts
---

# Topic (Aihealue / Laji)

Harjoittelun aihealue tai laji (`Topic` koodissa, "Aihealue / Laji" käyttöliittymässä, `public.topics` tietokannassa).

## Why this shape

Aihealue erottaa MMA-osa-alueet (`category: 'mma'`) muusta urheilusta (`category: 'other'`) ja kantaa värikoodin (`color`), jota käytetään badgeissa, pillereissä ja kaavioissa. Kiinteät oletus-ID:t (`topic-boxing` jne.) mahdollistavat deterministisen viittauksen oletustekniikoista ja demotreeneistä.

## Shape

- `id: string`, `name: string`, `color: string`, `category: 'mma' | 'other'`
- Väripaletti: `TOPIC_COLOR_PRESETS` (10 hex-väriä)
- Tallennusjärjestys säilytetään pilvessä `sort_order`-kentällä (`RemoteTopicRow`)

Citations: `src/types/training.ts:7-14`, `src/types/training.ts:152-177`, `src/utils/sync.ts:33-42`

## Connected to

- **owns:** [technique](technique.md) (aiheen poisto voi joko siirtää tekniikat toiseen aiheeseen tai poistaa ne kaskadina vahvistusdialogin kautta)
- **owned-by:** [app-data](app-data.md)
- **joins:** [training-session](training-session.md) (`topicIds[]`; aiheen poisto siivoaa ID:n treenien `topicIds`-taulukosta), [supabase-tables](../sync/supabase-tables.md) (`public.topics`)
- **looks-like-but-is-not:** `SessionType` (`src/types/training.ts:1`) — `SessionType` kuvaa harjoituksen muotoa (tekniikka/drilli/sparri/fysiikka), ei lajia tai osa-aluetta.

## If you change this

- **Hits:** `src/types/training.ts`, `src/utils/storage.ts` (`validateAppData`), `src/utils/sync.ts` (`RemoteTopicRow`, `sanitizeTopicFromRemote`, `toRemote`), `supabase/migrations/`, `src/data/defaultSeed.ts` (`DEFAULT_TOPICS`), `src/context/TrainingContext.tsx` (`addTopic`, `deleteTopic`), `src/views/QuickLogView.tsx`, `src/views/TechniquesView.tsx`
- **Does not hit:** `src/context/AuthContext.tsx`, `src/components/ActivityHeatmap.tsx` (heatmap laskee vain päivittäisen keston × RPE:n, ei aiheita)

## Surfaces

| Surface | Role |
| :--- | :--- |
| `TrainingContext` | reads / writes (`addTopic`, `updateTopic`, `deleteTopic`) |
| `QuickLogView`, `TechniquesView` | reads / writes |
| `DashboardView`, `TrendsPanel`, `HistoryView` | reads (tutkakaavio/jakauma, suodatus, badget) |

## See

- Source: [training.ts](../../../src/types/training.ts)
- Storage & Sync: [storage.ts](../../../src/utils/storage.ts), [sync.ts](../../../src/utils/sync.ts)
