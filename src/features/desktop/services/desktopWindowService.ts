import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import type {
  MonitorRect,
  SavedWindowGeometry,
  UpdateWindowPreferencesInput,
  WindowPreferences,
} from '@/features/desktop/types/desktop';

const WINDOW_PREFS_STORAGE_KEY = 'taskora-desktop-window-preferences';
const WINDOW_GEOMETRY_STORAGE_KEY = 'taskora-desktop-window-geometry';

export const MIN_WINDOW_WIDTH = 720;
export const MIN_WINDOW_HEIGHT = 520;
export const DEFAULT_WINDOW_WIDTH = 1280;
export const DEFAULT_WINDOW_HEIGHT = 820;
const MAX_WINDOW_WIDTH = 7680;
const MAX_WINDOW_HEIGHT = 4320;
const MIN_VISIBLE_OVERLAP_PX = 140;

const DEFAULT_WINDOW_PREFERENCES: WindowPreferences = {
  id: 'default',
  startMaximized: false,
  minimizeToTray: false,
  closeToTray: true,
  rememberWindowPosition: true,
  startMinimized: false,
  confirmBeforeExit: false,
  updatedAt: new Date(0).toISOString(),
};

function readWebWindowPreferences(): WindowPreferences {
  if (typeof localStorage === 'undefined') {
    return {...DEFAULT_WINDOW_PREFERENCES};
  }
  try {
    const raw = localStorage.getItem(WINDOW_PREFS_STORAGE_KEY);
    if (!raw) return {...DEFAULT_WINDOW_PREFERENCES};
    const parsed = JSON.parse(raw) as Partial<WindowPreferences>;
    return {...DEFAULT_WINDOW_PREFERENCES, ...parsed};
  } catch {
    return {...DEFAULT_WINDOW_PREFERENCES};
  }
}

function writeWebWindowPreferences(prefs: WindowPreferences): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(WINDOW_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors in web preview
  }
}

export function validateWindowGeometry(
  candidate: SavedWindowGeometry,
  monitors: MonitorRect[],
): SavedWindowGeometry {
  const clamp = (val: number, min: number, max: number) => Math.min(Math.max(val, min), max);

  if (monitors.length === 0) {
    return {
      ...candidate,
      x: Math.max(0, candidate.x),
      y: Math.max(0, candidate.y),
      width: clamp(candidate.width, MIN_WINDOW_WIDTH, MAX_WINDOW_WIDTH),
      height: clamp(candidate.height, MIN_WINDOW_HEIGHT, MAX_WINDOW_HEIGHT),
    };
  }

  const primary = monitors.find((m) => m.isPrimary) ?? monitors[0];
  let width = clamp(candidate.width, MIN_WINDOW_WIDTH, MAX_WINDOW_WIDTH);
  let height = clamp(candidate.height, MIN_WINDOW_HEIGHT, MAX_WINDOW_HEIGHT);
  let x = candidate.x;
  let y = candidate.y;

  let matched: MonitorRect | null = null;
  for (const mon of monitors) {
    const monRight = mon.x + mon.width;
    const monBottom = mon.y + mon.height;
    const winRight = x + width;
    const winBottom = y + height;

    const overlapW = Math.min(winRight, monRight) - Math.max(x, mon.x);
    const overlapH = Math.min(winBottom, monBottom) - Math.max(y, mon.y);
    const topVisible = y >= mon.y - 24 && y <= monBottom - 80;

    if (overlapW >= MIN_VISIBLE_OVERLAP_PX && overlapH >= MIN_VISIBLE_OVERLAP_PX && topVisible) {
      matched = mon;
      break;
    }
  }

  const target = matched ?? primary;
  const maxW = Math.max(MIN_WINDOW_WIDTH, Math.min(MAX_WINDOW_WIDTH, target.width));
  const maxH = Math.max(MIN_WINDOW_HEIGHT, Math.min(MAX_WINDOW_HEIGHT, target.height));
  width = clamp(width, MIN_WINDOW_WIDTH, maxW);
  height = clamp(height, MIN_WINDOW_HEIGHT, maxH);

  if (!matched) {
    x = target.x + Math.max(0, Math.floor((target.width - width) / 2));
    y = target.y + Math.max(0, Math.floor((target.height - height) / 2));
  }

  return {
    ...candidate,
    x,
    y,
    width,
    height,
  };
}

export const desktopWindowService = {
  async getWindowPreferences(): Promise<WindowPreferences> {
    if (!isTauriRuntime()) {
      return readWebWindowPreferences();
    }
    return invoke<WindowPreferences>('get_window_preferences');
  },

  async updateWindowPreferences(input: UpdateWindowPreferencesInput): Promise<WindowPreferences> {
    if (!isTauriRuntime()) {
      const current = readWebWindowPreferences();
      const next: WindowPreferences = {
        ...current,
        ...input,
        updatedAt: new Date().toISOString(),
      };
      writeWebWindowPreferences(next);
      return next;
    }
    return invoke<WindowPreferences>('update_window_preferences', {input});
  },

  async getSavedWindowGeometry(): Promise<SavedWindowGeometry | null> {
    if (!isTauriRuntime()) {
      if (typeof localStorage === 'undefined') return null;
      try {
        const raw = localStorage.getItem(WINDOW_GEOMETRY_STORAGE_KEY);
        return raw ? (JSON.parse(raw) as SavedWindowGeometry) : null;
      } catch {
        return null;
      }
    }
    return invoke<SavedWindowGeometry | null>('get_saved_window_geometry');
  },

  async minimizeWindow(): Promise<void> {
    if (!isTauriRuntime()) return;
    return invoke<void>('window_minimize');
  },

  async toggleMaximizeWindow(): Promise<boolean> {
    if (!isTauriRuntime()) return false;
    return invoke<boolean>('window_toggle_maximize');
  },

  async requestAppExit(): Promise<void> {
    if (!isTauriRuntime()) return;
    return invoke<void>('request_app_exit');
  },
};
