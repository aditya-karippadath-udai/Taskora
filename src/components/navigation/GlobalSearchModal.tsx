import {useMemo} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  Layers,
  Settings,
  SlidersHorizontal,
  Star,
  Tag,
} from 'lucide-react';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {SearchInput} from '@/components/ui/search-input';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {Kbd} from '@/components/common/kbd';
import {useSearchStore, type SearchCategory} from '@/stores/searchStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {DEMO_PROJECTS, DEMO_TODAY_TASKS, DEMO_UPCOMING_TASKS} from '@/services/demoData';
import type {SampleTask} from '@/types/sample';

interface SearchResultEntry {
  id: string;
  category: Exclude<SearchCategory, 'all'>;
  title: string;
  subtitle: string;
  meta: string;
  action: () => void;
}

const CATEGORY_TABS: {id: SearchCategory; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'tasks', label: 'Tasks'},
  {id: 'projects', label: 'Projects'},
  {id: 'labels', label: 'Labels'},
  {id: 'settings', label: 'Settings'},
];

export function GlobalSearchModal() {
  const navigate = useNavigate();
  const isOpen = useSearchStore((state) => state.isOpen);
  const query = useSearchStore((state) => state.query);
  const activeCategory = useSearchStore((state) => state.activeCategory);
  const closeSearch = useSearchStore((state) => state.closeSearch);
  const setQuery = useSearchStore((state) => state.setQuery);
  const setActiveCategory = useSearchStore((state) => state.setActiveCategory);
  const openPanel = useDetailsPanelStore((state) => state.openPanel);

  const allEntries = useMemo<SearchResultEntry[]>(() => {
    const sampleTasks: SampleTask[] = [...DEMO_TODAY_TASKS, ...DEMO_UPCOMING_TASKS];
    const uniqueLabels = Array.from(new Set(sampleTasks.flatMap((task) => task.labels)));

    const taskEntries: SearchResultEntry[] = sampleTasks.map((task) => ({
      id: `search-task-${task.id}`,
      category: 'tasks',
      title: task.title,
      subtitle: `${task.project} · ${task.dueLabel}`,
      meta: 'Sample Preview',
      action: () => {
        openPanel(task);
        closeSearch();
      },
    }));

    const projectEntries: SearchResultEntry[] = DEMO_PROJECTS.map((project) => ({
      id: `search-project-${project.id}`,
      category: 'projects',
      title: project.name,
      subtitle: project.description,
      meta: 'Sample Project',
      action: () => {
        navigate('/projects');
        closeSearch();
      },
    }));

    const labelEntries: SearchResultEntry[] = uniqueLabels.map((label) => ({
      id: `search-label-${label}`,
      category: 'labels',
      title: label,
      subtitle: 'Filter and label foundation preview',
      meta: 'Sample Label',
      action: () => {
        navigate('/filters');
        closeSearch();
      },
    }));

    const settingsEntries: SearchResultEntry[] = [
      {
        id: 'search-settings-appearance',
        category: 'settings',
        title: 'Appearance & Theme',
        subtitle: 'Dark mode, light mode, system theme detection, and sidebar layout',
        meta: 'Settings',
        action: () => {
          navigate('/settings?tab=appearance');
          closeSearch();
        },
      },
      {
        id: 'search-settings-data',
        category: 'settings',
        title: 'Data & Storage',
        subtitle: 'SQLite database path and Tauri desktop health diagnostics',
        meta: 'Settings',
        action: () => {
          navigate('/settings?tab=data');
          closeSearch();
        },
      },
      {
        id: 'search-settings-about',
        category: 'settings',
        title: 'About Taskora',
        subtitle: 'Application version, stack summary, and licensing',
        meta: 'Settings',
        action: () => {
          navigate('/settings?tab=about');
          closeSearch();
        },
      },
    ];

    return [...taskEntries, ...projectEntries, ...labelEntries, ...settingsEntries];
  }, [closeSearch, navigate, openPanel]);

  const filteredEntries = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return allEntries.filter((entry) => {
      const categoryMatches = activeCategory === 'all' || entry.category === activeCategory;
      if (!categoryMatches) {
        return false;
      }
      if (!normalized) {
        return true;
      }
      return (
        entry.title.toLowerCase().includes(normalized) ||
        entry.subtitle.toLowerCase().includes(normalized)
      );
    });
  }, [activeCategory, allEntries, query]);

  const quickNavLinks = useMemo(
    () => [
      {label: 'Dashboard', path: '/', icon: LayoutDashboard},
      {label: 'Inbox', path: '/inbox', icon: Inbox},
      {label: 'Today', path: '/today', icon: CalendarDays},
      {label: 'Upcoming', path: '/upcoming', icon: CalendarRange},
      {label: 'Anytime', path: '/anytime', icon: Layers},
      {label: 'Completed', path: '/completed', icon: CheckCircle2},
      {label: 'Projects', path: '/projects', icon: FolderKanban},
      {label: 'Favorites', path: '/favorites', icon: Star},
      {label: 'Filters', path: '/filters', icon: SlidersHorizontal},
      {label: 'Settings', path: '/settings', icon: Settings},
    ],
    [],
  );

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
            placeholder="Search navigation, settings, or sample preview entries..."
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

            <span className="hidden text-xs text-content-muted whitespace-nowrap sm:inline">
              SQLite full-text indexing arrives in Phase 2
            </span>
          </div>
        </div>

        <div className="max-h-96 overflow-y-auto p-3 space-y-4">
          {query.trim().length === 0 && activeCategory === 'all' && (
            <div>
              <p className="px-2 pb-1.5 text-xs font-medium text-content-muted">Quick Navigation</p>
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                {quickNavLinks.slice(0, 6).map((item) => {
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

          <div>
            <p className="px-2 pb-1.5 text-xs font-medium text-content-muted">
              {activeCategory === 'all'
                ? 'Workspace & Sample Index'
                : `${CATEGORY_TABS.find((t) => t.id === activeCategory)?.label ?? ''} Results`}
            </p>

            {filteredEntries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border-default px-4 py-8 text-center">
                <p className="text-sm font-medium text-content-main">No matching entries</p>
                <p className="mt-1 text-xs text-content-secondary">
                  Try another search phrase or switch search categories. Full task search will query
                  SQLite in Phase 2.
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                {filteredEntries.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={entry.action}
                    className="flex w-full items-center justify-between gap-4 rounded-md px-3 py-2.5 text-left hover:bg-surface-hover transition-colors cursor-pointer"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      {entry.category === 'labels' && (
                        <Tag className="mt-0.5 h-4 w-4 text-content-muted shrink-0" />
                      )}
                      {entry.category === 'projects' && (
                        <FolderKanban className="mt-0.5 h-4 w-4 text-accent-primary shrink-0" />
                      )}
                      {entry.category === 'settings' && (
                        <Settings className="mt-0.5 h-4 w-4 text-content-secondary shrink-0" />
                      )}
                      {entry.category === 'tasks' && (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 text-content-muted shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-content-main">
                          {entry.title}
                        </p>
                        <p className="truncate text-xs text-content-secondary">{entry.subtitle}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-content-muted whitespace-nowrap">
                      {entry.meta}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border-subtle bg-surface-secondary/60 px-4 py-2.5 text-xs text-content-muted">
          <span>Phase 1 Search Foundation</span>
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
