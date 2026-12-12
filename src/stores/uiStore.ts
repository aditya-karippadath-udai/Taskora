import {create} from 'zustand';
import {persist} from 'zustand/middleware';
import type {Project} from '@/features/projects/types/project';
import type {Task} from '@/features/tasks/types/task';

export type WorkspaceDensity = 'comfortable' | 'compact';
export type TaskRowSpacing = 'compact' | 'default' | 'relaxed';
export type AppFontSize = 'small' | 'medium' | 'large';
export type FocusedQuickActionMode = 'priority' | 'dueDate' | 'labels';

export interface AppearancePreferences {
  density: WorkspaceDensity;
  rowSpacing: TaskRowSpacing;
  fontSize: AppFontSize;
  reducedMotion: boolean;
  sidebarWidth: number;
}

export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return 260;
  return Math.min(340, Math.max(220, Math.round(width)));
}

export function applyAppearanceToDocument(prefs: AppearancePreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.density = prefs.density;
  root.dataset.rowSpacing = prefs.rowSpacing;
  root.dataset.fontSize = prefs.fontSize;
  root.dataset.reducedMotion = prefs.reducedMotion ? 'true' : 'false';
}

interface UIState {
  isQuickAddOpen: boolean;
  quickAddDefaultDueDate: string | null;
  quickAddDefaultProjectId: string | null;
  quickAddDefaultSectionId: string | null;
  quickAddDefaultLabelIds: string[];
  quickAddContextLabel: string | null;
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
  density: WorkspaceDensity;
  rowSpacing: TaskRowSpacing;
  fontSize: AppFontSize;
  reducedMotion: boolean;
  sidebarWidth: number;
  focusedQuickAction: {taskId: string; mode: FocusedQuickActionMode} | null;
  confirmExitOpen: boolean;
  recurringDeleteTarget: Task | null;
  rescheduleTarget: Task | null;
  editSeriesRuleId: string | null;
  openQuickAdd: (
    defaultDueDate?: string | null,
    defaultProjectId?: string | null,
    defaultSectionId?: string | null,
    initialText?: string | null,
    defaultLabelIds?: string[],
    contextLabel?: string | null,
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
  setDensity: (density: WorkspaceDensity) => void;
  setRowSpacing: (spacing: TaskRowSpacing) => void;
  setFontSize: (size: AppFontSize) => void;
  setReducedMotion: (reduced: boolean) => void;
  setSidebarWidth: (width: number) => void;
  openFocusedQuickAction: (taskId: string, mode: FocusedQuickActionMode) => void;
  closeFocusedQuickAction: () => void;
  setConfirmExitOpen: (open: boolean) => void;
  openRecurringDeleteDialog: (task: Task) => void;
  closeRecurringDeleteDialog: () => void;
  openRescheduleOccurrence: (task: Task) => void;
  closeRescheduleOccurrence: () => void;
  openEditRecurrenceSeries: (ruleId: string) => void;
  closeEditRecurrenceSeries: () => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      isQuickAddOpen: false,
      quickAddDefaultDueDate: null,
      quickAddDefaultProjectId: null,
      quickAddDefaultSectionId: null,
      quickAddDefaultLabelIds: [],
      quickAddContextLabel: null,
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
      density: 'comfortable',
      rowSpacing: 'default',
      fontSize: 'medium',
      reducedMotion: false,
      sidebarWidth: 260,
      focusedQuickAction: null,
      confirmExitOpen: false,
      recurringDeleteTarget: null,
      rescheduleTarget: null,
      editSeriesRuleId: null,
      openQuickAdd: (
        defaultDueDate = null,
        defaultProjectId = null,
        defaultSectionId = null,
        initialText = null,
        defaultLabelIds = [],
        contextLabel = null,
      ) =>
        set({
          isQuickAddOpen: true,
          quickAddDefaultDueDate: defaultDueDate,
          quickAddDefaultProjectId: defaultProjectId,
          quickAddDefaultSectionId: defaultSectionId,
          quickAddDefaultLabelIds: defaultLabelIds,
          quickAddContextLabel: contextLabel,
          quickAddInitialText: initialText,
        }),
      closeQuickAdd: () =>
        set({
          isQuickAddOpen: false,
          quickAddDefaultDueDate: null,
          quickAddDefaultProjectId: null,
          quickAddDefaultSectionId: null,
          quickAddDefaultLabelIds: [],
          quickAddContextLabel: null,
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
          quickAddDefaultLabelIds: [],
          quickAddContextLabel: null,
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
          focusedQuickAction: null,
          confirmExitOpen: false,
          recurringDeleteTarget: null,
          rescheduleTarget: null,
          editSeriesRuleId: null,
        }),
      setCompactMode: (compactMode) => {
        const density: WorkspaceDensity = compactMode ? 'compact' : 'comfortable';
        const state = get();
        applyAppearanceToDocument({
          density,
          rowSpacing: state.rowSpacing,
          fontSize: state.fontSize,
          reducedMotion: state.reducedMotion,
          sidebarWidth: state.sidebarWidth,
        });
        set({compactMode, density});
      },
      setDensity: (density) => {
        const compactMode = density === 'compact';
        const state = get();
        applyAppearanceToDocument({
          density,
          rowSpacing: state.rowSpacing,
          fontSize: state.fontSize,
          reducedMotion: state.reducedMotion,
          sidebarWidth: state.sidebarWidth,
        });
        set({density, compactMode});
      },
      setRowSpacing: (rowSpacing) => {
        const state = get();
        applyAppearanceToDocument({
          density: state.density,
          rowSpacing,
          fontSize: state.fontSize,
          reducedMotion: state.reducedMotion,
          sidebarWidth: state.sidebarWidth,
        });
        set({rowSpacing});
      },
      setFontSize: (fontSize) => {
        const state = get();
        applyAppearanceToDocument({
          density: state.density,
          rowSpacing: state.rowSpacing,
          fontSize,
          reducedMotion: state.reducedMotion,
          sidebarWidth: state.sidebarWidth,
        });
        set({fontSize});
      },
      setReducedMotion: (reducedMotion) => {
        const state = get();
        applyAppearanceToDocument({
          density: state.density,
          rowSpacing: state.rowSpacing,
          fontSize: state.fontSize,
          reducedMotion,
          sidebarWidth: state.sidebarWidth,
        });
        set({reducedMotion});
      },
      setSidebarWidth: (width) => set({sidebarWidth: clampSidebarWidth(width)}),
      openFocusedQuickAction: (taskId, mode) => set({focusedQuickAction: {taskId, mode}}),
      closeFocusedQuickAction: () => set({focusedQuickAction: null}),
      setConfirmExitOpen: (confirmExitOpen) => set({confirmExitOpen}),
      openRecurringDeleteDialog: (task) => set({recurringDeleteTarget: task}),
      closeRecurringDeleteDialog: () => set({recurringDeleteTarget: null}),
      openRescheduleOccurrence: (task) => set({rescheduleTarget: task}),
      closeRescheduleOccurrence: () => set({rescheduleTarget: null}),
      openEditRecurrenceSeries: (ruleId) => set({editSeriesRuleId: ruleId}),
      closeEditRecurrenceSeries: () => set({editSeriesRuleId: null}),
    }),
    {
      name: 'taskora-ui-preferences',
      partialize: (state) => ({
        compactMode: state.compactMode,
        density: state.density,
        rowSpacing: state.rowSpacing,
        fontSize: state.fontSize,
        reducedMotion: state.reducedMotion,
        sidebarWidth: state.sidebarWidth,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyAppearanceToDocument({
            density: state.density ?? (state.compactMode ? 'compact' : 'comfortable'),
            rowSpacing: state.rowSpacing ?? 'default',
            fontSize: state.fontSize ?? 'medium',
            reducedMotion: Boolean(state.reducedMotion),
            sidebarWidth: clampSidebarWidth(state.sidebarWidth ?? 260),
          });
        }
      },
    },
  ),
);
