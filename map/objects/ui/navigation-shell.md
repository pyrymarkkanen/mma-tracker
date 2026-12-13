---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-13
verified_ref: redesign/oura-whoop
description: Sovelluskuori (App, Layout, Modal, AuthModal), 4 välilehteä + QuickLog-overlay, toastit ja biometriset väritokenit
entity: src/App.tsx
---

# NavigationShell (Sovelluskuori, navigaatio & tyylit)

Sovelluksen pääkehys (**Reflexion**): provider-hierarkia (`App.tsx`), näkymäkohtaisesti nollautuva `ViewErrorBoundary key={activeTab}`, lazy-ladatut näkymät (`React.lazy` + `Suspense` ja `ViewSkeleton`), URL-hash-reititys (`#today` / `#trends` / `#techniques` / `#timer` / `#history` / `#settings` ja takautuvasti yhteensopiva `#dashboard` sekä globaali `#log`-overlay), ohut `220px` desktop-sivupalkki (`ReflexionLogo` + `REFLEXION`, hopeavalkoinen `+ Kirjaa treeni` -toimintopainike, 4 päävälilehteä `Tänään`, `Tekniikat`, `Ajastin`, `Historia`, alareunan `Asetukset` ja rauhallinen `.sidebar-footer-quiet`), mobiilin viisipaikkainen alapalkki (`[Tänään] [Tekniikat] [+ pyöreä pikakirjaus] [Ajastin] [Historia]`) ja mobiiliheader (`ReflexionLogo`, kompakti synkronointitilapilleri sekä oikean yläkulman `Asetukset`-painike) (`Layout.tsx`), saavutettava skip-linkki (`#main-content`), yhteinen modaalipino (`Modal.tsx` + `.modal-backdrop-sheet` / `.modal-card-sheet`-liukuoverlay), kirjautumismodaali (`AuthModal.tsx`), vahvistusdialogi (`ConfirmDialog.tsx`) sekä Oura + Whoop -henkinen obsidiaani/safiiri/kulta-värijärjestelmä (`--bg-base: #07090d`, `--bg-surface: #0e1219`, `--bg-elevated: #151b26`, `--cta-bg: #f4f7fb`, `--accent: #38bdf8`, `--gold: #fbbf24`), porrastetut z-indeksit (`.mobile-header: 30`, `.bottom-nav: 40`, `.timer-focus-mode: 70`, `.modal-backdrop-sheet: 75`, `.timer-mini-bar: 82`, `.modal-backdrop: 85`, `.toast: 95`) ja WCAG AA -kontrastit (`index.css`).

## Why this shape

Sovellus käyttää kevyttä URL-hash-synkronoitua välilehtireititystä (`activeTab: NavTab` + `homeSubView: 'today' | 'trends'` + erillinen `quickLogOpen`-overlaytila) ilman React Routeria, jotta GitHub Pages -alipolku (`/mma-tracker/`) ja PWA-offline-käyttö toimivat ilman 404-reititysongelmia ja `+ Kirjaa treeni` avautuu minkä tahansa näkymän päälle hukkaamatta alla olevaa vierityskohtaa. Kaikki modaalit (`QuickLogView`-sheet, `AuthModal`, `ConfirmDialog`, `TechniqueDetailModal`) jakavat keskitetyn `Modal`-pinokomponentin (`openModalStack`), jotta sisäkkäiset dialogit eivät riko `Escape`-näppäintä tai `body`-scroll-lukkoa. Kaikki tyylit on keskitetty `src/index.css`-tiedostoon `:root`-muuttujilla.

## Shape

- `NavTab = 'today' | 'techniques' | 'timer' | 'history' | 'settings'`
- `HomeSubView = 'today' | 'trends'` (`sessionStorage` + `#trends` hash)
- Provider-järjestys: `AuthProvider` → `TrainingProvider` → `TimerProvider` → `AppContent`
- `AppContent`-tila: `activeTab`, `homeSubView`, `quickLogOpen`, `editingSession`, `preselect`, `authModalOpen` (+ `quickLogBeforeCloseRef` tallentamattomien muokkausten suojaksi)
- `Modal.tsx`: keskitetty modaalipino (`backdropClassName?: string`, focus trap, ylin-modaali-`Escape`, viitelaskettu `body`-scroll-lukko, `autoFocusDesktopOnly` mobiilinäppäimistön ehkäisemiseksi)
- Globaali eräajastimen kelluva minipalkki (`TimerMiniBar`) renderöidään `Layout.tsx`:ssä muilla välilehdillä (tai aina kun `quickLogOpen === true`) ajastimen ollessa käynnissä/tauolla (`z-index: 82`, `3px` semanttinen vasen reunus) ja lisää `.app-shell`-elementtiin `.has-timer-bar`-luokan
- Toast-ilmoitukset renderöidään `Layout.tsx`:ssä `z-index: 95` -tasolla (`--bg-elevated`, `3px` semanttinen vasen reunus, hover/focus-tauotus, `X`-sulkunappi ja aikapalkki 7 s Kumoa-toasteille; `role="alert"` virheille)
- `AuthModal.tsx` käyttää `.modal-icon-badge-info`-kuvaketta ja yhtenäistä `.segmented-control`-tilavalintaa

Citations: `src/App.tsx:19-327`, `src/components/Layout.tsx:1-428`, `src/components/Modal.tsx:1-126`, `src/components/TimerMiniBar.tsx:1-77`, `src/components/AuthModal.tsx:14-120`, `src/index.css:1-86`

## Connected to

- **owns:** [views](views.md) (renderöi aktiivisen näkymän), `ReflexionLogo`, `Modal`, `AuthModal`, `ConfirmDialog`, `TimerMiniBar`
- **owned-by:** `src/main.tsx` (`#root`)
- **joins:** [auth-session](../sync/auth-session.md), [sync-meta](../sync/sync-meta.md) (näyttää synkronointitilan badgen sivupalkissa ja mobiiliheaderissa)
- **looks-like-but-is-not:** URL-reititin — välilehden vaihto ei muuta selaimen URL-polkua.

## If you change this

- **Hits:** `src/App.tsx`, `src/components/Layout.tsx`, `src/components/Modal.tsx`, `src/index.css` (uudet välilehdet, navigaationapit tai modal-tyylit)
- **Does not hit:** `src/utils/analytics.ts`, `src/utils/storage.ts`, `src/utils/sync.ts`, `supabase/migrations/`

## Surfaces

| Surface | Role |
| :--- | :--- |
| Käyttäjä (Desktop & Mobile PWA) | navigates tabs, triggers quick-log, opens auth modal, sees toasts |

## See

- Source: [App.tsx](../../../src/App.tsx)
- Layout & Modals: [Layout.tsx](../../../src/components/Layout.tsx), [Modal.tsx](../../../src/components/Modal.tsx), [index.css](../../../src/index.css)
