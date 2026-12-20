import { useEffect, useSyncExternalStore } from 'react';

export type AppTheme = 'default' | 'amoled';

export const THEME_STORAGE_KEY = 'reflexion_theme_v1';

export const THEME_META_COLORS: Record<AppTheme, string> = {
  default: '#131315',
  amoled: '#000000',
};

const listeners = new Set<() => void>();
let fallbackTheme: AppTheme = 'default';
let storageWriteFailed = false;

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

export function loadTheme(): AppTheme {
  if (typeof window === 'undefined') return 'default';
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === null && storageWriteFailed) {
      return fallbackTheme;
    }
    return raw === 'amoled' ? 'amoled' : 'default';
  } catch {
    return fallbackTheme;
  }
}

export function applyTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'amoled') {
    root.setAttribute('data-theme', 'amoled');
  } else {
    root.removeAttribute('data-theme');
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_META_COLORS[theme]);
  }
}

export function setTheme(theme: AppTheme): void {
  fallbackTheme = theme;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      storageWriteFailed = false;
    } catch {
      storageWriteFailed = true;
    }
  }
  applyTheme(theme);
  notifyListeners();
}

export function initTheme(): AppTheme {
  const theme = loadTheme();
  applyTheme(theme);
  return theme;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY || event.key === null) {
      applyTheme(loadTheme());
      notifyListeners();
    }
  };
  window.addEventListener('storage', handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}

export function useTheme(): readonly [AppTheme, (next: AppTheme) => void] {
  const theme = useSyncExternalStore<AppTheme>(subscribe, loadTheme, () => 'default');

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  return [theme, setTheme] as const;
}
