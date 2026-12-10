import {useCallback, useEffect, useMemo, useState} from 'react';
import {useNavigate, useSearchParams} from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  BookmarkPlus,
  CheckCircle2,
  Circle,
  Clock,
  FolderKanban,
  Layers,
  Repeat,
  Search,
  SlidersHorizontal,
  Tag,
} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {SearchInput} from '@/components/ui/search-input';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {ProjectIcon} from '@/features/projects/components/ProjectIcon';
import {projectService} from '@/features/projects/services/projectService';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import type {Section} from '@/features/projects/types/project';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {FilterIcon} from '@/features/filters/components/FilterIcon';
import {useFilterStore} from '@/features/filters/stores/filterStore';
import {HighlightedText} from '@/features/search/components/HighlightedText';
import {
  convertSearchAstToFilterDefinition,
  parseSearchQuery,
} from '@/features/search/services/searchQueryParser';
import {searchService} from '@/features/search/services/searchService';
import type {SearchAllResponse, SearchTaskHit} from '@/features/search/types/search';
import {useSearchStore} from '@/stores/searchStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {formatDueDateLabel, PRIORITY_META} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

const PAGE_SIZE = 50;

export function SearchPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') ?? '';

  const [inputValue, setInputValue] = useState(urlQuery);
  const [activeTab, setActiveTab] = useState<
    'all' | 'tasks' | 'projects' | 'sections' | 'labels' | 'filters'
  >('all');
  const [response, setResponse] = useState<SearchAllResponse | null>(null);
  const [taskHits, setTaskHits] = useState<SearchTaskHit[]>([]);
  const [hasMoreTasks, setHasMoreTasks] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [allSections, setAllSections] = useState<Section[]>([]);

  const settings = useSearchStore((s) => s.settings);
  const settingsLoaded = useSearchStore((s) => s.settingsLoaded);
  const loadSettings = useSearchStore((s) => s.loadSettings);
  const history = useSearchStore((s) => s.history);
  const loadHistory = useSearchStore((s) => s.loadHistory);
  const markSavedAsFilter = useSearchStore((s) => s.markSavedAsFilter);

  const openTaskPanel = useDetailsPanelStore((s) => s.openTaskPanel);
  const completeTask = useTaskStore((s) => s.completeTask);
  const reopenTask = useTaskStore((s) => s.reopenTask);
  const loadSubtasks = useTaskStore((s) => s.loadSubtasks);
  const loadTaskActivity = useTaskStore((s) => s.loadTaskActivity);

  const projects = useProjectStore((s) => s.projects);
  const labels = useLabelStore((s) => s.labels);
  const customFilters = useFilterStore((s) => s.filters);
  const fetchFilters = useFilterStore((s) => s.fetchFilters);
  const openBuilder = useFilterStore((s) => s.openBuilder);

  useEffect(() => {
    setInputValue(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    if (!settingsLoaded) void loadSettings();
    void loadHistory();
    void fetchFilters();
    void Promise.all(projects.map((p) => projectService.getProjectSections(p.id))).then((nested) =>
      setAllSections(nested.flat()),
    );
  }, [settingsLoaded, loadSettings, loadHistory, fetchFilters, projects]);

  const executeQuery = useCallback(
    async (queryToRun: string, saveHistoryFlag = true) => {
      const clean = queryToRun.trim();
      if (!clean) {
        setResponse(null);
        setTaskHits([]);
        setHasMoreTasks(false);
        return;
      }

      setIsLoading(true);
      try {
        const res = await searchService.searchAll({
          query: clean,
          scope: 'all',
          limit: PAGE_SIZE,
          offset: 0,
          includeCompleted: settings.includeCompletedInSearch,
          searchInDescriptions: settings.searchInDescriptions,
          useAdvancedSyntax: settings.enableAdvancedQuerySyntax,
          saveHistory: saveHistoryFlag,
        });
        setResponse(res);
        setTaskHits(res.tasks);
        setHasMoreTasks(res.hasMoreTasks);
        if (saveHistoryFlag) void loadHistory();
      } finally {
        setIsLoading(false);
      }
    },
    [
      settings.includeCompletedInSearch,
      settings.searchInDescriptions,
      settings.enableAdvancedQuerySyntax,
      loadHistory,
    ],
  );

  useEffect(() => {
    void executeQuery(urlQuery, false);
  }, [urlQuery, executeQuery]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = inputValue.trim();
    setSearchParams(clean ? {q: clean} : {});
    void executeQuery(clean, true);
  };

  const handleLoadMore = async () => {
    if (!urlQuery.trim() || !hasMoreTasks || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const page = await searchService.searchTasksPage({
        query: urlQuery,
        limit: PAGE_SIZE,
        offset: taskHits.length,
        includeCompleted: settings.includeCompletedInSearch,
        searchInDescriptions: settings.searchInDescriptions,
        useAdvancedSyntax: settings.enableAdvancedQuerySyntax,
      });
      setTaskHits((prev) => [...prev, ...page.items]);
      setHasMoreTasks(page.hasMore);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const parsedLive = useMemo(
    () => parseSearchQuery(inputValue, settings.enableAdvancedQuerySyntax),
    [inputValue, settings.enableAdvancedQuerySyntax],
  );

  const handleSaveAsFilter = () => {
    const clean = inputValue.trim();
    if (!clean || !parsedLive.isValid) return;
    const def = convertSearchAstToFilterDefinition(parsedLive, projects, allSections, labels);
    void markSavedAsFilter(clean);
    openBuilder({
      initialDefinition: def,
      initialName: clean.slice(0, 48),
    });
  };

  const handleToggleTask = async (hit: SearchTaskHit) => {
    if (hit.task.status === 'completed') {
      await reopenTask(hit.task.id);
    } else {
      await completeTask(hit.task.id);
    }
    await executeQuery(urlQuery, false);
  };

  const highlightTerms = response?.highlightTerms ?? [];
  const matchingFilters = useMemo(() => {
    if (!urlQuery.trim()) return [];
    const terms = highlightTerms.map((t) => t.toLowerCase());
    if (terms.length === 0) {
      const qL = urlQuery.trim().toLowerCase();
      return customFilters.filter((f) => f.name.toLowerCase().includes(qL));
    }
    return customFilters.filter((f) =>
      terms.every(
        (t) => f.name.toLowerCase().includes(t) || (f.description ?? '').toLowerCase().includes(t),
      ),
    );
  }, [customFilters, urlQuery, highlightTerms]);

  return (
    <div className="space-y-6 pb-10">
      <header className="space-y-4 border-b border-border-subtle pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main">
              Search Workspace
            </h1>
            <p className="text-sm text-content-secondary">
              Search tasks, projects, sections, labels, and saved filters using structured
              operators.
            </p>
          </div>
          {inputValue.trim() && parsedLive.isValid && (
            <Button type="button" variant="secondary" size="sm" onClick={handleSaveAsFilter}>
              <BookmarkPlus className="h-3.5 w-3.5" />
              Save Search as Filter
            </Button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
          <div className="min-w-64 flex-1">
            <SearchInput
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onClear={() => {
                setInputValue('');
                setSearchParams({});
              }}
              placeholder="e.g. (priority:p1 OR priority:p2) due:thisweek project:Backend"
            />
          </div>
          <Button type="submit" variant="primary" size="md">
            <Search className="h-4 w-4" />
            Search
          </Button>
        </form>

        {inputValue.trim() && !parsedLive.isValid && parsedLive.error && (
          <div className="flex items-center gap-2 rounded-md border border-status-danger/40 bg-status-danger-subtle px-3 py-2 text-xs text-status-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{parsedLive.error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="tasks">Tasks ({response?.totalTasks ?? 0})</TabsTrigger>
              <TabsTrigger value="projects">
                Projects ({response?.projects.length ?? 0})
              </TabsTrigger>
              <TabsTrigger value="sections">
                Sections ({response?.sections.length ?? 0})
              </TabsTrigger>
              <TabsTrigger value="labels">Labels ({response?.labels.length ?? 0})</TabsTrigger>
              <TabsTrigger value="filters">Filters ({matchingFilters.length})</TabsTrigger>
            </TabsList>
          </Tabs>

          {response && (
            <span className="font-mono text-xs text-content-muted tabular-nums">
              {response.totalTasks} tasks · {response.durationMs}ms
            </span>
          )}
        </div>
      </header>

      {!urlQuery.trim() ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardContent className="p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                Quick Example Queries
              </p>
              <div className="space-y-1.5">
                {[
                  'priority:p1 status:active',
                  'due:overdue>3d',
                  'due:thisweek project:Backend',
                  'has:reminder status:active',
                  'duration:>1h status:active',
                ].map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => {
                      setInputValue(example);
                      setSearchParams({q: example});
                    }}
                    className="flex w-full items-center justify-between rounded-md border border-border-subtle px-3 py-2 text-left font-mono text-xs text-content-main hover:bg-surface-hover cursor-pointer"
                  >
                    <span>{example}</span>
                    <span className="font-sans text-content-muted">Run</span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                Recent Searches
              </p>
              {history.length === 0 ? (
                <p className="text-xs text-content-muted">No recent searches recorded yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {history.slice(0, 8).map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        setInputValue(entry.query);
                        setSearchParams({q: entry.query});
                      }}
                      className="flex w-full items-center justify-between rounded-md border border-border-subtle px-3 py-2 text-left text-xs hover:bg-surface-hover cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Clock className="h-3.5 w-3.5 text-content-muted shrink-0" />
                        <span className="truncate font-medium text-content-main">
                          {entry.query}
                        </span>
                      </span>
                      <span className="font-mono text-content-muted tabular-nums shrink-0">
                        {entry.resultCount}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : isLoading ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-content-muted">
            Searching local database...
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {(activeTab === 'all' || activeTab === 'tasks') && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                Tasks ({response?.totalTasks ?? 0})
              </h2>
              {taskHits.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-xs text-content-muted">
                    No matching tasks found for &ldquo;{urlQuery}&rdquo;.
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-1.5">
                  {taskHits.map((hit) => {
                    const {task} = hit;
                    const prio = PRIORITY_META[task.priority];
                    const dueLabel = formatDueDateLabel(task.dueDate, task.dueTime);
                    const done = task.status === 'completed';

                    return (
                      <div
                        key={task.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-border-default bg-surface-card px-3.5 py-2.5 hover:border-border-strong transition-colors"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <button
                            type="button"
                            onClick={() => void handleToggleTask(hit)}
                            className="mt-0.5 shrink-0 cursor-pointer"
                            aria-label={done ? 'Reopen task' : 'Complete task'}
                          >
                            {done ? (
                              <CheckCircle2 className="h-4 w-4 text-accent-secondary" />
                            ) : (
                              <Circle className="h-4 w-4 text-content-muted hover:text-accent-primary" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              openTaskPanel(task);
                              void loadSubtasks(task.id);
                              void loadTaskActivity(task.id);
                            }}
                            className="min-w-0 text-left cursor-pointer space-y-0.5"
                          >
                            <p
                              className={cn(
                                'text-sm font-medium',
                                done ? 'line-through text-content-muted' : 'text-content-main',
                              )}
                            >
                              <HighlightedText text={task.title} terms={highlightTerms} />
                            </p>
                            {task.description && (
                              <p className="text-xs text-content-secondary line-clamp-1">
                                <HighlightedText text={task.description} terms={highlightTerms} />
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 text-xs text-content-muted">
                              {hit.projectName && (
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className="h-2 w-2 rounded-xs"
                                    style={{backgroundColor: hit.projectColor ?? '#64748B'}}
                                  />
                                  <span>{hit.projectName}</span>
                                </span>
                              )}
                              {hit.sectionName && <span>/ {hit.sectionName}</span>}
                              {task.labels.map((lbl) => (
                                <span key={lbl.id} style={{color: lbl.color}}>
                                  #{lbl.name}
                                </span>
                              ))}
                              {task.isRecurring && (
                                <span className="inline-flex items-center gap-1">
                                  <Repeat className="h-3 w-3" />
                                  <span>Recurring</span>
                                </span>
                              )}
                              {hit.hasActiveReminder && (
                                <span className="inline-flex items-center gap-1 text-accent-primary">
                                  <Bell className="h-3 w-3" />
                                  <span>Reminder</span>
                                </span>
                              )}
                            </div>
                          </button>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5 font-mono text-xs tabular-nums">
                          {dueLabel && <span className="text-content-muted">{dueLabel}</span>}
                          <span className={cn('font-semibold', prio.textClass)}>
                            {prio.shortLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {hasMoreTasks && (
                    <div className="pt-2 text-center">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={isLoadingMore}
                        onClick={() => void handleLoadMore()}
                      >
                        {isLoadingMore
                          ? 'Loading...'
                          : `Load More Tasks (${taskHits.length} of ${response?.totalTasks})`}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {(activeTab === 'all' || activeTab === 'projects') &&
            (response?.projects.length ?? 0) > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                  Projects ({response?.projects.length})
                </h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  {response?.projects.map(({project}) => (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => navigate(`/projects/${project.id}`)}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border-default bg-surface-card p-3 text-left hover:bg-surface-hover cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ProjectIcon icon={project.icon} color={project.color} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-content-main">
                            <HighlightedText text={project.name} terms={highlightTerms} />
                          </p>
                          {project.description && (
                            <p className="truncate text-xs text-content-secondary">
                              <HighlightedText text={project.description} terms={highlightTerms} />
                            </p>
                          )}
                        </div>
                      </div>
                      <FolderKanban className="h-4 w-4 text-content-muted shrink-0" />
                    </button>
                  ))}
                </div>
              </section>
            )}

          {(activeTab === 'all' || activeTab === 'sections') &&
            (response?.sections.length ?? 0) > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                  Sections ({response?.sections.length})
                </h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  {response?.sections.map(({section, projectName}) => (
                    <button
                      key={section.id}
                      type="button"
                      onClick={() => navigate(`/projects/${section.projectId}`)}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border-default bg-surface-card p-3 text-left hover:bg-surface-hover cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Layers className="h-4 w-4 text-content-secondary shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-content-main">
                            <HighlightedText text={section.name} terms={highlightTerms} />
                          </p>
                          <p className="truncate text-xs text-content-secondary">
                            Section in {projectName}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs text-content-muted tabular-nums">
                        {section.taskCount} open
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

          {(activeTab === 'all' || activeTab === 'labels') &&
            (response?.labels.length ?? 0) > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                  Labels ({response?.labels.length})
                </h2>
                <div className="grid gap-2 sm:grid-cols-3">
                  {response?.labels.map(({label}) => (
                    <button
                      key={label.id}
                      type="button"
                      onClick={() => navigate(`/labels/${encodeURIComponent(label.id)}`)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border-default bg-surface-card p-3 text-left hover:bg-surface-hover cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Tag className="h-3.5 w-3.5 shrink-0" style={{color: label.color}} />
                        <span className="truncate text-sm font-medium text-content-main">
                          <HighlightedText text={label.name} terms={highlightTerms} />
                        </span>
                      </span>
                      <span className="font-mono text-xs text-content-muted tabular-nums">
                        {label.taskCount}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

          {(activeTab === 'all' || activeTab === 'filters') && matchingFilters.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                Custom Filters ({matchingFilters.length})
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {matchingFilters.map((filter) => (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => navigate(`/filters/${filter.id}`)}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border-default bg-surface-card p-3 text-left hover:bg-surface-hover cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <FilterIcon icon={filter.icon} color={filter.color} />
                      <span className="truncate text-sm font-medium text-content-main">
                        <HighlightedText text={filter.name} terms={highlightTerms} />
                      </span>
                    </span>
                    <SlidersHorizontal className="h-4 w-4 text-content-muted shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
