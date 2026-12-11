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
  | 'settings'
  | 'productivity_overview'
  | 'productivity_goals'
  | 'productivity_activity'
  | 'productivity_projects'
  | 'data_management'
  | 'data_import'
  | 'data_export';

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
