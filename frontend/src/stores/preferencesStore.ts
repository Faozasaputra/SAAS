import { create } from 'zustand';
import type { MotionMode, ThemeMode, UserPreferences } from '@/types/domain';

const THEME_STORAGE_KEY = 'saas-tema';

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'terang' || saved === 'gelap' || saved === 'sistem') {
      return saved;
    }
  } catch {
    // Penyimpanan diblokir browser; ikuti tema perangkat.
  }
  return 'sistem';
}

export function resolveIsDark(theme: ThemeMode): boolean {
  if (theme === 'gelap') return true;
  if (theme === 'terang') return false;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function applyPreferencesToDom(theme: ThemeMode, motion: MotionMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = resolveIsDark(theme);
  root.classList.toggle('dark', isDark);
  root.dataset.theme = theme;
  root.dataset.motion = motion;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Abaikan bila mode privat ketat memblokir localStorage.
  }
}

interface PreferencesState extends UserPreferences {
  isDark: boolean;
  hydrateFromServer: (prefs: UserPreferences) => void;
  setLocalPreferences: (partial: Partial<UserPreferences>) => void;
  refreshSystemTheme: () => void;
}

const initialTheme = readInitialTheme();

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  theme: initialTheme,
  motion: 'aktif',
  sound: true,
  browser: true,
  isDark: resolveIsDark(initialTheme),

  hydrateFromServer: (prefs) => {
    applyPreferencesToDom(prefs.theme, prefs.motion);
    set({
      ...prefs,
      isDark: resolveIsDark(prefs.theme),
    });
  },

  setLocalPreferences: (partial) => {
    const nextTheme = partial.theme ?? get().theme;
    const nextMotion = partial.motion ?? get().motion;
    applyPreferencesToDom(nextTheme, nextMotion);
    set((state) => ({
      ...state,
      ...partial,
      isDark: resolveIsDark(nextTheme),
    }));
  },

  refreshSystemTheme: () => {
    const { theme, motion } = get();
    applyPreferencesToDom(theme, motion);
    set({ isDark: resolveIsDark(theme) });
  },
}));
