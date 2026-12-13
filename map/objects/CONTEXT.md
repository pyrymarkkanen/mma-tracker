# Objects — Substantiivikortit

Yksi kortti per ydintyyppi, tietorakenne tai käyttöliittymäkerros. Klusteroitu sen mukaan, miten kehittäjä etsii tietoa.

## Klusterit

| Klusteri | Sisältö | Hakemisto |
| :--- | :--- | :--- |
| **domain** | `Topic`, `Technique`, `TrainingSession`, `AppData`, `defaultSeed` | [domain/_index.md](domain/_index.md) |
| **sync** | `SyncMeta`, Supabase Postgres -taulut + RLS, `AuthContext` | [sync/_index.md](sync/_index.md) |
| **ui** | Sovelluskuori (`App`, `Layout`, `Modal`, `AuthModal`, `index.css`) ja 6 näkymää | [ui/_index.md](ui/_index.md) |

## Päivitys

Kun lisäät tai muutat kortteja, aja juuresta:
`python -I map/_tools/index.py objects/domain objects/sync objects/ui`
