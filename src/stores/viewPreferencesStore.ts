import {create} from 'zustand';
import {workspaceService} from '@/features/workspace/services/workspaceService';
import {createDefaultViewPreferences} from '@/features/workspace/services/webWorkspaceStorage';
import type {ViewPreferences} from '@/features/tasks/types/task';

interface ViewPreferencesState {
  prefsByScope: Record<string, ViewPreferences>;
  collapsedGroupsByScope: Record<string, Record<string, boolean>>;
  loadPreferences: (scopeKey: string) => Promise<ViewPreferences>;
  getPreferences: (scopeKey: string) => ViewPreferences;
  updatePreferences: (
    scopeKey: string,
    patch: Partial<Omit<ViewPreferences, 'scopeKey' | 'updatedAt'>>,
  ) => Promise<ViewPreferences>;
  isGroupCollapsed: (scopeKey: string, groupKey: string) => boolean;
  toggleGroupCollapsed: (scopeKey: string, groupKey: string) => void;
}

export const useViewPreferencesStore = create<ViewPreferencesState>((set, get) => ({
  prefsByScope: {},
  collapsedGroupsByScope: {},

  loadPreferences: async (scopeKey) => {
    const loaded = await workspaceService.getViewPreferences(scopeKey);
    set((state) => ({
      prefsByScope: {
        ...state.prefsByScope,
        [scopeKey]: loaded,
      },
    }));
    return loaded;
  },

  getPreferences: (scopeKey) => {
    return get().prefsByScope[scopeKey] ?? createDefaultViewPreferences(scopeKey);
  },

  updatePreferences: async (scopeKey, patch) => {
    const current = get().getPreferences(scopeKey);
    const next: ViewPreferences = {
      ...current,
      ...patch,
      scopeKey,
      updatedAt: new Date().toISOString(),
    };
    set((state) => ({
      prefsByScope: {
        ...state.prefsByScope,
        [scopeKey]: next,
      },
    }));
    const saved = await workspaceService.saveViewPreferences(next);
    set((state) => ({
      prefsByScope: {
        ...state.prefsByScope,
        [scopeKey]: saved,
      },
    }));
    return saved;
  },

  isGroupCollapsed: (scopeKey, groupKey) => {
    return Boolean(get().collapsedGroupsByScope[scopeKey]?.[groupKey]);
  },

  toggleGroupCollapsed: (scopeKey, groupKey) => {
    set((state) => {
      const currentScope = state.collapsedGroupsByScope[scopeKey] ?? {};
      return {
        collapsedGroupsByScope: {
          ...state.collapsedGroupsByScope,
          [scopeKey]: {
            ...currentScope,
            [groupKey]: !currentScope[groupKey],
          },
        },
      };
    });
  },
}));
