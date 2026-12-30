import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import * as motion from './utils/motion';

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const TODAY_DATE_HEADING_RE =
  /^(Sunnuntai|Maanantai|Tiistai|Keskiviikko|Torstai|Perjantai|Lauantai) \d{1,2}\.\d{1,2}\.$/;

function openMmaQuickLog() {
  fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
  fireEvent.click(screen.getByRole('button', { name: /Vapaaottelu/i }));
}

describe('Reflexion App integration', () => {
  beforeEach(() => {
    const ls = createMemoryStorage();
    const ss = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(window, 'sessionStorage', { value: ss, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: ss, configurable: true });
    window.location.hash = '';
    (globalThis as unknown as { ResizeObserver: typeof MockResizeObserver }).ResizeObserver =
      MockResizeObserver;
  });

  afterEach(() => {
    cleanup();
  });

  it(
    'logs a session, preserves draft across tab switches, and supports delete + Undo',
    async () => {
      render(<App />);

      // Wait for lazy DashboardView (Recharts transforms on first import in Vitest)
      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Navigate to Kirjaa -> Vapaaottelu
      openMmaQuickLog();

      expect(
        await screen.findByText('Treenipohjat', {}, { timeout: 5000 })
      ).toBeInTheDocument();

      // Select a topic and expand notes disclosure
      const boxingBtn = screen.getByRole('button', { name: 'Nyrkkeily' });
      fireEvent.click(boxingBtn);

      fireEvent.click(
        screen.getByRole('button', { name: /Muistiinpanot & Seuraava focus/i })
      );
      const notesInput = screen.getByLabelText(/Muistiinpanot & huomiot/i);
      fireEvent.change(notesInput, { target: { value: 'Hyvä jab-harjoitus' } });

      // Switch to Ajastin tab via hash navigation and verify TimerView loads
      const timerButtons = screen.getAllByRole('button', { name: /Ajastin/i });
      fireEvent.click(timerButtons[0]);
      expect(
        await screen.findByRole('heading', { name: 'Eräajastin' }, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(window.location.hash).toBe('#timer');

      // Return to Kirjaa -> Vapaaottelu and verify draft persisted
      openMmaQuickLog();
      expect(
        await screen.findByDisplayValue('Hyvä jab-harjoitus', {}, { timeout: 5000 })
      ).toBeInTheDocument();

      // Submit session
      fireEvent.click(screen.getByRole('button', { name: /Tallenna treeni/i }));

      // QuickLog overlay closes and underlying Eräajastin remains visible
      await waitFor(
        () => {
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
          expect(screen.getByRole('heading', { name: 'Eräajastin' })).toBeInTheDocument();
        },
        { timeout: 5000 }
      );

      // Navigate to Historia, expand the collapsed session card, and delete the session, then Undo
      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
      const expandBtn = await screen.findByRole('button', { name: /näytä tiedot/i }, { timeout: 5000 });
      expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('button', { name: 'Poista treeni' })).not.toBeInTheDocument();

      fireEvent.click(expandBtn);
      expect(expandBtn).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText('Hyvä jab-harjoitus')).toBeInTheDocument();

      const deleteBtn = screen.getByRole('button', { name: 'Poista treeni' });
      fireEvent.click(deleteBtn);

      await waitFor(() => {
        expect(screen.queryByText('Hyvä jab-harjoitus')).not.toBeInTheDocument();
      });

      const undoBtn = screen.getByRole('button', { name: 'Kumoa' });
      fireEvent.click(undoBtn);

      expect(
        await screen.findByText('Hyvä jab-harjoitus', {}, { timeout: 5000 })
      ).toBeInTheDocument();
    },
    15000
  );

  it(
    'surfaces nextFocus on Dashboard & History and preserves running timer across tabs with mini bar',
    async () => {
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Log a session with nextFocus
      openMmaQuickLog();
      const notesToggle = await screen.findByRole(
        'button',
        { name: /Muistiinpanot & Seuraava focus/i },
        { timeout: 5000 }
      );
      fireEvent.click(notesToggle);
      expect(
        await screen.findByLabelText(/Seuraavan treenin focus/i, {}, { timeout: 5000 })
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Nyrkkeily' }));
      fireEvent.change(screen.getByLabelText(/Seuraavan treenin focus/i), {
        target: { value: 'Pidä suojaus ylhäällä koukkuja vastaan' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Tallenna treeni/i }));

      // Verify Dashboard "Seuraava treeni" brief card displays nextFocus
      expect(
        await screen.findByText('Pidä suojaus ylhäällä koukkuja vastaan', {}, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(screen.getByText('Seuraava treeni')).toBeInTheDocument();

      // Verify History also shows nextFocus
      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
      const expandBtn = await screen.findByRole('button', { name: /näytä tiedot/i }, { timeout: 5000 });
      fireEvent.click(expandBtn);
      expect(screen.getByText('Pidä suojaus ylhäällä koukkuja vastaan')).toBeInTheDocument();

      // Verify TimerView surfaces active focus note and starts timer
      fireEvent.click(screen.getAllByRole('button', { name: /Ajastin/i })[0]);
      expect(
        await screen.findByText('Pidä suojaus ylhäällä koukkuja vastaan', {}, { timeout: 5000 })
      ).toBeInTheDocument();
      const startBtn = await screen.findByRole('button', { name: 'Käynnistä' }, { timeout: 5000 });
      fireEvent.click(startBtn);

      // Verify QuickLogView surfaces active focus reminder + TimerMiniBar + has-timer-bar class
      openMmaQuickLog();
      expect(
        await screen.findByRole('region', { name: 'Tämän treenin focus' }, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(
        await screen.findByRole('region', { name: 'Käynnissä oleva eräajastin' }, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(document.querySelector('.app-shell')).toHaveClass('has-timer-bar');

      // Pause from mini bar and return to TimerView
      fireEvent.click(screen.getByRole('button', { name: 'Pysäytä ajastin' }));
      expect(screen.getByRole('button', { name: 'Jatka ajastinta' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Avaa ajastinnäkymä' }));
      expect(await screen.findByRole('button', { name: 'Jatka' }, { timeout: 5000 })).toBeInTheDocument();

      // Return to Tänään and verify Kuittaa + Kumoa on active focus note
      fireEvent.click(screen.getAllByRole('button', { name: /Tänään/i })[0]);
      const dismissFocusBtn = await screen.findByRole(
        'button',
        { name: 'Kuittaa focus tehdyksi' },
        { timeout: 5000 }
      );
      fireEvent.click(dismissFocusBtn);
      await waitFor(() => {
        expect(
          screen.queryByText('Pidä suojaus ylhäällä koukkuja vastaan')
        ).not.toBeInTheDocument();
      });
      fireEvent.click(screen.getByRole('button', { name: 'Kumoa' }));
      expect(
        await screen.findByText('Pidä suojaus ylhäällä koukkuja vastaan', {}, { timeout: 5000 })
      ).toBeInTheDocument();

      // Open themed focus technique picker, search, and pin a technique
      fireEvent.click(screen.getByRole('button', { name: 'Lisää tekniikka' }));
      const pickerSearch = await screen.findByLabelText('Hae focustekniikkaa');
      fireEvent.change(pickerSearch, { target: { value: 'Cross' } });
      fireEvent.click(screen.getByRole('button', { name: /Cross/i }));
      expect(
        await screen.findByRole('button', { name: 'Kirjaa treeni tekniikalle Cross' })
      ).toBeInTheDocument();
    },
    15000
  );

  it(
    'handles nested Escape cleanly between TechniqueDetailModal and ConfirmDialog',
    async () => {
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Navigate to Kirjasto (defaults to Laji) and expand Nyrkkeily category (collapsed by default)
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjasto/i })[0]);
      fireEvent.click(await screen.findByRole('button', { name: /Nyrkkeily/i }, { timeout: 5000 }));
      const techCardBtn = await screen.findByRole('button', { name: 'Jab' }, { timeout: 5000 });
      fireEvent.click(techCardBtn);

      // Edit name so modal becomes dirty
      const nameInput = await screen.findByLabelText('Tekniikan nimi', {}, { timeout: 5000 });
      fireEvent.change(nameInput, { target: { value: 'Jab muokattu' } });

      // First Escape opens ConfirmDialog
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(
        await screen.findByText('Hylätäänkö tallentamattomat muutokset?')
      ).toBeInTheDocument();

      // Second Escape closes only ConfirmDialog, keeping TechniqueDetailModal open
      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() => {
        expect(screen.queryByText('Hylätäänkö tallentamattomat muutokset?')).not.toBeInTheDocument();
      });
      expect(screen.getByLabelText('Tekniikan nimi')).toHaveValue('Jab muokattu');
    },
    15000
  );

  it(
    'supports backwards-compatible hash routes and closes QuickLog overlay on Escape',
    async () => {
      window.location.hash = '#dashboard';
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Switch to History first, then open QuickLog via #log hash
      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
      expect(
        await screen.findByRole('heading', { name: 'Historia' }, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(window.location.hash).toBe('#history');

      window.location.hash = '#log';
      fireEvent(window, new HashChangeEvent('hashchange'));

      const dialog = await screen.findByRole('dialog', {}, { timeout: 5000 });
      expect(dialog).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Historia' })).toBeInTheDocument();

      // Pressing Escape closes the QuickLog overlay and restores underlying #history hash
      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(window.location.hash).toBe('#history');
      expect(screen.getByRole('heading', { name: 'Historia' })).toBeInTheDocument();
    },
    15000
  );

  it(
    'renders Tänään rings & Viikon rytmi and lazy-loads Trendit panel on switch',
    async () => {
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Load demo data from 0-session onboarding
      fireEvent.click(screen.getByRole('button', { name: /Lataa esimerkkidata/i }));

      const goalMeter = await screen.findByRole('meter', { name: 'Viikkotavoite' });
      expect(goalMeter).toBeInTheDocument();
      expect(goalMeter.querySelectorAll('.today-goal-tick')).toHaveLength(0);
      expect(goalMeter.querySelectorAll('.today-goal-segment').length).toBeGreaterThan(0);

      expect(
        screen.getByRole('meter', { name: 'Kuormitustasapaino ACWR' })
      ).toBeInTheDocument();
      const rhythmRegion = screen.getByRole('region', { name: 'Viikon rytmi' });
      expect(rhythmRegion).toBeInTheDocument();
      expect(screen.queryByText(/paina päivää kirjataksesi treenin/i)).not.toBeInTheDocument();

      // No duplicate "Tänään" main heading and no duplicate header log CTA inside Seuraava treeni
      expect(screen.queryByRole('heading', { name: 'Tänään' })).not.toBeInTheDocument();
      const focusRegion = screen.getByRole('region', { name: 'Seuraava treeni' });
      expect(within(focusRegion).queryByRole('button', { name: /Kirjaa/i })).not.toBeInTheDocument();

      // Switch to Trendit tab and verify lazy TrendsPanel + #trends hash + dynamic header
      const trendsTab = screen.getByRole('tab', { name: 'Trendit' });
      fireEvent.click(trendsTab);

      expect(window.location.hash).toBe('#trends');
      expect(
        await screen.findByRole('heading', { name: 'Trendit' }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Wait for lazy TrendsPanel chunk to resolve before querying controls inside it
      const rangeGroup = await screen.findByRole('group', { name: 'Aikaväli' }, { timeout: 10000 });
      expect(rangeGroup).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '90 pv' }));

      // Telemetry strip region
      expect(screen.getByRole('region', { name: 'Jakson tunnusluvut' })).toBeInTheDocument();

      // HeroTrendCard tabs: Kuorma -> ACWR -> Aika & RPE -> Kuorma
      expect(screen.getByRole('heading', { name: 'Kuormitustrendi' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'ACWR' }));
      expect(screen.getByRole('heading', { name: 'Kuormitustasapaino (ACWR)' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'Aika & RPE' }));
      expect(screen.getByRole('heading', { name: 'Aika & intensiteetti' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'Kuorma' }));
      expect(screen.getByRole('heading', { name: 'Kuormitustrendi' })).toBeInTheDocument();

      // ActivityHeatmap consistency header (in Yhteenveto)
      expect(screen.getByRole('heading', { name: 'Aktiivisuus' })).toBeInTheDocument();
      expect(screen.getByLabelText('12 viikon johdonmukaisuus')).toBeInTheDocument();

      // Switch to Laji trends tab for TrainingDistributionCard & TechniqueOverviewCard
      fireEvent.click(screen.getByRole('tab', { name: 'Laji' }));
      expect(screen.getByRole('group', { name: 'Aihealueiden mittari' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'Treenityypit' }));
      expect(screen.queryByRole('group', { name: 'Aihealueiden mittari' })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'Aihealueet' }));
      expect(screen.getByRole('group', { name: 'Aihealueiden mittari' })).toBeInTheDocument();

      // TechniqueOverviewCard tabs
      expect(screen.getByRole('heading', { name: 'Tekniikkakatsaus' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: /Ruostumassa/i }));
      expect(screen.getByText(/Yli 21 päivää sitten harjoitellut tekniikat/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: /Kokeilematta/i }));
      expect(
        screen.getByText(/Kirjastossa olevat vielä kokeilemattomat tekniikat/)
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'Eniten harjoitellut' }));
      expect(screen.getByText(/Valitun jakson eniten toistetut tekniikat/)).toBeInTheDocument();

      // Switch to Voima trends tab and verify 30d default, strength KPIs, Progressive Overload list & ExerciseDetailModal
      fireEvent.click(screen.getByRole('button', { name: '7 pv' }));
      expect(screen.getByRole('button', { name: '7 pv' })).toHaveAttribute('aria-pressed', 'true');

      fireEvent.click(screen.getByRole('tab', { name: 'Voima' }));
      expect(screen.getByRole('button', { name: '30 pv' })).toHaveAttribute('aria-pressed', 'true');

      const strengthStats = screen.getByRole('region', { name: 'Voimaharjoittelun tunnusluvut' });
      expect(strengthStats).toHaveClass('telemetry-strip');
      expect(within(strengthStats).getByText('Salitreenit')).toBeInTheDocument();
      expect(within(strengthStats).getByText('Kovat sarjat')).toBeInTheDocument();
      expect(within(strengthStats).getByText('Keskim. RPE')).toBeInTheDocument();
      expect(within(strengthStats).getByText('PR:t jaksolla')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Voimakehitys' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Viikkokuormitus' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Liikesuuntien tasapaino' })).toBeInTheDocument();

      // Explicit 7 pv selection inside Voima remains usable
      fireEvent.click(screen.getByRole('button', { name: '7 pv' }));
      expect(screen.getByRole('button', { name: '7 pv' })).toHaveAttribute('aria-pressed', 'true');

      fireEvent.click(screen.getByRole('button', { name: /Back Squat/i }));
      expect(await screen.findByRole('heading', { name: 'Back Squat' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Liikkeen ennätykset' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Sulje' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    },
    15000
  );

  it(
    'handles nested Escape cleanly between dirty QuickLog edit sheet and ConfirmDialog',
    async () => {
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Log a quick session
      openMmaQuickLog();
      fireEvent.click(await screen.findByRole('button', { name: 'Nyrkkeily' }));
      fireEvent.click(screen.getByRole('button', { name: /Tallenna treeni/i }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      // Open Historia, expand the logged session card, and edit it
      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
      const expandBtn = await screen.findByRole('button', { name: /näytä tiedot/i });
      fireEvent.click(expandBtn);
      const editBtn = await screen.findByRole('button', { name: /Muokkaa treeniä/i });
      fireEvent.click(editBtn);

      expect(
        await screen.findByRole('heading', { name: 'Muokkaa treeniä' }, { timeout: 5000 })
      ).toBeInTheDocument();

      // Change duration so edit state becomes dirty
      fireEvent.click(screen.getByRole('button', { name: '45 min' }));

      // First Escape opens ConfirmDialog
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(
        await screen.findByText('Hylätäänkö tallentamattomat muutokset?')
      ).toBeInTheDocument();

      // Second Escape closes only ConfirmDialog while keeping QuickLog edit sheet open
      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() => {
        expect(screen.queryByText('Hylätäänkö tallentamattomat muutokset?')).not.toBeInTheDocument();
      });
      expect(screen.getByRole('heading', { name: 'Muokkaa treeniä' })).toBeInTheDocument();
      expect(screen.getByLabelText(/Kesto \(minuuttia\)/i)).toHaveValue(45);
    },
    15000
  );

  it(
    'supports monochrome topic groups, status tabs, modals in Tekniikat and telemetry/range filters in Historia',
    async () => {
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Load demo data so Tekniikat and Historia are populated
      fireEvent.click(screen.getByRole('button', { name: /Lataa esimerkkidata/i }));
      expect(await screen.findByRole('meter', { name: 'Viikkotavoite' })).toBeInTheDocument();

      // Seuraava treeni card renders streamlined (no verbose subtitle or Ehdotus suggestions)
      expect(screen.getByRole('region', { name: 'Seuraava treeni' })).toBeInTheDocument();
      expect(screen.queryByText(/kiinnitetyt tekniikat/i)).not.toBeInTheDocument();
      expect(screen.queryByText('Ehdotus:')).not.toBeInTheDocument();

      // Navigate to Kirjasto
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjasto/i })[0]);
      expect(
        await screen.findByRole('heading', { name: 'Kirjasto' }, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('region', { name: 'Tekniikkakirjaston yhteenveto' })
      ).toBeInTheDocument();

      // Topic block starts collapsed by default and is collapsible
      const boxingHeader = screen.getByRole('button', { name: /Nyrkkeily/i });
      expect(boxingHeader).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('button', { name: 'Jab' })).not.toBeInTheDocument();
      fireEvent.click(boxingHeader);
      expect(boxingHeader).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('button', { name: 'Jab' })).toBeInTheDocument();
      fireEvent.click(boxingHeader);
      expect(boxingHeader).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('button', { name: 'Jab' })).not.toBeInTheDocument();

      // Search auto-expands matching categories and clearing returns to collapsed state
      const searchInput = screen.getByLabelText('Hae tekniikkaa');
      fireEvent.change(searchInput, { target: { value: 'Jab' } });
      expect(screen.getByRole('button', { name: /Nyrkkeily/i })).toHaveAttribute(
        'aria-expanded',
        'true'
      );
      expect(screen.getByRole('button', { name: 'Jab' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Tyhjennä tekniikkahaku' }));
      expect(screen.getByRole('button', { name: /Nyrkkeily/i })).toHaveAttribute(
        'aria-expanded',
        'false'
      );
      expect(screen.queryByRole('button', { name: 'Jab' })).not.toBeInTheDocument();

      // Status KPI filter tabs (Kaikki, Focus, Ruostumassa, Eliitti, Kokeilematta)
      const focusTab = screen.getByRole('tab', { name: /Focus/i });
      const rustyTab = screen.getByRole('tab', { name: /Ruostumassa/i });
      const eliteTab = screen.getByRole('tab', { name: /Eliitti/i });
      const unpracticedTab = screen.getByRole('tab', { name: /Kokeilematta/i });
      const allTab = screen.getByRole('tab', { name: 'Kaikki' });

      fireEvent.click(focusTab);
      expect(focusTab).toHaveAttribute('aria-selected', 'true');
      fireEvent.click(rustyTab);
      expect(rustyTab).toHaveAttribute('aria-selected', 'true');
      fireEvent.click(eliteTab);
      expect(eliteTab).toHaveAttribute('aria-selected', 'true');
      fireEvent.click(unpracticedTab);
      expect(unpracticedTab).toHaveAttribute('aria-selected', 'true');
      fireEvent.click(allTab);
      expect(allTab).toHaveAttribute('aria-selected', 'true');

      // Open AddTechniqueModal and create a new technique
      fireEvent.click(screen.getByRole('button', { name: /Uusi tekniikka/i }));
      expect(
        await screen.findByRole('heading', { name: 'Uusi tekniikka' })
      ).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Tekniikan nimi'), {
        target: { value: 'Calf Kick' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Tallenna tekniikka' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(screen.getByRole('button', { name: 'Calf Kick' })).toBeInTheDocument();

      // Open Suodata drawer -> ManageTopicsModal and verify color picker was removed
      fireEvent.click(screen.getByRole('button', { name: /Suodata/i }));
      fireEvent.click(await screen.findByRole('button', { name: /Hallitse aihealueita/i }));
      expect(
        await screen.findByRole('heading', { name: 'Hallitse aihealueita' })
      ).toBeInTheDocument();
      expect(screen.queryAllByRole('button', { name: /^Väri:/i })).toHaveLength(0);
      fireEvent.click(screen.getByRole('button', { name: 'Sulje' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      // Navigate to Historia
      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
      expect(
        await screen.findByRole('heading', { name: 'Historia' }, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Historian tunnusluvut' })).not.toBeInTheDocument();

      // Range segmented selector: Kaikki / 30 pv / 90 pv
      const btnAll = screen.getByRole('button', { name: 'Kaikki' });
      const btn30 = screen.getByRole('button', { name: '30 pv' });
      const btn90 = screen.getByRole('button', { name: '90 pv' });
      expect(btnAll).toHaveAttribute('aria-pressed', 'true');

      fireEvent.click(btn30);
      expect(btn30).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(btn90);
      expect(btn90).toHaveAttribute('aria-pressed', 'true');

      // Monochrome session type filter + clear button
      const sparriFilter = screen.getByRole('button', { name: 'Sparri' });
      fireEvent.click(sparriFilter);
      expect(sparriFilter).toHaveAttribute('aria-pressed', 'true');

      const clearBtn = screen.getByRole('button', { name: 'Tyhjennä' });
      fireEvent.click(clearBtn);
      expect(btnAll).toHaveAttribute('aria-pressed', 'true');
      expect(sparriFilter).toHaveAttribute('aria-pressed', 'false');
    },
    15000
  );

  it(
    'supports Orthodox/Southpaw stance switching, stance-aware creation, and dual-stance editing in Tekniikat',
    async () => {
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Navigate to Kirjasto
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjasto/i })[0]);
      expect(
        await screen.findByRole('heading', { name: 'Kirjasto' }, { timeout: 5000 })
      ).toBeInTheDocument();

      // Expand Nyrkkeily and Lopetukset (categories start collapsed by default)
      fireEvent.click(screen.getByRole('button', { name: /Nyrkkeily/i }));
      fireEvent.click(screen.getByRole('button', { name: /Lopetukset/i }));

      // Default stance is Orthodox: Jab is Eliitti (go_to), RNC is Edistynyt (sparring_ready)
      const stanceList = screen.getByRole('tablist', { name: 'Otteluasento' });
      expect(stanceList).toBeInTheDocument();
      const orthodoxTab = screen.getByRole('tab', { name: 'Orthodox' });
      const southpawTab = screen.getByRole('tab', { name: 'Southpaw' });
      expect(orthodoxTab).toHaveAttribute('aria-selected', 'true');

      const jabRow = screen.getByRole('button', { name: 'Jab' }).closest('.tech-row') as HTMLElement;
      expect(jabRow).toBeTruthy();
      expect(within(jabRow).getByLabelText('Taitotaso: Eliitti')).toBeInTheDocument();
      expect(within(jabRow).getByText('Orthodox')).toBeInTheDocument();

      const crossRow = screen.getByRole('button', { name: 'Cross' }).closest('.tech-row') as HTMLElement;
      expect(crossRow).toBeTruthy();
      expect(within(crossRow).getByText('Orthodox')).toBeInTheDocument();

      const rncRow = screen.getByRole('button', { name: 'RNC' }).closest('.tech-row') as HTMLElement;
      expect(rncRow).toBeTruthy();
      expect(within(rncRow).getByLabelText('Taitotaso: Edistynyt')).toBeInTheDocument();

      // Per-row stance toggle flips only that technique without opening the detail modal
      fireEvent.click(
        within(jabRow).getByRole('button', { name: /Vaihda tekniikan Jab asento/i })
      );
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(within(jabRow).getByText('Southpaw')).toBeInTheDocument();
      expect(within(jabRow).getByLabelText('Taitotaso: Keskiverto')).toBeInTheDocument();
      expect(within(crossRow).getByText('Orthodox')).toBeInTheDocument();

      // Switch global selector to Southpaw: all stance-aware techniques move to Southpaw
      fireEvent.click(southpawTab);
      expect(southpawTab).toHaveAttribute('aria-selected', 'true');
      expect(within(jabRow).getByLabelText('Taitotaso: Keskiverto')).toBeInTheDocument();
      expect(within(jabRow).getByText('Southpaw')).toBeInTheDocument();
      expect(within(crossRow).getByText('Southpaw')).toBeInTheDocument();
      expect(within(rncRow).getByLabelText('Taitotaso: Edistynyt')).toBeInTheDocument();

      // Flip Cross individually to Orthodox, then switch global Orthodox to verify override reset
      fireEvent.click(
        within(crossRow).getByRole('button', { name: /Vaihda tekniikan Cross asento/i })
      );
      expect(within(crossRow).getByText('Orthodox')).toBeInTheDocument();
      expect(within(jabRow).getByText('Southpaw')).toBeInTheDocument();

      fireEvent.click(orthodoxTab);
      expect(within(jabRow).getByText('Orthodox')).toBeInTheDocument();
      expect(within(crossRow).getByText('Orthodox')).toBeInTheDocument();
      fireEvent.click(southpawTab);

      // Create a new stance-aware technique via AddTechniqueModal
      fireEvent.click(screen.getByRole('button', { name: /Uusi tekniikka/i }));
      expect(
        await screen.findByRole('heading', { name: 'Uusi tekniikka' })
      ).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Tekniikan nimi'), {
        target: { value: 'Spinning Back Kick' },
      });
      const addToggle = screen.getByLabelText(/Huomioi asennot/i);
      expect(addToggle).not.toBeChecked();
      fireEvent.click(addToggle);
      expect(addToggle).toBeChecked();

      // Modal opened with initialStance = Southpaw; set Southpaw = Eliitti, Orthodox = Aloittelija
      fireEvent.click(screen.getByRole('button', { name: 'Eliitti' }));
      fireEvent.change(screen.getByLabelText(/Muistiinpanot \/ Avainpointit/i), {
        target: { value: 'Vasen jalka takana' },
      });

      const modalStanceTabs = screen.getByRole('tablist', { name: 'Muokattava asento' });
      fireEvent.click(within(modalStanceTabs).getByRole('tab', { name: 'Orthodox' }));
      fireEvent.click(screen.getByRole('button', { name: 'Aloittelija' }));
      fireEvent.change(screen.getByLabelText(/Muistiinpanot \/ Avainpointit/i), {
        target: { value: 'Harjoittele kiertoa' },
      });

      fireEvent.click(screen.getByRole('button', { name: 'Tallenna tekniikka' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      // Verify in Southpaw view, then Orthodox view
      const newTechRow = screen
        .getByRole('button', { name: 'Spinning Back Kick' })
        .closest('.tech-row') as HTMLElement;
      expect(within(newTechRow).getByLabelText('Taitotaso: Eliitti')).toBeInTheDocument();

      fireEvent.click(orthodoxTab);
      expect(within(newTechRow).getByLabelText('Taitotaso: Aloittelija')).toBeInTheDocument();

      // Open TechniqueDetailModal and edit both stances + Gameplan
      fireEvent.click(screen.getByRole('button', { name: 'Spinning Back Kick' }));
      expect(
        await screen.findByRole('heading', { name: 'Spinning Back Kick' })
      ).toBeInTheDocument();

      const detailDialog = screen.getByRole('dialog');
      // Update Orthodox proficiency to Keskiverto and add Gameplan link in Orthodox
      fireEvent.click(within(detailDialog).getByRole('button', { name: 'Keskiverto' }));
      fireEvent.click(within(detailDialog).getByRole('tab', { name: /Gameplan/i }));
      fireEvent.click(within(detailDialog).getByRole('button', { name: /Teep/i }));
      expect(within(detailDialog).getByRole('tab', { name: 'Gameplan (1)' })).toBeInTheDocument();

      // Switch to Southpaw inside modal -> Gameplan count is 0 there
      const detailStanceTabs = within(detailDialog).getByRole('tablist', {
        name: 'Muokattava asento',
      });
      fireEvent.click(within(detailStanceTabs).getByRole('tab', { name: 'Southpaw' }));
      expect(within(detailDialog).getByRole('tab', { name: 'Gameplan (0)' })).toBeInTheDocument();

      fireEvent.click(within(detailDialog).getByRole('button', { name: 'Tallenna muutokset' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      expect(within(newTechRow).getByLabelText('Taitotaso: Keskiverto')).toBeInTheDocument();
      expect(within(newTechRow).getByText('1 jatkoa')).toBeInTheDocument();
    },
    15000
  );

  it(
    'supports Spotify-style active gym workout (start, rest timer, minimize/expand, ExerciseDetailModal, finish, History Voima filter & edit)',
    async () => {
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Open + -> Kuntosali -> Start first routine (Voima A — Perusvoima)
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
      fireEvent.click(await screen.findByRole('button', { name: /Kuntosali/i }));
      expect(await screen.findByRole('heading', { name: 'Aloita salitreeni' })).toBeInTheDocument();
      fireEvent.click(screen.getAllByRole('button', { name: 'Aloita' })[0]);

      // Active GymWorkoutOverlay is expanded
      const activeSection = await screen.findByRole('region', { name: 'Aktiivinen salitreeni' });
      expect(activeSection).toBeInTheDocument();
      expect(screen.getByLabelText('Treenin nimi')).toHaveValue('Voima A — Perusvoima');

      // Log weight/reps on first set and mark completed -> rest timer starts
      const weightInputs = screen.getAllByLabelText(/Sarja 1 paino kg/i);
      const repsInputs = screen.getAllByLabelText(/Sarja 1 toistot/i);
      fireEvent.change(weightInputs[0], { target: { value: '100' } });
      fireEvent.change(repsInputs[0], { target: { value: '5' } });
      fireEvent.click(screen.getAllByLabelText(/Kuittaa sarja 1 tehdyksi/i)[0]);

      expect(screen.getByRole('region', { name: 'Lepoajastin' })).toBeInTheDocument();

      // Minimize to Spotify-style GymMiniBar and browse History + Library Voima
      fireEvent.click(screen.getByRole('button', { name: 'Pienennä salitreeni' }));
      await waitFor(() => {
        expect(screen.queryByRole('region', { name: 'Aktiivinen salitreeni' })).not.toBeInTheDocument();
      });
      const miniBar = screen.getByRole('region', { name: 'Käynnissä oleva salitreeni' });
      expect(miniBar).toBeInTheDocument();
      expect(within(miniBar).getByText('Voima A — Perusvoima')).toBeInTheDocument();

      fireEvent.click(screen.getAllByRole('button', { name: /Kirjasto/i })[0]);
      expect(await screen.findByRole('heading', { name: 'Kirjasto' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'Voima' }));
      const gymKpiStrip = await screen.findByRole('region', { name: 'Voimakirjaston yhteenveto' });
      expect(within(gymKpiStrip).getByRole('tab', { name: 'Kaikki' })).toBeInTheDocument();
      expect(within(gymKpiStrip).getByRole('tab', { name: /Kiinnitetyt/i })).toBeInTheDocument();
      expect(within(gymKpiStrip).getByRole('tab', { name: /Treenatut/i })).toBeInTheDocument();
      expect(within(gymKpiStrip).getByRole('tab', { name: /Omat/i })).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Treenirutiinit' })).not.toBeInTheDocument();

      // Muscle groups are collapsed by default, expand on click and auto-expand on search
      const legsHeader = screen.getByRole('button', { name: /Jalat/i });
      expect(legsHeader).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('button', { name: 'Back Squat' })).not.toBeInTheDocument();
      fireEvent.click(legsHeader);
      expect(legsHeader).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('button', { name: 'Back Squat' })).toBeInTheDocument();
      fireEvent.click(legsHeader);
      expect(legsHeader).toHaveAttribute('aria-expanded', 'false');

      const gymSearch = screen.getByLabelText('Hae saliliikettä');
      fireEvent.change(gymSearch, { target: { value: 'Back Squat' } });
      expect(screen.getByRole('button', { name: /Jalat/i })).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('button', { name: 'Back Squat' })).toBeInTheDocument();
      fireEvent.click(screen.getByLabelText('Tyhjennä liikehaku'));
      expect(screen.getByRole('button', { name: /Jalat/i })).toHaveAttribute('aria-expanded', 'false');

      expect(screen.getByRole('region', { name: 'Käynnissä oleva salitreeni' })).toBeInTheDocument();

      // Expand back from mini bar and click exercise name to open ExerciseDetailModal
      fireEvent.click(screen.getByRole('button', { name: /Avaa salitreeni/i }));
      expect(await screen.findByRole('region', { name: 'Aktiivinen salitreeni' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Back Squat' }));
      const detailDialog = await screen.findByRole('dialog');
      expect(within(detailDialog).getByRole('heading', { name: 'Back Squat' })).toBeInTheDocument();
      fireEvent.click(within(detailDialog).getByRole('tab', { name: 'Muistiinpano' }));
      fireEvent.change(within(detailDialog).getByLabelText(/Pysyvä muistiinpano liikkeelle/i), {
        target: { value: 'Syvä kyykky, vyö mukana' },
      });
      fireEvent.click(within(detailDialog).getByRole('button', { name: 'Tallenna muistiinpano' }));
      fireEvent.click(within(detailDialog).getByRole('button', { name: 'Sulje' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(screen.getByText('Syvä kyykky, vyö mukana')).toBeInTheDocument();

      // Finish workout and save with RPE
      fireEvent.click(screen.getByRole('button', { name: 'Lopeta' }));
      expect(await screen.findByText('Treeni valmis')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Tallenna treeni' }));

      await waitFor(() => {
        expect(screen.queryByRole('region', { name: 'Aktiivinen salitreeni' })).not.toBeInTheDocument();
      });

      // Verify saved gym workout in Historia (Kaikki & Voima) and open in edit mode
      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
      expect(await screen.findByRole('heading', { name: 'Historia' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'Voima' }));

      const expandBtn = await screen.findByRole('button', { name: /näytä tiedot/i });
      fireEvent.click(expandBtn);
      expect(screen.getByRole('button', { name: /Back Squat/i })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Muokkaa treeniä/i }));
      expect(await screen.findByRole('region', { name: 'Muokkaa salitreeniä' })).toBeInTheDocument();
    },
    15000
  );

  it(
    'stacks TimerMiniBar and GymMiniBar simultaneously with has-dual-bars',
    async () => {
      render(<App />);
      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Start MMA round timer
      fireEvent.click(screen.getAllByRole('button', { name: /Ajastin/i })[0]);
      fireEvent.click(await screen.findByRole('button', { name: 'Käynnistä' }));

      // Start empty gym workout, minimize it, and switch away from Ajastin tab
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
      fireEvent.click(await screen.findByRole('button', { name: /Kuntosali/i }));
      fireEvent.click(await screen.findByRole('button', { name: 'Aloita tyhjä treeni' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Pienennä salitreeni' }));
      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
      expect(await screen.findByRole('heading', { name: 'Historia' })).toBeInTheDocument();

      expect(screen.getByRole('region', { name: 'Käynnissä oleva eräajastin' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Käynnissä oleva salitreeni' })).toBeInTheDocument();
      expect(document.querySelector('.app-shell')).toHaveClass('has-timer-bar', 'has-dual-bars');
    },
    15000
  );

  it(
    'allows cancelling a gym workout from finish modal after confirmation without saving',
    async () => {
      render(<App />);
      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
      fireEvent.click(await screen.findByRole('button', { name: /Kuntosali/i }));
      fireEvent.click(screen.getAllByRole('button', { name: 'Aloita' })[0]);

      expect(await screen.findByRole('region', { name: 'Aktiivinen salitreeni' })).toBeInTheDocument();

      // Open finish modal and trigger "Peru treeni" -> opens confirmation dialog
      fireEvent.click(screen.getByRole('button', { name: 'Lopeta' }));
      expect(await screen.findByText('Treeni valmis')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Peru treeni/i }));
      const confirmHeading = await screen.findByRole('heading', { name: 'Perutaanko salitreeni?' });
      const confirmDialog = confirmHeading.closest('[role="dialog"]') as HTMLElement;
      expect(within(confirmDialog).getByText(/Oletko varma/i)).toBeInTheDocument();

      // Backing out keeps finish modal and active workout intact
      fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Takaisin' }));
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Perutaanko salitreeni?' })).not.toBeInTheDocument();
      });
      expect(screen.getByText('Treeni valmis')).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Aktiivinen salitreeni' })).toBeInTheDocument();

      // Re-open and confirm cancellation -> discards workout without saving
      fireEvent.click(screen.getByRole('button', { name: /Peru treeni/i }));
      const secondHeading = await screen.findByRole('heading', { name: 'Perutaanko salitreeni?' });
      const secondDialog = secondHeading.closest('[role="dialog"]') as HTMLElement;
      fireEvent.click(within(secondDialog).getByRole('button', { name: 'Peru treeni' }));

      await waitFor(() => {
        expect(screen.queryByRole('region', { name: 'Aktiivinen salitreeni' })).not.toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
      expect(await screen.findByRole('heading', { name: 'Historia' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /näytä tiedot/i })).not.toBeInTheDocument();
    },
    15000
  );

  it(
    'preserves Huomioi asennot across multiple existing techniques when enabled sequentially',
    async () => {
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Navigate to Kirjasto and expand Lopetukset (contains RNC and Armbar, both stance-agnostic by default)
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjasto/i })[0]);
      expect(
        await screen.findByRole('heading', { name: 'Kirjasto' }, { timeout: 5000 })
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Lopetukset/i }));

      // Enable stance awareness on RNC
      fireEvent.click(screen.getByRole('button', { name: 'RNC' }));
      let detailDialog = await screen.findByRole('dialog');
      fireEvent.click(within(detailDialog).getByLabelText(/Huomioi asennot/i));
      const rncStanceTabs = within(detailDialog).getByRole('tablist', {
        name: 'Muokattava asento',
      });
      fireEvent.click(within(rncStanceTabs).getByRole('tab', { name: 'Southpaw' }));
      fireEvent.click(within(detailDialog).getByRole('button', { name: 'Aloittelija' }));
      fireEvent.click(within(detailDialog).getByRole('button', { name: 'Tallenna muutokset' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      // Enable stance awareness on Armbar
      fireEvent.click(screen.getByRole('button', { name: 'Armbar' }));
      detailDialog = await screen.findByRole('dialog');
      fireEvent.click(within(detailDialog).getByLabelText(/Huomioi asennot/i));
      const armbarStanceTabs = within(detailDialog).getByRole('tablist', {
        name: 'Muokattava asento',
      });
      fireEvent.click(within(armbarStanceTabs).getByRole('tab', { name: 'Southpaw' }));
      fireEvent.click(within(detailDialog).getByRole('button', { name: 'Eliitti' }));
      fireEvent.click(within(detailDialog).getByRole('button', { name: 'Tallenna muutokset' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      // Both RNC and Armbar must retain stance toggle badges and distinct Southpaw proficiencies
      const rncRow = screen.getByRole('button', { name: 'RNC' }).closest('.tech-row') as HTMLElement;
      const armbarRow = screen
        .getByRole('button', { name: 'Armbar' })
        .closest('.tech-row') as HTMLElement;

      expect(
        within(rncRow).getByRole('button', { name: /Vaihda tekniikan RNC asento/i })
      ).toBeInTheDocument();
      expect(
        within(armbarRow).getByRole('button', { name: /Vaihda tekniikan Armbar asento/i })
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole('tab', { name: 'Southpaw' }));
      expect(within(rncRow).getByLabelText('Taitotaso: Aloittelija')).toBeInTheDocument();
      expect(within(armbarRow).getByLabelText('Taitotaso: Eliitti')).toBeInTheDocument();
    },
    15000
  );

  it(
    'portals Salitila and confirmation dialogs to document.body after tab transition and handles Escape cleanly',
    async () => {
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Switch from Tänään to Ajastin so .tab-view-stage receives directional slide class
      fireEvent.click(screen.getAllByRole('button', { name: /Ajastin/i })[0]);
      expect(
        await screen.findByRole('heading', { name: 'Eräajastin' }, { timeout: 5000 })
      ).toBeInTheDocument();

      const tabStage = document.querySelector('.tab-view-stage');
      expect(tabStage).not.toBeNull();
      expect(tabStage?.querySelector('.timer-instrument')).not.toBeNull();

      // Enter Salitila
      fireEvent.click(screen.getByRole('button', { name: 'Avaa koko näytön salitila' }));
      const focusOverlay = document.querySelector('.timer-focus-mode');
      expect(focusOverlay).not.toBeNull();
      expect(focusOverlay?.parentElement).toBe(document.body);
      expect(tabStage?.querySelector('.timer-focus-mode')).toBeNull();

      // Start timer and open reset confirmation dialog inside Salitila
      fireEvent.click(within(focusOverlay as HTMLElement).getByRole('button', { name: 'Käynnistä' }));
      fireEvent.click(within(focusOverlay as HTMLElement).getByRole('button', { name: 'Nollaa' }));

      const confirmDialog = await screen.findByRole('dialog');
      const modalBackdrop = confirmDialog.closest('.modal-backdrop');
      expect(modalBackdrop?.parentElement).toBe(document.body);

      // Escape dismisses the confirmation dialog without exiting Salitila
      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(document.querySelector('.timer-focus-mode')).not.toBeNull();

      // Pressing Escape again exits Salitila and mounts instrument back inside .tab-view-stage
      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() => {
        expect(document.querySelector('.timer-focus-mode')).toBeNull();
      });
      expect(tabStage?.querySelector('.timer-instrument')).not.toBeNull();

      // Enter Salitila again and close via Poistu button
      fireEvent.click(screen.getByRole('button', { name: 'Avaa koko näytön salitila' }));
      expect(document.querySelector('.timer-focus-mode')?.parentElement).toBe(document.body);
      fireEvent.click(screen.getByRole('button', { name: 'Poistu koko näytön salitilasta' }));
      expect(document.querySelector('.timer-focus-mode')).toBeNull();
      expect(tabStage?.querySelector('.timer-instrument')).not.toBeNull();
    },
    15000
  );

  it(
    'navigates back cleanly from #trends to #today, ignores #main-content, and guards active gym workout when editing history',
    async () => {
      window.localStorage.setItem(
        'reflexion_data_v1',
        JSON.stringify({
          version: 1,
          topics: [{ id: 'topic-boxing', name: 'Nyrkkeily', color: '#3b82f6', category: 'mma' }],
          techniques: [],
          sessions: [
            {
              id: 'mma-prev',
              date: '2026-12-10',
              durationMinutes: 75,
              rpe: 8,
              sessionTypes: ['sparring'],
              topicIds: ['topic-boxing'],
              techniqueIds: [],
              notes: 'MMA-treeni',
              createdAt: '2026-12-10T18:00:00.000Z',
            },
            {
              id: 'gym-prev',
              date: '2026-12-15',
              durationMinutes: 50,
              rpe: 7,
              sessionTypes: ['gym'],
              topicIds: [],
              techniqueIds: [],
              notes: 'Vanha sali',
              createdAt: '2026-12-15T18:00:00.000Z',
              gymWorkout: {
                name: 'Vanha Voima A',
                exercises: [
                  {
                    id: 'gx-1',
                    exerciseId: 'ex-back-squat',
                    exerciseName: 'Back Squat',
                    restSeconds: 180,
                    sets: [{ id: 'gs-1', weightKg: 100, reps: 5, type: 'normal', completed: true }],
                  },
                ],
              },
            },
          ],
        })
      );

      render(<App />);
      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Switch to #trends and then back to explicit #today
      fireEvent.click(screen.getByRole('tab', { name: 'Trendit' }));
      expect(await screen.findByRole('heading', { name: 'Trendit' })).toBeInTheDocument();
      act(() => {
        window.location.hash = '#today';
        window.dispatchEvent(new Event('hashchange'));
      });
      expect(await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE })).toBeInTheDocument();

      // QuickLog "Kopioi edellinen" skips gym-prev and copies mma-prev (75 min, RPE 8)
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
      fireEvent.click(await screen.findByRole('button', { name: /Vapaaottelu/i }));
      fireEvent.click(await screen.findByRole('button', { name: /Kopioi edellinen/i }));
      expect((screen.getByLabelText(/Kesto/i) as HTMLInputElement).value).toBe('75');
      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      // Ignore #main-content hash on History tab
      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
      expect(await screen.findByRole('heading', { name: 'Historia' })).toBeInTheDocument();
      act(() => {
        window.location.hash = '#main-content';
        window.dispatchEvent(new Event('hashchange'));
      });
      expect(screen.getByRole('heading', { name: 'Historia' })).toBeInTheDocument();

      // Start live gym workout, minimize, and try editing gym-prev -> shows confirmation dialog
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
      const pickerDialog = await screen.findByRole('dialog');
      fireEvent.click(within(pickerDialog).getByRole('button', { name: /Kuntosali/i }));
      fireEvent.click(await screen.findByRole('button', { name: 'Aloita tyhjä treeni' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Pienennä salitreeni' }));

      fireEvent.click(screen.getByRole('tab', { name: 'Voima' }));
      fireEvent.click(await screen.findByRole('button', { name: /näytä tiedot/i }));
      fireEvent.click(screen.getByRole('button', { name: /Muokkaa treeniä/i }));
      expect(
        await screen.findByRole('heading', { name: 'Hylätäänkö keskeneräinen salitreeni?' })
      ).toBeInTheDocument();

      // Cancelling keeps active workout minimized
      fireEvent.click(screen.getByRole('button', { name: 'Peruuta' }));
      await waitFor(() => {
        expect(
          screen.queryByRole('heading', { name: 'Hylätäänkö keskeneräinen salitreeni?' })
        ).not.toBeInTheDocument();
      });
      expect(screen.getByRole('region', { name: 'Käynnissä oleva salitreeni' })).toBeInTheDocument();
    },
    20000
  );

  it(
    'keeps bottom-nav mounted and skips runViewTransition during tab and Tänään/Trendit switches',
    async () => {
      const vtSpy = vi.spyOn(motion, 'runViewTransition');
      try {
        render(<App />);

        expect(
          await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
        ).toBeInTheDocument();

        // Load demo data so Tänään / Trendit segmented tabs are rendered
        fireEvent.click(screen.getByRole('button', { name: 'Lataa esimerkkidata' }));
        expect(await screen.findByRole('tab', { name: 'Trendit' })).toBeInTheDocument();

        const bottomNav = document.querySelector('.bottom-nav') as HTMLElement;
        expect(bottomNav).toBeInTheDocument();

        // Tänään -> Kirjasto
        fireEvent.click(within(bottomNav).getByRole('button', { name: 'Kirjasto' }));
        expect(
          await screen.findByRole('heading', { name: 'Kirjasto' }, { timeout: 5000 })
        ).toBeInTheDocument();
        expect(document.querySelector('.bottom-nav')).toBeInTheDocument();
        expect(document.querySelector('.tab-view-stage')).toHaveClass('is-dir-right');

        // Kirjasto -> Ajastin
        fireEvent.click(within(bottomNav).getByRole('button', { name: 'Ajastin' }));
        expect(
          await screen.findByRole('heading', { name: 'Eräajastin' }, { timeout: 5000 })
        ).toBeInTheDocument();
        expect(document.querySelector('.bottom-nav')).toBeInTheDocument();
        expect(document.querySelector('.tab-view-stage')).toHaveClass('is-dir-right');

        // Ajastin -> Tänään
        fireEvent.click(within(bottomNav).getByRole('button', { name: 'Tänään' }));
        expect(
          await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 5000 })
        ).toBeInTheDocument();
        expect(document.querySelector('.bottom-nav')).toBeInTheDocument();
        expect(document.querySelector('.tab-view-stage')).toHaveClass('is-dir-left');

        // Tänään -> Trendit -> Tänään
        fireEvent.click(screen.getByRole('tab', { name: 'Trendit' }));
        await waitFor(() => {
          expect(window.location.hash).toBe('#trends');
        });
        expect(document.querySelector('.bottom-nav')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('tab', { name: 'Tänään' }));
        await waitFor(() => {
          expect(window.location.hash).toBe('#today');
        });
        expect(document.querySelector('.bottom-nav')).toBeInTheDocument();

        expect(vtSpy).not.toHaveBeenCalled();
      } finally {
        vtSpy.mockRestore();
      }
    },
    15000
  );

  it(
    'prunes deleted topic and technique IDs from restored QuickLog draft',
    async () => {
      window.localStorage.setItem(
        'reflexion_quicklog_draft_v1',
        JSON.stringify({
          date: '2026-12-30',
          durationInput: '60',
          rpe: 7,
          sessionTypes: ['technique'],
          topicIds: ['deleted-topic-id'],
          techniqueIds: ['deleted-tech-id'],
          notes: 'Luonnos ilman olemassa olevia aiheita',
          nextFocus: '',
          sparringRoundsInput: '',
          roundDurationInput: '',
          updatedAt: Date.now(),
        })
      );

      render(<App />);
      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa treeni/i })[0]);
      fireEvent.click(await screen.findByRole('button', { name: /Vapaaottelu/i }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText(/0 aihetta • 0 tekniikkaa/i)).toBeInTheDocument();

      // Submitting without selecting a real topic is blocked by validation
      fireEvent.click(within(dialog).getByRole('button', { name: 'Tallenna treeni' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    },
    15000
  );

  it(
    'guards dirty QuickLog edits when clicking TimerMiniBar',
    async () => {
      render(<App />);
      expect(
        await screen.findByRole('heading', { name: TODAY_DATE_HEADING_RE }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Create an MMA session first
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa treeni/i })[0]);
      fireEvent.click(await screen.findByRole('button', { name: /Vapaaottelu/i }));
      let dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Nyrkkeily' }));
      fireEvent.click(within(dialog).getByRole('button', { name: 'Tallenna treeni' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      // Start round timer so TimerMiniBar appears
      fireEvent.click(screen.getAllByRole('button', { name: /Ajastin/i })[0]);
      expect(await screen.findByRole('heading', { name: 'Eräajastin' })).toBeInTheDocument();
      fireEvent.click(await screen.findByRole('button', { name: 'Käynnistä' }));

      // Go to History and edit the session
      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
      expect(await screen.findByRole('heading', { name: 'Historia' })).toBeInTheDocument();
      const miniBar = await screen.findByRole('button', { name: 'Avaa ajastinnäkymä' });
      fireEvent.click(screen.getByRole('button', { name: /näytä tiedot/i }));
      fireEvent.click(await screen.findByRole('button', { name: /Muokkaa/i }));

      dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: /Muistiinpanot/i }));
      const notesField = within(dialog).getByPlaceholderText(/Mikä toimi/i);
      fireEvent.change(notesField, { target: { value: 'Keskeneräinen muokkaus' } });

      // Clicking TimerMiniBar must open the discard confirmation dialog
      fireEvent.click(miniBar);
      expect(
        await screen.findByRole('heading', { name: 'Hylätäänkö tallentamattomat muutokset?' })
      ).toBeInTheDocument();
    },
    20000
  );
});
