---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-11
verified_ref: local
description: Sovelluskuori (App, Layout, Modal, AuthModal), välilehtinavigaatio, toastit ja tyylit
entity: src/App.tsx
---

# NavigationShell (Sovelluskuori, navigaatio & tyylit)

Sovelluksen pääkehys (**Reflexion**): provider-hierarkia (`App.tsx`), näkymäkohtaisesti nollautuva `ViewErrorBoundary key={activeTab}`, lazy-ladatut näkymät (`React.lazy` + `Suspense` ja `ViewSkeleton`), URL-hash-reititys (`#dashboard`..`#settings`), kiinteä `232px` desktop-sivupalkki (`ReflexionLogo` + `REFLEXION`, `Kirjaa treeni` -CTA, rauhallisen aktiivikorostuksen navigaatio sekä yksirivinen `.sidebar-footer-quiet` ilman Supabasea), mobiilin alapalkki (`[Tilastot] [Tekniikat] [+ Kirjaa] [Ajastin] [Historia]`, jossa epäaktiivinen `Kirjaa` ei näytä esivalitulta) ja mobiiliheader (`ReflexionLogo`, kompakti `REFLEXION`-teksti alle `360px` piilotettuna, synkronointitilapilleri sekä oikean yläkulman `Asetukset`-rataskuvake) (`Layout.tsx`), saavutettava skip-linkki (`#main-content`), yhteinen modaalipino (`Modal.tsx`), kirjautumismodaali (`AuthModal.tsx`), vahvistusdialogi (`ConfirmDialog.tsx`) sekä 4-portainen täysmusta OLED-teema (`--bg-base` `#000000`, `--bg-surface` `#111216`, `--bg-elevated` `#181a20`, `--bg-hover` `#22252e`), yhtenäiset semanttiset väriroolit (`--accent`, `--success`, `--warning`, `--info`, `--danger`), WCAG AA -tekstitokenit (`--text-muted: #9399a6`), yhtenäistetyt `.segmented-control`-, `.pill-btn`- ja `.badge`-komponentit sekä yhtenäiset `:focus-visible` (`2px solid var(--info)`) -korostukset (`index.css`).

## Why this shape

Sovellus käyttää kevyttä URL-hash-synkronoitua välilehtireititystä (`activeTab: NavTab`) ilman React Routeria, jotta GitHub Pages -alipolku (`/mma-tracker/`) ja PWA-offline-käyttö toimivat ilman 404-reititysongelmia ja selaimen/laitteen Takaisin-painike toimii. Kaikki modaalit (`AuthModal`, `ConfirmDialog`, `TechniqueDetailModal`) jakavat keskitetyn `Modal`-pinokomponentin (`openModalStack`), jotta sisäkkäiset dialogit eivät riko `Escape`-näppäintä tai `body`-scroll-lukkoa. Kaikki tyylit on keskitetty `src/index.css`-tiedostoon `:root`-muuttujilla.

## Shape

- `NavTab = 'dashboard' | 'log' | 'techniques' | 'timer' | 'history' | 'settings'`
- Provider-järjestys: `AuthProvider` → `TrainingProvider` → `TimerProvider` → `AppContent`
- `AppContent`-tila: `activeTab`, `returnTab`, `editingSession`, `preselect`, `authModalOpen`
- `Modal.tsx`: keskitetty modaalipino (focus trap, ylin-modaali-`Escape`, viitelaskettu `body`-scroll-lukko, `autoFocusDesktopOnly` mobiilinäppäimistön ehkäisemiseksi)
- Globaali eräajastimen kelluva minipalkki (`TimerMiniBar`) renderöidään `Layout.tsx`:ssä muilla välilehdillä ajastimen ollessa käynnissä/tauolla (`--bg-elevated`, `3px` semanttinen vasen reunus) ja lisää `.app-shell`-elementtiin `.has-timer-bar`-luokan, joka nostaa `QuickLogView`:n sticky-tallennuspalkkia ja mobiilitoastia
- Toast-ilmoitukset renderöidään `Layout.tsx`:ssä `z-index: 90` -tasolla (`--bg-elevated`, `3px` semanttinen vasen reunus, mobiilissa alareunassa alapalkin yläpuolella, hover/focus-tauotus, `X`-sulkunappi ja aikapalkki 7 s Kumoa-toasteille; `role="alert"` virheille)
- `AuthModal.tsx` käyttää `.modal-icon-badge-info`-kuvaketta ja yhtenäistä `.segmented-control`-tilavalintaa

Citations: `src/App.tsx:21-72`, `src/components/Layout.tsx:63-263`, `src/components/Modal.tsx:1-95`, `src/components/AuthModal.tsx:14-120`, `src/index.css:1-86`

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
