import {create} from 'zustand';
import {persist} from 'zustand/middleware';
import type {AppRouteId, BreadcrumbItem} from '@/types/navigation';

export interface RecentPageEntry {
  path: string;
  label: string;
  visitedAt: string;
}

export interface RecentTaskEntry {
  id: string;
  title: string;
  openedAt: string;
}

const MAX_HISTORY_ENTRIES = 40;
const MAX_RECENT_PAGES = 10;
const MAX_RECENT_TASKS = 12;

interface NavigationState {
  activeRoute: AppRouteId;
  pageTitle: string;
  breadcrumbs: BreadcrumbItem[];
  historyStack: string[];
  historyIndex: number;
  pendingHistoryHop: boolean;
  recentPages: RecentPageEntry[];
  recentOpenedTasks: RecentTaskEntry[];
  setNavigationState: (route: AppRouteId, pageTitle: string, breadcrumbs: BreadcrumbItem[]) => void;
  pushLocation: (fullPath: string, label: string) => void;
  goBack: (navigate: (to: string) => void) => void;
  goForward: (navigate: (to: string) => void) => void;
  recordOpenedTask: (task: {id: string; title: string}) => void;
}

export const useNavigationStore = create<NavigationState>()(
  persist(
    (set, get) => ({
      activeRoute: 'dashboard',
      pageTitle: 'Dashboard',
      breadcrumbs: [{label: 'Workspace'}, {label: 'Dashboard'}],
      historyStack: ['/'],
      historyIndex: 0,
      pendingHistoryHop: false,
      recentPages: [],
      recentOpenedTasks: [],

      setNavigationState: (activeRoute, pageTitle, breadcrumbs) =>
        set({activeRoute, pageTitle, breadcrumbs}),

      pushLocation: (fullPath, label) => {
        const state = get();
        const now = new Date().toISOString();
        const nextRecentPages: RecentPageEntry[] = [
          {path: fullPath, label, visitedAt: now},
          ...state.recentPages.filter((entry) => entry.path !== fullPath),
        ].slice(0, MAX_RECENT_PAGES);

        if (state.pendingHistoryHop) {
          set({
            pendingHistoryHop: false,
            recentPages: nextRecentPages,
          });
          return;
        }

        const currentPath = state.historyStack[state.historyIndex];
        if (currentPath === fullPath) {
          set({recentPages: nextRecentPages});
          return;
        }

        const truncated = state.historyStack.slice(0, state.historyIndex + 1);
        const appended = [...truncated, fullPath];
        const nextStack =
          appended.length > MAX_HISTORY_ENTRIES
            ? appended.slice(appended.length - MAX_HISTORY_ENTRIES)
            : appended;

        set({
          historyStack: nextStack,
          historyIndex: nextStack.length - 1,
          recentPages: nextRecentPages,
        });
      },

      goBack: (navigate) => {
        const state = get();
        if (state.historyIndex <= 0) return;
        const nextIndex = state.historyIndex - 1;
        const target = state.historyStack[nextIndex];
        if (!target) return;
        set({historyIndex: nextIndex, pendingHistoryHop: true});
        navigate(target);
      },

      goForward: (navigate) => {
        const state = get();
        if (state.historyIndex >= state.historyStack.length - 1) return;
        const nextIndex = state.historyIndex + 1;
        const target = state.historyStack[nextIndex];
        if (!target) return;
        set({historyIndex: nextIndex, pendingHistoryHop: true});
        navigate(target);
      },

      recordOpenedTask: (task) => {
        const now = new Date().toISOString();
        set((state) => ({
          recentOpenedTasks: [
            {id: task.id, title: task.title, openedAt: now},
            ...state.recentOpenedTasks.filter((item) => item.id !== task.id),
          ].slice(0, MAX_RECENT_TASKS),
        }));
      },
    }),
    {
      name: 'taskora-navigation-history',
      partialize: (state) => ({
        recentPages: state.recentPages,
        recentOpenedTasks: state.recentOpenedTasks,
      }),
    },
  ),
);
