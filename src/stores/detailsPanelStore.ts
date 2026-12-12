import {create} from 'zustand';
import {useNavigationStore} from '@/stores/navigationStore';
import type {Task} from '@/features/tasks/types/task';
import type {SampleTask} from '@/types/sample';

interface DetailsPanelState {
  isOpen: boolean;
  isExpanded: boolean;
  selectedTaskId: string | null;
  selectedTask: Task | null;
  selectedSampleTask: SampleTask | null;
  openTaskPanel: (task: Task) => void;
  syncSelectedTask: (task: Task) => void;
  openPanel: (sampleTask?: SampleTask) => void;
  closePanel: () => void;
  toggleExpanded: () => void;
  setExpanded: (expanded: boolean) => void;
}

export const useDetailsPanelStore = create<DetailsPanelState>((set) => ({
  isOpen: false,
  isExpanded: false,
  selectedTaskId: null,
  selectedTask: null,
  selectedSampleTask: null,
  openTaskPanel: (task) => {
    useNavigationStore.getState().recordOpenedTask({id: task.id, title: task.title});
    set({
      isOpen: true,
      selectedTaskId: task.id,
      selectedTask: task,
      selectedSampleTask: null,
    });
  },
  syncSelectedTask: (task) =>
    set((state) => (state.selectedTaskId === task.id ? {selectedTask: task} : state)),
  openPanel: (sampleTask) =>
    set((state) => ({
      isOpen: true,
      selectedSampleTask: sampleTask ?? state.selectedSampleTask,
      selectedTaskId: sampleTask ? null : state.selectedTaskId,
      selectedTask: sampleTask ? null : state.selectedTask,
    })),
  closePanel: () => set({isOpen: false}),
  toggleExpanded: () => set((state) => ({isExpanded: !state.isExpanded})),
  setExpanded: (isExpanded) => set({isExpanded}),
}));
