import {useState, type ReactNode} from 'react';
import {NavLink, useLocation, useNavigate} from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {
  Activity,
  Archive,
  BarChart3,
  CalendarDays,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Eye,
  FolderKanban,
  GripVertical,
  HelpCircle,
  Inbox,
  Layers,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  PieChart,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Star,
  Tag,
  Target,
  Trash2,
} from 'lucide-react';
import {toast} from 'sonner';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {ProjectIcon} from '@/features/projects/components/ProjectIcon';
import {DeleteProjectDialog} from '@/features/projects/components/DeleteProjectDialog';
import type {DeleteProjectMode, Project} from '@/features/projects/types/project';
import {FilterIcon} from '@/features/filters/components/FilterIcon';
import {useFilterStore} from '@/features/filters/stores/filterStore';
import {useSidebarStore, type SidebarCustomSection} from '@/stores/sidebarStore';
import {useShortcutStore} from '@/stores/shortcutStore';
import {clampSidebarWidth, useUIStore} from '@/stores/uiStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {resolveQuickAddContextFromLocation} from '@/utils/quickAddContext';

interface SidebarNavEntry {
  label: string;
  path: string;
  icon: typeof Inbox;
  shortcutId?: 'nav-inbox' | 'nav-today' | 'nav-upcoming' | 'nav-anytime';
}

const MAIN_NAV_ITEMS: SidebarNavEntry[] = [
  {label: 'Dashboard', path: '/', icon: LayoutDashboard},
  {label: 'Inbox', path: '/inbox', icon: Inbox, shortcutId: 'nav-inbox'},
  {label: 'Today', path: '/today', icon: CalendarDays, shortcutId: 'nav-today'},
  {label: 'Upcoming', path: '/upcoming', icon: CalendarRange, shortcutId: 'nav-upcoming'},
  {label: 'Anytime', path: '/anytime', icon: Layers, shortcutId: 'nav-anytime'},
  {label: 'Completed', path: '/completed', icon: CheckCircle2},
];

const PRODUCTIVITY_NAV_ITEMS: SidebarNavEntry[] = [
  {label: 'Overview', path: '/productivity', icon: BarChart3},
  {label: 'Goals', path: '/productivity/goals', icon: Target},
  {label: 'Activity', path: '/productivity/activity', icon: Activity},
  {label: 'Project Analytics', path: '/productivity/projects', icon: PieChart},
];

const CUSTOMIZABLE_SECTIONS: {key: SidebarCustomSection; label: string}[] = [
  {key: 'favorites', label: 'Favorites'},
  {key: 'projects', label: 'Projects'},
  {key: 'labels', label: 'Labels'},
  {key: 'filters', label: 'Filters'},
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

function SortableSidebarProjectItem({
  project,
  isActive,
  onOpen,
  onAddTask,
  onEdit,
  onToggleFavorite,
  onDuplicate,
  onArchive,
  onDelete,
}: {
  project: Project;
  isActive: boolean;
  onOpen: () => void;
  onAddTask: () => void;
  onEdit: () => void;
  onToggleFavorite: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const {attributes, listeners, setNodeRef, transform, transition, isDragging} = useSortable({
    id: project.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const openCount = Math.max(0, project.taskCount - project.completedTaskCount);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={setNodeRef}
          style={style}
          className={cn('group flex items-center rounded-md', isDragging && 'opacity-60')}
        >
          <button
            type="button"
            aria-label={`Reorder ${project.name}`}
            className="hidden shrink-0 cursor-grab rounded p-0.5 text-content-muted opacity-0 transition-opacity group-hover:opacity-100 active:cursor-grabbing sm:inline-flex"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={onOpen}
            className={cn(
              'flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors cursor-pointer',
              isActive
                ? 'bg-surface-active text-accent-primary font-medium'
                : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
            )}
          >
            <span className="flex items-center gap-2 min-w-0">
              <ProjectIcon icon={project.icon} color={project.color} className="h-3.5 w-3.5" />
              <span className="truncate">{project.name}</span>
            </span>
            {openCount > 0 && (
              <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                {openCount}
              </span>
            )}
          </button>
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent>
        <ContextMenuItem onSelect={onOpen}>
          <FolderKanban className="h-4 w-4 text-content-secondary" />
          Open Project
        </ContextMenuItem>
        <ContextMenuItem onSelect={onAddTask}>
          <Plus className="h-4 w-4 text-content-secondary" />
          Add Task
        </ContextMenuItem>
        <ContextMenuItem onSelect={onEdit}>
          <Pencil className="h-4 w-4 text-content-secondary" />
          Edit Project
        </ContextMenuItem>
        <ContextMenuItem onSelect={onToggleFavorite}>
          <Star
            className="h-4 w-4 text-status-warning"
            fill={project.isFavorite ? 'currentColor' : 'none'}
          />
          {project.isFavorite ? 'Remove from Favorites' : 'Pin to Favorites'}
        </ContextMenuItem>
        <ContextMenuItem onSelect={onDuplicate}>
          <Copy className="h-4 w-4 text-content-secondary" />
          Duplicate Project
        </ContextMenuItem>
        <ContextMenuItem onSelect={onArchive}>
          <Archive className="h-4 w-4 text-content-secondary" />
          Archive Project
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          className="text-status-danger focus:text-status-danger"
          onSelect={onDelete}
        >
          <Trash2 className="h-4 w-4" />
          Delete Project
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();

  const isCollapsed = useSidebarStore((state) => state.isCollapsed);
  const isFavoritesExpanded = useSidebarStore((state) => state.isFavoritesExpanded);
  const isProjectsExpanded = useSidebarStore((state) => state.isProjectsExpanded);
  const isLabelsExpanded = useSidebarStore((state) => state.isLabelsExpanded);
  const isFiltersExpanded = useSidebarStore((state) => state.isFiltersExpanded);
  const visibleSections = useSidebarStore((state) => state.visibleSections);
  const toggleCollapsed = useSidebarStore((state) => state.toggleCollapsed);
  const toggleFavoritesExpanded = useSidebarStore((state) => state.toggleFavoritesExpanded);
  const toggleProjectsExpanded = useSidebarStore((state) => state.toggleProjectsExpanded);
  const toggleLabelsExpanded = useSidebarStore((state) => state.toggleLabelsExpanded);
  const toggleFiltersExpanded = useSidebarStore((state) => state.toggleFiltersExpanded);
  const setSectionVisibility = useSidebarStore((state) => state.setSectionVisibility);
  const resetSectionVisibility = useSidebarStore((state) => state.resetSectionVisibility);

  const openQuickAdd = useUIStore((state) => state.openQuickAdd);
  const openAddProject = useUIStore((state) => state.openAddProject);
  const openHelp = useUIStore((state) => state.openHelp);
  const compactMode = useUIStore((state) => state.compactMode);
  const sidebarWidth = useUIStore((state) => state.sidebarWidth);
  const setSidebarWidth = useUIStore((state) => state.setSidebarWidth);
  const getComboLabel = useShortcutStore((state) => state.getComboLabel);

  const inboxCount = useTaskStore((state) => state.inboxTasks.length);
  const todayCount = useTaskStore(
    (state) => state.todayTasks.overdue.length + state.todayTasks.dueToday.length,
  );
  const upcomingCount = useTaskStore((state) => state.upcomingTasks.length);
  const anytimeCount = useTaskStore((state) => state.anytimeTasks.length);
  const completedCount = useTaskStore((state) => state.completedTasks.length);
  const customFilters = useFilterStore((state) => state.filters);
  const openBuilder = useFilterStore((state) => state.openBuilder);

  const projects = useProjectStore((state) => state.projects);
  const favoriteProjects = useProjectStore((state) => state.favoriteProjects);
  const updateProject = useProjectStore((state) => state.updateProject);
  const duplicateProject = useProjectStore((state) => state.duplicateProject);
  const archiveProject = useProjectStore((state) => state.archiveProject);
  const deleteProject = useProjectStore((state) => state.deleteProject);
  const reorderProjects = useProjectStore((state) => state.reorderProjects);

  const labels = useLabelStore((state) => state.labels);

  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 6}}),
    useSensor(KeyboardSensor, {coordinateGetter: sortableKeyboardCoordinates}),
  );

  const favoriteFilters = customFilters.filter((f) => f.isFavorite);

  const navCounts: Record<string, number | undefined> = {
    '/inbox': inboxCount,
    '/today': todayCount,
    '/upcoming': upcomingCount,
    '/anytime': anytimeCount,
    '/completed': completedCount,
  };

  const handleDragEndProjects = async (event: DragEndEvent) => {
    const {active, over} = event;
    if (!over || active.id === over.id) {
      return;
    }
    const oldIdx = projects.findIndex((p) => p.id === active.id);
    const newIdx = projects.findIndex((p) => p.id === over.id);
    if (oldIdx === -1 || newIdx === -1) {
      return;
    }
    const reordered = arrayMove(projects, oldIdx, newIdx).map((p) => p.id);
    try {
      await reorderProjects(reordered);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to save project order.');
    }
  };

  const handleDuplicate = async (project: Project) => {
    try {
      const copy = await duplicateProject(project.id);
      toast.success(`Duplicated "${project.name}"`);
      navigate(`/projects/${copy.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to duplicate project.');
    }
  };

  const handleArchive = async (project: Project) => {
    try {
      await archiveProject(project.id);
      toast.success(`Archived "${project.name}"`);
      if (location.pathname === `/projects/${project.id}`) {
        navigate('/projects');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to archive project.');
    }
  };

  const handleDeleteConfirm = async (project: Project, mode: DeleteProjectMode) => {
    await deleteProject(project.id, mode);
    toast.success(
      mode === 'move_to_inbox'
        ? `Deleted "${project.name}" and moved tasks to Inbox`
        : `Deleted "${project.name}" and moved tasks to Trash`,
    );
    if (location.pathname === `/projects/${project.id}`) {
      navigate('/projects');
    }
  };

  const activeLabelParam = new URLSearchParams(location.search).get('selected');
  const quickAddShortcut = getComboLabel('quick-add');
  const settingsShortcut = getComboLabel('nav-settings');
  const resolvedSidebarWidth = isCollapsed ? 68 : clampSidebarWidth(sidebarWidth);

  const handleContextualQuickAdd = () => {
    const ctx = resolveQuickAddContextFromLocation(
      location.pathname,
      location.search,
      projects,
      labels,
    );
    openQuickAdd(
      ctx.defaultDueDate,
      ctx.defaultProjectId,
      ctx.defaultSectionId,
      null,
      ctx.defaultLabelIds,
      ctx.contextLabel,
    );
  };

  const handleResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isCollapsed) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = resolvedSidebarWidth;

    const handleMove = (moveEvent: PointerEvent) => {
      setSidebarWidth(startWidth + (moveEvent.clientX - startX));
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  return (
    <aside
      aria-label="Primary workspace navigation"
      style={{width: `${resolvedSidebarWidth}px`}}
      className="relative flex h-full shrink-0 flex-col border-r border-border-default bg-surface-sidebar transition-[width] duration-200 ease-out overflow-hidden"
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
        <CollapsedTooltip enabled={isCollapsed} label="Quick Add" shortcut={quickAddShortcut}>
          <button
            type="button"
            onClick={handleContextualQuickAdd}
            className={cn(
              'flex w-full items-center rounded-lg bg-accent-primary text-accent-primary-foreground font-medium text-sm transition-colors duration-150 hover:bg-accent-primary-hover cursor-pointer whitespace-nowrap',
              isCollapsed ? 'h-9 justify-center px-0' : 'h-9 justify-between px-3',
            )}
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="h-4 w-4 shrink-0" />
              {!isCollapsed && <span>Quick Add</span>}
            </span>
            {!isCollapsed && (
              <span className="font-mono text-[11px] opacity-80">{quickAddShortcut}</span>
            )}
          </button>
        </CollapsedTooltip>
      </div>

      {/* Main Navigation */}
      <nav className="shrink-0 px-2.5 py-1.5 space-y-0.5" aria-label="Views">
        {MAIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path);
          const shortcutLabel = item.shortcutId ? getComboLabel(item.shortcutId) : undefined;

          return (
            <CollapsedTooltip
              key={item.path}
              enabled={isCollapsed}
              label={item.label}
              shortcut={shortcutLabel}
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
                    {shortcutLabel && (
                      <span className="font-mono text-[11px] text-content-muted opacity-0 transition-opacity group-hover:opacity-100">
                        {shortcutLabel}
                      </span>
                    )}
                  </span>
                )}
              </NavLink>
            </CollapsedTooltip>
          );
        })}
      </nav>

      {/* Productivity Navigation */}
      <div className="shrink-0 border-t border-border-subtle px-2.5 py-2">
        {!isCollapsed && (
          <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-content-muted">
            Productivity
          </p>
        )}
        <nav className="space-y-0.5" aria-label="Productivity">
          {PRODUCTIVITY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.path === '/productivity'
                ? location.pathname === '/productivity'
                : location.pathname.startsWith(item.path);

            return (
              <CollapsedTooltip key={item.path} enabled={isCollapsed} label={item.label}>
                <NavLink
                  to={item.path}
                  className={cn(
                    'group flex items-center rounded-md text-sm font-medium transition-colors duration-150 whitespace-nowrap',
                    compactMode ? 'py-1.5' : 'py-1.5',
                    isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5',
                    isActive
                      ? 'bg-surface-active text-accent-primary'
                      : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive
                        ? 'text-accent-primary'
                        : 'text-content-secondary group-hover:text-content-main',
                    )}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              </CollapsedTooltip>
            );
          })}
        </nav>
      </div>

      {/* Scrollable Favorites, Projects, Labels & Filters Region */}
      <div className="mt-2 flex-1 overflow-y-auto px-2.5 py-2 space-y-4 border-t border-border-subtle">
        {/* Favorites Section */}
        {visibleSections.favorites && (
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
                    {favoriteProjects.length === 0 && favoriteFilters.length === 0 ? (
                      <p className="px-2.5 py-1 text-xs text-content-muted">No favorites pinned</p>
                    ) : (
                      <>
                        {favoriteProjects.map((project) => {
                          const openCount = Math.max(
                            0,
                            project.taskCount - project.completedTaskCount,
                          );
                          const isActive = location.pathname === `/projects/${project.id}`;
                          return (
                            <button
                              key={`fav-${project.id}`}
                              type="button"
                              onClick={() => navigate(`/projects/${project.id}`)}
                              className={cn(
                                'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors cursor-pointer',
                                isActive
                                  ? 'bg-surface-active text-accent-primary font-medium'
                                  : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                              )}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <ProjectIcon
                                  icon={project.icon}
                                  color={project.color}
                                  className="h-3.5 w-3.5"
                                />
                                <span className="truncate">{project.name}</span>
                              </span>
                              {openCount > 0 && (
                                <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                                  {openCount}
                                </span>
                              )}
                            </button>
                          );
                        })}

                        {favoriteFilters.map((filter) => {
                          const isActive = location.pathname === `/filters/${filter.id}`;
                          return (
                            <button
                              key={`fav-filter-${filter.id}`}
                              type="button"
                              onClick={() => navigate(`/filters/${filter.id}`)}
                              className={cn(
                                'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors cursor-pointer',
                                isActive
                                  ? 'bg-surface-active text-accent-primary font-medium'
                                  : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                              )}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <FilterIcon
                                  icon={filter.icon}
                                  color={filter.color}
                                  className="h-3.5 w-3.5"
                                />
                                <span className="truncate">{filter.name}</span>
                              </span>
                            </button>
                          );
                        })}
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Projects Section */}
        {visibleSections.projects && (
          <div>
            {isCollapsed ? (
              <CollapsedTooltip enabled label="Projects">
                <NavLink
                  to="/projects"
                  className={cn(
                    'flex items-center justify-center rounded-md p-2 transition-colors',
                    location.pathname.startsWith('/projects')
                      ? 'bg-surface-active text-accent-primary'
                      : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                  )}
                >
                  <FolderKanban className="h-4 w-4" />
                </NavLink>
              </CollapsedTooltip>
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

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => navigate('/projects')}
                      className="text-xs text-content-muted hover:text-content-main transition-colors cursor-pointer px-1"
                    >
                      All
                    </button>
                    <IconButton label="Add Project" size="sm" onClick={() => openAddProject()}>
                      <Plus className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                </div>

                {isProjectsExpanded && (
                  <div className="mt-1 space-y-0.5">
                    {projects.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => openAddProject()}
                        className="flex w-full items-center gap-2 rounded-md border border-dashed border-border-default px-2.5 py-2 text-xs text-content-muted hover:border-accent-primary hover:text-content-main transition-colors cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Create your first project
                      </button>
                    ) : (
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={(event) => void handleDragEndProjects(event)}
                      >
                        <SortableContext
                          items={projects.map((p) => p.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          <div className="space-y-0.5">
                            {projects.map((project) => (
                              <SortableSidebarProjectItem
                                key={project.id}
                                project={project}
                                isActive={location.pathname === `/projects/${project.id}`}
                                onOpen={() => navigate(`/projects/${project.id}`)}
                                onAddTask={() => openQuickAdd(null, project.id)}
                                onEdit={() => openAddProject({editingProject: project})}
                                onToggleFavorite={() =>
                                  void updateProject({
                                    id: project.id,
                                    isFavorite: !project.isFavorite,
                                  })
                                }
                                onDuplicate={() => void handleDuplicate(project)}
                                onArchive={() => void handleArchive(project)}
                                onDelete={() => setDeleteTarget(project)}
                              />
                            ))}
                          </div>
                        </SortableContext>
                      </DndContext>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Labels Section */}
        {visibleSections.labels && (
          <div>
            {isCollapsed ? (
              <CollapsedTooltip enabled label="Labels">
                <NavLink
                  to="/labels"
                  className={cn(
                    'flex items-center justify-center rounded-md p-2 transition-colors',
                    location.pathname.startsWith('/labels')
                      ? 'bg-surface-active text-accent-primary'
                      : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                  )}
                >
                  <Tag className="h-4 w-4" />
                </NavLink>
              </CollapsedTooltip>
            ) : (
              <>
                <div className="flex items-center justify-between px-2 py-1">
                  <button
                    type="button"
                    onClick={toggleLabelsExpanded}
                    className="flex items-center gap-1.5 text-xs font-semibold text-content-muted hover:text-content-main transition-colors cursor-pointer"
                  >
                    {isLabelsExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    <span>Labels</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/labels')}
                    className="text-xs text-content-muted hover:text-content-main transition-colors cursor-pointer px-1"
                  >
                    Manage
                  </button>
                </div>

                {isLabelsExpanded && (
                  <div className="mt-1 space-y-0.5">
                    {labels.length === 0 ? (
                      <p className="px-2.5 py-1 text-xs text-content-muted">No labels yet</p>
                    ) : (
                      labels.map((label) => {
                        const isActive =
                          location.pathname === `/labels/${label.id}` ||
                          (location.pathname === '/labels' && activeLabelParam === label.id);
                        return (
                          <button
                            key={label.id}
                            type="button"
                            onClick={() => navigate(`/labels?selected=${label.id}`)}
                            className={cn(
                              'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors cursor-pointer',
                              isActive
                                ? 'bg-surface-active text-accent-primary font-medium'
                                : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                            )}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{backgroundColor: label.color}}
                                aria-hidden="true"
                              />
                              <span className="truncate">{label.name}</span>
                            </span>
                            {label.taskCount > 0 && (
                              <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                                {label.taskCount}
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Filters Section */}
        {visibleSections.filters && (
          <div>
            {isCollapsed ? (
              <CollapsedTooltip enabled label="Filters">
                <NavLink
                  to="/filters"
                  className={cn(
                    'flex items-center justify-center rounded-md p-2 transition-colors',
                    location.pathname.startsWith('/filters')
                      ? 'bg-surface-active text-accent-primary'
                      : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </NavLink>
              </CollapsedTooltip>
            ) : (
              <>
                <div className="flex items-center justify-between px-2 py-1">
                  <button
                    type="button"
                    onClick={toggleFiltersExpanded}
                    className="flex items-center gap-1.5 text-xs font-semibold text-content-muted hover:text-content-main transition-colors cursor-pointer"
                  >
                    {isFiltersExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    <span>Filters</span>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => navigate('/filters')}
                      className="text-xs text-content-muted hover:text-content-main transition-colors cursor-pointer px-1"
                    >
                      All
                    </button>
                    <IconButton label="New Custom Filter" size="sm" onClick={() => openBuilder()}>
                      <Plus className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                </div>

                {isFiltersExpanded && (
                  <div className="mt-1 space-y-0.5">
                    <NavLink
                      to="/filters"
                      end
                      className={cn(
                        'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors',
                        location.pathname === '/filters'
                          ? 'bg-surface-active text-accent-primary font-medium'
                          : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                      )}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Smart &amp; Custom Views</span>
                    </NavLink>

                    {customFilters.map((filter) => {
                      const isActive = location.pathname === `/filters/${filter.id}`;
                      return (
                        <button
                          key={filter.id}
                          type="button"
                          onClick={() => navigate(`/filters/${filter.id}`)}
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors cursor-pointer',
                            isActive
                              ? 'bg-surface-active text-accent-primary font-medium'
                              : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                          )}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <FilterIcon
                              icon={filter.icon}
                              color={filter.color}
                              className="h-3.5 w-3.5"
                            />
                            <span className="truncate">{filter.name}</span>
                          </span>
                          {filter.isFavorite && (
                            <Star
                              className="h-3 w-3 text-status-warning shrink-0"
                              fill="currentColor"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Footer Actions */}
      <div className="shrink-0 border-t border-border-subtle p-2.5 space-y-0.5">
        <CollapsedTooltip enabled={isCollapsed} label="Backup, Import & Export">
          <NavLink
            to="/data-management"
            className={cn(
              'flex items-center rounded-md text-sm font-medium transition-colors whitespace-nowrap',
              compactMode ? 'py-1.5' : 'py-2',
              isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5',
              location.pathname.startsWith('/data-management')
                ? 'bg-surface-active text-accent-primary'
                : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
            )}
          >
            <Database className="h-4 w-4 shrink-0" />
            {!isCollapsed && <span>Backup &amp; Data</span>}
          </NavLink>
        </CollapsedTooltip>

        <CollapsedTooltip enabled={isCollapsed} label="Settings" shortcut={settingsShortcut}>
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

        {/* Sidebar Section Visibility Customization */}
        {!isCollapsed && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-content-secondary hover:bg-surface-hover hover:text-content-main transition-colors cursor-pointer whitespace-nowrap',
                  compactMode ? 'py-1.5' : 'py-2',
                )}
              >
                <Eye className="h-4 w-4 shrink-0" />
                <span>Customize Sidebar</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="right" align="end" className="w-52">
              <DropdownMenuLabel>Visible Sections</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {CUSTOMIZABLE_SECTIONS.map((sec) => {
                const visible = visibleSections[sec.key];
                return (
                  <DropdownMenuItem
                    key={sec.key}
                    onSelect={(e) => {
                      e.preventDefault();
                      setSectionVisibility(sec.key, !visible);
                    }}
                    className="justify-between"
                  >
                    <span>{sec.label}</span>
                    {visible && <Check className="h-3.5 w-3.5 text-accent-primary" />}
                  </DropdownMenuItem>
                );
              })}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={resetSectionVisibility}>
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Defaults</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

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

      <DeleteProjectDialog
        project={deleteTarget}
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        onConfirm={handleDeleteConfirm}
      />

      {!isCollapsed && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          aria-valuemin={220}
          aria-valuemax={340}
          aria-valuenow={resolvedSidebarWidth}
          onPointerDown={handleResizePointerDown}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              setSidebarWidth(resolvedSidebarWidth + 12);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setSidebarWidth(resolvedSidebarWidth - 12);
            }
          }}
          className="absolute inset-y-0 right-0 w-1 cursor-col-resize hover:bg-accent-primary/40 focus-visible:bg-accent-primary transition-colors"
        />
      )}
    </aside>
  );
}
