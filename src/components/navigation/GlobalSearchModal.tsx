import {useEffect, useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Circle,
  FolderKanban,
  Inbox,
  Layers,
  LayoutDashboard,
  Settings,
  SlidersHorizontal,
  Star,
  Tag,
} from 'lucide-react';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {SearchInput} from '@/components/ui/search-input';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {Kbd} from '@/components/common/kbd';
import {ProjectIcon} from '@/features/projects/components/ProjectIcon';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {projectService} from '@/features/projects/services/projectService';
import type {Project, Section} from '@/features/projects/types/project';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useSearchStore, type SearchCategory} from '@/stores/searchStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import type {SearchTasksResponse, Task} from '@/features/tasks/types/task';
import {formatDueDateLabel, PRIORITY_META} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

const CATEGORY_TABS: {id: SearchCategory; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'tasks', label: 'Tasks'},
  {id: 'projects', label: 'Projects'},
  {id: 'labels', label: 'Labels'},
  {id: 'settings', label: 'Settings'},
];

interface SectionSearchHit {
  section: Section;
  project: Project;
}

function highlightMatch(text: string, query: string) {
  const trimmed = query.trim();
  if (!trimmed) {
    return text;
  }
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'ig');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    part.toLowerCase() === trimmed.toLowerCase() ? (
      <mark
        key={`${part}-${idx}`}
        className="rounded-xs bg-accent-primary-subtle px-0.5 text-accent-primary font-semibold"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function GlobalSearchModal() {
  const navigate = useNavigate();
  const isOpen = useSearchStore((state) => state.isOpen);
  const query = useSearchStore((state) => state.query);
  const activeCategory = useSearchStore((state) => state.activeCategory);
  const closeSearch = useSearchStore((state) => state.closeSearch);
  const setQuery = useSearchStore((state) => state.setQuery);
  const setActiveCategory = useSearchStore((state) => state.setActiveCategory);

  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);
  const searchTasks = useTaskStore((state) => state.searchTasks);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const loadTaskActivity = useTaskStore((state) => state.loadTaskActivity);

  const projects = useProjectStore((state) => state.projects);
  const archivedProjects = useProjectStore((state) => state.archivedProjects);
  const searchProjects = useProjectStore((state) => state.searchProjects);
  const labels = useLabelStore((state) => state.labels);

  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [taskResults, setTaskResults] = useState<SearchTasksResponse>({todo: [], completed: []});
  const [projectResults, setProjectResults] = useState<Project[]>([]);
  const [allSections, setAllSections] = useState<SectionSearchHit[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 160);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    let cancelled = false;
    const allKnown = [...projects, ...archivedProjects];
    void Promise.all(
      allKnown.map(async (project) => {
        const secs = await projectService.getProjectSections(project.id);
        return secs.map((section) => ({section, project}));
      }),
    ).then((nested) => {
      if (!cancelled) {
        setAllSections(nested.flat());
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, projects, archivedProjects]);

  useEffect(() => {
    if (!isOpen || !debouncedQuery) {
      setTaskResults({todo: [], completed: []});
      setProjectResults(projects);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);

    void Promise.all([searchTasks(debouncedQuery), searchProjects(debouncedQuery)])
      .then(([tasksRes, projectsRes]) => {
        if (!cancelled) {
          setTaskResults(tasksRes);
          setProjectResults(projectsRes);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsSearching(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, isOpen, projects, searchTasks, searchProjects]);

  const handleOpenTask = (task: Task) => {
    openTaskPanel(task);
    void loadSubtasks(task.id);
    void loadTaskActivity(task.id);
    closeSearch();
  };

  const quickNavLinks = useMemo(
    () => [
      {label: 'Dashboard', path: '/', icon: LayoutDashboard},
      {label: 'Inbox', path: '/inbox', icon: Inbox},
      {label: 'Today', path: '/today', icon: CalendarDays},
      {label: 'Upcoming', path: '/upcoming', icon: CalendarRange},
      {label: 'Anytime', path: '/anytime', icon: Layers},
      {label: 'Completed & Trash', path: '/completed', icon: CheckCircle2},
      {label: 'Projects', path: '/projects', icon: FolderKanban},
      {label: 'Labels', path: '/labels', icon: Tag},
      {label: 'Favorites', path: '/favorites', icon: Star},
      {label: 'Filters', path: '/filters', icon: SlidersHorizontal},
      {label: 'Settings', path: '/settings', icon: Settings},
    ],
    [],
  );

  const sectionMatches = useMemo(() => {
    if (!debouncedQuery) {
      return [];
    }
    const lower = debouncedQuery.toLowerCase();
    return allSections.filter((item) => item.section.name.toLowerCase().includes(lower));
  }, [allSections, debouncedQuery]);

  const labelMatches = useMemo(() => {
    if (!debouncedQuery) {
      return labels;
    }
    const lower = debouncedQuery.toLowerCase();
    return labels.filter(
      (label) =>
        label.name.toLowerCase().includes(lower) ||
        (label.description?.toLowerCase().includes(lower) ?? false),
    );
  }, [labels, debouncedQuery]);

  const settingsMatches = useMemo(() => {
    const entries = [
      {
        id: 'settings-appearance',
        title: 'Appearance & Theme',
        subtitle: 'Dark mode, light mode, system theme detection, and sidebar layout',
        path: '/settings?tab=appearance',
      },
      {
        id: 'settings-data',
        title: 'Data & Storage',
        subtitle: 'SQLite database path and Tauri desktop health diagnostics',
        path: '/settings?tab=data',
      },
      {
        id: 'settings-about',
        title: 'About Taskora',
        subtitle: 'Application version, stack summary, and licensing',
        path: '/settings?tab=about',
      },
    ];
    if (!debouncedQuery) {
      return entries;
    }
    const lower = debouncedQuery.toLowerCase();
    return entries.filter(
      (item) =>
        item.title.toLowerCase().includes(lower) || item.subtitle.toLowerCase().includes(lower),
    );
  }, [debouncedQuery]);

  const hasTaskMatches = taskResults.todo.length > 0 || taskResults.completed.length > 0;
  const showTasksSection = activeCategory === 'all' || activeCategory === 'tasks';
  const showProjectsSection =
    activeCategory === 'projects' || (activeCategory === 'all' && debouncedQuery.length > 0);
  const showLabelsSection =
    activeCategory === 'labels' || (activeCategory === 'all' && debouncedQuery.length > 0);
  const showSettingsSection =
    activeCategory === 'settings' || (activeCategory === 'all' && debouncedQuery.length > 0);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeSearch();
        }
      }}
    >
      <DialogContent className="max-w-2xl p-0 gap-0 overflow-hidden" hideCloseButton>
        <DialogHeader className="sr-only">
          <DialogTitle>Global Search</DialogTitle>
        </DialogHeader>

        <div className="border-b border-border-default p-4">
          <SearchInput
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onClear={() => setQuery('')}
            placeholder="Search tasks, projects, sections, labels, or jump to a view..."
            rightSlot={<Kbd>Esc</Kbd>}
          />

          <div className="mt-3 flex items-center justify-between gap-3 overflow-x-auto">
            <Tabs
              value={activeCategory}
              onValueChange={(value) => setActiveCategory(value as SearchCategory)}
            >
              <TabsList>
                {CATEGORY_TABS.map((tab) => (
                  <TabsTrigger key={tab.id} value={tab.id}>
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            {isSearching && <LoadingIndicator size="sm" label="Searching..." />}
          </div>
        </div>

        <div className="max-h-96 overflow-y-auto p-3 space-y-4">
          {!debouncedQuery && activeCategory === 'all' && (
            <div>
              <p className="px-2 pb-1.5 text-xs font-medium text-content-muted">Quick Navigation</p>
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                {quickNavLinks.slice(0, 9).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => {
                        navigate(item.path);
                        closeSearch();
                      }}
                      className="flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-content-main hover:bg-surface-hover transition-colors cursor-pointer"
                    >
                      <Icon className="h-4 w-4 text-content-secondary shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Projects & Sections Matches */}
          {showProjectsSection &&
            (projectResults.length > 0 ||
              sectionMatches.length > 0 ||
              activeCategory === 'projects') && (
              <div className="space-y-2">
                <p className="px-2 text-xs font-medium text-content-muted">
                  Projects ({projectResults.length})
                </p>
                {projectResults.length === 0 && sectionMatches.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border-default px-4 py-5 text-center text-xs text-content-secondary">
                    {debouncedQuery
                      ? `No projects or sections matched "${debouncedQuery}".`
                      : 'No active projects created yet.'}
                  </div>
                ) : (
                  <div className="space-y-1">
                    {projectResults.map((project) => (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => {
                          navigate(`/projects/${project.id}`);
                          closeSearch();
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left hover:bg-surface-hover transition-colors cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <ProjectIcon icon={project.icon} color={project.color} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-content-main">
                              {highlightMatch(project.name, debouncedQuery)}
                            </p>
                            {project.description && (
                              <p className="truncate text-xs text-content-secondary">
                                {highlightMatch(project.description, debouncedQuery)}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                          {project.isArchived
                            ? 'Archived'
                            : `${project.completedTaskCount}/${project.taskCount} tasks`}
                        </span>
                      </button>
                    ))}

                    {sectionMatches.map(({section, project}) => (
                      <button
                        key={section.id}
                        type="button"
                        onClick={() => {
                          navigate(`/projects/${project.id}`);
                          closeSearch();
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left hover:bg-surface-hover transition-colors cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Layers className="h-4 w-4 shrink-0 text-content-secondary" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-content-main">
                              {highlightMatch(section.name, debouncedQuery)}
                            </p>
                            <p className="truncate text-xs text-content-secondary">
                              Section in {project.name}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                          {section.taskCount} open
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

          {/* Labels Matches */}
          {showLabelsSection && (labelMatches.length > 0 || activeCategory === 'labels') && (
            <div className="space-y-2">
              <p className="px-2 text-xs font-medium text-content-muted">
                Labels ({labelMatches.length})
              </p>
              {labelMatches.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-default px-4 py-5 text-center text-xs text-content-secondary">
                  {debouncedQuery
                    ? `No labels matched "${debouncedQuery}".`
                    : 'No labels created yet.'}
                </div>
              ) : (
                <div className="space-y-1">
                  {labelMatches.map((label) => (
                    <button
                      key={label.id}
                      type="button"
                      onClick={() => {
                        navigate(`/labels?selected=${encodeURIComponent(label.id)}`);
                        closeSearch();
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left hover:bg-surface-hover transition-colors cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{backgroundColor: label.color}}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-content-main">
                            {highlightMatch(label.name, debouncedQuery)}
                          </p>
                          {label.description && (
                            <p className="truncate text-xs text-content-secondary">
                              {highlightMatch(label.description, debouncedQuery)}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                        {label.taskCount} active
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Task Results (Real Database Search) */}
          {showTasksSection && (
            <div className="space-y-3">
              {!debouncedQuery ? (
                <div className="rounded-lg border border-dashed border-border-default px-4 py-6 text-center text-xs text-content-secondary">
                  Type to search across tasks, projects, sections, and labels in your local
                  database.
                </div>
              ) : !isSearching && !hasTaskMatches ? (
                activeCategory === 'tasks' ? (
                  <div className="rounded-lg border border-dashed border-border-default px-4 py-6 text-center">
                    <p className="text-sm font-medium text-content-main">No matching tasks</p>
                    <p className="mt-1 text-xs text-content-secondary">
                      No active or completed tasks matched &ldquo;{debouncedQuery}&rdquo;.
                    </p>
                  </div>
                ) : null
              ) : (
                <>
                  {taskResults.todo.length > 0 && (
                    <div>
                      <p className="px-2 pb-1.5 text-xs font-medium text-content-muted">
                        Active Tasks ({taskResults.todo.length})
                      </p>
                      <div className="space-y-1">
                        {taskResults.todo.map((task) => {
                          const dueLabel = formatDueDateLabel(task.dueDate, task.dueTime);
                          const prio = PRIORITY_META[task.priority];
                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => handleOpenTask(task)}
                              className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left hover:bg-surface-hover transition-colors cursor-pointer"
                            >
                              <div className="flex min-w-0 items-start gap-2.5">
                                <Circle className="mt-0.5 h-4 w-4 shrink-0 text-content-muted" />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium text-content-main">
                                    {highlightMatch(task.title, debouncedQuery)}
                                  </p>
                                  {task.description && (
                                    <p className="truncate text-xs text-content-secondary">
                                      {highlightMatch(task.description, debouncedQuery)}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2 text-xs">
                                {dueLabel && (
                                  <span className="font-mono text-content-muted tabular-nums">
                                    {dueLabel}
                                  </span>
                                )}
                                <span className={cn('font-mono font-semibold', prio.textClass)}>
                                  {prio.shortLabel}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {taskResults.completed.length > 0 && (
                    <div>
                      <p className="px-2 pb-1.5 text-xs font-medium text-content-muted">
                        Completed Tasks ({taskResults.completed.length})
                      </p>
                      <div className="space-y-1">
                        {taskResults.completed.map((task) => (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => handleOpenTask(task)}
                            className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left hover:bg-surface-hover transition-colors cursor-pointer"
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-secondary" />
                              <div className="min-w-0">
                                <p className="truncate text-sm text-content-muted line-through">
                                  {highlightMatch(task.title, debouncedQuery)}
                                </p>
                                {task.description && (
                                  <p className="truncate text-xs text-content-muted">
                                    {highlightMatch(task.description, debouncedQuery)}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span className="shrink-0 text-xs text-content-muted">Completed</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Settings Matches */}
          {showSettingsSection && settingsMatches.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-xs font-medium text-content-muted">Settings</p>
              <div className="space-y-1">
                {settingsMatches.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      navigate(entry.path);
                      closeSearch();
                    }}
                    className="flex w-full items-center justify-between gap-4 rounded-md px-3 py-2 text-left hover:bg-surface-hover transition-colors cursor-pointer"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <Settings className="mt-0.5 h-4 w-4 shrink-0 text-content-secondary" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-content-main">
                          {highlightMatch(entry.title, debouncedQuery)}
                        </p>
                        <p className="truncate text-xs text-content-secondary">{entry.subtitle}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border-subtle bg-surface-secondary/60 px-4 py-2.5 text-xs text-content-muted">
          <span>Local Workspace Search</span>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Kbd>Ctrl</Kbd>+<Kbd>K</Kbd> Toggle
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>Esc</Kbd> Close
            </span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
