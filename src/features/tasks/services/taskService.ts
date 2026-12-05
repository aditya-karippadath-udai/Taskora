import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {webTaskStorage} from '@/features/tasks/services/webTaskStorage';
import type {
  CreateSubtaskInput,
  CreateTaskInput,
  ReorderTasksInput,
  SearchTasksResponse,
  Task,
  TaskActivity,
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
};
