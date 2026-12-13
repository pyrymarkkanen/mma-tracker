import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';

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
        await screen.findByRole('heading', { name: 'Tänään' }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Navigate to Kirjaa tab (sidebar button)
      const logButtons = screen.getAllByRole('button', { name: /Kirjaa/i });
      fireEvent.click(logButtons[0]);

      expect(
        await screen.findByText('Treenipohjat', {}, { timeout: 5000 })
      ).toBeInTheDocument();

      // Select a topic and expand notes disclosure
      const boxingBtn = screen.getByRole('button', { name: 'Nyrkkeily' });
      fireEvent.click(boxingBtn);

      fireEvent.click(
        screen.getByRole('button', { name: /Muistiinpanot & Seuraava fokus/i })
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

      // Return to Kirjaa and verify draft persisted
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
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
        await screen.findByRole('heading', { name: 'Tänään' }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Log a session with nextFocus
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
      const notesToggle = await screen.findByRole(
        'button',
        { name: /Muistiinpanot & Seuraava fokus/i },
        { timeout: 5000 }
      );
      fireEvent.click(notesToggle);
      expect(
        await screen.findByLabelText(/Seuraavan treenin fokus/i, {}, { timeout: 5000 })
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Nyrkkeily' }));
      fireEvent.change(screen.getByLabelText(/Seuraavan treenin fokus/i), {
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
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
      expect(
        await screen.findByRole('region', { name: 'Tämän treenin fokus' }, { timeout: 5000 })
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
        { name: 'Kuittaa fokus tehdyksi' },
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
      const pickerSearch = await screen.findByLabelText('Hae fokustekniikkaa');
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
        await screen.findByRole('heading', { name: 'Tänään' }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Navigate to Tekniikat
      fireEvent.click(screen.getAllByRole('button', { name: /Tekniikat/i })[0]);
      const techCardBtn = await screen.findByRole('button', { name: 'Jab' }, { timeout: 5000 });
      fireEvent.click(techCardBtn);

      // Edit name so modal becomes dirty
      const nameInput = await screen.findByLabelText('Tekniikan nimi');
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
        await screen.findByRole('heading', { name: 'Tänään' }, { timeout: 10000 })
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
        await screen.findByRole('heading', { name: 'Tänään' }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Load demo data from 0-session onboarding
      fireEvent.click(screen.getByRole('button', { name: /Lataa esimerkkidata/i }));

      expect(await screen.findByRole('meter', { name: 'Viikkotavoite' })).toBeInTheDocument();
      expect(
        screen.getByRole('meter', { name: 'Kuormitustasapaino ACWR' })
      ).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Viikon rytmi' })).toBeInTheDocument();

      // Switch to Trendit tab and verify lazy TrendsPanel + #trends hash + dynamic header
      const trendsTab = screen.getByRole('tab', { name: 'Trendit' });
      fireEvent.click(trendsTab);

      expect(window.location.hash).toBe('#trends');
      expect(
        await screen.findByRole('heading', { name: 'Trendit' }, { timeout: 10000 })
      ).toBeInTheDocument();
      expect(screen.getByText('ANALYTIIKKA · 30 PV')).toBeInTheDocument();

      // Wait for lazy TrendsPanel chunk to resolve before querying controls inside it
      const rangeGroup = await screen.findByRole('group', { name: 'Aikaväli' }, { timeout: 10000 });
      expect(rangeGroup).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '90 pv' }));
      expect(screen.getByText('ANALYTIIKKA · 90 PV')).toBeInTheDocument();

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

      // TrainingDistributionCard tabs: Aihealueet <-> Treenityypit
      expect(screen.getByRole('group', { name: 'Aihealueiden mittari' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'Treenityypit' }));
      expect(screen.queryByRole('group', { name: 'Aihealueiden mittari' })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: 'Aihealueet' }));
      expect(screen.getByRole('group', { name: 'Aihealueiden mittari' })).toBeInTheDocument();

      // ActivityHeatmap consistency header
      expect(screen.getByRole('heading', { name: 'Aktiivisuus' })).toBeInTheDocument();
      expect(screen.getByLabelText('12 viikon johdonmukaisuus')).toBeInTheDocument();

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
    },
    15000
  );

  it(
    'handles nested Escape cleanly between dirty QuickLog edit sheet and ConfirmDialog',
    async () => {
      render(<App />);

      expect(
        await screen.findByRole('heading', { name: 'Tänään' }, { timeout: 10000 })
      ).toBeInTheDocument();

      // Log a quick session
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
      fireEvent.click(await screen.findByRole('button', { name: 'Nyrkkeily' }));
      fireEvent.click(screen.getByRole('button', { name: /Tallenna treeni/i }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      // Open Historia and edit the logged session
      fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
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
});
