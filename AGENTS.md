# Reflexion (`mma-tracker`)

Suomenkielinen, offline-first PWA-sovellus MMA- ja urheilutreenien seurantaan (React 18, TypeScript, Vite 6, omat SVG-kaaviot `SvgCharts.tsx`, valinnainen Supabase-pilvisynkronointi).

## Mistä mikäkin löytyy

| Kohde | Mitä sisältää |
| :--- | :--- |
| [map/AGENTS.md](map/AGENTS.md) | System map -katalogi: substantiivit, prosessit, nimitörmäykset |
| [map/effects/CONTEXT.md](map/effects/CONTEXT.md) | Muutosvaikutushakemisto: mitä kortteja avata ennen muutosta |
| `src/` | React-sovellus (`types/`, `data/`, `lib/`, `context/`, `hooks/`, `utils/`, `components/`, `views/`, `assets/`) |
| `supabase/migrations/` | Postgres-skeema ja RLS-käytännöt pilvisynkronoinnille |
| `.github/workflows/deploy.yml` | Testaus- ja GitHub Pages -julkaisuputki (`/mma-tracker/`) |

## Reititys tehtävän mukaan

| Jos tehtävä on | Mene tänne |
| :--- | :--- |
| Ymmärrä jokin tyyppi, taulu tai näkymä | [map/AGENTS.md](map/AGENTS.md) |
| Suunnittele muutos tai tarkista mitä se rikkoo | [map/effects/CONTEXT.md](map/effects/CONTEXT.md) |
| Lisää kenttä tietomalliin / synkronointiin | [map/effects/CONTEXT.md](map/effects/CONTEXT.md) → `domain/` + `sync/` |
| Korjaa laskentaa, heatmapia tai päivämääriä | [compute-analytics](map/processes/compute-analytics.md) |
| Ymmärrä kirjautuminen tai offline-synkronointi | [sync-cloud](map/processes/sync-cloud.md) |
| Muokkaa eräajastinta, esiasetuksia tai ääniefektejä | [views](map/objects/ui/views.md) + `src/context/TimerContext.tsx` + `src/utils/timerAudio.ts` |
| Muokkaa salitilaa, saliliikkeitä, rutiineja tai voimatrendejä | [views](map/objects/ui/views.md) + `src/context/GymWorkoutContext.tsx` + `src/utils/gymAnalytics.ts` |
| Muokkaa navigaatiota, modaaleja tai ulkoasua (CSS-teema) | [navigation-shell](map/objects/ui/navigation-shell.md) + [views](map/objects/ui/views.md) |

## Komennot ja tarkistukset

- Kehitys: `npm run dev`
- Yksikkötestit: `npm test`
- Tyyppitarkistus + käännös: `npm run build` (GitHub Pages: `npm run build:gh-pages`)
- Kartan linkkitarkistus: `python -I map/_tools/links.py .`

## Keskeiset säännöt

1. Päivämäärät paikallisina `YYYY-MM-DD`-muodossa vain `toISODate()` / `parseISODate()` -funktioilla (`src/utils/analytics.ts`).
2. Kaikki pysyvät datamutaatiot `TrainingContext`:n `commitLocalUpdate`-polun kautta, jotta `SyncMeta` pysyy synkassa.
3. Sovelluksen on toimittava myös ilman Supabase-ympäristömuuttujia (`!isSupabaseConfigured` / `await getSupabase() === null`).
4. Käyttöliittymän kieli on suomi (`fi`) ja tyylit keskitetysti `src/index.css`-tiedostossa.
5. Päivitä `map/`-kortit ja aja `python -I map/_tools/index.py objects/domain objects/sync objects/ui processes` sekä `python -I map/_tools/links.py .`, kun arkkitehtuuri muuttuu.
