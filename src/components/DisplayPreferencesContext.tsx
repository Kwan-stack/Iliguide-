import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  applyDisplayPreferencesToDocument,
  persistDisplayPreferences,
  readDisplayPreferences,
  type DisplayPreferences,
  type TextSizeMode,
  type ThemeMode,
} from '../lib/displayPreferences';

type DisplayPreferencesContextValue = DisplayPreferences & {
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setTextSize: (size: TextSizeMode) => void;
  setDataSaver: (enabled: boolean) => void;
  toggleDataSaver: () => void;
};

const DisplayPreferencesContext = createContext<DisplayPreferencesContextValue | null>(null);

function getInitialPreferences(): DisplayPreferences {
  if (typeof window === 'undefined') {
    return { theme: 'light', textSize: 'normal', dataSaver: false, dataSaverOverride: false };
  }
  const prefs = readDisplayPreferences(
    window.localStorage,
    window.navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } },
  );
  applyDisplayPreferencesToDocument(prefs, document.documentElement);
  return prefs;
}

export function DisplayPreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<DisplayPreferences>(getInitialPreferences);

  useEffect(() => {
    applyDisplayPreferencesToDocument(prefs, document.documentElement);
    persistDisplayPreferences(prefs, window.localStorage);
  }, [prefs]);

  const setTheme = useCallback((theme: ThemeMode) => {
    setPrefs((current) => (current.theme === theme ? current : { ...current, theme }));
  }, []);

  const toggleTheme = useCallback(() => {
    setPrefs((current) => ({ ...current, theme: current.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const setTextSize = useCallback((textSize: TextSizeMode) => {
    setPrefs((current) => (current.textSize === textSize ? current : { ...current, textSize }));
  }, []);

  const setDataSaver = useCallback((dataSaver: boolean) => {
    setPrefs((current) => ({ ...current, dataSaver, dataSaverOverride: true }));
  }, []);

  const toggleDataSaver = useCallback(() => {
    setPrefs((current) => ({ ...current, dataSaver: !current.dataSaver, dataSaverOverride: true }));
  }, []);

  const value = useMemo<DisplayPreferencesContextValue>(
    () => ({
      ...prefs,
      setTheme,
      toggleTheme,
      setTextSize,
      setDataSaver,
      toggleDataSaver,
    }),
    [prefs, setDataSaver, setTextSize, setTheme, toggleDataSaver, toggleTheme],
  );

  return (
    <DisplayPreferencesContext.Provider value={value}>
      {children}
    </DisplayPreferencesContext.Provider>
  );
}

export function useDisplayPreferences(): DisplayPreferencesContextValue {
  const ctx = useContext(DisplayPreferencesContext);
  if (!ctx) {
    return {
      theme: 'light',
      textSize: 'normal',
      dataSaver: false,
      dataSaverOverride: false,
      setTheme: () => {},
      toggleTheme: () => {},
      setTextSize: () => {},
      setDataSaver: () => {},
      toggleDataSaver: () => {},
    };
  }
  return ctx;
}
