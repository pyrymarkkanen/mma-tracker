# Effects — Muutosvaikutushakemisto

Katalogi muutosten suunnitteluun: "jos olet muuttamassa X:ää, avaa nämä kortit ensin." Tarkat vaikutusketjut (`Hits` / `Does not hit`) elävät korteissa — älä kopioi niitä tänne.

## Jos muutat tätä → avaa nämä kortit

| Muutettava asia | Avaa ensin |
| :--- | :--- |
| Kenttä `Topic`-, `Technique`- tai `TrainingSession`-tyyppiin | [topic](../objects/domain/topic.md) / [technique](../objects/domain/technique.md) / [training-session](../objects/domain/training-session.md) + [app-data](../objects/domain/app-data.md) + [supabase-tables](../objects/sync/supabase-tables.md) |
| Treenin kirjaus-, muokkaus- tai poistolomake | [log-session](../processes/log-session.md) + [training-session](../objects/domain/training-session.md) |
| Oletusaiheet, oletustekniikat tai esimerkkidata | [default-seed](../objects/domain/default-seed.md) + [sync-meta](../objects/sync/sync-meta.md) |
| Pilvisynkronointi, LWW-yhdistäminen tai offline-jono | [sync-cloud](../processes/sync-cloud.md) + [sync-meta](../objects/sync/sync-meta.md) + [supabase-tables](../objects/sync/supabase-tables.md) |
| Kirjautuminen, rekisteröityminen tai Supabase-envit | [auth-session](../objects/sync/auth-session.md) + [navigation-shell](../objects/ui/navigation-shell.md) |
| JSON-varmuuskopiointi, tuonti tai datan nollaus | [backup-restore](../processes/backup-restore.md) + [app-data](../objects/domain/app-data.md) |
| KPI-luvut, viikkoputki, heatmap, kaaviot tai ruostumiskynnys | [compute-analytics](../processes/compute-analytics.md) + [views](../objects/ui/views.md) |
| Välilehdet, navigaatio, toastit tai CSS-teema | [navigation-shell](../objects/ui/navigation-shell.md) + [views](../objects/ui/views.md) |
| Eräajastin, ajastinpohjat tai ääniefektit | [views](../objects/ui/views.md) + [navigation-shell](../objects/ui/navigation-shell.md) + `src/context/TimerContext.tsx` + `src/utils/timerAudio.ts` + `src/utils/preferences.ts` |
| Salitila, saliliikkeet, rutiinit tai voimatrendit | [views](../objects/ui/views.md) + [navigation-shell](../objects/ui/navigation-shell.md) + [training-session](../objects/domain/training-session.md) + [compute-analytics](../processes/compute-analytics.md) + `src/context/GymWorkoutContext.tsx` + `src/types/gym.ts` + `src/data/gymExercises.ts` + `src/utils/gymAnalytics.ts` |
| GitHub Pages -julkaisu tai PWA-asetukset | [auth-session](../objects/sync/auth-session.md) (`BASE_URL` / envit) + `vite.config.ts` + `.github/workflows/deploy.yml` |

## Ulkoiset kuluttajat (backwards walk)

- Ei tunnettuja ulkoisia repoja, skriptejä tai ajastettuja työtehtäviä, jotka kovakoodaisivat polkuja tämän kansion sisälle (varmistettu omistajalta 2026-12-06).
