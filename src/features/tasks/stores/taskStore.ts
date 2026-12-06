import {create} from 'zustand';
import {taskService} from '@/features/tasks/services/taskService';
import type {
  CreateSubtaskInput,
  CreateTaskInput,
  PriorityFilter,
  SearchTasksResponse,
  SortDirection,
  Task,
  TaskActivity,
  TaskGroupBy,
  TaskSortField,
  TodayTasksResponse,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '@/features/tasks/types/task';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';

interface TaskStoreState {
  allTasks: Task[];
  inboxTasks: Task[];
  todayTasks: TodayTasksResponse;
  anytimeTasks: Task[];
  completedTasks: Task[];
  deletedTasks: Task[];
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

  createTask: (input: CreateTaskInput) => Promise<Task>;
  updateTask: (input: UpdateTaskInput) => Promise<Task>;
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

  createSubtask: (input: CreateSubtaskInput) => Promise<Task>;
  updateSubtask: (input: UpdateSubtaskInput) => Promise<Task>;
  reorderTasks: (taskIds: string[], parentTaskId?: string | null) => Promise<void>;
  searchTasks: (query: string) => Promise<SearchTasksResponse>;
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
  anytimeTasks: [],
  completedTasks: [],
  deletedTasks: [],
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
      const [allTasks, inboxTasks, todayTasks, anytimeTasks, completedTasks, deletedTasks] =
        await Promise.all([
          taskService.getAllTasks(),
          taskService.getInboxTasks(),
          taskService.getTodayTasks(),
          taskService.getAnytimeTasks(),
          taskService.getCompletedTasks(),
          taskService.getDeletedTasks(),
        ]);

      set({
        allTasks,
        inboxTasks,
        todayTasks,
        anytimeTasks,
        completedTasks,
        deletedTasks,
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

  createTask: async (input) => {
    const created = await taskService.createTask(input);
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
    await get().refreshAllViews();
    await get().loadTaskActivity(moved.id);
    await syncLoadedProjectsAndLabels([prev?.projectId, moved.projectId]);
    return moved;
  },

  moveTaskToSection: async (taskId, sectionId) => {
    const moved = await taskService.moveTaskToSection(taskId, sectionId);
    await get().refreshAllViews();
    await get().loadTaskActivity(moved.id);
    await syncLoadedProjectsAndLabels([moved.projectId]);
    return moved;
  },

  deleteTask: async (id) => {
    const existing = await taskService.getTask(id).catch(() => null);
    await taskService.deleteTask(id);
    await get().refreshAllViews();
    if (existing?.parentTaskId) {
      await get().loadSubtasks(existing.parentTaskId);
    }
    await syncLoadedProjectsAndLabels([existing?.projectId]);
  },

  restoreTask: async (id) => {
    const restored = await taskService.restoreTask(id);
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
    const completed = await taskService.completeTask(id);
    await get().refreshAllViews();
    if (completed.parentTaskId) {
      await get().loadSubtasks(completed.parentTaskId);
    }
    await get().loadTaskActivity(completed.id);
    await syncLoadedProjectsAndLabels([completed.projectId]);
    return completed;
  },

  reopenTask: async (id) => {
    const reopened = await taskService.reopenTask(id);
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
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([duplicated.projectId]);
    return duplicated;
  },

  createSubtask: async (input) => {
    const sub = await taskService.createSubtask(input);
    await Promise.all([get().loadSubtasks(input.parentTaskId), get().refreshAllViews()]);
    return sub;
  },

  updateSubtask: async (input) => {
    const updated = await taskService.updateSubtask(input);
    if (updated.parentTaskId) {
      await get().loadSubtasks(updated.parentTaskId);
    }
    await get().refreshAllViews();
    return updated;
  },

  reorderTasks: async (taskIds, parentTaskId = null) => {
    await taskService.reorderTasks({taskIds, parentTaskId});
    if (parentTaskId) {
      await get().loadSubtasks(parentTaskId);
    }
    await get().refreshAllViews();
    await syncLoadedProjectsAndLabels([]);
  },

  searchTasks: async (query) => {
    return taskService.searchTasks(query);
  },
}));
