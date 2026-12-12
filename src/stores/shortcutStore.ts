import {create} from 'zustand';
import {persist} from 'zustand/middleware';
import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  formatShortcutCombo,
  isReservedSystemShortcut,
  normalizeShortcutKeys,
  type KeyboardShortcutEntry,
  type ShortcutActionId,
} from '@/config/shortcuts';

interface ShortcutStoreState {
  customBindings: Partial<Record<ShortcutActionId, string[]>>;
  getAllShortcuts: () => KeyboardShortcutEntry[];
  getKeys: (actionId: ShortcutActionId) => string[];
  getComboLabel: (actionId: ShortcutActionId) => string;
  setBinding: (actionId: ShortcutActionId, keys: string[]) => {ok: boolean; error?: string};
  resetBinding: (actionId: ShortcutActionId) => void;
  resetAllBindings: () => void;
}

function syncShortcutsToSqlite(bindings: Partial<Record<ShortcutActionId, string[]>>): void {
  if (!isTauriRuntime()) return;
  void invoke('sync_app_preferences', {
    key: 'keyboard_shortcuts',
    valueJson: JSON.stringify(bindings),
  }).catch(() => undefined);
}

export const useShortcutStore = create<ShortcutStoreState>()(
  persist(
    (set, get) => ({
      customBindings: {},

      getAllShortcuts: () => {
        const custom = get().customBindings;
        return DEFAULT_KEYBOARD_SHORTCUTS.map((entry) => ({
          ...entry,
          keys: custom[entry.id] ?? entry.keys,
        }));
      },

      getKeys: (actionId) => {
        const custom = get().customBindings[actionId];
        if (custom && custom.length > 0) return custom;
        return DEFAULT_KEYBOARD_SHORTCUTS.find((s) => s.id === actionId)?.keys ?? [];
      },

      getComboLabel: (actionId) => {
        const keys = get().getKeys(actionId);
        return formatShortcutCombo(keys);
      },

      setBinding: (actionId, rawKeys) => {
        const targetEntry = DEFAULT_KEYBOARD_SHORTCUTS.find((s) => s.id === actionId);
        if (!targetEntry || targetEntry.customizable === false) {
          return {ok: false, error: 'This shortcut is fixed and cannot be rebound.'};
        }

        const normalized = normalizeShortcutKeys(rawKeys);
        if (normalized.length === 0) {
          return {ok: false, error: 'Press a valid key or key combination.'};
        }

        if (isReservedSystemShortcut(normalized)) {
          return {
            ok: false,
            error: `"${formatShortcutCombo(normalized)}" is reserved by the operating system or window host.`,
          };
        }

        const wantsCombo = formatShortcutCombo(normalized);
        const all = get().getAllShortcuts();
        const conflict = all.find(
          (item) => item.id !== actionId && formatShortcutCombo(item.keys) === wantsCombo,
        );
        if (conflict) {
          return {
            ok: false,
            error: `"${wantsCombo}" conflicts with "${conflict.action}".`,
          };
        }

        const nextBindings = {
          ...get().customBindings,
          [actionId]: normalized,
        };
        set({customBindings: nextBindings});
        syncShortcutsToSqlite(nextBindings);
        return {ok: true};
      },

      resetBinding: (actionId) => {
        const nextBindings = {...get().customBindings};
        delete nextBindings[actionId];
        set({customBindings: nextBindings});
        syncShortcutsToSqlite(nextBindings);
      },

      resetAllBindings: () => {
        set({customBindings: {}});
        syncShortcutsToSqlite({});
      },
    }),
    {
      name: 'taskora-keyboard-shortcuts',
      partialize: (state) => ({customBindings: state.customBindings}),
    },
  ),
);
