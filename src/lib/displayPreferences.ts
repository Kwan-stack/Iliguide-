export type ThemeMode = 'light' | 'dark';
export type TextSizeMode = 'normal' | 'large' | 'xlarge';

export type DisplayPreferences = {
  theme: ThemeMode;
  textSize: TextSizeMode;
  dataSaver: boolean;
  dataSaverOverride: boolean;
};

export const DISPLAY_STORAGE_KEYS = {
  theme: 'iliguide.display.theme',
  textSize: 'iliguide.display.text-size',
  dataSaver: 'iliguide.display.data-saver',
} as const;

export const TEXT_SIZE_SCALES: Record<TextSizeMode, { percent: number; scale: number; label: string; shortLabel: string }> = {
  normal: { percent: 100, scale: 1, label: 'Normal', shortLabel: '100%' },
  large: { percent: 115, scale: 1.15, label: 'Large', shortLabel: '115%' },
  xlarge: { percent: 125, scale: 1.25, label: 'Extra Large', shortLabel: '125%' },
};

export const TEXT_SIZE_ORDER: readonly TextSizeMode[] = ['normal', 'large', 'xlarge'] as const;

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type NavigatorWithConnection = {
  connection?: { saveData?: boolean; effectiveType?: string };
  mozConnection?: { saveData?: boolean; effectiveType?: string };
  webkitConnection?: { saveData?: boolean; effectiveType?: string };
};

export function detectNetworkSaveData(nav?: NavigatorWithConnection | null): boolean {
  if (!nav) return false;
  const conn = nav.connection ?? nav.mozConnection ?? nav.webkitConnection;
  if (!conn) return false;
  return Boolean(conn.saveData || conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g');
}

export function normalizeTheme(value: unknown): ThemeMode {
  return value === 'dark' ? 'dark' : 'light';
}

export function normalizeTextSize(value: unknown): TextSizeMode {
  if (value === 'large' || value === 'xlarge') return value;
  return 'normal';
}

export function readDisplayPreferences(
  storage?: StorageLike | null,
  nav?: NavigatorWithConnection | null,
): DisplayPreferences {
  let theme: ThemeMode = 'light';
  let textSize: TextSizeMode = 'normal';
  let storedDataSaver: string | null = null;

  try {
    if (storage) {
      theme = normalizeTheme(storage.getItem(DISPLAY_STORAGE_KEYS.theme));
      textSize = normalizeTextSize(storage.getItem(DISPLAY_STORAGE_KEYS.textSize));
      storedDataSaver = storage.getItem(DISPLAY_STORAGE_KEYS.dataSaver);
    }
  } catch {
    // Storage may be unavailable in restricted private browsing modes.
  }

  const dataSaverOverride = storedDataSaver === 'true' || storedDataSaver === 'false';
  const dataSaver = dataSaverOverride
    ? storedDataSaver === 'true'
    : detectNetworkSaveData(nav);

  return { theme, textSize, dataSaver, dataSaverOverride };
}

export function persistDisplayPreferences(
  prefs: DisplayPreferences,
  storage?: StorageLike | null,
): void {
  if (!storage) return;
  try {
    storage.setItem(DISPLAY_STORAGE_KEYS.theme, prefs.theme);
    storage.setItem(DISPLAY_STORAGE_KEYS.textSize, prefs.textSize);
    if (prefs.dataSaverOverride) {
      storage.setItem(DISPLAY_STORAGE_KEYS.dataSaver, String(prefs.dataSaver));
    } else {
      storage.removeItem(DISPLAY_STORAGE_KEYS.dataSaver);
    }
  } catch {
    // Ignore storage quota or security errors gracefully.
  }
}

export function applyDisplayPreferencesToDocument(
  prefs: DisplayPreferences,
  root?: HTMLElement | null,
): void {
  if (!root) return;
  const isDark = prefs.theme === 'dark';
  const scaleConfig = TEXT_SIZE_SCALES[prefs.textSize];
  root.classList.toggle('dark', isDark);
  root.dataset.theme = prefs.theme;
  root.dataset.textSize = prefs.textSize;
  root.dataset.saveData = String(prefs.dataSaver);
  root.style.setProperty('--text-scale', String(scaleConfig.scale));
  root.style.fontSize = `${scaleConfig.percent}%`;
  root.style.colorScheme = isDark ? 'dark' : 'light';
}
