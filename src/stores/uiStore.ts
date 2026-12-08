import {create} from 'zustand';
import {persist} from 'zustand/middleware';
import type {Project} from '@/features/projects/types/project';
import type {Task} from '@/features/tasks/types/task';

interface UIState {
  isQuickAddOpen: boolean;
  quickAddDefaultDueDate: string | null;
  quickAddDefaultProjectId: string | null;
  quickAddDefaultSectionId: string | null;
  quickAddInitialText: string | null;
  isTaskEditorOpen: boolean;
  editingTask: Task | null;
  taskEditorDefaultDueDate: string | null;
  taskEditorDefaultProjectId: string | null;
  taskEditorDefaultSectionId: string | null;
  isAddProjectOpen: boolean;
  editingProject: Project | null;
  projectModalInitialTab: 'custom' | 'template';
  isHelpOpen: boolean;
  isShortcutsOpen: boolean;
  compactMode: boolean;
  recurringDeleteTarget: Task | null;
  rescheduleTarget: Task | null;
  editSeriesRuleId: string | null;
  openQuickAdd: (
    defaultDueDate?: string | null,
    defaultProjectId?: string | null,
    defaultSectionId?: string | null,
    initialText?: string | null,
  ) => void;
  closeQuickAdd: () => void;
  openTaskEditor: (
    task?: Task | null,
    defaultDueDate?: string | null,
    defaultProjectId?: string | null,
    defaultSectionId?: string | null,
  ) => void;
  closeTaskEditor: () => void;
  openAddProject: (options?: {
    editingProject?: Project | null;
    initialTab?: 'custom' | 'template';
  }) => void;
  closeAddProject: () => void;
  openHelp: () => void;
  closeHelp: () => void;
  openShortcuts: () => void;
  closeShortcuts: () => void;
  closeAllOverlays: () => void;
  setCompactMode: (compact: boolean) => void;
  openRecurringDeleteDialog: (task: Task) => void;
  closeRecurringDeleteDialog: () => void;
  openRescheduleOccurrence: (task: Task) => void;
  closeRescheduleOccurrence: () => void;
  openEditRecurrenceSeries: (ruleId: string) => void;
  closeEditRecurrenceSeries: () => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      isQuickAddOpen: false,
      quickAddDefaultDueDate: null,
      quickAddDefaultProjectId: null,
      quickAddDefaultSectionId: null,
      quickAddInitialText: null,
      isTaskEditorOpen: false,
      editingTask: null,
      taskEditorDefaultDueDate: null,
      taskEditorDefaultProjectId: null,
      taskEditorDefaultSectionId: null,
      isAddProjectOpen: false,
      editingProject: null,
      projectModalInitialTab: 'custom',
      isHelpOpen: false,
      isShortcutsOpen: false,
      compactMode: false,
      recurringDeleteTarget: null,
      rescheduleTarget: null,
      editSeriesRuleId: null,
      openQuickAdd: (
        defaultDueDate = null,
        defaultProjectId = null,
        defaultSectionId = null,
        initialText = null,
      ) =>
        set({
          isQuickAddOpen: true,
          quickAddDefaultDueDate: defaultDueDate,
          quickAddDefaultProjectId: defaultProjectId,
          quickAddDefaultSectionId: defaultSectionId,
          quickAddInitialText: initialText,
        }),
      closeQuickAdd: () =>
        set({
          isQuickAddOpen: false,
          quickAddDefaultDueDate: null,
          quickAddDefaultProjectId: null,
          quickAddDefaultSectionId: null,
          quickAddInitialText: null,
        }),
      openTaskEditor: (
        task = null,
        defaultDueDate = null,
        defaultProjectId = null,
        defaultSectionId = null,
      ) =>
        set({
          isTaskEditorOpen: true,
          editingTask: task,
          taskEditorDefaultDueDate: defaultDueDate,
          taskEditorDefaultProjectId: defaultProjectId,
          taskEditorDefaultSectionId: defaultSectionId,
        }),
      closeTaskEditor: () =>
        set({
          isTaskEditorOpen: false,
          editingTask: null,
          taskEditorDefaultDueDate: null,
          taskEditorDefaultProjectId: null,
          taskEditorDefaultSectionId: null,
        }),
      openAddProject: (options) =>
        set({
          isAddProjectOpen: true,
          editingProject: options?.editingProject ?? null,
          projectModalInitialTab: options?.initialTab ?? 'custom',
        }),
      closeAddProject: () =>
        set({
          isAddProjectOpen: false,
          editingProject: null,
          projectModalInitialTab: 'custom',
        }),
      openHelp: () => set({isHelpOpen: true}),
      closeHelp: () => set({isHelpOpen: false}),
      openShortcuts: () => set({isShortcutsOpen: true}),
      closeShortcuts: () => set({isShortcutsOpen: false}),
      closeAllOverlays: () =>
        set({
          isQuickAddOpen: false,
          quickAddDefaultDueDate: null,
          quickAddDefaultProjectId: null,
          quickAddDefaultSectionId: null,
          quickAddInitialText: null,
          isTaskEditorOpen: false,
          editingTask: null,
          taskEditorDefaultDueDate: null,
          taskEditorDefaultProjectId: null,
          taskEditorDefaultSectionId: null,
          isAddProjectOpen: false,
          editingProject: null,
          projectModalInitialTab: 'custom',
          isHelpOpen: false,
          isShortcutsOpen: false,
          recurringDeleteTarget: null,
          rescheduleTarget: null,
          editSeriesRuleId: null,
        }),
      setCompactMode: (compactMode) => set({compactMode}),
      openRecurringDeleteDialog: (task) => set({recurringDeleteTarget: task}),
      closeRecurringDeleteDialog: () => set({recurringDeleteTarget: null}),
      openRescheduleOccurrence: (task) => set({rescheduleTarget: task}),
      closeRescheduleOccurrence: () => set({rescheduleTarget: null}),
      openEditRecurrenceSeries: (ruleId) => set({editSeriesRuleId: ruleId}),
      closeEditRecurrenceSeries: () => set({editSeriesRuleId: null}),
    }),
    {
      name: 'taskora-ui-preferences',
      partialize: (state) => ({compactMode: state.compactMode}),
    },
  ),
);
