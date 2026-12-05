import {create} from 'zustand';
import type {AppRouteId, BreadcrumbItem} from '@/types/navigation';

interface NavigationState {
  activeRoute: AppRouteId;
  pageTitle: string;
  breadcrumbs: BreadcrumbItem[];
  setNavigationState: (route: AppRouteId, pageTitle: string, breadcrumbs: BreadcrumbItem[]) => void;
}

export const useNavigationStore = create<NavigationState>((set) => ({
  activeRoute: 'dashboard',
  pageTitle: 'Dashboard',
  breadcrumbs: [{label: 'Workspace'}, {label: 'Dashboard'}],
  setNavigationState: (activeRoute, pageTitle, breadcrumbs) =>
    set({activeRoute, pageTitle, breadcrumbs}),
}));
