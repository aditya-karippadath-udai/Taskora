import {create} from 'zustand';
import {persist} from 'zustand/middleware';

interface SidebarState {
  isCollapsed: boolean;
  isFavoritesExpanded: boolean;
  isProjectsExpanded: boolean;
  toggleCollapsed: () => void;
  setCollapsed: (collapsed: boolean) => void;
  toggleFavoritesExpanded: () => void;
  toggleProjectsExpanded: () => void;
}

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set) => ({
      isCollapsed: false,
      isFavoritesExpanded: true,
      isProjectsExpanded: true,
      toggleCollapsed: () => set((state) => ({isCollapsed: !state.isCollapsed})),
      setCollapsed: (isCollapsed) => set({isCollapsed}),
      toggleFavoritesExpanded: () =>
        set((state) => ({isFavoritesExpanded: !state.isFavoritesExpanded})),
      toggleProjectsExpanded: () =>
        set((state) => ({isProjectsExpanded: !state.isProjectsExpanded})),
    }),
    {
      name: 'taskora-sidebar-preferences',
    },
  ),
);
