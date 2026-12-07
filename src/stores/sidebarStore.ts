import {create} from 'zustand';
import {persist} from 'zustand/middleware';

export type SidebarCustomSection = 'favorites' | 'projects' | 'labels' | 'filters';

export interface SidebarVisibleSections {
  favorites: boolean;
  projects: boolean;
  labels: boolean;
  filters: boolean;
}

interface SidebarState {
  isCollapsed: boolean;
  isFavoritesExpanded: boolean;
  isProjectsExpanded: boolean;
  isLabelsExpanded: boolean;
  isFiltersExpanded: boolean;
  visibleSections: SidebarVisibleSections;
  toggleCollapsed: () => void;
  setCollapsed: (collapsed: boolean) => void;
  toggleFavoritesExpanded: () => void;
  toggleProjectsExpanded: () => void;
  toggleLabelsExpanded: () => void;
  toggleFiltersExpanded: () => void;
  setSectionVisibility: (section: SidebarCustomSection, visible: boolean) => void;
  resetSectionVisibility: () => void;
}

const DEFAULT_VISIBLE_SECTIONS: SidebarVisibleSections = {
  favorites: true,
  projects: true,
  labels: true,
  filters: true,
};

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set) => ({
      isCollapsed: false,
      isFavoritesExpanded: true,
      isProjectsExpanded: true,
      isLabelsExpanded: true,
      isFiltersExpanded: true,
      visibleSections: {...DEFAULT_VISIBLE_SECTIONS},
      toggleCollapsed: () => set((state) => ({isCollapsed: !state.isCollapsed})),
      setCollapsed: (isCollapsed) => set({isCollapsed}),
      toggleFavoritesExpanded: () =>
        set((state) => ({isFavoritesExpanded: !state.isFavoritesExpanded})),
      toggleProjectsExpanded: () =>
        set((state) => ({isProjectsExpanded: !state.isProjectsExpanded})),
      toggleLabelsExpanded: () => set((state) => ({isLabelsExpanded: !state.isLabelsExpanded})),
      toggleFiltersExpanded: () => set((state) => ({isFiltersExpanded: !state.isFiltersExpanded})),
      setSectionVisibility: (section, visible) =>
        set((state) => ({
          visibleSections: {
            ...state.visibleSections,
            [section]: visible,
          },
        })),
      resetSectionVisibility: () => set({visibleSections: {...DEFAULT_VISIBLE_SECTIONS}}),
    }),
    {
      name: 'taskora-sidebar-preferences',
    },
  ),
);
