---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-06
verified_ref: main@0512a55
description: Sovelluskuori (App, Layout, AuthModal), välilehtinavigaatio, toastit ja tyylit
entity: src/App.tsx
---

# NavigationShell (Sovelluskuori, navigaatio & tyylit)

Sovelluksen pääkehys (**Reflexion**): provider-hierarkia (`App.tsx`), suomenkielinen `ViewErrorBoundary`, lazy-ladatut näkymät (`React.lazy` + `Suspense`), URL-hash-reititys (`#dashboard`..`#settings`), responsiivinen desktop-sivupalkki (`ReflexionLogo` + `REFLEXION` ilman alaotsikkoa, korostettu `Kirjaa treeni` -CTA, sis. `Asetukset`-näkymä) + keskitetty mobiilin alapalkki (`[Tilastot] [Tekniikat] [+ Kirjaa] [Ajastin] [Historia]`) ja mobiiliheader (`ReflexionLogo`, synkronointitilapilleri sekä oikean yläkulman `Asetukset`-rataskuvake) (`Layout.tsx`), kirjautumismodaali (`AuthModal.tsx`), vahvistusdialogi (`ConfirmDialog.tsx`) sekä reunaton täysmusta OLED-teema (`#000000` / `#121316` / `#1b1d22`), WCAG AA -kontrastit ja `:focus-visible`-säännöt (`index.css`).

## Why this shape

Sovellus käyttää kevyttä URL-hash-synkronoitua välilehtireititystä (`activeTab: NavTab`) ilman React Routeria, jotta GitHub Pages -alipolku (`/mma-tracker/`) ja PWA-offline-käyttö toimivat ilman 404-reititysongelmia ja selaimen/laitteen Takaisin-painike toimii. Kaikki tyylit ovat yhdessä `src/index.css`-tiedostossa `:root`-muuttujilla.

## Shape

- `NavTab = 'dashboard' | 'log' | 'techniques' | 'timer' | 'history' | 'settings'`
- Provider-järjestys: `AuthProvider` → `TrainingProvider` → `TimerProvider` → `AppContent`
- `AppContent`-tila: `activeTab`, `returnTab`, `editingSession`, `preselect`, `authModalOpen`
- Globaali eräajastimen kelluva minipalkki (`TimerMiniBar`) renderöidään `Layout.tsx`:ssä muilla välilehdillä ajastimen ollessa käynnissä/tauolla
- Toast-ilmoitukset renderöidään `Layout.tsx`:ssä `z-index: 90` -tasolla (mobiilissa yläreunassa headerin alla, hover/focus-tauotus, `X`-sulkunappi ja aikapalkki 7 s Kumoa-toasteille; `role="alert"` virheille)

Citations: `src/App.tsx:12-74`, `src/components/Layout.tsx:20-34`, `src/components/Layout.tsx:45-87`, `src/components/AuthModal.tsx:13-38`, `src/index.css:1-28`

## Connected to

- **owns:** [views](views.md) (renderöi aktiivisen näkymän), `ReflexionLogo`, `AuthModal`, `ConfirmDialog`, `TimerMiniBar`
- **owned-by:** `src/main.tsx` (`#root`)
- **joins:** [auth-session](../sync/auth-session.md), [sync-meta](../sync/sync-meta.md) (näyttää synkronointitilan badgen sivupalkissa ja mobiiliheaderissa)
- **looks-like-but-is-not:** URL-reititin — välilehden vaihto ei muuta selaimen URL-polkua.

## If you change this

- **Hits:** `src/App.tsx`, `src/components/Layout.tsx`, `src/index.css` (uudet välilehdet, navigaationapit tai modal-tyylit)
- **Does not hit:** `src/utils/analytics.ts`, `src/utils/storage.ts`, `src/utils/sync.ts`, `supabase/migrations/`

## Surfaces

| Surface | Role |
| :--- | :--- |
| Käyttäjä (Desktop & Mobile PWA) | navigates tabs, triggers quick-log, opens auth modal, sees toasts |

## See

- Source: [App.tsx](../../../src/App.tsx)
- Layout & Styles: [Layout.tsx](../../../src/components/Layout.tsx), [index.css](../../../src/index.css)
