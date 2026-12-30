import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light';
export type ThemePreference = 'dark' | 'light' | 'auto';

interface ThemeContextValue {
  /** Resolved active visual theme ('dark' | 'light'). Always resolves 'auto' via prefers-color-scheme. */
  theme: ThemeMode;
  /** User's stored preference ('dark' | 'light' | 'auto'). */
  themePreference: ThemePreference;
  isAutoTheme: boolean;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  setThemePreference: (pref: ThemePreference) => void;
  cycleThemePreference: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  themePreference: 'dark',
  isAutoTheme: false,
  toggleTheme: () => {},
  setTheme: () => {},
  setThemePreference: () => {},
  cycleThemePreference: () => {}
});

const THEME_STORAGE_KEY = 'cineverse_theme_mode';

function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'dark';
  }
}

function resolveTheme(pref: ThemePreference, systemTheme: ThemeMode): ThemeMode {
  return pref === 'auto' ? systemTheme : pref;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'auto') {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'dark';
  });

  const [systemTheme, setSystemTheme] = useState<ThemeMode>(() => getSystemTheme());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemTheme(media.matches ? 'dark' : 'light');
    sync();
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', sync);
      return () => media.removeEventListener('change', sync);
    }
    // Legacy Safari fallback
    media.addListener?.(sync);
    return () => media.removeListener?.(sync);
  }, []);

  const theme = resolveTheme(themePreference, systemTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
    root.style.colorScheme = theme;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'light' ? '#F7F8FB' : '#090205');
    }

    try {
      localStorage.setItem(THEME_STORAGE_KEY, themePreference);
    } catch {
      // Ignore storage access errors
    }
  }, [theme, themePreference]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemePreferenceState(next);
  }, []);

  const setThemePreference = useCallback((next: ThemePreference) => {
    setThemePreferenceState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemePreferenceState((prev) => {
      const currentResolved = resolveTheme(prev, getSystemTheme());
      return currentResolved === 'dark' ? 'light' : 'dark';
    });
  }, []);

  const cycleThemePreference = useCallback(() => {
    setThemePreferenceState((prev) => {
      if (prev === 'dark') return 'light';
      if (prev === 'light') return 'auto';
      return 'dark';
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        themePreference,
        isAutoTheme: themePreference === 'auto',
        toggleTheme,
        setTheme,
        setThemePreference,
        cycleThemePreference
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
