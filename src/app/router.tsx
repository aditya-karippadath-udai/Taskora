import {lazy, Suspense, useEffect} from 'react';
import {BrowserRouter, Navigate, Route, Routes, useLocation} from 'react-router-dom';
import {AppShell} from '@/components/layout/AppShell';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {DashboardPage} from '@/features/dashboard/DashboardPage';
import {InboxPage} from '@/features/inbox/InboxPage';
import {TodayPage} from '@/features/today/TodayPage';
import {AnytimePage} from '@/features/anytime/AnytimePage';
import {CompletedPage} from '@/features/completed/CompletedPage';
import {ProjectsPage} from '@/features/projects/ProjectsPage';
import {useNavigationStore} from '@/stores/navigationStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import type {AppRouteId, BreadcrumbItem} from '@/types/navigation';

const UpcomingPage = lazy(() =>
  import('@/features/upcoming/UpcomingPage').then((m) => ({default: m.UpcomingPage})),
);
const ProjectDetailPage = lazy(() =>
  import('@/features/projects/ProjectDetailPage').then((m) => ({default: m.ProjectDetailPage})),
);
const LabelsPage = lazy(() =>
  import('@/features/labels/LabelsPage').then((m) => ({default: m.LabelsPage})),
);
const FavoritesPage = lazy(() =>
  import('@/features/favorites/FavoritesPage').then((m) => ({default: m.FavoritesPage})),
);
const FiltersPage = lazy(() =>
  import('@/features/filters/FiltersPage').then((m) => ({default: m.FiltersPage})),
);
const SearchPage = lazy(() =>
  import('@/features/search/SearchPage').then((m) => ({default: m.SearchPage})),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({default: m.SettingsPage})),
);
const ProductivityOverviewPage = lazy(() =>
  import('@/features/productivity/pages/ProductivityOverviewPage').then((m) => ({
    default: m.ProductivityOverviewPage,
  })),
);
const ProductivityGoalsPage = lazy(() =>
  import('@/features/productivity/pages/ProductivityGoalsPage').then((m) => ({
    default: m.ProductivityGoalsPage,
  })),
);
const ProductivityActivityPage = lazy(() =>
  import('@/features/productivity/pages/ProductivityActivityPage').then((m) => ({
    default: m.ProductivityActivityPage,
  })),
);
const ProductivityProjectsPage = lazy(() =>
  import('@/features/productivity/pages/ProductivityProjectsPage').then((m) => ({
    default: m.ProductivityProjectsPage,
  })),
);
const BackupRestorePage = lazy(() =>
  import('@/features/data-management/pages/BackupRestorePage').then((m) => ({
    default: m.BackupRestorePage,
  })),
);
const ImportPage = lazy(() =>
  import('@/features/data-management/pages/ImportPage').then((m) => ({default: m.ImportPage})),
);
const ExportPage = lazy(() =>
  import('@/features/data-management/pages/ExportPage').then((m) => ({default: m.ExportPage})),
);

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

function RouteFallback() {
  return (
    <div className="flex min-h-48 items-center justify-center py-12">
      <LoadingIndicator label="Loading view..." />
    </div>
  );
}

function NavigationSync() {
  const location = useLocation();
  const setNavigationState = useNavigationStore((state) => state.setNavigationState);
  const pushLocation = useNavigationStore((state) => state.pushLocation);
  const projects = useProjectStore((state) => state.projects);
  const archivedProjects = useProjectStore((state) => state.archivedProjects);

  useEffect(() => {
    const fullPath = `${location.pathname}${location.search}`;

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
      pushLocation(fullPath, label);
      return;
    }

    if (location.pathname.startsWith('/filters/')) {
      setNavigationState('filters', 'Custom Filter', [
        {label: 'Filters', path: '/filters'},
        {label: 'Custom View'},
      ]);
      pushLocation(fullPath, 'Custom Filter');
      return;
    }

    if (location.pathname.startsWith('/labels/')) {
      setNavigationState('labels', 'Label', [{label: 'Labels', path: '/labels'}, {label: 'Tasks'}]);
      pushLocation(fullPath, 'Label');
      return;
    }

    const meta = ROUTE_META_MAP[location.pathname] ?? ROUTE_META_MAP['/'];
    setNavigationState(meta.id, meta.title, meta.breadcrumbs);
    pushLocation(fullPath, meta.title);
  }, [
    location.pathname,
    location.search,
    projects,
    archivedProjects,
    setNavigationState,
    pushLocation,
  ]);

  return null;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <NavigationSync />
      <Suspense fallback={<RouteFallback />}>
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
      </Suspense>
    </BrowserRouter>
  );
}
