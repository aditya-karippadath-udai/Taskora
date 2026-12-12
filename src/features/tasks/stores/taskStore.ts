import {create} from 'zustand';
import {taskService} from '@/features/tasks/services/taskService';
import {naturalLanguageService} from '@/features/tasks/services/naturalLanguageService';
import type {ApplyNaturalLanguageUpdateInput} from '@/features/tasks/types/parsedTask';
import {workspaceService} from '@/features/workspace/services/workspaceService';
import {recurrenceService} from '@/features/recurrence/services/recurrenceService';
import {useRecurrenceStore} from '@/features/recurrence/stores/recurrenceStore';
import type {
  CreateRecurrenceRuleInput,
  CreateRecurrenceRuleResponse,
  DeleteOccurrenceInput,
  EditOccurrenceInput,
  GenerationResult,
  RecurrenceRule,
  RescheduleOccurrenceInput,
  UpdateRecurrenceRuleInput,
} from '@/features/recurrence/types/recurrence';
import type {
  BulkUpdateTasksInput,
  CompletedDateGroup,
  CreateSavedFilterInput,
  CreateSubtaskInput,
  CreateTaskInput,
  DashboardSummary,
  PriorityFilter,
  SavedFilter,
  SearchTasksResponse,
  SortDirection,
  Task,
  TaskActivity,
  TaskGroupBy,
  TaskSortField,
  TaskViewPageResult,
  TaskViewQuery,
  TodayTasksResponse,
  UpdateSavedFilterInput,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '@/features/tasks/types/task';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {
  recordTaskCompletedUndo,
  recordTaskCreatedUndo,
  recordTaskDeletedUndo,
  recordTaskMovedUndo,
  recordTaskReopenedUndo,
  recordTaskRestoredUndo,
  recordTasksReorderedUndo,
  recordTaskUpdatedUndo,
  registerUndoRefreshHooks,
} from '@/features/undo/utils/undoRecorder';

interface TaskStoreState {
  allTasks: Task[];
  inboxTasks: Task[];
  todayTasks: TodayTasksResponse;
  upcomingTasks: Task[];
  overdueTasks: Task[];
  anytimeTasks: Task[];
  completedTasks: Task[];
  deletedTasks: Task[];
  dashboardSummary: DashboardSummary | null;
  savedFilters: SavedFilter[];
  projectTasksByProject: Record<string, Task[]>;
  subtasksByParent: Record<string, Task[]>;
  activityByTask: Record<string, TaskActivity[]>;
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;

  sortBy: TaskSortField;
  sortDirection: SortDirection;
  groupBy: TaskGroupBy;
  priorityFilter: PriorityFilter;

  setSortBy: (sortBy: TaskSortField) => void;
  setSortDirection: (direction: SortDirection) => void;
  setGroupBy: (groupBy: TaskGroupBy) => void;
  setPriorityFilter: (filter: PriorityFilter) => void;

  refreshAllViews: () => Promise<void>;
  loadProjectTasks: (projectId: string) => Promise<Task[]>;
  loadSubtasks: (parentTaskId: string) => Promise<Task[]>;
  loadTaskActivity: (taskId: string) => Promise<TaskActivity[]>;
  loadTasksByDateRange: (
    startDate: string,
    endDate: string,
    includeCompleted?: boolean,
  ) => Promise<Task[]>;
  loadCompletedTasksPage: (options?: {
    limit?: number;
    offset?: number;
    dateGroup?: CompletedDateGroup | 'all';
    search?: string;
  }) => Promise<TaskViewPageResult>;
  loadTaskViewData: (query?: TaskViewQuery) => Promise<TaskViewPageResult>;

  createTask: (input: CreateTaskInput) => Promise<Task>;
  updateTask: (input: UpdateTaskInput) => Promise<Task>;
  applyNaturalLanguageUpdate: (input: ApplyNaturalLanguageUpdateInput) => Promise<Task>;
  moveTaskToProject: (
    taskId: string,
    projectId: string | null,
    sectionId?: string | null,
  ) => Promise<Task>;
  moveTaskToSection: (taskId: string, sectionId: string | null) => Promise<Task>;
  deleteTask: (id: string) => Promise<void>;
  restoreTask: (id: string) => Promise<Task>;
  permanentlyDeleteTask: (id: string) => Promise<void>;
  completeTask: (id: string) => Promise<Task>;
  reopenTask: (id: string) => Promise<Task>;
  duplicateTask: (id: string) => Promise<Task>;

  bulkCompleteTasks: (taskIds: string[], completed: boolean) => Promise<Task[]>;
  bulkUpdateTasks: (input: BulkUpdateTasksInput) => Promise<Task[]>;
  bulkDeleteTasks: (taskIds: string[]) => Promise<void>;

  createSavedFilter: (input: CreateSavedFilterInput) => Promise<SavedFilter>;
  updateSavedFilter: (input: UpdateSavedFilterInput) => Promise<SavedFilter>;
  deleteSavedFilter: (id: string) => Promise<void>;

  createSubtask: (input: CreateSubtaskInput) => Promise<Task>;
  updateSubtask: (input: UpdateSubtaskInput) => Promise<Task>;
  reorderTasks: (taskIds: string[], parentTaskId?: string | null) => Promise<void>;
  searchTasks: (query: string) => Promise<SearchTasksResponse>;

  createRecurrenceRule: (input: CreateRecurrenceRuleInput) => Promise<CreateRecurrenceRuleResponse>;
  updateRecurrenceRule: (input: UpdateRecurrenceRuleInput) => Promise<RecurrenceRule>;
  editRecurringOccurrence: (input: EditOccurrenceInput) => Promise<Task>;
  deleteRecurringOccurrence: (input: DeleteOccurrenceInput) => Promise<void>;
  skipRecurringOccurrence: (taskId: string) => Promise<void>;
  rescheduleRecurringOccurrence: (input: RescheduleOccurrenceInput) => Promise<Task>;
  pauseRecurrenceSeries: (ruleId: string) => Promise<RecurrenceRule>;
  resumeRecurrenceSeries: (ruleId: string) => Promise<RecurrenceRule>;
  stopRecurrenceSeries: (
    ruleId: string,
    deleteFutureUncompleted?: boolean,
  ) => Promise<RecurrenceRule>;
  generateDueOccurrences: (force?: boolean) => Promise<GenerationResult | null>;
}

function getErrorMessage(error: unknown): string {
  if (typeof error === 'string') {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred while managing tasks.';
}

async function syncLoadedProjectsAndLabels(projectIds: (string | null | undefined)[]) {
  const projectStore = useProjectStore.getState();
  const labelStore = useLabelStore.getState();

  const uniqueProjects = new Set<string>();
  for (const id of projectIds) {
    if (id) {
      uniqueProjects.add(id);
    }
  }
  Object.keys(useTaskStore.getState().projectTasksByProject).forEach((id) =>
    uniqueProjects.add(id),
  );

  await Promise.all([
    projectStore.refreshProjects(),
    labelStore.refreshLabels(),
    ...Array.from(uniqueProjects).map(async (projectId) => {
      try {
        await Promise.all([
          useTaskStore.getState().loadProjectTasks(projectId),
          projectStore.loadProjectDetails(projectId),
        ]);
      } catch {
        // Project may have been deleted; ignore cleanup error
      }
    }),
  ]);
}

export const useTaskStore = create<TaskStoreState>((set, get) => ({
  allTasks: [],
  inboxTasks: [],
  todayTasks: {overdue: [], dueToday: [], completedToday: []},
  upcomingTasks: [],
  overdueTasks: [],
  anytimeTasks: [],
  completedTasks: [],
  deletedTasks: [],
  dashboardSummary: null,
  savedFilters: [],
  projectTasksByProject: {},
  subtasksByParent: {},
  activityByTask: {},
  isLoading: false,
  hasLoaded: false,
  error: null,

  sortBy: 'manual',
  sortDirection: 'asc',
  groupBy: 'none',
  priorityFilter: 'all',

  setSortBy: (sortBy) => set({sortBy}),
  setSortDirection: (sortDirection) => set({sortDirection}),
  setGroupBy: (groupBy) => set({groupBy}),
  setPriorityFilter: (priorityFilter) => set({priorityFilter}),

  refreshAllViews: async () => {
    set({isLoading: true, error: null});
    try {
      const [
        allTasks,
        inboxTasks,
        todayTasks,
        upcomingTasks,
        overdueTasks,
        anytimeTasks,
        completedTasks,
        deletedTasks,
        dashboardSummary,
        savedFilters,
      ] = await Promise.all([
        taskService.getAllTasks(),
        taskService.getInboxTasks(),
        taskService.getTodayTasks(),
        taskService.getUpcomingTasks(),
        taskService.getOverdueTasks(),
        taskService.getAnytimeTasks(),
        taskService.getCompletedTasks(),
        taskService.getDeletedTasks(),
        workspaceService.getDashboardSummary(),
        workspaceService.getSavedFilters(),
      ]);

      set({
        allTasks,
        inboxTasks,
        todayTasks,
        upcomingTasks,
        overdueTasks,
        anytimeTasks,
        completedTasks,
        deletedTasks,
        dashboardSummary,
        savedFilters,
        isLoading: false,
        hasLoaded: true,
      });

      const detailsState = useDetailsPanelStore.getState();
      if (detailsState.isOpen && detailsState.selectedTaskId) {
        try {
          const freshSelected = await taskService.getTask(detailsState.selectedTaskId);
          if (freshSelected.deletedAt) {
            detailsState.closePanel();
          } else {
            detailsState.syncSelectedTask(freshSelected);
            await Promise.all([
              get().loadSubtasks(freshSelected.id),
              get().loadTaskActivity(freshSelected.id),
              freshSelected.recurrenceRuleId
                ? useRecurrenceStore
                    .getState()
                    .loadSeriesOccurrences(freshSelected.recurrenceRuleId)
                : Promise.resolve(),
            ]);
          }
        } catch {
          detailsState.closePanel();
        }
      }
    } catch (error) {
      set({isLoading: false, error: getErrorMessage(error)});
    }
  },

  loadProjectTasks: async (projectId) => {
    const tasks = await taskService.getProjectTasks(projectId);
    set((state) => ({
      projectTasksByProject: {
        ...state.projectTasksByProject,
        [projectId]: tasks,
      },
    }));
    return tasks;
  },

  loadSubtasks: async (parentTaskId) => {
    const children = await taskService.getSubtasks(parentTaskId);
    set((state) => ({
      subtasksByParent: {
        ...state.subtasksByParent,
        [parentTaskId]: children,
      },
    }));
    return children;
  },

  loadTaskActivity: async (taskId) => {
    const entries = await taskService.getTaskActivity(taskId);
    set((state) => ({
      activityByTask: {
        ...state.activityByTask,
        [taskId]: entries,
      },
    }));
    return entries;
  },

  loadTasksByDateRange: async (startDate, endDate, includeCompleted = true) => {
    return taskService.getTasksByDateRange(startDate, endDate, includeCompleted);
  },

  loadCompletedTasksPage: async (options = {}) => {
    return taskService.getCompletedTasksByDate(options);
  },

  loadTaskViewData: async (query = {}) => {
    return taskService.getTaskViewData(query);
  },

  createTask: async (input) => {
    const created = await taskService.createTask(input);
    recordTaskCreatedUndo(created);
    await get().refreshAllViews();
    if (created.parentTaskId) {
      await get().loadSubtasks(created.parentTaskId);
    }
    await syncLoadedProjectsAndLabels([created.projectId]);
    return created;
  },

  updateTask: async (input) => {
    const prev = await taskService.getTask(input.id).catch(() => null);
    const updated = await taskService.updateTask(input);
    if (prev) {
      recordTaskUpdatedUndo(prev, updated);
    }
    await get().refreshAllViews();
    if (updated.parentTaskId) {
      await get().loadSubtasks(updated.parentTaskId);
    }
    await get().loadTaskActivity(updated.id);
    await syncLoadedProjectsAndLabels([prev?.projectId, updated.projectId]);
    return updated;
  },

  applyNaturalLanguageUpdate: async (input) => {
    const prev = await taskService.getTask(input.taskId).catch(() => null);
    const updated = await naturalLanguageService.applyUpdate(input);
    if (prev) {
      recordTaskUpdatedUndo(prev, updated, `Natural-language update "${updated.title}"`);
    }
    await get().refreshAllViews();
    if (updated.parentTaskId) {
      await get().loadSubtasks(updated.parentTaskId);
    }
    await get().loadTaskActivity(updated.id);
    await syncLoadedProjectsAndLabels([prev?.projectId, updated.projectId]);
    return updated;
  },

  moveTaskToProject: async (taskId, projectId, sectionId = null) => {
    const prev = await taskService.getTask(taskId).catch(() => null);
    const moved = await taskService.moveTaskToProject(taskId, projectId, sectionId);
    if (prev) {
      recordTaskMovedUndo(prev, moved);
    }
    await get().refreshAllViews();
    await get().loadTaskActivity(moved.id);
    await syncLoadedProjectsAndLabels([prev?.projectId, moved.projectId]);
    return moved;
  },

  moveTaskToSection: async (taskId, sectionId) => {
    const prev = await taskService.getTask(taskId).catch(() => null);
    const moved = await taskService.moveTaskToSection(taskId, sectionId);
    if (prev) {
      recordTaskMovedUndo(prev, moved);
    }
    await get().refreshAllViews();
    await get().loadTaskActivity(moved.id);
    await syncLoadedProjectsAndLabels([moved.projectId]);
    return moved;
  },

  deleteTask: async (id) => {
    const existing = await taskService.getTask(id).catch(() => null);
    await taskService.deleteTask(id);
    if (existing && !existing.deletedAt) {
      recordTaskDeletedUndo(existing);
    }
    await get().refreshAllViews();
    if (existing?.parentTaskId) {
      await get().loadSubtasks(existing.parentTaskId);
    }
    await syncLoadedProjectsAndLabels([existing?.projectId]);
  },

  restoreTask: async (id) => {
    const restored = await taskService.restoreTask(id);
    recordTaskRestoredUndo(restored);
    await get().refreshAllViews();
    if (restored.parentTaskId) {
      await get().loadSubtasks(restored.parentTaskId);
    }
    await syncLoadedProjectsAndLabels([restored.projectId]);
    return restored;
  },

  permanentlyDeleteTask: async (id) => {
    await taskService.permanentlyDeleteTask(id);
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([]);
  },

  completeTask: async (id) => {
    const existing =
      get().allTasks.find((t) => t.id === id) ?? (await taskService.getTask(id).catch(() => null));
    const isRecurring = Boolean(existing?.isRecurring || existing?.recurrenceRuleId);
    const completed = isRecurring
      ? await recurrenceService.completeOccurrence(id)
      : await taskService.completeTask(id);
    if (existing && !isRecurring) {
      recordTaskCompletedUndo(existing);
    }
    if (isRecurring) {
      await useRecurrenceStore.getState().refreshRules(true);
    }
    await get().refreshAllViews();
    if (completed.parentTaskId) {
      await get().loadSubtasks(completed.parentTaskId);
    }
    await get().loadTaskActivity(completed.id);
    await syncLoadedProjectsAndLabels([completed.projectId]);
    return completed;
  },

  reopenTask: async (id) => {
    const existing =
      get().allTasks.find((t) => t.id === id) ?? (await taskService.getTask(id).catch(() => null));
    const reopened = await taskService.reopenTask(id);
    if (existing) {
      recordTaskReopenedUndo(existing);
    }
    await get().refreshAllViews();
    if (reopened.parentTaskId) {
      await get().loadSubtasks(reopened.parentTaskId);
    }
    await get().loadTaskActivity(reopened.id);
    await syncLoadedProjectsAndLabels([reopened.projectId]);
    return reopened;
  },

  duplicateTask: async (id) => {
    const duplicated = await taskService.duplicateTask(id);
    recordTaskCreatedUndo(duplicated);
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([duplicated.projectId]);
    return duplicated;
  },

  createSubtask: async (input) => {
    const sub = await taskService.createSubtask(input);
    recordTaskCreatedUndo(sub);
    await Promise.all([get().loadSubtasks(input.parentTaskId), get().refreshAllViews()]);
    return sub;
  },

  updateSubtask: async (input) => {
    const prev = await taskService.getTask(input.id).catch(() => null);
    const updated = await taskService.updateSubtask(input);
    if (prev) {
      recordTaskUpdatedUndo(prev, updated);
    }
    if (updated.parentTaskId) {
      await get().loadSubtasks(updated.parentTaskId);
    }
    await get().refreshAllViews();
    return updated;
  },

  reorderTasks: async (taskIds, parentTaskId = null) => {
    const sourceList = parentTaskId
      ? (get().subtasksByParent[parentTaskId] ?? [])
      : get().allTasks.filter((t) => !t.deletedAt && !t.parentTaskId);
    const idSet = new Set(taskIds);
    const beforeIds = [...sourceList]
      .filter((t) => idSet.has(t.id))
      .sort((a, b) => a.position - b.position)
      .map((t) => t.id);

    await taskService.reorderTasks({taskIds, parentTaskId});
    if (beforeIds.length === taskIds.length && beforeIds.some((id, idx) => id !== taskIds[idx])) {
      recordTasksReorderedUndo(beforeIds, [...taskIds], parentTaskId);
    }
    if (parentTaskId) {
      await get().loadSubtasks(parentTaskId);
    }
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([]);
  },

  bulkCompleteTasks: async (taskIds, completed) => {
    const updated = await taskService.bulkCompleteTasks(taskIds, completed);
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels(updated.map((t) => t.projectId));
    return updated;
  },

  bulkUpdateTasks: async (input) => {
    const updated = await taskService.bulkUpdateTasks(input);
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([input.projectId, ...updated.map((t) => t.projectId)]);
    return updated;
  },

  bulkDeleteTasks: async (taskIds) => {
    await taskService.bulkDeleteTasks(taskIds);
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([]);
  },

  createSavedFilter: async (input) => {
    const created = await workspaceService.createSavedFilter(input);
    const savedFilters = await workspaceService.getSavedFilters();
    set({savedFilters});
    return created;
  },

  updateSavedFilter: async (input) => {
    const updated = await workspaceService.updateSavedFilter(input);
    const savedFilters = await workspaceService.getSavedFilters();
    set({savedFilters});
    return updated;
  },

  deleteSavedFilter: async (id) => {
    await workspaceService.deleteSavedFilter(id);
    const savedFilters = await workspaceService.getSavedFilters();
    set({savedFilters});
  },

  searchTasks: async (query) => {
    return taskService.searchTasks(query);
  },

  createRecurrenceRule: async (input) => {
    const res = await recurrenceService.createRecurrenceRule(input);
    await useRecurrenceStore.getState().refreshRules(true);
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([res.rule.projectId]);
    return res;
  },

  updateRecurrenceRule: async (input) => {
    const prev = useRecurrenceStore.getState().rulesById[input.id];
    const updated = await useRecurrenceStore.getState().updateRule(input);
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([prev?.projectId, updated.projectId]);
    return updated;
  },

  editRecurringOccurrence: async (input) => {
    const prev = await taskService.getTask(input.taskId).catch(() => null);
    const updated = await recurrenceService.editOccurrence(input);
    await useRecurrenceStore.getState().refreshRules(true);
    if (
      updated.recurrenceRuleId &&
      useRecurrenceStore.getState().seriesByRuleId[updated.recurrenceRuleId]
    ) {
      await useRecurrenceStore.getState().loadSeriesOccurrences(updated.recurrenceRuleId);
    }
    await get().refreshAllViews();
    await get().loadTaskActivity(updated.id);
    await syncLoadedProjectsAndLabels([prev?.projectId, updated.projectId]);
    return updated;
  },

  deleteRecurringOccurrence: async (input) => {
    const existing = await taskService.getTask(input.taskId).catch(() => null);
    await recurrenceService.deleteOccurrence(input);
    await useRecurrenceStore.getState().refreshRules(true);
    if (
      existing?.recurrenceRuleId &&
      useRecurrenceStore.getState().seriesByRuleId[existing.recurrenceRuleId]
    ) {
      await useRecurrenceStore
        .getState()
        .loadSeriesOccurrences(existing.recurrenceRuleId)
        .catch(() => undefined);
    }
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([existing?.projectId]);
  },

  skipRecurringOccurrence: async (taskId) => {
    const existing = await taskService.getTask(taskId).catch(() => null);
    await recurrenceService.skipOccurrence(taskId);
    await useRecurrenceStore.getState().refreshRules(true);
    if (
      existing?.recurrenceRuleId &&
      useRecurrenceStore.getState().seriesByRuleId[existing.recurrenceRuleId]
    ) {
      await useRecurrenceStore.getState().loadSeriesOccurrences(existing.recurrenceRuleId);
    }
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([existing?.projectId]);
  },

  rescheduleRecurringOccurrence: async (input) => {
    const updated = await recurrenceService.rescheduleOccurrence(input);
    await useRecurrenceStore.getState().refreshRules(true);
    if (
      updated.recurrenceRuleId &&
      useRecurrenceStore.getState().seriesByRuleId[updated.recurrenceRuleId]
    ) {
      await useRecurrenceStore.getState().loadSeriesOccurrences(updated.recurrenceRuleId);
    }
    await get().refreshAllViews();
    await get().loadTaskActivity(updated.id);
    await syncLoadedProjectsAndLabels([updated.projectId]);
    return updated;
  },

  pauseRecurrenceSeries: async (ruleId) => {
    const updated = await useRecurrenceStore.getState().pauseSeries(ruleId);
    await get().refreshAllViews();
    return updated;
  },

  resumeRecurrenceSeries: async (ruleId) => {
    const updated = await useRecurrenceStore.getState().resumeSeries(ruleId);
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([updated.projectId]);
    return updated;
  },

  stopRecurrenceSeries: async (ruleId, deleteFutureUncompleted = false) => {
    const updated = await useRecurrenceStore.getState().stopSeries(ruleId, deleteFutureUncompleted);
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([updated.projectId]);
    return updated;
  },

  generateDueOccurrences: async (force = false) => {
    const result = await useRecurrenceStore.getState().generateDueOccurrences(force);
    if (result && result.occurrencesCreated > 0) {
      await get().refreshAllViews();
      await syncLoadedProjectsAndLabels([]);
    }
    return result;
  },
}));

registerUndoRefreshHooks({
  refreshTasks: () => useTaskStore.getState().refreshAllViews(),
  refreshProjectsAndLabels: (projectIds = []) => syncLoadedProjectsAndLabels(projectIds),
  loadSubtasks: (parentTaskId) => useTaskStore.getState().loadSubtasks(parentTaskId),
});
