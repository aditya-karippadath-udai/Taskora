import {create} from 'zustand';
import {persist} from 'zustand/middleware';
import type {Task} from '@/features/tasks/types/task';

interface UIState {
  isQuickAddOpen: boolean;
  quickAddDefaultDueDate: string | null;
  isTaskEditorOpen: boolean;
  editingTask: Task | null;
  taskEditorDefaultDueDate: string | null;
  isAddProjectOpen: boolean;
  isHelpOpen: boolean;
  isShortcutsOpen: boolean;
  compactMode: boolean;
  openQuickAdd: (defaultDueDate?: string | null) => void;
  closeQuickAdd: () => void;
  openTaskEditor: (task?: Task | null, defaultDueDate?: string | null) => void;
  closeTaskEditor: () => void;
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
      quickAddDefaultDueDate: null,
      isTaskEditorOpen: false,
      editingTask: null,
      taskEditorDefaultDueDate: null,
      isAddProjectOpen: false,
      isHelpOpen: false,
      isShortcutsOpen: false,
      compactMode: false,
      openQuickAdd: (defaultDueDate = null) =>
        set({isQuickAddOpen: true, quickAddDefaultDueDate: defaultDueDate}),
      closeQuickAdd: () => set({isQuickAddOpen: false, quickAddDefaultDueDate: null}),
      openTaskEditor: (task = null, defaultDueDate = null) =>
        set({
          isTaskEditorOpen: true,
          editingTask: task,
          taskEditorDefaultDueDate: defaultDueDate,
        }),
      closeTaskEditor: () =>
        set({
          isTaskEditorOpen: false,
          editingTask: null,
          taskEditorDefaultDueDate: null,
        }),
      openAddProject: () => set({isAddProjectOpen: true}),
      closeAddProject: () => set({isAddProjectOpen: false}),
      openHelp: () => set({isHelpOpen: true}),
      closeHelp: () => set({isHelpOpen: false}),
      openShortcuts: () => set({isShortcutsOpen: true}),
      closeShortcuts: () => set({isShortcutsOpen: false}),
      closeAllOverlays: () =>
        set({
          isQuickAddOpen: false,
          quickAddDefaultDueDate: null,
          isTaskEditorOpen: false,
          editingTask: null,
          taskEditorDefaultDueDate: null,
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
