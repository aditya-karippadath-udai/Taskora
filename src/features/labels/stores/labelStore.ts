import {create} from 'zustand';
import {labelService} from '@/features/labels/services/labelService';
import type {CreateLabelInput, Label, UpdateLabelInput} from '@/features/labels/types/label';
import type {Task} from '@/features/tasks/types/task';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {recordLabelToggledUndo} from '@/features/undo/utils/undoRecorder';

interface LabelStoreState {
  labels: Label[];
  tasksByLabel: Record<string, Task[]>;
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;

  refreshLabels: () => Promise<void>;
  loadTasksByLabel: (labelId: string) => Promise<Task[]>;
  createLabel: (input: CreateLabelInput) => Promise<Label>;
  updateLabel: (input: UpdateLabelInput) => Promise<Label>;
  deleteLabel: (id: string) => Promise<void>;
  assignLabelToTask: (taskId: string, labelId: string) => Promise<Task>;
  removeLabelFromTask: (taskId: string, labelId: string) => Promise<Task>;
}

function getErrorMessage(error: unknown): string {
  if (typeof error === 'string') {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred while managing labels.';
}

export const useLabelStore = create<LabelStoreState>((set, get) => ({
  labels: [],
  tasksByLabel: {},
  isLoading: false,
  hasLoaded: false,
  error: null,

  refreshLabels: async () => {
    set({isLoading: true, error: null});
    try {
      const labels = await labelService.getLabels();
      set({labels, isLoading: false, hasLoaded: true});
    } catch (error) {
      set({isLoading: false, error: getErrorMessage(error)});
    }
  },

  loadTasksByLabel: async (labelId) => {
    const tasks = await labelService.getTasksByLabel(labelId);
    set((state) => ({
      tasksByLabel: {
        ...state.tasksByLabel,
        [labelId]: tasks,
      },
    }));
    return tasks;
  },

  createLabel: async (input) => {
    const created = await labelService.createLabel(input);
    await get().refreshLabels();
    return created;
  },

  updateLabel: async (input) => {
    const updated = await labelService.updateLabel(input);
    await Promise.all([get().refreshLabels(), useTaskStore.getState().refreshAllViews()]);
    return updated;
  },

  deleteLabel: async (id) => {
    await labelService.deleteLabel(id);
    await Promise.all([get().refreshLabels(), useTaskStore.getState().refreshAllViews()]);
  },

  assignLabelToTask: async (taskId, labelId) => {
    const task = await labelService.assignLabelToTask(taskId, labelId);
    const labelName = get().labels.find((l) => l.id === labelId)?.name ?? 'label';
    recordLabelToggledUndo(task, labelId, labelName, true);
    await Promise.all([
      get().refreshLabels(),
      get().loadTasksByLabel(labelId),
      useTaskStore.getState().refreshAllViews(),
    ]);
    return task;
  },

  removeLabelFromTask: async (taskId, labelId) => {
    const task = await labelService.removeLabelFromTask(taskId, labelId);
    const labelName = get().labels.find((l) => l.id === labelId)?.name ?? 'label';
    recordLabelToggledUndo(task, labelId, labelName, false);
    await Promise.all([
      get().refreshLabels(),
      get().loadTasksByLabel(labelId),
      useTaskStore.getState().refreshAllViews(),
    ]);
    return task;
  },
}));
