import {create} from 'zustand';
import type {SampleTask} from '@/types/sample';

interface DetailsPanelState {
  isOpen: boolean;
  isExpanded: boolean;
  selectedSampleTask: SampleTask | null;
  openPanel: (task?: SampleTask) => void;
  closePanel: () => void;
  toggleExpanded: () => void;
  setExpanded: (expanded: boolean) => void;
}

export const useDetailsPanelStore = create<DetailsPanelState>((set) => ({
  isOpen: false,
  isExpanded: false,
  selectedSampleTask: null,
  openPanel: (task) =>
    set((state) => ({
      isOpen: true,
      selectedSampleTask: task ?? state.selectedSampleTask,
    })),
  closePanel: () => set({isOpen: false}),
  toggleExpanded: () => set((state) => ({isExpanded: !state.isExpanded})),
  setExpanded: (isExpanded) => set({isExpanded}),
}));
