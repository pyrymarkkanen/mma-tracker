---
type: object
cluster: domain
universe: live
status: verified
verified_at: 2026-12-13
verified_ref: redesign/oura-whoop
description: Yksittäinen tekniikka (Technique) taitotasoineen ja muistiinpanoineen
entity: src/types/training.ts
---

# Technique (Tekniikka)

Yksittäinen kamppailu- tai harjoittelutekniikka (`Technique` koodissa, "Tekniikka" käyttöliittymässä, `public.techniques` tietokannassa), joka kuuluu yhteen `Topic`-aihealueeseen.

## Why this shape

Tekniikalla on nelitasoinen taitotaso (`ProficiencyLevel`) ja vapaa muistiinpanokenttä (`notes`), jotta käyttäjä voi seurata sekä osaamisen kehittymistä että avainpointteja. "Ruostumassa"-tila (`isRusty`) ei ole tallennettu kenttä, vaan se lasketaan dynaamisesti treenihistoriasta (`getTechniqueStats`).

## Shape

- `id: string`, `name: string`, `topicId: string`, `proficiency: ProficiencyLevel`, `notes: string`, `createdAt: string`
- Valinnaiset Gameplan-kentät: `videoUrl?: string` (vain `http(s)`), `positionTag?: string`, `relatedTechniqueIds?: string[]`
- Valinnainen asentoerottelu (`Stance = 'orthodox' | 'southpaw'`): `stanceAware?: boolean`, `stances?: Record<Stance, { proficiency: ProficiencyLevel; notes: string; relatedTechniqueIds?: string[] }>` (kun `stanceAware` on päällä, `orthodox`-haara peilataan myös juuritason kenttiin yhteensopivuuden vuoksi; `src/utils/stance.ts`)
- `ProficiencyLevel`: `'learning' | 'drilling' | 'sparring_ready' | 'go_to'`
- Sanakirjat: `PROFICIENCY_LABELS` (`Aloittelija`, `Keskiverto`, `Edistynyt`, `Eliitti`), `PROFICIENCY_ORDER` (0..3), `STANCE_LABELS` (`Orthodox`, `Southpaw`)

Citations: `src/types/training.ts:3-36`, `src/types/training.ts:138-150`, `src/utils/stance.ts`

## Connected to

- **owns:** ei omista muita entiteettejä
- **owned-by:** [topic](topic.md) (`topicId`), [app-data](app-data.md)
- **joins:** [training-session](training-session.md) (`techniqueIds[]`; tekniikan poisto siivoaa ID:n treeneistä, `src/context/TrainingContext.tsx:748`), [supabase-tables](../sync/supabase-tables.md) (`public.techniques`)
- **looks-like-but-is-not:** `TechniqueStat` (`src/utils/analytics.ts:292-301`) — johdettu analytiikkaolio (harjoittelukerrat, `daysSinceLastPracticed`, `isRusty`), ei tallenneta levylle.

## If you change this

- **Hits:** `src/types/training.ts`, `src/utils/stance.ts`, `src/utils/storage.ts` (`validateAppData`), `src/utils/sync.ts` (`RemoteTechniqueRow`, `sanitizeTechniqueFromRemote`, `toRemote`), `supabase/migrations/`, `src/data/defaultSeed.ts` (`DEFAULT_TECHNIQUES`), `src/context/TrainingContext.tsx` (`addTechnique`, `updateTechnique`, `deleteTechnique`), `src/views/TechniquesView.tsx`, `src/views/QuickLogView.tsx`
- **Does not hit:** `src/components/ActivityHeatmap.tsx`, `src/utils/analytics.ts` (`calculateKpis`, `getWeeklyLoadTrend`)

## Surfaces

| Surface | Role |
| :--- | :--- |
| `TrainingContext` | reads / writes (`addTechnique`, `updateTechnique`, `deleteTechnique`) |
| `TechniquesView`, `TechniqueDetailModal` | reads / writes (luonti, täysi muokkaus, Gameplan-ketjutus, videolinkit, debouncetettu muistiinpano, Kumoa-poisto) |
| `QuickLogView` | reads / writes (valinta treeniin, inline-lisäys) |
| `TrendsPanel` / `TechniqueOverviewCard`, `SmartInsightsSection`, `HistoryView` | reads (`Eniten harjoitellut` / `Ruostumassa` / `Kokeilematta` -välilehdet, nostot, treenikorttien tekniikkalista) |

## See

- Source: [training.ts](../../../src/types/training.ts)
- Context CRUD: [TrainingContext.tsx](../../../src/context/TrainingContext.tsx)
