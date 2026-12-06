# System Map Schema

Suljettu korttiskeema `mma-tracker`-repon System mapille.

## Korttityypit

| `type` | Sijainti | Malli | Pakolliset frontmatter-kentät |
| :--- | :--- | :--- | :--- |
| `object` | `objects/<cluster>/<slug>.md` | `../_templates/object.md` | `type`, `cluster`, `universe`, `status`, `description`, `entity` (+ `verified_at`, `verified_ref` kun `status: verified`) |
| `process` | `processes/<slug>.md` | `../_templates/process.md` | `type`, `status`, `description`, `consumes`, `produces` (+ `verified_at`, `verified_ref` kun `status: verified`) |

## Nimeäminen

- Tiedostonimet: `kebab-case.md` (esim. `training-session.md`, `sync-cloud.md`).
- Ensimmäinen otsikko (`# ...`) nimeää kortin selkeästi.
- Linkit ovat aina suhteellisia polkuja.

## Varmennussäännöt (`status`)

- `stub`: Vain otsikko/frontmatter; sisältöä ei ole vielä tarkistettu.
- `verified`: Väitteet ja riviviittaukset (`path:line`) tarkistettu lähdekoodista; vaatii `verified_at` (YYYY-MM-DD) ja `verified_ref` (haara + lyhyt commit-hash).
- `stale`: Lähdekoodi on muuttunut varmennuksen jälkeen; tarkista lähdekoodi ennen luottamista.

## Klusterit (`objects/`)

- `domain`: Ydintietomalli, paikallinen tallennus ja oletusdata.
- `sync`: Pilvisynkronointi, metadata, Supabase-taulut ja autentikaatio.
- `ui`: Sovelluskuori, navigaatio ja näkymät.
