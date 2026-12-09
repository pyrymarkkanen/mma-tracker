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

describe('MatLog App integration', () => {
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
      await screen.findByText('Treenistatistiikat', {}, { timeout: 10000 })
    ).toBeInTheDocument();

    // Navigate to Kirjaa tab (sidebar button)
    const logButtons = screen.getAllByRole('button', { name: /Kirjaa/i });
    fireEvent.click(logButtons[0]);

    expect(
      await screen.findByText('Pikavalinta & treenipohjat', {}, { timeout: 5000 })
    ).toBeInTheDocument();

    // Select a topic and enter notes
    const boxingBtn = screen.getByRole('button', { name: 'Nyrkkeily' });
    fireEvent.click(boxingBtn);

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

    // Redirects back to dashboard and shows session count 1
    await waitFor(
      () => {
        expect(screen.getByText('Treenistatistiikat')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Navigate to Historia, expand the collapsed session card, and delete the session, then Undo
    fireEvent.click(screen.getAllByRole('button', { name: /Historia/i })[0]);
    const expandBtn = await screen.findByRole('button', { name: /näytä tiedot/i }, { timeout: 5000 });
    expect(screen.queryByText('Hyvä jab-harjoitus')).not.toBeInTheDocument();

    fireEvent.click(expandBtn);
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
        await screen.findByText('Treenistatistiikat', {}, { timeout: 10000 })
      ).toBeInTheDocument();

      // Log a session with nextFocus
      fireEvent.click(screen.getAllByRole('button', { name: /Kirjaa/i })[0]);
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

      // Start Timer, switch to Techniques, verify TimerMiniBar appears and state persists
      fireEvent.click(screen.getAllByRole('button', { name: /Ajastin/i })[0]);
      const startBtn = await screen.findByRole('button', { name: 'Käynnistä' }, { timeout: 5000 });
      fireEvent.click(startBtn);

      fireEvent.click(screen.getAllByRole('button', { name: /Tekniikat/i })[0]);
      expect(
        await screen.findByRole('region', { name: 'Käynnissä oleva eräajastin' }, { timeout: 5000 })
      ).toBeInTheDocument();

      // Pause from mini bar and return to TimerView
      fireEvent.click(screen.getByRole('button', { name: 'Pysäytä ajastin' }));
      expect(screen.getByRole('button', { name: 'Jatka ajastinta' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Avaa ajastinnäkymä' }));
      expect(await screen.findByRole('button', { name: 'Jatka' }, { timeout: 5000 })).toBeInTheDocument();
    },
    15000
  );
});
