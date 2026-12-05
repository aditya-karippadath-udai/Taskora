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
import {FavoritesPage} from '@/features/favorites/FavoritesPage';
import {FiltersPage} from '@/features/filters/FiltersPage';
import {SettingsPage} from '@/features/settings/SettingsPage';
import {useNavigationStore} from '@/stores/navigationStore';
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
  '/favorites': {
    id: 'favorites',
    title: 'Favorites',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Favorites'}],
  },
  '/filters': {
    id: 'filters',
    title: 'Filters & Labels',
    breadcrumbs: [{label: 'Workspace', path: '/'}, {label: 'Filters & Labels'}],
  },
  '/settings': {
    id: 'settings',
    title: 'Settings',
    breadcrumbs: [{label: 'Taskora', path: '/'}, {label: 'Settings'}],
  },
};

function NavigationSync() {
  const location = useLocation();
  const setNavigationState = useNavigationStore((state) => state.setNavigationState);

  useEffect(() => {
    const meta = ROUTE_META_MAP[location.pathname] ?? ROUTE_META_MAP['/'];
    setNavigationState(meta.id, meta.title, meta.breadcrumbs);
  }, [location.pathname, setNavigationState]);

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
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/filters" element={<FiltersPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
