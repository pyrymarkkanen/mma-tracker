---
type: object
cluster: sync
universe: live
status: verified
verified_at: 2026-12-26
verified_ref: debug-audit-2026-12-26
description: Supabase-asiakas (src/lib/supabase.ts) ja autentikaatiokonteksti (AuthContext)
entity: src/context/AuthContext.tsx
---

# AuthSession (Supabase-asiakas & autentikaatio)

Hallinnoi valinnaista Supabase-yhteyttä (`src/lib/supabase.ts`) ja käyttäjän kirjautumistilaa (`AuthContext`: `user`, `session`, `isConfigured`, `signIn`, `signUp`, `signOut`).

## Why this shape

Sovelluksen on toimittava 100 % paikallisesti ilman ympäristömuuttujia. Siksi `isSupabaseConfigured` on synkroninen ympäristömuuttujatarkistus ja `getSupabase(): Promise<SupabaseClient | null>` lataa `@supabase/supabase-js`-asiakkaan dynaamisesti vasta tarvittaessa (välimuistitettu singleton). Virheilmoitukset käännetään keskitetysti suomeksi (`translateAuthError`).

## Shape

- Env-muuttujat: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (`src/vite-env.d.ts:3-6`, `.env.example`)
- `isSupabaseConfigured: boolean`, `getSupabase: () => Promise<SupabaseClient | null>`
- `AuthContextValue`: `user`, `session`, `authLoading`, `isConfigured`, `signIn`, `signUp`, `resetPassword`, `signOut`
- `signOut` tarkistaa Supabasen virheen, palaa tarvittaessa `scope: 'local'` -uloskirjautumiseen ja tyhjentää React-istunnon (`setSession(null)`) aina `finally`-lohkossa.

Citations: `src/lib/supabase.ts:3-16`, `src/context/AuthContext.tsx:10-46`, `src/context/AuthContext.tsx:48-149`

## Connected to

- **owns:** Supabase Auth -istunnon (`persistSession: true`, `autoRefreshToken: true`)
- **owned-by:** `<App />` (`src/App.tsx:68-74`, uloin provider)
- **joins:** `TrainingProvider` (reagoi `user`-muutokseen käynnistämällä synkronoinnin tai tyhjentämällä välimuistin tilin vaihtuessa, `src/context/TrainingContext.tsx:221-240`), [navigation-shell](../ui/navigation-shell.md) (`AuthModal`)
- **looks-like-but-is-not:** `TrainingSession` — `AuthContext`:n `session` on Supabasen JWT-kirjautumisistunto, ei treenimerkintä.

## If you change this

- **Hits:** `src/lib/supabase.ts`, `src/context/AuthContext.tsx`, `src/components/AuthModal.tsx`, `src/components/Layout.tsx`, `src/views/HistoryView.tsx`, `src/views/SettingsView.tsx`, `src/context/TrainingContext.tsx`, `.github/workflows/deploy.yml` (env-muuttujat)
- **Does not hit:** `src/utils/analytics.ts`, `src/utils/storage.ts`, `src/views/DashboardView.tsx`, `src/views/QuickLogView.tsx`, `src/views/TechniquesView.tsx`

## Surfaces

| Surface | Role |
| :--- | :--- |
| `AuthModal` | writes (`signIn`, `signUp`, `resetPassword`) |
| `HistoryView` | reads (`user`) |
| `SettingsView` | reads (`user`, `isConfigured`), writes (`signOut`) |
| `Layout`, `TrainingContext` | reads (`user`, `isConfigured`) |

## See

- Source: [AuthContext.tsx](../../../src/context/AuthContext.tsx)
- Client: [supabase.ts](../../../src/lib/supabase.ts)
