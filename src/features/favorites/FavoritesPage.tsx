import {useCallback, useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {FolderKanban, SlidersHorizontal, Star} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {IconButton} from '@/components/ui/icon-button';
import {FilterIcon} from '@/features/filters/components/FilterIcon';
import {InlineViewFilterBar} from '@/features/filters/components/InlineViewFilterBar';
import {useFilterStore} from '@/features/filters/stores/filterStore';
import type {CustomFilter, FilterScopeOverride} from '@/features/filters/types/filter';
import {ProjectIcon} from '@/features/projects/components/ProjectIcon';
import {TaskList} from '@/features/tasks/components/TaskList';
import {BulkActionToolbar} from '@/features/tasks/components/BulkActionToolbar';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';

const SCOPE_KEY = 'favorites';

export function FavoritesPage() {
  const navigate = useNavigate();
  const [viewFilterIds, setViewFilterIds] = useState<Set<string> | null>(null);

  const favoriteProjects = useProjectStore((state) => state.favoriteProjects);
  const updateProject = useProjectStore((state) => state.updateProject);
  const allTasks = useTaskStore((state) => state.allTasks);
  const customFilters = useFilterStore((state) => state.filters);
  const toggleFilterFavorite = useFilterStore((state) => state.toggleFavorite);

  const favoriteFilters = useMemo(
    () => customFilters.filter((filter) => filter.isFavorite),
    [customFilters],
  );

  const scopeOverride = useMemo<FilterScopeOverride>(
    () => ({scope: 'favorites', includeCompleted: false}),
    [],
  );

  const handleViewFilterChange = useCallback((ids: Set<string> | null) => {
    setViewFilterIds(ids);
  }, []);

  const favoriteTasks = useMemo(
    () =>
      allTasks.filter(
        (task) =>
          task.isFavorite &&
          task.status === 'todo' &&
          (viewFilterIds === null || viewFilterIds.has(task.id)),
      ),
    [allTasks, viewFilterIds],
  );

  const handleUnpinProject = async (id: string, name: string) => {
    try {
      await updateProject({id, isFavorite: false});
      toast.success(`Removed "${name}" from Favorites`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to unpin project.');
    }
  };

  const handleUnpinFilter = async (filter: CustomFilter) => {
    try {
      await toggleFilterFavorite(filter);
      toast.success(`Removed filter "${filter.name}" from Favorites`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to unpin filter.');
    }
  };

  return (
    <div className="space-y-8 pb-8">
      <header className="border-b border-border-subtle pb-5 space-y-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main">
          Favorites
        </h1>
        <p className="text-sm text-content-secondary">
          Quick access to your pinned projects, favorite custom filters, and starred tasks across
          the workspace.
        </p>
      </header>

      {/* Pinned Projects */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-content-main">
            Favorite Projects ({favoriteProjects.length})
          </h2>
          <Button type="button" size="sm" variant="ghost" onClick={() => navigate('/projects')}>
            <FolderKanban className="h-3.5 w-3.5" />
            Manage Projects
          </Button>
        </div>

        {favoriteProjects.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center space-y-2">
              <p className="text-sm font-medium text-content-main">No favorite projects pinned</p>
              <p className="text-xs text-content-secondary">
                Star any project from the Projects page or project header to pin it here and in your
                sidebar.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {favoriteProjects.map((project) => {
              const pct =
                project.taskCount > 0
                  ? Math.round((project.completedTaskCount / project.taskCount) * 100)
                  : 0;
              return (
                <Card
                  key={project.id}
                  onClick={() => navigate(`/projects/${project.id}`)}
                  className="cursor-pointer transition-colors hover:border-accent-primary/50"
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ProjectIcon icon={project.icon} color={project.color} />
                        <CardTitle className="truncate text-base">{project.name}</CardTitle>
                      </div>
                      <div onClick={(e) => e.stopPropagation()}>
                        <IconButton
                          label={`Unpin ${project.name}`}
                          size="sm"
                          onClick={() => void handleUnpinProject(project.id, project.name)}
                          className="text-status-warning"
                        >
                          <Star className="h-4 w-4" fill="currentColor" />
                        </IconButton>
                      </div>
                    </div>
                    {project.description && (
                      <CardDescription className="line-clamp-2">
                        {project.description}
                      </CardDescription>
                    )}
                  </CardHeader>
                  <CardContent className="pt-1 space-y-2">
                    <div className="flex items-center justify-between text-xs text-content-muted font-mono tabular-nums">
                      <span>
                        {project.completedTaskCount}/{project.taskCount} tasks
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-sm bg-surface-secondary">
                      <div
                        className="h-full rounded-sm transition-all duration-300"
                        style={{width: `${pct}%`, backgroundColor: project.color}}
                      />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Favorite Custom Filters */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-content-main">
            Favorite Filters ({favoriteFilters.length})
          </h2>
          <Button type="button" size="sm" variant="ghost" onClick={() => navigate('/filters')}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Manage Filters
          </Button>
        </div>

        {favoriteFilters.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-center space-y-1">
              <p className="text-sm font-medium text-content-main">No favorite filters pinned</p>
              <p className="text-xs text-content-secondary">
                Star a custom filter on the Filters page to pin it to Favorites and your sidebar.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {favoriteFilters.map((filter) => (
              <Card
                key={filter.id}
                onClick={() => navigate(`/filters/${filter.id}`)}
                className="cursor-pointer transition-colors hover:border-accent-primary/50"
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <FilterIcon icon={filter.icon} color={filter.color} className="h-4 w-4" />
                      <CardTitle className="truncate text-sm">{filter.name}</CardTitle>
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <IconButton
                        label={`Unpin filter ${filter.name}`}
                        size="sm"
                        onClick={() => void handleUnpinFilter(filter)}
                        className="text-status-warning"
                      >
                        <Star className="h-4 w-4" fill="currentColor" />
                      </IconButton>
                    </div>
                  </div>
                  {filter.description && (
                    <CardDescription className="line-clamp-2 text-xs">
                      {filter.description}
                    </CardDescription>
                  )}
                </CardHeader>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Starred Tasks */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-content-main">
          Starred Tasks ({favoriteTasks.length})
        </h2>

        <InlineViewFilterBar
          scopeOverride={scopeOverride}
          placeholder="Filter starred tasks (e.g. priority:p1, due:today, project:Work)..."
          onMatchedIdsChange={handleViewFilterChange}
        />

        <BulkActionToolbar
          scopeKey={SCOPE_KEY}
          allTaskIdsInScope={favoriteTasks.map((t) => t.id)}
        />

        {favoriteTasks.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center space-y-1">
              <p className="text-sm font-medium text-content-main">No starred tasks matching</p>
              <p className="text-xs text-content-secondary">
                Click the star icon on any task to keep high-impact items highlighted here.
              </p>
            </CardContent>
          </Card>
        ) : (
          <TaskList tasks={favoriteTasks} scopeKey={SCOPE_KEY} enableReorder={false} />
        )}
      </section>
    </div>
  );
}
