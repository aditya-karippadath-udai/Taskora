import {create} from 'zustand';

interface SelectionState {
  selectedTaskIds: string[];
  selectionScope: string | null;
  focusedTaskId: string | null;
  toggleTaskSelection: (taskId: string, scope: string) => void;
  setTaskSelected: (taskId: string, selected: boolean, scope: string) => void;
  selectAllInScope: (taskIds: string[], scope: string) => void;
  clearSelection: () => void;
  setFocusedTaskId: (taskId: string | null) => void;
}

export const useSelectionStore = create<SelectionState>((set) => ({
  selectedTaskIds: [],
  selectionScope: null,
  focusedTaskId: null,

  toggleTaskSelection: (taskId, scope) =>
    set((state) => {
      const base = state.selectionScope === scope ? state.selectedTaskIds : [];
      const exists = base.includes(taskId);
      const next = exists ? base.filter((id) => id !== taskId) : [...base, taskId];
      return {
        selectedTaskIds: next,
        selectionScope: next.length > 0 ? scope : null,
      };
    }),

  setTaskSelected: (taskId, selected, scope) =>
    set((state) => {
      const base = state.selectionScope === scope ? state.selectedTaskIds : [];
      const next = selected
        ? base.includes(taskId)
          ? base
          : [...base, taskId]
        : base.filter((id) => id !== taskId);
      return {
        selectedTaskIds: next,
        selectionScope: next.length > 0 ? scope : null,
      };
    }),

  selectAllInScope: (taskIds, scope) =>
    set({
      selectedTaskIds: Array.from(new Set(taskIds)),
      selectionScope: taskIds.length > 0 ? scope : null,
    }),

  clearSelection: () => set({selectedTaskIds: [], selectionScope: null}),

  setFocusedTaskId: (focusedTaskId) => set({focusedTaskId}),
}));
