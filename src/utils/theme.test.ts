import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  initTheme,
  loadTheme,
  setTheme,
  THEME_META_COLORS,
  THEME_STORAGE_KEY,
} from './theme';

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

describe('theme utilities', () => {
  let themeMeta: HTMLMetaElement;

  beforeEach(() => {
    const ls = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
    document.documentElement.removeAttribute('data-theme');
    themeMeta = document.createElement('meta');
    themeMeta.setAttribute('name', 'theme-color');
    themeMeta.setAttribute('content', THEME_META_COLORS.default);
    document.head.appendChild(themeMeta);
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
    themeMeta.remove();
    vi.restoreAllMocks();
  });

  it('defaults to "default" when storage is empty or contains an invalid value', () => {
    expect(loadTheme()).toBe('default');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'neon-pink');
    expect(loadTheme()).toBe('default');
  });

  it('persists amoled theme, sets data-theme="amoled", and updates meta theme-color', () => {
    setTheme('amoled');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('amoled');
    expect(document.documentElement.getAttribute('data-theme')).toBe('amoled');
    expect(themeMeta.getAttribute('content')).toBe('#000000');
  });

  it('restores default theme by removing data-theme and resetting meta theme-color', () => {
    setTheme('amoled');
    setTheme('default');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('default');
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();
    expect(themeMeta.getAttribute('content')).toBe('#131315');
  });

  it('initTheme applies persisted amoled preference to DOM and meta tag', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'amoled');
    expect(initTheme()).toBe('amoled');
    expect(document.documentElement.getAttribute('data-theme')).toBe('amoled');
    expect(themeMeta.getAttribute('content')).toBe('#000000');
  });

  it('keeps selected theme in memory for the current session when localStorage throws', () => {
    const brokenStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    Object.defineProperty(window, 'localStorage', { value: brokenStorage, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', {
      value: brokenStorage,
      configurable: true,
    });

    setTheme('default');
    expect(loadTheme()).toBe('default');
    expect(() => setTheme('amoled')).not.toThrow();
    expect(loadTheme()).toBe('amoled');
    expect(document.documentElement.getAttribute('data-theme')).toBe('amoled');
    expect(themeMeta.getAttribute('content')).toBe('#000000');
  });
});
