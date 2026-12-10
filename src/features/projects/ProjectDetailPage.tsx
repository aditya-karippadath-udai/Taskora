import {useCallback, useEffect, useMemo, useState} from 'react';
import {useNavigate, useParams} from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  BookmarkPlus,
  Copy,
  Eye,
  EyeOff,
  FolderKanban,
  Kanban,
  LayoutList,
  MoreHorizontal,
  Pencil,
  Plus,
  Star,
  Table2,
  Trash2,
} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {IconButton} from '@/components/ui/icon-button';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {SearchInput} from '@/components/ui/search-input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {InlineViewFilterBar} from '@/features/filters/components/InlineViewFilterBar';
import type {FilterScopeOverride} from '@/features/filters/types/filter';
import {ProjectIcon} from '@/features/projects/components/ProjectIcon';
import {ProjectListView} from '@/features/projects/components/ProjectListView';
import {ProjectBoardView} from '@/features/projects/components/ProjectBoardView';
import {ProjectTableView} from '@/features/projects/components/ProjectTableView';
import {DeleteProjectDialog} from '@/features/projects/components/DeleteProjectDialog';
import {SaveTemplateDialog} from '@/features/projects/components/SaveTemplateDialog';
import {ProjectAnalyticsSection} from '@/features/productivity/components/ProjectAnalyticsSection';
import {BulkActionToolbar} from '@/features/tasks/components/BulkActionToolbar';
import {PageCustomizationPopover} from '@/features/tasks/components/PageCustomizationPopover';
import type {
  DeleteProjectMode,
  Project,
  ProjectStatistics,
  ProjectViewType,
} from '@/features/projects/types/project';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
import {cn} from '@/utils/cn';

const VIEW_TABS: {id: ProjectViewType; label: string; icon: typeof LayoutList}[] = [
  {id: 'list', label: 'List', icon: LayoutList},
  {id: 'board', label: 'Board', icon: Kanban},
  {id: 'table', label: 'Table', icon: Table2},
];

const EMPTY_STATS: ProjectStatistics = {
  projectId: '',
  totalTasks: 0,
  completedTasks: 0,
  remainingTasks: 0,
  overdueTasks: 0,
  completionPercentage: 0,
};

export function ProjectDetailPage() {
  const {projectId} = useParams<{projectId: string}>();
  const navigate = useNavigate();

  const projects = useProjectStore((state) => state.projects);
  const archivedProjects = useProjectStore((state) => state.archivedProjects);
  const sectionsByProject = useProjectStore((state) => state.sectionsByProject);
  const statisticsByProject = useProjectStore((state) => state.statisticsByProject);
  const loadProjectDetails = useProjectStore((state) => state.loadProjectDetails);
  const touchProjectAccess = useProjectStore((state) => state.touchProjectAccess);
  const updateProject = useProjectStore((state) => state.updateProject);
  const archiveProject = useProjectStore((state) => state.archiveProject);
  const restoreProject = useProjectStore((state) => state.restoreProject);
  const deleteProject = useProjectStore((state) => state.deleteProject);
  const duplicateProject = useProjectStore((state) => state.duplicateProject);

  const projectTasksByProject = useTaskStore((state) => state.projectTasksByProject);
  const loadProjectTasks = useTaskStore((state) => state.loadProjectTasks);

  const openQuickAdd = useUIStore((state) => state.openQuickAdd);
  const openAddProject = useUIStore((state) => state.openAddProject);
  const loadPreferences = useViewPreferencesStore((state) => state.loadPreferences);

  const [loadedProject, setLoadedProject] = useState<Project | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCompleted, setShowCompleted] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [viewFilterIds, setViewFilterIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (!projectId) {
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);

    void Promise.all([
      loadProjectDetails(projectId),
      loadProjectTasks(projectId),
      loadPreferences(`project:${projectId}`),
    ])
      .then(([details]) => {
        if (!cancelled) {
          setLoadedProject(details.project);
          setIsLoading(false);
        }
        void touchProjectAccess(projectId);
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadedProject(null);
          setLoadError(error instanceof Error ? error.message : 'Project not found.');
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, loadProjectDetails, loadProjectTasks, loadPreferences, touchProjectAccess]);

  const project = useMemo(() => {
    if (!projectId) {
      return null;
    }
    return (
      projects.find((p) => p.id === projectId) ??
      archivedProjects.find((p) => p.id === projectId) ??
      loadedProject
    );
  }, [projectId, projects, archivedProjects, loadedProject]);

  const sections = projectId ? (sectionsByProject[projectId] ?? []) : [];
  const rawTasks = projectId ? (projectTasksByProject[projectId] ?? []) : [];
  const stats = projectId ? (statisticsByProject[projectId] ?? EMPTY_STATS) : EMPTY_STATS;

  const scopeOverride = useMemo<FilterScopeOverride>(
    () => ({projectId: project?.id, includeCompleted: showCompleted}),
    [project?.id, showCompleted],
  );

  const handleViewFilterChange = useCallback((ids: Set<string> | null) => {
    setViewFilterIds(ids);
  }, []);

  const filteredTasks = useMemo(() => {
    const base =
      viewFilterIds === null ? rawTasks : rawTasks.filter((t) => viewFilterIds.has(t.id));
    const trimmed = searchQuery.trim().toLowerCase();
    if (!trimmed) {
      return base;
    }
    return base.filter(
      (task) =>
        task.title.toLowerCase().includes(trimmed) ||
        (task.description?.toLowerCase().includes(trimmed) ?? false) ||
        task.labels.some((label) => label.name.toLowerCase().includes(trimmed)),
    );
  }, [rawTasks, viewFilterIds, searchQuery]);

  const handleViewChange = async (viewType: ProjectViewType) => {
    if (!project || project.viewType === viewType) {
      return;
    }
    try {
      const updated = await updateProject({id: project.id, viewType});
      setLoadedProject(updated);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to switch view.');
    }
  };

  const handleToggleFavorite = async () => {
    if (!project) {
      return;
    }
    try {
      const updated = await updateProject({id: project.id, isFavorite: !project.isFavorite});
      setLoadedProject(updated);
      toast.success(
        updated.isFavorite ? `Pinned "${updated.name}" to Favorites` : `Unpinned "${updated.name}"`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update favorite status.');
    }
  };

  const handleDuplicate = async () => {
    if (!project) {
      return;
    }
    try {
      const copy = await duplicateProject(project.id);
      toast.success(`Duplicated "${project.name}" as "${copy.name}"`);
      navigate(`/projects/${copy.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to duplicate project.');
    }
  };

  const handleArchiveToggle = async () => {
    if (!project) {
      return;
    }
    try {
      if (project.isArchived) {
        const restored = await restoreProject(project.id);
        setLoadedProject(restored);
        toast.success(`Restored "${restored.name}"`);
      } else {
        await archiveProject(project.id);
        toast.success(`Archived "${project.name}"`);
        navigate('/projects');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update archive status.');
    }
  };

  const handleDeleteConfirm = async (target: Project, mode: DeleteProjectMode) => {
    await deleteProject(target.id, mode);
    toast.success(
      mode === 'move_to_inbox'
        ? `Deleted "${target.name}" and moved tasks to Inbox`
        : `Deleted "${target.name}" and moved its tasks to Trash`,
    );
    navigate('/projects');
  };

  if (isLoading && !project) {
    return (
      <div className="py-12 flex justify-center">
        <LoadingIndicator size="md" label="Loading project..." />
      </div>
    );
  }

  if (!project || loadError) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-3">
          <FolderKanban className="mx-auto h-8 w-8 text-content-muted" />
          <div className="space-y-1">
            <h1 className="font-display text-lg font-semibold text-content-main">
              Project not found
            </h1>
            <p className="text-sm text-content-secondary">
              {loadError ?? 'This project may have been deleted.'}
            </p>
          </div>
          <Button type="button" variant="secondary" onClick={() => navigate('/projects')}>
            Back to Projects
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Archived Banner */}
      {project.isArchived && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-warning/40 bg-status-warning-subtle/40 px-4 py-2.5 text-sm">
          <p className="text-content-main">
            This project is archived. Restore it to bring it back to your active sidebar.
          </p>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => void handleArchiveToggle()}
          >
            <ArchiveRestore className="h-3.5 w-3.5" />
            Restore Project
          </Button>
        </div>
      )}

      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border-default bg-surface-card"
            style={{backgroundColor: `${project.color}18`, borderColor: `${project.color}40`}}
          >
            <ProjectIcon icon={project.icon} color={project.color} className="h-5 w-5" />
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main truncate">
                {project.name}
              </h1>
              <IconButton
                label={project.isFavorite ? 'Remove from Favorites' : 'Pin to Favorites'}
                size="sm"
                onClick={() => void handleToggleFavorite()}
                className={project.isFavorite ? 'text-status-warning' : 'text-content-muted'}
              >
                <Star className="h-4 w-4" fill={project.isFavorite ? 'currentColor' : 'none'} />
              </IconButton>
            </div>
            {project.description && (
              <p className="max-w-2xl text-sm text-content-secondary leading-relaxed">
                {project.description}
              </p>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* View Switcher */}
          <div className="inline-flex items-center rounded-lg border border-border-default bg-surface-secondary p-1">
            {VIEW_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = project.viewType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => void handleViewChange(tab.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-surface-card text-content-main shadow-xs'
                      : 'text-content-secondary hover:text-content-main',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => openQuickAdd(null, project.id)}
          >
            <Plus className="h-4 w-4" />
            Add Task
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setSaveTemplateOpen(true)}
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            Save Template
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton label="Project options" size="md">
                <MoreHorizontal className="h-4 w-4" />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => openAddProject({editingProject: project})}>
                <Pencil className="h-4 w-4 text-content-secondary" />
                Edit Project
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleToggleFavorite()}>
                <Star className="h-4 w-4 text-status-warning" />
                {project.isFavorite ? 'Remove from Favorites' : 'Pin to Favorites'}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleDuplicate()}>
                <Copy className="h-4 w-4 text-content-secondary" />
                Duplicate Project
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleArchiveToggle()}>
                {project.isArchived ? (
                  <>
                    <ArchiveRestore className="h-4 w-4 text-content-secondary" />
                    Restore Project
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4 text-content-secondary" />
                    Archive Project
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-status-danger focus:text-status-danger"
                onSelect={() => setDeleteDialogOpen(true)}
              >
                <Trash2 className="h-4 w-4" />
                Delete Project
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Progress & Statistics Strip */}
      <section
        aria-label="Project progress and statistics"
        className="rounded-xl border border-border-default bg-surface-card p-4 space-y-3"
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <div>
            <p className="text-xs text-content-muted">Total Tasks</p>
            <p className="font-mono text-lg font-semibold text-content-main tabular-nums">
              {stats.totalTasks}
            </p>
          </div>
          <div>
            <p className="text-xs text-content-muted">Completed</p>
            <p className="font-mono text-lg font-semibold text-accent-secondary tabular-nums">
              {stats.completedTasks}
            </p>
          </div>
          <div>
            <p className="text-xs text-content-muted">Remaining</p>
            <p className="font-mono text-lg font-semibold text-content-main tabular-nums">
              {stats.remainingTasks}
            </p>
          </div>
          <div>
            <p className="text-xs text-content-muted">Overdue</p>
            <p
              className={cn(
                'font-mono text-lg font-semibold tabular-nums',
                stats.overdueTasks > 0 ? 'text-status-danger' : 'text-content-muted',
              )}
            >
              {stats.overdueTasks}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-xs text-content-muted">Completion</p>
            <p className="font-mono text-lg font-semibold text-accent-primary tabular-nums">
              {stats.completionPercentage}%
            </p>
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-secondary">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${stats.completionPercentage}%`,
              backgroundColor: project.color,
            }}
          />
        </div>
      </section>

      <ProjectAnalyticsSection projectId={project.id} projectColor={project.color} />

      {/* Filter & Display Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-72">
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            placeholder="Filter tasks in this project..."
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setShowCompleted((prev) => !prev)}
          >
            {showCompleted ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Hide Completed ({stats.completedTasks})
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                Show Completed ({stats.completedTasks})
              </>
            )}
          </Button>

          <PageCustomizationPopover
            scopeKey={`project:${project.id}`}
            showCompletedToggle={false}
          />
        </div>
      </div>

      <InlineViewFilterBar
        scopeOverride={scopeOverride}
        placeholder="Filter this project (e.g. priority:p1, due:thisweek, label:urgent)..."
        onMatchedIdsChange={handleViewFilterChange}
      />

      <BulkActionToolbar
        scopeKey={`project:${project.id}`}
        allTaskIdsInScope={filteredTasks.map((t) => t.id)}
      />

      {/* Active View */}
      {project.viewType === 'list' && (
        <ProjectListView
          project={project}
          sections={sections}
          tasks={filteredTasks}
          showCompleted={showCompleted}
        />
      )}
      {project.viewType === 'board' && (
        <ProjectBoardView
          project={project}
          sections={sections}
          tasks={filteredTasks}
          showCompleted={showCompleted}
        />
      )}
      {project.viewType === 'table' && (
        <ProjectTableView
          project={project}
          sections={sections}
          tasks={filteredTasks}
          showCompleted={showCompleted}
        />
      )}

      <DeleteProjectDialog
        project={project}
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleDeleteConfirm}
      />

      <SaveTemplateDialog
        project={project}
        open={saveTemplateOpen}
        onOpenChange={setSaveTemplateOpen}
      />
    </div>
  );
}
