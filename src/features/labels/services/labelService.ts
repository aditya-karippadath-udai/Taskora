import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {webLabelStorage} from '@/features/labels/services/webLabelStorage';
import type {CreateLabelInput, Label, UpdateLabelInput} from '@/features/labels/types/label';
import type {Task} from '@/features/tasks/types/task';

export const labelService = {
  async createLabel(input: CreateLabelInput): Promise<Label> {
    if (!isTauriRuntime()) {
      return webLabelStorage.createLabel(input);
    }
    return invoke<Label>('create_label', {input});
  },

  async getLabels(): Promise<Label[]> {
    if (!isTauriRuntime()) {
      return webLabelStorage.getLabels();
    }
    return invoke<Label[]>('get_labels');
  },

  async updateLabel(input: UpdateLabelInput): Promise<Label> {
    if (!isTauriRuntime()) {
      return webLabelStorage.updateLabel(input);
    }
    return invoke<Label>('update_label', {input});
  },

  async deleteLabel(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      webLabelStorage.deleteLabel(id);
      return;
    }
    return invoke<void>('delete_label', {id});
  },

  async assignLabelToTask(taskId: string, labelId: string): Promise<Task> {
    if (!isTauriRuntime()) {
      return webLabelStorage.assignLabelToTask(taskId, labelId);
    }
    return invoke<Task>('assign_label_to_task', {taskId, labelId});
  },

  async removeLabelFromTask(taskId: string, labelId: string): Promise<Task> {
    if (!isTauriRuntime()) {
      return webLabelStorage.removeLabelFromTask(taskId, labelId);
    }
    return invoke<Task>('remove_label_from_task', {taskId, labelId});
  },

  async getTasksByLabel(labelId: string): Promise<Task[]> {
    if (!isTauriRuntime()) {
      return webLabelStorage.getTasksByLabel(labelId);
    }
    return invoke<Task[]>('get_tasks_by_label', {labelId});
  },
};
