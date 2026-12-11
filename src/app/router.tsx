import {useEffect} from 'react';
import {BrowserRouter, Navigate, Route, Routes, useLocation} from 'react-router-dom';
import {AppShell} from '@/components/layout/AppShell';
import {DashboardPage} from '@/features/dashboard/DashboardPage';
import {InboxPage} from '@/features/inbox/InboxPage';
import {TodayPage} from '@/features/today/TodayPage';
import {UpcomingPage} from '@/features/upcoming/UpcomingPage';
import {AnytimePage} from '@/features/anytime/AnytimePage';
import {CompletedPage} from '@/features/completed/CompletedPage';
import {ProjectsPage} from '@/features/projects/ProjectsPage';
import {ProjectDetailPage} from '@/features/projects/ProjectDetailPage';
import {LabelsPage} from '@/features/labels/LabelsPage';
import {FavoritesPage} from '@/features/favorites/FavoritesPage';
import {FiltersPage} from '@/features/filters/FiltersPage';
import {SearchPage} from '@/features/search/SearchPage';
import {SettingsPage} from '@/features/settings/SettingsPage';
import {ProductivityOverviewPage} from '@/features/productivity/pages/ProductivityOverviewPage';
import {ProductivityGoalsPage} from '@/features/productivity/pages/ProductivityGoalsPage';
import {ProductivityActivityPage} from '@/features/productivity/pages/ProductivityActivityPage';
import {ProductivityProjectsPage} from '@/features/productivity/pages/ProductivityProjectsPage';
import {BackupRestorePage} from '@/features/data-management/pages/BackupRestorePage';
import {ImportPage} from '@/features/data-management/pages/ImportPage';
import {ExportPage} from '@/features/data-management/pages/ExportPage';
import {useNavigationStore} from '@/stores/navigationStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import type {AppRouteId, BreadcrumbItem} from '@/types/navigation';

interface RouteMeta {
  id: AppRouteId;
  title: string;
  breadcrumbs: BreadcrumbItem[];
}

const ROUTE_META_MAP: Record<string, RouteMeta> = {
  '/': {
    id: 'dashboard',
    title: 'Dashboard',
    breadcrumbs: [{label: 'Taskora'}, {label: 'Dashboard'}],
  },
  '/inbox': {
    id: 'inbox',
    title: 'Inbox',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Inbox'}],
  },
  '/today': {
    id: 'today',
    title: 'Today',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Today'}],
  },
  '/upcoming': {
    id: 'upcoming',
    title: 'Upcoming',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Upcoming'}],
  },
  '/anytime': {
    id: 'anytime',
    title: 'Anytime',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Anytime'}],
  },
  '/completed': {
    id: 'completed',
    title: 'Completed',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Completed'}],
  },
  '/projects': {
    id: 'projects',
    title: 'Projects',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Projects'}],
  },
  '/labels': {
    id: 'labels',
    title: 'Labels',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Labels'}],
  },
  '/favorites': {
    id: 'favorites',
    title: 'Favorites',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Favorites'}],
  },
  '/filters': {
    id: 'filters',
    title: 'Filters',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Filters'}],
  },
  '/search': {
    id: 'search',
    title: 'Search',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Search'}],
  },
  '/settings': {
    id: 'settings',
    title: 'Settings',
    breadcrumbs: [{label: 'Taskora', path: '/'}, {label: 'Settings'}],
  },
  '/productivity': {
    id: 'productivity_overview',
    title: 'Productivity Overview',
    breadcrumbs: [{label: 'Productivity'}, {label: 'Overview'}],
  },
  '/productivity/goals': {
    id: 'productivity_goals',
    title: 'Productivity Goals',
    breadcrumbs: [{label: 'Productivity', path: '/productivity'}, {label: 'Goals'}],
  },
  '/productivity/activity': {
    id: 'productivity_activity',
    title: 'Activity & History',
    breadcrumbs: [{label: 'Productivity', path: '/productivity'}, {label: 'Activity'}],
  },
  '/productivity/projects': {
    id: 'productivity_projects',
    title: 'Project Analytics',
    breadcrumbs: [{label: 'Productivity', path: '/productivity'}, {label: 'Projects'}],
  },
  '/data-management': {
    id: 'data_management',
    title: 'Backup & Restore',
    breadcrumbs: [{label: 'Data Management'}, {label: 'Backup & Restore'}],
  },
  '/data-management/import': {
    id: 'data_import',
    title: 'Import Data',
    breadcrumbs: [{label: 'Data Management', path: '/data-management'}, {label: 'Import'}],
  },
  '/data-management/export': {
    id: 'data_export',
    title: 'Export Data',
    breadcrumbs: [{label: 'Data Management', path: '/data-management'}, {label: 'Export'}],
  },
};

function NavigationSync() {
  const location = useLocation();
  const setNavigationState = useNavigationStore((state) => state.setNavigationState);
  const projects = useProjectStore((state) => state.projects);
  const archivedProjects = useProjectStore((state) => state.archivedProjects);

  useEffect(() => {
    if (location.pathname.startsWith('/projects/')) {
      const projectId = location.pathname.slice('/projects/'.length).split('/')[0];
      const match =
        projects.find((p) => p.id === projectId) ??
        archivedProjects.find((p) => p.id === projectId);
      const label = match?.name ?? 'Project';
      setNavigationState('project_detail', label, [
        {label: 'Projects', path: '/projects'},
        {label},
      ]);
      return;
    }

    if (location.pathname.startsWith('/filters/')) {
      setNavigationState('filters', 'Custom Filter', [
        {label: 'Filters', path: '/filters'},
        {label: 'Custom View'},
      ]);
      return;
    }

    if (location.pathname.startsWith('/labels/')) {
      setNavigationState('labels', 'Label', [{label: 'Labels', path: '/labels'}, {label: 'Tasks'}]);
      return;
    }

    const meta = ROUTE_META_MAP[location.pathname] ?? ROUTE_META_MAP['/'];
    setNavigationState(meta.id, meta.title, meta.breadcrumbs);
  }, [location.pathname, projects, archivedProjects, setNavigationState]);

  return null;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <NavigationSync />
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/today" element={<TodayPage />} />
          <Route path="/upcoming" element={<UpcomingPage />} />
          <Route path="/anytime" element={<AnytimePage />} />
          <Route path="/completed" element={<CompletedPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
          <Route path="/labels" element={<LabelsPage />} />
          <Route path="/labels/:labelId" element={<LabelsPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/filters" element={<FiltersPage />} />
          <Route path="/filters/:filterId" element={<FiltersPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/productivity" element={<ProductivityOverviewPage />} />
          <Route path="/productivity/goals" element={<ProductivityGoalsPage />} />
          <Route path="/productivity/activity" element={<ProductivityActivityPage />} />
          <Route path="/productivity/projects" element={<ProductivityProjectsPage />} />
          <Route path="/data-management" element={<BackupRestorePage />} />
          <Route path="/data-management/import" element={<ImportPage />} />
          <Route path="/data-management/export" element={<ExportPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
