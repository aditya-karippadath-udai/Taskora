import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  BookmarkPlus,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Circle,
  Clock,
  FolderKanban,
  HelpCircle,
  Inbox,
  Layers,
  LayoutDashboard,
  Repeat,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {SearchInput} from '@/components/ui/search-input';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {Button} from '@/components/ui/button';
import {Kbd} from '@/components/common/kbd';
import {ProjectIcon} from '@/features/projects/components/ProjectIcon';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {projectService} from '@/features/projects/services/projectService';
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
import type {SearchAllResponse, SearchSuggestionItem} from '@/features/search/types/search';
import {useSearchStore, type SearchCategory} from '@/stores/searchStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import type {Task} from '@/features/tasks/types/task';
import {formatDueDateLabel, PRIORITY_META} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

const CATEGORY_TABS: {id: SearchCategory; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'tasks', label: 'Tasks'},
  {id: 'projects', label: 'Projects'},
  {id: 'sections', label: 'Sections'},
  {id: 'labels', label: 'Labels'},
  {id: 'filters', label: 'Filters'},
  {id: 'settings', label: 'Settings'},
];

interface SearchPaletteAction {
  key: string;
  run: () => void;
}

export function GlobalSearchModal() {
  const navigate = useNavigate();
  const isOpen = useSearchStore((s) => s.isOpen);
  const query = useSearchStore((s) => s.query);
  const activeCategory = useSearchStore((s) => s.activeCategory);
  const settings = useSearchStore((s) => s.settings);
  const settingsLoaded = useSearchStore((s) => s.settingsLoaded);
  const history = useSearchStore((s) => s.history);
  const closeSearch = useSearchStore((s) => s.closeSearch);
  const setQuery = useSearchStore((s) => s.setQuery);
  const setActiveCategory = useSearchStore((s) => s.setActiveCategory);
  const loadSettings = useSearchStore((s) => s.loadSettings);
  const loadHistory = useSearchStore((s) => s.loadHistory);
  const saveHistory = useSearchStore((s) => s.saveHistory);
  const deleteHistoryEntry = useSearchStore((s) => s.deleteHistoryEntry);
  const clearHistory = useSearchStore((s) => s.clearHistory);
  const markSavedAsFilter = useSearchStore((s) => s.markSavedAsFilter);

  const openTaskPanel = useDetailsPanelStore((s) => s.openTaskPanel);
  const loadSubtasks = useTaskStore((s) => s.loadSubtasks);
  const loadTaskActivity = useTaskStore((s) => s.loadTaskActivity);

  const projects = useProjectStore((s) => s.projects);
  const archivedProjects = useProjectStore((s) => s.archivedProjects);
  const labels = useLabelStore((s) => s.labels);
  const customFilters = useFilterStore((s) => s.filters);
  const fetchFilters = useFilterStore((s) => s.fetchFilters);
  const openBuilder = useFilterStore((s) => s.openBuilder);

  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchResult, setSearchResult] = useState<SearchAllResponse | null>(null);
  const [suggestions, setSuggestions] = useState<SearchSuggestionItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [isSearching, setIsSearching] = useState(false);
  const [activeNavIndex, setActiveNavIndex] = useState(0);
  const [allSections, setAllSections] = useState<Section[]>([]);
  const [showSyntaxHelp, setShowSyntaxHelp] = useState(false);

  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 160);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setActiveNavIndex(0);
    setActiveSuggestionIdx(-1);

    if (!settingsLoaded) {
      void loadSettings();
    }
    void loadHistory();
    void fetchFilters();

    const allKnown = [...projects, ...archivedProjects];
    void Promise.all(allKnown.map((p) => projectService.getProjectSections(p.id))).then(
      (nested) => {
        if (!cancelled) setAllSections(nested.flat());
      },
    );

    return () => {
      cancelled = true;
    };
  }, [isOpen, settingsLoaded, loadSettings, loadHistory, fetchFilters, projects, archivedProjects]);

  useEffect(() => {
    if (!isOpen || !settings.showSearchSuggestions) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const cursor = inputRef.current?.selectionStart ?? query.length;
      void searchService.getSuggestions(query, cursor).then((items) => {
        if (!cancelled) {
          setSuggestions(items);
          setActiveSuggestionIdx(-1);
        }
      });
    }, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, query, settings.showSearchSuggestions]);

  useEffect(() => {
    if (!isOpen || !debouncedQuery) {
      setSearchResult(null);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    void searchService
      .searchAll({
        query: debouncedQuery,
        scope: 'all',
        limit: Math.min(25, settings.defaultResultLimit),
        includeCompleted: settings.includeCompletedInSearch,
        searchInDescriptions: settings.searchInDescriptions,
        useAdvancedSyntax: settings.enableAdvancedQuerySyntax,
        saveHistory: false,
      })
      .then((res) => {
        if (!cancelled) {
          setSearchResult(res);
          setActiveNavIndex(0);
        }
      })
      .finally(() => {
        if (!cancelled) setIsSearching(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    debouncedQuery,
    isOpen,
    settings.defaultResultLimit,
    settings.includeCompletedInSearch,
    settings.searchInDescriptions,
    settings.enableAdvancedQuerySyntax,
  ]);

  const parsedLive = useMemo(
    () => parseSearchQuery(query, settings.enableAdvancedQuerySyntax),
    [query, settings.enableAdvancedQuerySyntax],
  );

  const totalCombinedCount = useMemo(() => {
    if (!searchResult) return 0;
    return (
      searchResult.totalTasks +
      searchResult.projects.length +
      searchResult.sections.length +
      searchResult.labels.length
    );
  }, [searchResult]);

  const persistHistory = useCallback(
    (term: string, count = totalCombinedCount) => {
      const clean = term.trim();
      if (!clean) return;
      void saveHistory(clean, count);
    },
    [saveHistory, totalCombinedCount],
  );

  const handleApplySuggestion = useCallback(
    (suggestion: SearchSuggestionItem) => {
      const before = query.slice(0, suggestion.replacementStart);
      const after = query.slice(suggestion.replacementEnd);
      const next = `${before}${suggestion.insertText}${after}`;
      setQuery(next);
      setActiveSuggestionIdx(-1);
      setShowSuggestions(false);
      window.requestAnimationFrame(() => {
        if (inputRef.current) {
          const nextCursor = before.length + suggestion.insertText.length;
          inputRef.current.focus();
          inputRef.current.setSelectionRange(nextCursor, nextCursor);
        }
      });
    },
    [query, setQuery],
  );

  const handleOpenFullSearchPage = useCallback(() => {
    const clean = query.trim();
    if (!clean || !parsedLive.isValid) return;
    persistHistory(clean);
    navigate(`/search?q=${encodeURIComponent(clean)}`);
    closeSearch();
  }, [query, parsedLive.isValid, persistHistory, navigate, closeSearch]);

  const handleSaveQueryAsFilter = useCallback(
    (targetQuery = query.trim()) => {
      if (!targetQuery) return;
      const parsed = parseSearchQuery(targetQuery, settings.enableAdvancedQuerySyntax);
      if (!parsed.isValid) return;
      const def = convertSearchAstToFilterDefinition(parsed, projects, allSections, labels);
      void markSavedAsFilter(targetQuery);
      closeSearch();
      openBuilder({
        initialDefinition: def,
        initialName: targetQuery.slice(0, 48),
      });
    },
    [
      query,
      settings.enableAdvancedQuerySyntax,
      projects,
      allSections,
      labels,
      markSavedAsFilter,
      closeSearch,
      openBuilder,
    ],
  );

  const handleOpenTask = useCallback(
    (task: Task) => {
      persistHistory(debouncedQuery || query);
      openTaskPanel(task);
      void loadSubtasks(task.id);
      void loadTaskActivity(task.id);
      closeSearch();
    },
    [
      persistHistory,
      debouncedQuery,
      query,
      openTaskPanel,
      loadSubtasks,
      loadTaskActivity,
      closeSearch,
    ],
  );

  const handleNavigateTo = useCallback(
    (path: string, save = true) => {
      if (save) persistHistory(debouncedQuery || query);
      navigate(path);
      closeSearch();
    },
    [persistHistory, debouncedQuery, query, navigate, closeSearch],
  );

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
      {label: 'Filters', path: '/filters', icon: SlidersHorizontal},
      {label: 'Settings', path: '/settings', icon: Settings},
    ],
    [],
  );

  const filterMatches = useMemo(() => {
    const terms = (searchResult?.highlightTerms ?? []).map((t) => t.toLowerCase());
    if (!debouncedQuery) return customFilters;
    if (terms.length === 0) {
      const qL = debouncedQuery.toLowerCase();
      return customFilters.filter(
        (f) =>
          f.name.toLowerCase().includes(qL) || (f.description ?? '').toLowerCase().includes(qL),
      );
    }
    return customFilters.filter((f) =>
      terms.every(
        (t) => f.name.toLowerCase().includes(t) || (f.description ?? '').toLowerCase().includes(t),
      ),
    );
  }, [customFilters, debouncedQuery, searchResult]);

  const settingsMatches = useMemo(() => {
    const entries = [
      {
        id: 'settings-search',
        title: 'Search & Filters Settings',
        subtitle: 'Search history, descriptions, completed tasks, suggestions, and syntax',
        path: '/settings?tab=search',
      },
      {
        id: 'settings-appearance',
        title: 'Appearance & Theme',
        subtitle: 'Dark mode, light mode, system theme detection, and sidebar layout',
        path: '/settings?tab=appearance',
      },
      {
        id: 'settings-notifications',
        title: 'Notifications & Reminders',
        subtitle: 'Desktop alerts, quiet hours, snooze defaults, and system tray',
        path: '/settings?tab=notifications',
      },
      {
        id: 'settings-data',
        title: 'Data & Storage',
        subtitle: 'SQLite database path and Tauri desktop health diagnostics',
        path: '/settings?tab=data',
      },
    ];
    if (!debouncedQuery) return entries;
    const lower = debouncedQuery.toLowerCase();
    return entries.filter(
      (item) =>
        item.title.toLowerCase().includes(lower) || item.subtitle.toLowerCase().includes(lower),
    );
  }, [debouncedQuery]);

  const showHistory =
    !debouncedQuery &&
    activeCategory === 'all' &&
    settings.enableSearchHistory &&
    history.length > 0;
  const showQuickNav = !debouncedQuery && activeCategory === 'all';
  const showTasksSection = activeCategory === 'all' || activeCategory === 'tasks';
  const showProjectsSection =
    activeCategory === 'projects' || (activeCategory === 'all' && debouncedQuery.length > 0);
  const showSectionsSection =
    activeCategory === 'sections' || (activeCategory === 'all' && debouncedQuery.length > 0);
  const showLabelsSection =
    activeCategory === 'labels' || (activeCategory === 'all' && debouncedQuery.length > 0);
  const showFiltersSection =
    activeCategory === 'filters' || (activeCategory === 'all' && debouncedQuery.length > 0);
  const showSettingsSection =
    activeCategory === 'settings' || (activeCategory === 'all' && debouncedQuery.length > 0);

  const projectHits = searchResult?.projects ?? [];
  const sectionHits = searchResult?.sections ?? [];
  const labelHits = searchResult?.labels ?? [];
  const taskHits = searchResult?.tasks ?? [];
  const highlightTerms = searchResult?.highlightTerms ?? [];

  const navActions = useMemo<SearchPaletteAction[]>(() => {
    const actions: SearchPaletteAction[] = [];

    if (showHistory) {
      for (const item of history.slice(0, 6)) {
        actions.push({
          key: `recent:${item.id}`,
          run: () => setQuery(item.query),
        });
      }
    }

    if (showQuickNav) {
      for (const item of quickNavLinks.slice(0, 9)) {
        actions.push({
          key: `quick:${item.path}`,
          run: () => handleNavigateTo(item.path, false),
        });
      }
    }

    if (showTasksSection && debouncedQuery) {
      for (const hit of taskHits) {
        actions.push({
          key: `task:${hit.task.id}`,
          run: () => handleOpenTask(hit.task),
        });
      }
    }

    if (showProjectsSection) {
      for (const hit of projectHits) {
        actions.push({
          key: `project:${hit.project.id}`,
          run: () => handleNavigateTo(`/projects/${hit.project.id}`),
        });
      }
    }

    if (showSectionsSection) {
      for (const hit of sectionHits) {
        actions.push({
          key: `section:${hit.section.id}`,
          run: () => handleNavigateTo(`/projects/${hit.section.projectId}`),
        });
      }
    }

    if (showLabelsSection) {
      for (const hit of labelHits) {
        actions.push({
          key: `label:${hit.label.id}`,
          run: () => handleNavigateTo(`/labels/${encodeURIComponent(hit.label.id)}`),
        });
      }
    }

    if (showFiltersSection) {
      for (const f of filterMatches) {
        actions.push({
          key: `filter:${f.id}`,
          run: () => handleNavigateTo(`/filters/${f.id}`),
        });
      }
    }

    if (showSettingsSection) {
      for (const entry of settingsMatches) {
        actions.push({
          key: `settings:${entry.id}`,
          run: () => handleNavigateTo(entry.path),
        });
      }
    }

    return actions;
  }, [
    showHistory,
    history,
    setQuery,
    showQuickNav,
    quickNavLinks,
    handleNavigateTo,
    showTasksSection,
    debouncedQuery,
    taskHits,
    handleOpenTask,
    showProjectsSection,
    projectHits,
    showSectionsSection,
    sectionHits,
    showLabelsSection,
    labelHits,
    showFiltersSection,
    filterMatches,
    showSettingsSection,
    settingsMatches,
  ]);

  const activeKey = navActions[activeNavIndex]?.key ?? null;

  useEffect(() => {
    if (activeNavIndex >= navActions.length && navActions.length > 0) {
      setActiveNavIndex(0);
    }
  }, [activeNavIndex, navActions.length]);

  useEffect(() => {
    if (!activeKey) return;
    itemRefs.current[activeKey]?.scrollIntoView({block: 'nearest'});
  }, [activeKey]);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      handleOpenFullSearchPage();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      if (query.trim() && parsedLive.isValid) {
        event.preventDefault();
        handleSaveQueryAsFilter();
      }
      return;
    }

    if (showSuggestions && suggestions.length > 0) {
      if (event.key === 'Tab') {
        event.preventDefault();
        const idx = activeSuggestionIdx >= 0 ? activeSuggestionIdx : 0;
        handleApplySuggestion(suggestions[idx]);
        return;
      }
      if (event.key === 'ArrowDown' && activeSuggestionIdx >= 0) {
        event.preventDefault();
        setActiveSuggestionIdx((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (event.key === 'ArrowUp' && activeSuggestionIdx >= 0) {
        event.preventDefault();
        setActiveSuggestionIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === 'Escape') {
        event.stopPropagation();
        setShowSuggestions(false);
        return;
      }
    }

    if (event.key === 'ArrowDown') {
      if (navActions.length === 0) return;
      event.preventDefault();
      setActiveNavIndex((prev) => (prev + 1) % navActions.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      if (navActions.length === 0) return;
      event.preventDefault();
      setActiveNavIndex((prev) => (prev - 1 + navActions.length) % navActions.length);
      return;
    }

    if (event.key === 'Enter') {
      if (showSuggestions && activeSuggestionIdx >= 0 && suggestions[activeSuggestionIdx]) {
        event.preventDefault();
        handleApplySuggestion(suggestions[activeSuggestionIdx]);
        return;
      }
      const selected = navActions[activeNavIndex];
      if (selected) {
        event.preventDefault();
        selected.run();
      } else if (query.trim() && parsedLive.isValid) {
        event.preventDefault();
        handleOpenFullSearchPage();
      }
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) closeSearch();
      }}
    >
      <DialogContent className="max-w-3xl p-0 gap-0 overflow-hidden" hideCloseButton>
        <DialogHeader className="sr-only">
          <DialogTitle>Global Search</DialogTitle>
        </DialogHeader>

        <div className="border-b border-border-default p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <SearchInput
                ref={inputRef}
                autoFocus
                value={query}
                onFocus={() => setShowSuggestions(true)}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setShowSuggestions(true);
                  setActiveNavIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                onClear={() => {
                  setQuery('');
                  setActiveNavIndex(0);
                }}
                placeholder="Search keywords or operators (e.g. priority:p1 due:thisweek project:Backend)..."
                rightSlot={<Kbd>Esc</Kbd>}
              />
            </div>

            {query.trim() && parsedLive.isValid && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => handleSaveQueryAsFilter()}
                  title="Save search as custom filter (Ctrl+S)"
                  className="shrink-0 gap-1.5"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Save Filter</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={handleOpenFullSearchPage}
                  title="Open full search view (Ctrl+Enter)"
                  className="shrink-0 gap-1.5"
                >
                  <span>Results</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          </div>

          {/* Query validation feedback */}
          {query.trim() && !parsedLive.isValid && parsedLive.error && (
            <div className="flex items-center gap-2 rounded-md border border-status-danger/40 bg-status-danger-subtle px-3 py-1.5 text-xs text-status-danger">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{parsedLive.error}</span>
            </div>
          )}

          {/* Autocomplete suggestions strip */}
          {settings.showSearchSuggestions && suggestions.length > 0 && (
            <div className="rounded-md border border-border-subtle bg-surface-secondary/40 p-1.5">
              <div className="flex items-center justify-between px-1.5 pb-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-content-muted">
                  <Sparkles className="h-3 w-3 text-accent-primary" />
                  Suggestions (click or Tab to insert)
                </span>
                <button
                  type="button"
                  onClick={() => setShowSyntaxHelp((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] text-content-muted hover:text-content-main cursor-pointer"
                >
                  <HelpCircle className="h-3 w-3" />
                  <span>Syntax</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                {suggestions.slice(0, 8).map((s, idx) => (
                  <button
                    key={`${s.kind}-${s.label}-${idx}`}
                    type="button"
                    onClick={() => handleApplySuggestion(s)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors cursor-pointer',
                      activeSuggestionIdx === idx
                        ? 'border-accent-primary bg-surface-active text-accent-primary'
                        : 'border-border-subtle bg-surface-card text-content-main hover:bg-surface-hover',
                    )}
                    title={s.detail}
                  >
                    {s.color && (
                      <span
                        className="h-2 w-2 rounded-xs shrink-0"
                        style={{backgroundColor: s.color}}
                      />
                    )}
                    <span className="font-mono text-[11px]">{s.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {showSyntaxHelp && (
            <div className="rounded-md border border-border-subtle bg-surface-secondary/40 px-3 py-2 text-[11px] text-content-secondary space-y-1">
              <p className="font-medium text-content-main">Supported Query Operators</p>
              <p className="font-mono text-content-muted">
                priority:p1..p4 · status:active|completed|overdue|archived ·
                due:today|overdue&gt;3d|thisweek|none
              </p>
              <p className="font-mono text-content-muted">
                project:Name · section:Name · label:tag · recurring:true · has:reminder ·
                favorite:true · duration:&gt;30m · AND OR NOT -exclude &quot;exact phrase&quot;
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 overflow-x-auto">
            <Tabs
              value={activeCategory}
              onValueChange={(value) => {
                setActiveCategory(value as SearchCategory);
                setActiveNavIndex(0);
              }}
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
          {showHistory && (
            <div>
              <div className="flex items-center justify-between px-2 pb-1.5">
                <p className="text-xs font-medium text-content-muted">Recent Searches</p>
                <button
                  type="button"
                  onClick={() => void clearHistory()}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-content-muted hover:bg-surface-hover hover:text-content-main transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear history
                </button>
              </div>
              <div className="space-y-1">
                {history.slice(0, 6).map((item) => {
                  const navKey = `recent:${item.id}`;
                  const isHighlighted = activeKey === navKey;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'group flex items-center justify-between gap-2 rounded-md px-2 py-1 text-sm transition-colors',
                        isHighlighted
                          ? 'bg-surface-hover ring-1 ring-accent-primary/40'
                          : 'hover:bg-surface-hover',
                      )}
                    >
                      <button
                        ref={(node) => {
                          itemRefs.current[navKey] = node;
                        }}
                        type="button"
                        onClick={() => setQuery(item.query)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                      >
                        <Clock className="h-3.5 w-3.5 text-content-muted shrink-0" />
                        <span className="truncate text-content-main">{item.query}</span>
                        <span className="font-mono text-[11px] text-content-muted tabular-nums shrink-0">
                          {item.resultCount}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSaveQueryAsFilter(item.query)}
                          className="rounded p-1 text-content-muted opacity-0 group-hover:opacity-100 hover:bg-surface-card hover:text-accent-primary cursor-pointer"
                          title="Save as Custom Filter"
                          aria-label="Save as Custom Filter"
                        >
                          <BookmarkPlus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteHistoryEntry(item.id)}
                          className="rounded p-1 text-content-muted opacity-0 group-hover:opacity-100 hover:bg-surface-card hover:text-status-danger cursor-pointer"
                          title="Delete history entry"
                          aria-label="Delete history entry"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {showQuickNav && (
            <div>
              <p className="px-2 pb-1.5 text-xs font-medium text-content-muted">Quick Navigation</p>
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                {quickNavLinks.slice(0, 9).map((item) => {
                  const Icon = item.icon;
                  const navKey = `quick:${item.path}`;
                  const isHighlighted = activeKey === navKey;
                  return (
                    <button
                      key={item.path}
                      ref={(node) => {
                        itemRefs.current[navKey] = node;
                      }}
                      type="button"
                      onClick={() => handleNavigateTo(item.path, false)}
                      className={cn(
                        'flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-content-main transition-colors cursor-pointer',
                        isHighlighted
                          ? 'bg-surface-hover ring-1 ring-accent-primary/40'
                          : 'hover:bg-surface-hover',
                      )}
                    >
                      <Icon className="h-4 w-4 text-content-secondary shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tasks */}
          {showTasksSection && debouncedQuery && parsedLive.isValid && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-2">
                <p className="text-xs font-medium text-content-muted">
                  Tasks ({searchResult?.totalTasks ?? 0})
                </p>
                {(searchResult?.totalTasks ?? 0) > taskHits.length && (
                  <button
                    type="button"
                    onClick={handleOpenFullSearchPage}
                    className="text-xs font-medium text-accent-primary hover:underline cursor-pointer"
                  >
                    View all {searchResult?.totalTasks} tasks →
                  </button>
                )}
              </div>

              {!isSearching && taskHits.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-default px-4 py-5 text-center text-xs text-content-secondary">
                  No tasks matched &ldquo;{debouncedQuery}&rdquo;.
                </div>
              ) : (
                <div className="space-y-1">
                  {taskHits.map((hit) => {
                    const {task} = hit;
                    const dueLabel = formatDueDateLabel(task.dueDate, task.dueTime);
                    const prio = PRIORITY_META[task.priority];
                    const navKey = `task:${task.id}`;
                    const isHighlighted = activeKey === navKey;
                    const isCompleted = task.status === 'completed';

                    return (
                      <button
                        key={task.id}
                        ref={(node) => {
                          itemRefs.current[navKey] = node;
                        }}
                        type="button"
                        onClick={() => handleOpenTask(task)}
                        className={cn(
                          'flex w-full items-start justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors cursor-pointer',
                          isHighlighted
                            ? 'bg-surface-hover ring-1 ring-accent-primary/40'
                            : 'hover:bg-surface-hover',
                        )}
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          {isCompleted ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-secondary" />
                          ) : (
                            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-content-muted" />
                          )}
                          <div className="min-w-0 space-y-0.5">
                            <p
                              className={cn(
                                'truncate text-sm font-medium',
                                isCompleted
                                  ? 'text-content-muted line-through'
                                  : 'text-content-main',
                              )}
                            >
                              <HighlightedText text={task.title} terms={highlightTerms} />
                            </p>
                            {task.description && (
                              <p className="truncate text-xs text-content-secondary">
                                <HighlightedText text={task.description} terms={highlightTerms} />
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-content-muted">
                              {hit.projectName && (
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className="h-1.5 w-1.5 rounded-xs"
                                    style={{backgroundColor: hit.projectColor ?? '#64748B'}}
                                  />
                                  <span>{hit.projectName}</span>
                                </span>
                              )}
                              {hit.sectionName && <span>/ {hit.sectionName}</span>}
                              {task.labels.slice(0, 3).map((lbl) => (
                                <span key={lbl.id} style={{color: lbl.color}}>
                                  #{lbl.name}
                                </span>
                              ))}
                              {task.isRecurring && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Repeat className="h-3 w-3" />
                                  <span>Recurring</span>
                                </span>
                              )}
                              {hit.hasActiveReminder && (
                                <span className="inline-flex items-center gap-0.5 text-accent-primary">
                                  <Bell className="h-3 w-3" />
                                  <span>Reminder</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 text-xs font-mono tabular-nums">
                          {dueLabel && <span className="text-content-muted">{dueLabel}</span>}
                          <span className={cn('font-semibold', prio.textClass)}>
                            {prio.shortLabel}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Projects */}
          {showProjectsSection && (projectHits.length > 0 || activeCategory === 'projects') && (
            <div className="space-y-1.5">
              <p className="px-2 text-xs font-medium text-content-muted">
                Projects ({projectHits.length})
              </p>
              {projectHits.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-default px-4 py-4 text-center text-xs text-content-secondary">
                  No matching projects.
                </div>
              ) : (
                <div className="space-y-1">
                  {projectHits.map(({project}) => {
                    const navKey = `project:${project.id}`;
                    return (
                      <button
                        key={project.id}
                        ref={(node) => {
                          itemRefs.current[navKey] = node;
                        }}
                        type="button"
                        onClick={() => handleNavigateTo(`/projects/${project.id}`)}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors cursor-pointer',
                          activeKey === navKey
                            ? 'bg-surface-hover ring-1 ring-accent-primary/40'
                            : 'hover:bg-surface-hover',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <ProjectIcon icon={project.icon} color={project.color} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-content-main">
                              <HighlightedText text={project.name} terms={highlightTerms} />
                            </p>
                            {project.description && (
                              <p className="truncate text-xs text-content-secondary">
                                <HighlightedText
                                  text={project.description}
                                  terms={highlightTerms}
                                />
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                          {project.completedTaskCount}/{project.taskCount} tasks
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Sections */}
          {showSectionsSection && (sectionHits.length > 0 || activeCategory === 'sections') && (
            <div className="space-y-1.5">
              <p className="px-2 text-xs font-medium text-content-muted">
                Sections ({sectionHits.length})
              </p>
              {sectionHits.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-default px-4 py-4 text-center text-xs text-content-secondary">
                  No matching sections.
                </div>
              ) : (
                <div className="space-y-1">
                  {sectionHits.map(({section, projectName}) => {
                    const navKey = `section:${section.id}`;
                    return (
                      <button
                        key={section.id}
                        ref={(node) => {
                          itemRefs.current[navKey] = node;
                        }}
                        type="button"
                        onClick={() => handleNavigateTo(`/projects/${section.projectId}`)}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors cursor-pointer',
                          activeKey === navKey
                            ? 'bg-surface-hover ring-1 ring-accent-primary/40'
                            : 'hover:bg-surface-hover',
                        )}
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
                        <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                          {section.taskCount} open
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Labels */}
          {showLabelsSection && (labelHits.length > 0 || activeCategory === 'labels') && (
            <div className="space-y-1.5">
              <p className="px-2 text-xs font-medium text-content-muted">
                Labels ({labelHits.length})
              </p>
              {labelHits.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-default px-4 py-4 text-center text-xs text-content-secondary">
                  No matching labels.
                </div>
              ) : (
                <div className="space-y-1">
                  {labelHits.map(({label}) => {
                    const navKey = `label:${label.id}`;
                    return (
                      <button
                        key={label.id}
                        ref={(node) => {
                          itemRefs.current[navKey] = node;
                        }}
                        type="button"
                        onClick={() => handleNavigateTo(`/labels/${encodeURIComponent(label.id)}`)}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors cursor-pointer',
                          activeKey === navKey
                            ? 'bg-surface-hover ring-1 ring-accent-primary/40'
                            : 'hover:bg-surface-hover',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 rounded-xs shrink-0"
                            style={{backgroundColor: label.color}}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-content-main">
                              <HighlightedText text={label.name} terms={highlightTerms} />
                            </p>
                            {label.description && (
                              <p className="truncate text-xs text-content-secondary">
                                <HighlightedText text={label.description} terms={highlightTerms} />
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                          {label.taskCount} active
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Custom Filters */}
          {showFiltersSection && (filterMatches.length > 0 || activeCategory === 'filters') && (
            <div className="space-y-1.5">
              <p className="px-2 text-xs font-medium text-content-muted">
                Custom Filters ({filterMatches.length})
              </p>
              {filterMatches.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-default px-4 py-4 text-center text-xs text-content-secondary">
                  No matching custom filters.
                </div>
              ) : (
                <div className="space-y-1">
                  {filterMatches.map((filter) => {
                    const navKey = `filter:${filter.id}`;
                    return (
                      <button
                        key={filter.id}
                        ref={(node) => {
                          itemRefs.current[navKey] = node;
                        }}
                        type="button"
                        onClick={() => handleNavigateTo(`/filters/${filter.id}`)}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors cursor-pointer',
                          activeKey === navKey
                            ? 'bg-surface-hover ring-1 ring-accent-primary/40'
                            : 'hover:bg-surface-hover',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <FilterIcon icon={filter.icon} color={filter.color} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-content-main">
                              <HighlightedText text={filter.name} terms={highlightTerms} />
                            </p>
                            {filter.description && (
                              <p className="truncate text-xs text-content-secondary">
                                {filter.description}
                              </p>
                            )}
                          </div>
                        </div>
                        {filter.isFavorite && (
                          <Star
                            className="h-3.5 w-3.5 text-status-warning shrink-0"
                            fill="currentColor"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Settings */}
          {showSettingsSection && settingsMatches.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-xs font-medium text-content-muted">Settings</p>
              <div className="space-y-1">
                {settingsMatches.map((entry) => {
                  const navKey = `settings:${entry.id}`;
                  return (
                    <button
                      key={entry.id}
                      ref={(node) => {
                        itemRefs.current[navKey] = node;
                      }}
                      type="button"
                      onClick={() => handleNavigateTo(entry.path)}
                      className={cn(
                        'flex w-full items-center justify-between gap-4 rounded-md px-3 py-2 text-left transition-colors cursor-pointer',
                        activeKey === navKey
                          ? 'bg-surface-hover ring-1 ring-accent-primary/40'
                          : 'hover:bg-surface-hover',
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <Settings className="mt-0.5 h-4 w-4 shrink-0 text-content-secondary" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-content-main">
                            <HighlightedText text={entry.title} terms={highlightTerms} />
                          </p>
                          <p className="truncate text-xs text-content-secondary">
                            {entry.subtitle}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface-secondary/60 px-4 py-2.5 text-xs text-content-muted">
          <span>
            {searchResult
              ? `${searchResult.totalTasks} tasks · ${searchResult.durationMs}ms`
              : 'Offline Structured Search'}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Kbd>Ctrl</Kbd>+<Kbd>Enter</Kbd> Full View
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>Ctrl</Kbd>+<Kbd>S</Kbd> Save Filter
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
