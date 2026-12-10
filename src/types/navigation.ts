export type AppRouteId =
  | 'dashboard'
  | 'inbox'
  | 'today'
  | 'upcoming'
  | 'anytime'
  | 'completed'
  | 'projects'
  | 'project_detail'
  | 'labels'
  | 'favorites'
  | 'filters'
  | 'search'
  | 'settings';

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

export interface NavItemConfig {
  id: AppRouteId;
  label: string;
  path: string;
  shortcut?: string;
}
