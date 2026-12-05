import type {ReactNode} from 'react';
import {NavLink, useLocation, useNavigate} from 'react-router-dom';
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderKanban,
  HelpCircle,
  Inbox,
  Layers,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import {cn} from '@/utils/cn';
import {APP_NAME, APP_VERSION} from '@/utils/constants';
import {TaskoraLogo} from '@/components/common/taskora-logo';
import {IconButton} from '@/components/ui/icon-button';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {useSidebarStore} from '@/stores/sidebarStore';
import {useUIStore} from '@/stores/uiStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {DEMO_FAVORITE_FILTERS, DEMO_PROJECTS, DEMO_TODAY_TASKS} from '@/services/demoData';

interface SidebarNavEntry {
  label: string;
  path: string;
  icon: typeof Inbox;
  shortcut?: string;
}

const MAIN_NAV_ITEMS: SidebarNavEntry[] = [
  {label: 'Dashboard', path: '/', icon: LayoutDashboard},
  {label: 'Inbox', path: '/inbox', icon: Inbox, shortcut: 'Ctrl+1'},
  {label: 'Today', path: '/today', icon: CalendarDays, shortcut: 'Ctrl+2'},
  {label: 'Upcoming', path: '/upcoming', icon: CalendarRange, shortcut: 'Ctrl+3'},
  {label: 'Anytime', path: '/anytime', icon: Layers},
  {label: 'Completed', path: '/completed', icon: CheckCircle2},
];

function CollapsedTooltip({
  enabled,
  label,
  shortcut,
  children,
}: {
  enabled: boolean;
  label: string;
  shortcut?: string;
  children: ReactNode;
}) {
  if (!enabled) {
    return <>{children}</>;
  }

  return (
    <Tooltip delayDuration={120}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" className="flex items-center gap-2">
        <span>{label}</span>
        {shortcut && <span className="font-mono text-[11px] text-content-muted">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  );
}

export function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();

  const isCollapsed = useSidebarStore((state) => state.isCollapsed);
  const isFavoritesExpanded = useSidebarStore((state) => state.isFavoritesExpanded);
  const isProjectsExpanded = useSidebarStore((state) => state.isProjectsExpanded);
  const toggleCollapsed = useSidebarStore((state) => state.toggleCollapsed);
  const toggleFavoritesExpanded = useSidebarStore((state) => state.toggleFavoritesExpanded);
  const toggleProjectsExpanded = useSidebarStore((state) => state.toggleProjectsExpanded);

  const openQuickAdd = useUIStore((state) => state.openQuickAdd);
  const openAddProject = useUIStore((state) => state.openAddProject);
  const openHelp = useUIStore((state) => state.openHelp);
  const compactMode = useUIStore((state) => state.compactMode);
  const openDetailsPanel = useDetailsPanelStore((state) => state.openPanel);

  const inboxCount = useTaskStore((state) => state.inboxTasks.length);
  const todayCount = useTaskStore(
    (state) => state.todayTasks.overdue.length + state.todayTasks.dueToday.length,
  );
  const anytimeCount = useTaskStore((state) => state.anytimeTasks.length);
  const completedCount = useTaskStore((state) => state.completedTasks.length);

  const navCounts: Record<string, number | undefined> = {
    '/inbox': inboxCount,
    '/today': todayCount,
    '/anytime': anytimeCount,
    '/completed': completedCount,
  };

  const favoriteProjects = DEMO_PROJECTS.filter((project) => project.isFavorite);

  return (
    <aside
      aria-label="Primary workspace navigation"
      className={cn(
        'flex h-full shrink-0 flex-col border-r border-border-default bg-surface-sidebar transition-[width] duration-200 ease-out overflow-hidden',
        isCollapsed ? 'w-[68px]' : 'w-[260px]',
      )}
    >
      {/* Top Brand & Collapse Controls */}
      <div
        className={cn(
          'flex h-14 shrink-0 items-center border-b border-border-subtle px-3',
          isCollapsed ? 'justify-center' : 'justify-between',
        )}
      >
        {!isCollapsed && (
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 rounded-md px-1.5 py-1 text-left hover:bg-surface-hover transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <TaskoraLogo size={26} />
            <span className="font-display text-base font-bold tracking-tight text-content-main">
              {APP_NAME}
            </span>
          </button>
        )}

        <CollapsedTooltip
          enabled={isCollapsed}
          label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <IconButton
            label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={toggleCollapsed}
            size="md"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </IconButton>
        </CollapsedTooltip>
      </div>

      {/* Quick Add Button */}
      <div className="shrink-0 px-3 pt-3 pb-2">
        <CollapsedTooltip enabled={isCollapsed} label="Quick Add" shortcut="Ctrl+N">
          <button
            type="button"
            onClick={() => openQuickAdd(null)}
            className={cn(
              'flex w-full items-center rounded-lg bg-accent-primary text-accent-primary-foreground font-medium text-sm transition-colors duration-150 hover:bg-accent-primary-hover cursor-pointer whitespace-nowrap',
              isCollapsed ? 'h-9 justify-center px-0' : 'h-9 justify-between px-3',
            )}
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="h-4 w-4 shrink-0" />
              {!isCollapsed && <span>Quick Add</span>}
            </span>
            {!isCollapsed && <span className="font-mono text-[11px] opacity-80">Ctrl+N</span>}
          </button>
        </CollapsedTooltip>
      </div>

      {/* Main Navigation */}
      <nav className="shrink-0 px-2.5 py-1.5 space-y-0.5" aria-label="Views">
        {MAIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path);

          return (
            <CollapsedTooltip
              key={item.path}
              enabled={isCollapsed}
              label={item.label}
              shortcut={item.shortcut}
            >
              <NavLink
                to={item.path}
                className={cn(
                  'group flex items-center rounded-md text-sm font-medium transition-colors duration-150 whitespace-nowrap',
                  compactMode ? 'py-1.5' : 'py-2',
                  isCollapsed ? 'justify-center px-2' : 'justify-between px-2.5',
                  isActive
                    ? 'bg-surface-active text-accent-primary'
                    : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                )}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive
                        ? 'text-accent-primary'
                        : 'text-content-secondary group-hover:text-content-main',
                    )}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!isCollapsed && (
                  <span className="flex items-center gap-2 shrink-0">
                    {navCounts[item.path] !== undefined && navCounts[item.path]! > 0 && (
                      <span className="font-mono text-xs text-content-muted tabular-nums">
                        {navCounts[item.path]}
                      </span>
                    )}
                    {item.shortcut && (
                      <span className="font-mono text-[11px] text-content-muted opacity-0 transition-opacity group-hover:opacity-100">
                        {item.shortcut}
                      </span>
                    )}
                  </span>
                )}
              </NavLink>
            </CollapsedTooltip>
          );
        })}
      </nav>

      {/* Scrollable Favorites & Projects Region */}
      <div className="mt-2 flex-1 overflow-y-auto px-2.5 py-2 space-y-4 border-t border-border-subtle">
        {/* Favorites Section */}
        <div>
          {isCollapsed ? (
            <CollapsedTooltip enabled label="Favorites">
              <NavLink
                to="/favorites"
                className={cn(
                  'flex items-center justify-center rounded-md p-2 transition-colors',
                  location.pathname === '/favorites'
                    ? 'bg-surface-active text-accent-primary'
                    : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                )}
              >
                <Star className="h-4 w-4" />
              </NavLink>
            </CollapsedTooltip>
          ) : (
            <>
              <div className="flex items-center justify-between px-2 py-1">
                <button
                  type="button"
                  onClick={toggleFavoritesExpanded}
                  className="flex items-center gap-1.5 text-xs font-semibold text-content-muted hover:text-content-main transition-colors cursor-pointer"
                >
                  {isFavoritesExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  <span>Favorites</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/favorites')}
                  className="text-xs text-content-muted hover:text-content-main transition-colors cursor-pointer"
                >
                  View all
                </button>
              </div>

              {isFavoritesExpanded && (
                <div className="mt-1 space-y-0.5">
                  {favoriteProjects.map((project) => (
                    <button
                      key={`fav-${project.id}`}
                      type="button"
                      onClick={() => navigate('/projects')}
                      className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-content-secondary hover:bg-surface-hover hover:text-content-main transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-xs"
                          style={{backgroundColor: project.color}}
                          aria-hidden="true"
                        />
                        <span className="truncate">{project.name}</span>
                      </span>
                      <span className="font-mono text-xs text-content-muted tabular-nums">
                        {project.sampleTaskCount}
                      </span>
                    </button>
                  ))}

                  {DEMO_FAVORITE_FILTERS.map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => navigate('/filters')}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm text-content-secondary hover:bg-surface-hover hover:text-content-main transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-content-muted" />
                      <span className="truncate">{filter.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Projects Section */}
        <div>
          {isCollapsed ? (
            <div className="space-y-1">
              <CollapsedTooltip enabled label="Projects">
                <NavLink
                  to="/projects"
                  className={cn(
                    'flex items-center justify-center rounded-md p-2 transition-colors',
                    location.pathname === '/projects'
                      ? 'bg-surface-active text-accent-primary'
                      : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                  )}
                >
                  <FolderKanban className="h-4 w-4" />
                </NavLink>
              </CollapsedTooltip>

              <CollapsedTooltip enabled label="Filters & Labels">
                <NavLink
                  to="/filters"
                  className={cn(
                    'flex items-center justify-center rounded-md p-2 transition-colors',
                    location.pathname === '/filters'
                      ? 'bg-surface-active text-accent-primary'
                      : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </NavLink>
              </CollapsedTooltip>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between px-2 py-1">
                <button
                  type="button"
                  onClick={toggleProjectsExpanded}
                  className="flex items-center gap-1.5 text-xs font-semibold text-content-muted hover:text-content-main transition-colors cursor-pointer"
                >
                  {isProjectsExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  <span>Projects</span>
                </button>

                <IconButton label="Add Project" size="sm" onClick={openAddProject}>
                  <Plus className="h-3.5 w-3.5" />
                </IconButton>
              </div>

              {isProjectsExpanded && (
                <div className="mt-1 space-y-0.5">
                  {DEMO_PROJECTS.map((project) => (
                    <ContextMenu key={project.id}>
                      <ContextMenuTrigger asChild>
                        <button
                          type="button"
                          onClick={() => navigate('/projects')}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-content-secondary hover:bg-surface-hover hover:text-content-main transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Folder
                              className="h-4 w-4 shrink-0"
                              style={{color: project.color}}
                              aria-hidden="true"
                            />
                            <span className="truncate">{project.name}</span>
                          </span>
                          <span className="font-mono text-xs text-content-muted tabular-nums">
                            {project.sampleTaskCount}
                          </span>
                        </button>
                      </ContextMenuTrigger>
                      <ContextMenuContent>
                        <ContextMenuItem onSelect={() => navigate('/projects')}>
                          Open Projects View
                        </ContextMenuItem>
                        <ContextMenuItem
                          onSelect={() => {
                            const sample = DEMO_TODAY_TASKS[0];
                            openDetailsPanel(sample);
                          }}
                        >
                          Preview Details Panel
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                        <ContextMenuItem onSelect={openAddProject}>
                          Add Project (Phase 2)
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  ))}

                  <NavLink
                    to="/filters"
                    className={cn(
                      'mt-2 flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap',
                      location.pathname === '/filters'
                        ? 'bg-surface-active text-accent-primary'
                        : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                    )}
                  >
                    <SlidersHorizontal className="h-4 w-4 shrink-0" />
                    <span>Filters & Labels</span>
                  </NavLink>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom Footer Actions */}
      <div className="shrink-0 border-t border-border-subtle p-2.5 space-y-0.5">
        <CollapsedTooltip enabled={isCollapsed} label="Settings" shortcut="Ctrl+,">
          <NavLink
            to="/settings"
            className={cn(
              'flex items-center rounded-md text-sm font-medium transition-colors whitespace-nowrap',
              compactMode ? 'py-1.5' : 'py-2',
              isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5',
              location.pathname.startsWith('/settings')
                ? 'bg-surface-active text-accent-primary'
                : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
            )}
          >
            <Settings className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span>Settings</span>}
          </NavLink>
        </CollapsedTooltip>

        <CollapsedTooltip enabled={isCollapsed} label="Help & Shortcuts">
          <button
            type="button"
            onClick={openHelp}
            className={cn(
              'flex w-full items-center rounded-md text-sm font-medium text-content-secondary hover:bg-surface-hover hover:text-content-main transition-colors cursor-pointer whitespace-nowrap',
              compactMode ? 'py-1.5' : 'py-2',
              isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5',
            )}
          >
            <HelpCircle className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span>Help</span>}
          </button>
        </CollapsedTooltip>

        {!isCollapsed && (
          <div className="flex items-center justify-between px-2.5 pt-2 text-xs text-content-muted">
            <span>{APP_NAME}</span>
            <span className="font-mono tabular-nums">v{APP_VERSION}</span>
          </div>
        )}
      </div>
    </aside>
  );
}
