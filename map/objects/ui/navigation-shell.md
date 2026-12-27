---
type: object
cluster: ui
universe: live
status: verified
verified_at: 2026-12-16
verified_ref: gym-tracking-v1
description: Sovelluskuori (App, Layout, Modal, CustomSelect, AuthModal, SegmentedControl, MobileHeaderActions), Kirjasto-välilehti, Spotify-mallinen GymWorkoutOverlay + GymMiniBar, WorkoutTypePickerModal, ExerciseDetailModal, Tactical Obsidian -väritokenit ja valinnainen AMOLED-teema
entity: src/App.tsx
---

# NavigationShell (Sovelluskuori, navigaatio & tyylit)

Sovelluksen pääkehys (**Reflexion**): provider-hierarkia (`AuthProvider` → `TrainingProvider` → `TimerProvider` → `GymWorkoutProvider` → `AppContent`) jaetuin kontekstihookein (`useGymWorkoutState`, `useGymWorkoutClock`, `useTimerSessionActive`, `useToast`, `useSyncStatus`) tarpeettomien uudelleenrenderöintien välttämiseksi, CSS-pohjaiset animaatiot ja transitiot (`src/utils/motion.ts`, `useTabDirection`, `SmoothCollapse`, `RollingNumber`, progressiivinen View Transitions API `gym-surface`-, `timer-surface`- ja jaetun elementin `detail-card-morph`-pinnoille, sheet- ja modaalipinon ohjaama `.app-shell`-syvyysskaalaus `data-shell-recessed` + `1:1`-sormiseurantamuuttuja `--shell-recess-drag`, `prefers-reduced-motion: reduce`, ilman Framer Motionia), näkymäkohtaisesti nollautuva `ViewErrorBoundary key={activeTab}`, lazy-ladatut näkymät ja raskaat modaalit (`React.lazy` + `Suspense` ja `ViewSkeleton`: mm. `GymWorkoutOverlay`, `ExerciseDetailModal`, `GymRoutineEditorModal`), URL-hash-reititys (`#today` / `#trends` / `#techniques` / `#timer` / `#history` / `#settings` ja takautuvasti yhteensopiva `#dashboard` sekä globaali `#log`-overlay), `248px` desktop-sivupalkki (`ReflexionLogo` + `Reflexion`-näyttöotsikko, vermilion `#E6392E` `Kirjaa treeni` -toimintopainike, 4 päävälilehteä `Tänään`, `Kirjasto`, `Ajastin`, `Historia` liukuvalla aktiivi-indikaattorilla, alareunan `Asetukset`), pääsisältöalue `max-width: 1160px`, mobiilin viisipaikkainen matta alapalkki (`var(--bg-bottom-nav)`, vermilion `+` FAB ja yläreunan liukuva `.bottom-nav-indicator`-hiusviiva) sekä näkymäotsikoihin upotettava `MobileHeaderActions` (dynaaminen synkronointipilleri vain tiloissa `syncing`/`offline`/`error`/odottavat muutokset + oikean yläkulman `Asetukset`-ratas), jaettu `SegmentedControl` ease-out-animoidulla liukuindikaattorilla, yhteinen ease-out-modaali sulkemisanimaatiolla ja mobiilin alaspyyhkäisyllä (`Modal.tsx`), `document.body`-portaaliin renderöityvä `<ToastHost />`, kirjautumismodaali (`AuthModal.tsx`), vahvistusdialogi (`ConfirmDialog.tsx`), haptinen palautetuki (`src/utils/haptics.ts`, sis. `'selection'`-pyyhkäisytikin ja `'pr'`-kolmoispulssin) sekä **Fight-Night High Contrast** -värijärjestelmä (Matte Ink `--bg-app: #0B0B0D`, `--bg-surface: #131317`, `--bg-elevated: #1B1B21`, Chalk `--text-primary: #F5F4F0`, Vermilion `--accent: #E6392E`, Emerald `--success: #34D399`, Amber `--warning: #F59E0B`, Crimson `--danger: #F43F5E`, `--font-display`: `Barlow Condensed`, `--font-sans`: `Inter` natiivilla `tabular-nums`, `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`), valinnainen laitekohtainen **AMOLED-teema** (`src/utils/theme.ts`, `reflexion_theme_v1`, FOUC-vapaa käynnistysskripti `index.html`:ssä, `data-theme="amoled"` → `#000000` pohja ja dynaaminen `<meta name="theme-color">`), porrastetut z-indeksit ja WCAG AA -kontrastit (`index.css`).

## Why this shape

Sovellus käyttää kevyttä URL-hash-synkronoitua välilehtireititystä (`activeTab: NavTab` + `homeSubView: 'today' | 'trends'` + erillinen `quickLogOpen`-overlaytila) ilman React Routeria, jotta GitHub Pages -alipolku (`/mma-tracker/`) ja PWA-offline-käyttö toimivat ilman 404-reititysongelmia ja `+ Kirjaa treeni` avautuu minkä tahansa näkymän päälle hukkaamatta alla olevaa vierityskohtaa. Kaikki modaalit (`QuickLogView`-sheet, `AuthModal`, `ConfirmDialog`, `TechniqueDetailModal`) jakavat keskitetyn `Modal`-pinokomponentin (`openModalStack`), jotta sisäkkäiset dialogit eivät riko `Escape`-näppäintä tai `body`-scroll-lukkoa. Kaikki tyylit on keskitetty `src/index.css`-tiedostoon `:root`-muuttujilla.

## Shape

- `NavTab = 'today' | 'library' | 'timer' | 'history' | 'settings'` (`#library`, takautuvasti yhteensopiva `#techniques`-alias)
- `HomeSubView = 'today' | 'trends'` (`sessionStorage` + `#trends` hash)
- Provider-järjestys: `AuthProvider` → `TrainingProvider` → `TimerProvider` → `GymWorkoutProvider` → `AppContent`
- `AppContent`-tila: `activeTab`, `homeSubView`, `quickLogOpen`, `editingSession`, `preselect`, `authModalOpen`, `workoutTypePickerOpen`, `gymStartSheetOpen`, `selectedExerciseId` (+ `quickLogBeforeCloseRef`)
- `Modal.tsx`: keskitetty modaalipino (`z-index: 85`, focus trap, ylin-modaali-`Escape`, viitelaskettu `body`-scroll-lukko, `onAfterClose`-sulkemisanimaatiot ja mobiilin sheet-alaspyyhkäisy)
- `CustomSelect.tsx`: yhtenäinen responsiivinen valintakomponentti (`z-index: 90`, työpöydällä portaalipopover nuoli-/Escape-navigaatiolla, mobiilissa `< 640px` `Modal`-pinon bottom sheet), joka korvaa natiivit `<select>`-elementit lomakkeissa yhdessä suodatin-chippien ja `SegmentedControl`-valitsimien kanssa
- Kelluva palkkipino (`.floating-bars-stack`, `z-index: 82`): pinouttaa päällekkäin `GymMiniBar`:n (pienennetty aktiivinen salitreeni) ja `TimerMiniBar`:n (eräajastin) ja asettaa `.app-shell`-elementtiin `.has-timer-bar` / `.has-dual-bars` -luokat
- Globaali salikerros (`GymWorkoutOverlay`, `z-index: 83`): täyden ruudun aktiivinen salitila alavalikon ja palkkipinon päällä mutta modaalien (`ExerciseDetailModal`, `ConfirmDialog`) alla
- `GymWorkoutOverlay`, `QuickLogView` ja `Layout`: mobiilin kosketuselastisuus (`useElasticOverscroll` / `src/hooks/useElasticOverscroll.ts`) pitää `overscroll-behavior: none` -suojauksen selainpäivitystä vastaan mutta tarjoaa jousipaluun molemmissa pystypäädyissä (`.main-content`, `.quicklog-sheet-body`, `.gym-overlay-scroll`), ohittaen sivun keskiosan vieritykset nollareflow-pikapolulla.
- Kontekstieristys ja laiska lataus: `TrainingProvider` jakaa kapeat hookit (`useTrainingData`, `useTrainingPreferences`, `useTrainingActions`, jaetut `topicMap`/`techMap`) sekä `TimerProvider` jakaa `useTimerState` / `useTimerClock` -kontekstit sekuntitasattua `setTimeout`-ajastusta varten. `AuthProvider` ohittaa `@supabase/supabase-js`-latauksen kirjautumattomilta paikallisilta käyttäjiltä (`hasLikelySupabaseSession`) ja hydratoi kirjautuneet istunnot ensimmäisen maalauksen jälkeen. `GymStartSheet`, `TechniqueDetailModal`, `AddTechniqueModal`, `ManageTopicsModal` ja `GymExercisePickerModal` ladataan laiskasti vasta avattaessa.
- Toast-ilmoitukset renderöidään `Layout.tsx`:ssä eristetyssä `<ToastHost />`-komponentissa (`useToast()`) `z-index: 95` -tasolla (`--bg-elevated`, `3px` semanttinen vasen reunus, hover/focus-tauotus, `X`-sulkunappi ja aikapalkki 7 s Kumoa-toasteille; `role="alert"` virheille)
- `AuthModal.tsx` on koko ruudun brändätty kirjautumis-overlay (`modal-backdrop-auth` / `modal-card-auth`, `ReflexionLogo` + `EFLEXION`-sanamerkki `Bungee`-fontilla, tumma→punainen liukuväritausta Grafiitti- ja AMOLED-teemoissa, alleviivatut `Mail`/`Lock`-kentät) tiloilla `signin`, `signup`, `reset` ja `update_password`

Citations: `src/App.tsx:1-329`, `src/components/Layout.tsx:1-359`, `src/hooks/useElasticOverscroll.ts:1-306`, `src/components/MobileHeaderActions.tsx:1-60`, `src/components/SegmentedControl.tsx:1-79`, `src/components/Modal.tsx:1-139`, `src/components/TimerMiniBar.tsx:1-82`, `src/components/AuthModal.tsx:14-145`, `src/utils/haptics.ts:1-31`, `src/index.css:1-86`

## Connected to

- **owns:** [views](views.md) (renderöi aktiivisen näkymän), `ReflexionLogo`, `MobileHeaderActions`, `SegmentedControl`, `SmoothCollapse`, `RollingNumber`, `Modal`, `CustomSelect`, `AuthModal`, `ConfirmDialog`, `TimerMiniBar`, `src/utils/haptics.ts`, `src/utils/motion.ts`, `src/hooks/useElasticOverscroll.ts`, `src/hooks/useTabDirection.ts`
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
