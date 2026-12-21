import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultPreferences } from '../utils/preferences';
import { THEME_STORAGE_KEY } from '../utils/theme';
import { SettingsView } from './SettingsView';

const mockUseAuth = vi.fn();
const mockUseTraining = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../context/TrainingContext', () => ({
  useTraining: () => mockUseTraining(),
}));

function buildTrainingMock(overrides: Record<string, unknown> = {}) {
  return {
    data: { version: 1, topics: [], techniques: [], sessions: [] },
    preferences: createDefaultPreferences(),
    updatePreferences: vi.fn(),
    loadDemoData: vi.fn(),
    importData: vi.fn(),
    resetData: vi.fn(),
    clearLocalCache: vi.fn(),
    showToast: vi.fn(),
    syncStatus: 'synced',
    lastSyncedAt: '2026-12-15T19:50:00.000Z',
    lastSyncedUserId: 'user-1',
    syncError: null,
    hasPendingChanges: false,
    syncNow: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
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

describe('SettingsView sign-out confirmation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const ls = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
  });

  it('requires confirmation before signing out and cancels cleanly on Peruuta', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'fighter@example.com' },
      isConfigured: true,
      signOut,
    });
    mockUseTraining.mockReturnValue(buildTrainingMock());

    render(<SettingsView onOpenAuth={vi.fn()} />);

    // First tap opens confirmation dialog without signing out
    fireEvent.click(screen.getByRole('button', { name: 'Kirjaudu ulos' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Kirjaudutaanko ulos?' })).toBeInTheDocument();
    expect(within(dialog).getByText(/Oletko varma, että haluat kirjautua ulos/i)).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();

    // Cancel closes dialog without signing out
    fireEvent.click(within(dialog).getByRole('button', { name: 'Peruuta' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(signOut).not.toHaveBeenCalled();

    // Re-open and confirm sign-out
    fireEvent.click(screen.getByRole('button', { name: 'Kirjaudu ulos' }));
    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Kirjaudu ulos' }));
    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
    });
  });

  it('clears local cache on sign-out when the shared-device checkbox is selected', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    const clearLocalCache = vi.fn();
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'fighter@example.com' },
      isConfigured: true,
      signOut,
    });
    mockUseTraining.mockReturnValue(buildTrainingMock({ clearLocalCache }));

    render(<SettingsView onOpenAuth={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Kirjaudu ulos' }));
    const dialog = await screen.findByRole('dialog');
    const checkbox = within(dialog).getByRole('checkbox');
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Kirjaudu ulos' }));
    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(clearLocalCache).toHaveBeenCalledTimes(1);
    });
  });

  it('escalates to unsynced-changes warning when sync fails after sign-out confirmation', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    const syncNow = vi.fn().mockResolvedValue(false);
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'fighter@example.com' },
      isConfigured: true,
      signOut,
    });
    mockUseTraining.mockReturnValue(
      buildTrainingMock({
        hasPendingChanges: true,
        syncStatus: 'offline',
        syncNow,
      })
    );

    render(<SettingsView onOpenAuth={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Kirjaudu ulos' }));
    const firstDialog = await screen.findByRole('dialog');
    expect(within(firstDialog).getByRole('heading', { name: 'Kirjaudutaanko ulos?' })).toBeInTheDocument();
    fireEvent.click(within(firstDialog).getByRole('button', { name: 'Kirjaudu ulos' }));

    await waitFor(() => {
      expect(syncNow).toHaveBeenCalledTimes(1);
    });
    expect(signOut).not.toHaveBeenCalled();

    const unsyncedDialog = await screen.findByRole('dialog');
    expect(
      within(unsyncedDialog).getByRole('heading', { name: 'Synkronoimattomia muutoksia' })
    ).toBeInTheDocument();
    fireEvent.click(within(unsyncedDialog).getByRole('button', { name: 'Kirjaudu ulos silti' }));

    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
    });
  });

  it('toggles between Grafiitti and AMOLED themes and updates DOM & meta theme-color', () => {
    const themeMeta = document.createElement('meta');
    themeMeta.setAttribute('name', 'theme-color');
    themeMeta.setAttribute('content', '#131315');
    document.head.appendChild(themeMeta);

    try {
      mockUseAuth.mockReturnValue({
        user: null,
        isConfigured: false,
        signOut: vi.fn(),
      });
      mockUseTraining.mockReturnValue(buildTrainingMock());

      render(<SettingsView onOpenAuth={vi.fn()} />);

      const appearanceSection = screen.getByRole('region', { name: 'Ulkoasu' });
      const graphiteBtn = within(appearanceSection).getByRole('button', { name: 'Grafiitti' });
      const amoledBtn = within(appearanceSection).getByRole('button', { name: 'AMOLED' });

      expect(graphiteBtn).toHaveAttribute('aria-pressed', 'true');
      expect(amoledBtn).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(amoledBtn);
      expect(amoledBtn).toHaveAttribute('aria-pressed', 'true');
      expect(document.documentElement.getAttribute('data-theme')).toBe('amoled');
      expect(themeMeta.getAttribute('content')).toBe('#000000');
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('amoled');

      fireEvent.click(graphiteBtn);
      expect(graphiteBtn).toHaveAttribute('aria-pressed', 'true');
      expect(document.documentElement.getAttribute('data-theme')).toBeNull();
      expect(themeMeta.getAttribute('content')).toBe('#131315');
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('default');
    } finally {
      themeMeta.remove();
    }
  });
});
