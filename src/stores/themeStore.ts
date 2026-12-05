import {create} from 'zustand';
import {persist} from 'zustand/middleware';
import type {ResolvedTheme, ThemeMode} from '@/types/theme';

interface ThemeState {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemeMode) => void;
  syncSystemTheme: () => void;
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') {
    return 'dark';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode === 'system') {
    return getSystemTheme();
  }
  return mode;
}

export function applyThemeToDocument(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: 'system',
      resolvedTheme: getSystemTheme(),
      setTheme: (theme) => {
        const resolved = resolveTheme(theme);
        applyThemeToDocument(resolved);
        set({theme, resolvedTheme: resolved});
      },
      syncSystemTheme: () => {
        const currentMode = get().theme;
        if (currentMode === 'system') {
          const resolved = getSystemTheme();
          applyThemeToDocument(resolved);
          set({resolvedTheme: resolved});
        }
      },
    }),
    {
      name: 'taskora-theme-preferences',
      partialize: (state) => ({theme: state.theme}),
      onRehydrateStorage: () => (state) => {
        if (state) {
          const resolved = resolveTheme(state.theme);
          state.resolvedTheme = resolved;
          applyThemeToDocument(resolved);
        }
      },
    },
  ),
);
