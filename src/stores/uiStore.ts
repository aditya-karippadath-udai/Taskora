import {create} from 'zustand';
import {persist} from 'zustand/middleware';

interface UIState {
  isQuickAddOpen: boolean;
  isAddProjectOpen: boolean;
  isHelpOpen: boolean;
  isShortcutsOpen: boolean;
  compactMode: boolean;
  openQuickAdd: () => void;
  closeQuickAdd: () => void;
  openAddProject: () => void;
  closeAddProject: () => void;
  openHelp: () => void;
  closeHelp: () => void;
  openShortcuts: () => void;
  closeShortcuts: () => void;
  closeAllOverlays: () => void;
  setCompactMode: (compact: boolean) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      isQuickAddOpen: false,
      isAddProjectOpen: false,
      isHelpOpen: false,
      isShortcutsOpen: false,
      compactMode: false,
      openQuickAdd: () => set({isQuickAddOpen: true}),
      closeQuickAdd: () => set({isQuickAddOpen: false}),
      openAddProject: () => set({isAddProjectOpen: true}),
      closeAddProject: () => set({isAddProjectOpen: false}),
      openHelp: () => set({isHelpOpen: true}),
      closeHelp: () => set({isHelpOpen: false}),
      openShortcuts: () => set({isShortcutsOpen: true}),
      closeShortcuts: () => set({isShortcutsOpen: false}),
      closeAllOverlays: () =>
        set({
          isQuickAddOpen: false,
          isAddProjectOpen: false,
          isHelpOpen: false,
          isShortcutsOpen: false,
        }),
      setCompactMode: (compactMode) => set({compactMode}),
    }),
    {
      name: 'taskora-ui-preferences',
      partialize: (state) => ({compactMode: state.compactMode}),
    },
  ),
);
