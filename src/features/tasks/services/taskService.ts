import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {webTaskStorage} from '@/features/tasks/services/webTaskStorage';
import type {
  BulkUpdateTasksInput,
  CompletedDateGroup,
  CreateSubtaskInput,
  CreateTaskInput,
  ReorderTasksInput,
  SearchTasksResponse,
  Task,
  TaskActivity,
  TaskViewPageResult,
  TaskViewQuery,
  TodayTasksResponse,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '@/features/tasks/types/task';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';

export const taskService = {
  async createTask(input: CreateTaskInput): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.createTask(input);
    }
    return invoke<Task>('create_task', {input});
  },

  async getTask(id: string): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getTask(id);
    }
    return invoke<Task>('get_task', {id});
  },

  async getAllTasks(): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getAllTasks();
    }
    return invoke<Task[]>('get_all_tasks');
  },

  async getInboxTasks(): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getInboxTasks();
    }
    return invoke<Task[]>('get_inbox_tasks');
  },

  async getProjectTasks(projectId: string): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getProjectTasks(projectId);
    }
    return invoke<Task[]>('get_project_tasks', {projectId});
  },

  async getSectionTasks(sectionId: string): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getSectionTasks(sectionId);
    }
    return invoke<Task[]>('get_section_tasks', {sectionId});
  },

  async getTodayTasks(): Promise<TodayTasksResponse> {
    const todayDate = getLocalTodayYmd();
    if (!isTauriRuntime()) {
      return webTaskStorage.getTodayTasks(todayDate);
    }
    return invoke<TodayTasksResponse>('get_today_tasks', {todayDate});
  },

  async getAnytimeTasks(): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getAnytimeTasks();
    }
    return invoke<Task[]>('get_anytime_tasks');
  },

  async getCompletedTasks(): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getCompletedTasks();
    }
    return invoke<Task[]>('get_completed_tasks');
  },

  async getDeletedTasks(): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getDeletedTasks();
    }
    return invoke<Task[]>('get_deleted_tasks');
  },

  async updateTask(input: UpdateTaskInput): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.updateTask(input);
    }
    return invoke<Task>('update_task', {input});
  },

  async moveTaskToProject(
    taskId: string,
    projectId: string | null,
    sectionId: string | null = null,
  ): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.moveTaskToProject(taskId, projectId, sectionId);
    }
    return invoke<Task>('move_task_to_project', {taskId, projectId, sectionId});
  },

  async moveTaskToSection(taskId: string, sectionId: string | null): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.moveTaskToSection(taskId, sectionId);
    }
    return invoke<Task>('move_task_to_section', {taskId, sectionId});
  },

  async deleteTask(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      webTaskStorage.deleteTask(id);
      return;
    }
    return invoke<void>('delete_task', {id});
  },

  async restoreTask(id: string): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.restoreTask(id);
    }
    return invoke<Task>('restore_task', {id});
  },

  async permanentlyDeleteTask(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      webTaskStorage.permanentlyDeleteTask(id);
      return;
    }
    return invoke<void>('permanently_delete_task', {id});
  },

  async completeTask(id: string): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.completeTask(id);
    }
    return invoke<Task>('complete_task', {id});
  },

  async reopenTask(id: string): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.reopenTask(id);
    }
    return invoke<Task>('reopen_task', {id});
  },

  async searchTasks(query: string): Promise<SearchTasksResponse> {
    if (!isTauriRuntime()) {
      return webTaskStorage.searchTasks(query);
    }
    return invoke<SearchTasksResponse>('search_tasks', {query});
  },

  async duplicateTask(id: string): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.duplicateTask(id);
    }
    return invoke<Task>('duplicate_task', {id});
  },

  async createSubtask(input: CreateSubtaskInput): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.createSubtask(input);
    }
    return invoke<Task>('create_subtask', {input});
  },

  async getSubtasks(parentTaskId: string): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getSubtasks(parentTaskId);
    }
    return invoke<Task[]>('get_subtasks', {parentTaskId});
  },

  async updateSubtask(input: UpdateSubtaskInput): Promise<Task> {
    if (!isTauriRuntime()) {
      return webTaskStorage.updateSubtask(input);
    }
    return invoke<Task>('update_subtask', {input});
  },

  async reorderTasks(input: ReorderTasksInput): Promise<void> {
    if (!isTauriRuntime()) {
      webTaskStorage.reorderTasks(input);
      return;
    }
    return invoke<void>('reorder_tasks', {input});
  },

  async getTaskActivity(taskId: string): Promise<TaskActivity[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getTaskActivity(taskId);
    }
    return invoke<TaskActivity[]>('get_task_activity', {taskId});
  },

  async getTasksByDateRange(
    startDate: string,
    endDate: string,
    includeCompleted: boolean = true,
  ): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.getTasksByDateRange(startDate, endDate, includeCompleted);
    }
    return invoke<Task[]>('get_tasks_by_date_range', {startDate, endDate, includeCompleted});
  },

  async getUpcomingTasks(limit: number = 500, offset: number = 0): Promise<Task[]> {
    const todayDate = getLocalTodayYmd();
    if (!isTauriRuntime()) {
      return webTaskStorage.getUpcomingTasks(todayDate, limit, offset);
    }
    return invoke<Task[]>('get_upcoming_tasks', {todayDate, limit, offset});
  },

  async getOverdueTasks(): Promise<Task[]> {
    const todayDate = getLocalTodayYmd();
    if (!isTauriRuntime()) {
      return webTaskStorage.getOverdueTasks(todayDate);
    }
    return invoke<Task[]>('get_overdue_tasks', {todayDate});
  },

  async getCompletedTasksByDate(
    options: {
      limit?: number;
      offset?: number;
      dateGroup?: CompletedDateGroup | 'all';
      search?: string;
    } = {},
  ): Promise<TaskViewPageResult> {
    const todayDate = getLocalTodayYmd();
    if (!isTauriRuntime()) {
      return webTaskStorage.getCompletedTasksByDate({...options, todayDate});
    }
    return invoke<TaskViewPageResult>('get_completed_tasks_by_date', {
      limit: options.limit,
      offset: options.offset,
      dateGroup: options.dateGroup && options.dateGroup !== 'all' ? options.dateGroup : undefined,
      search: options.search,
      todayDate,
    });
  },

  async getTaskViewData(query: TaskViewQuery = {}): Promise<TaskViewPageResult> {
    const todayDate = query.todayDate ?? getLocalTodayYmd();
    if (!isTauriRuntime()) {
      return webTaskStorage.getTaskViewData({...query, todayDate});
    }
    return invoke<TaskViewPageResult>('get_task_view_data', {query: {...query, todayDate}});
  },

  async bulkCompleteTasks(taskIds: string[], completed: boolean): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.bulkCompleteTasks(taskIds, completed);
    }
    return invoke<Task[]>('bulk_complete_tasks', {taskIds, completed});
  },

  async bulkUpdateTasks(input: BulkUpdateTasksInput): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webTaskStorage.bulkUpdateTasks(input);
    }
    return invoke<Task[]>('bulk_update_tasks', {input});
  },

  async bulkDeleteTasks(taskIds: string[]): Promise<void> {
    if (!isTauriRuntime()) {
      webTaskStorage.bulkDeleteTasks(taskIds);
      return;
    }
    return invoke<void>('bulk_delete_tasks', {taskIds});
  },
};
