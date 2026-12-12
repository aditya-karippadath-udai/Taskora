import {useEffect, useMemo, useRef, useState} from 'react';
import {useLocation, useNavigate} from 'react-router-dom';
import {toast} from 'sonner';
import {
  Activity,
  BarChart3,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Command,
  Database,
  Download,
  Edit3,
  Flag,
  FolderInput,
  FolderKanban,
  Inbox,
  Keyboard,
  Laptop,
  Layers,
  LayoutDashboard,
  Moon,
  PieChart,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Star,
  Stethoscope,
  Sun,
  Tag,
  Target,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {SearchInput} from '@/components/ui/search-input';
import {Kbd} from '@/components/common/kbd';
import {useCommandPaletteStore} from '@/stores/commandPaletteStore';
import {useSearchStore} from '@/stores/searchStore';
import {useUIStore} from '@/stores/uiStore';
import {useThemeStore} from '@/stores/themeStore';
import {useShortcutStore} from '@/stores/shortcutStore';
import {useSelectionStore} from '@/stores/selectionStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useFilterStore} from '@/features/filters/stores/filterStore';
import {useUndoStore} from '@/features/undo/stores/undoStore';
import {
  performRedoWithFeedback,
  performUndoWithFeedback,
  toastWithUndo,
} from '@/features/undo/utils/undoToast';
import {backupService} from '@/features/data-management/services/backupService';
import {resolveQuickAddContextFromLocation} from '@/utils/quickAddContext';
import {addDaysLocalYmd, getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

type CommandCategory = 'all' | 'navigation' | 'tasks' | 'actions';

interface PaletteCommand {
  id: string;
  title: string;
  subtitle?: string;
  category: Exclude<CommandCategory, 'all'>;
  keywords: string[];
  shortcut?: string[];
  icon: typeof Command;
  disabled?: boolean;
  run: () => void | Promise<void>;
}

const CATEGORY_TABS: Array<{id: CommandCategory; label: string}> = [
  {id: 'all', label: 'All'},
  {id: 'navigation', label: 'Navigation'},
  {id: 'tasks', label: 'Task Actions'},
  {id: 'actions', label: 'App Actions'},
];

export function CommandPaletteModal() {
  const navigate = useNavigate();
  const location = useLocation();

  const isOpen = useCommandPaletteStore((s) => s.isOpen);
  const query = useCommandPaletteStore((s) => s.query);
  const recentCommandIds = useCommandPaletteStore((s) => s.recentCommandIds);
  const closePalette = useCommandPaletteStore((s) => s.closePalette);
  const setQuery = useCommandPaletteStore((s) => s.setQuery);
  const recordRecentCommand = useCommandPaletteStore((s) => s.recordRecentCommand);

  const openSearch = useSearchStore((s) => s.openSearch);
  const openQuickAdd = useUIStore((s) => s.openQuickAdd);
  const openTaskEditor = useUIStore((s) => s.openTaskEditor);
  const openAddProject = useUIStore((s) => s.openAddProject);
  const openShortcuts = useUIStore((s) => s.openShortcuts);
  const openFocusedQuickAction = useUIStore((s) => s.openFocusedQuickAction);
  const density = useUIStore((s) => s.density);
  const setDensity = useUIStore((s) => s.setDensity);

  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);

  const getKeys = useShortcutStore((s) => s.getKeys);

  const focusedTaskId = useSelectionStore((s) => s.focusedTaskId);
  const selectedTask = useDetailsPanelStore((s) => s.selectedTask);
  const allTasks = useTaskStore((s) => s.allTasks);
  const completeTask = useTaskStore((s) => s.completeTask);
  const reopenTask = useTaskStore((s) => s.reopenTask);
  const updateTask = useTaskStore((s) => s.updateTask);
  const deleteTask = useTaskStore((s) => s.deleteTask);

  const projects = useProjectStore((s) => s.projects);
  const labels = useLabelStore((s) => s.labels);
  const filters = useFilterStore((s) => s.filters);
  const openBuilder = useFilterStore((s) => s.openBuilder);

  const undoCount = useUndoStore((s) => s.undoStack.length);
  const redoCount = useUndoStore((s) => s.redoStack.length);
  const nextUndoLabel = useUndoStore((s) => s.undoStack[s.undoStack.length - 1]?.label ?? null);
  const nextRedoLabel = useUndoStore((s) => s.redoStack[s.redoStack.length - 1]?.label ?? null);

  const [categoryTab, setCategoryTab] = useState<CommandCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const activeTask = useMemo(() => {
    const id = focusedTaskId ?? selectedTask?.id ?? null;
    if (!id) return null;
    return allTasks.find((t) => t.id === id && !t.deletedAt) ?? null;
  }, [focusedTaskId, selectedTask, allTasks]);

  useEffect(() => {
    if (isOpen) {
      setCategoryTab('all');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const commands = useMemo<PaletteCommand[]>(() => {
    const navItems: PaletteCommand[] = [
      {
        id: 'nav:dashboard',
        title: 'Go to Dashboard',
        subtitle: 'Overview & daily summary',
        category: 'navigation',
        keywords: ['dashboard', 'home', 'overview'],
        icon: LayoutDashboard,
        run: () => navigate('/'),
      },
      {
        id: 'nav:inbox',
        title: 'Go to Inbox',
        subtitle: 'Unassigned tasks',
        category: 'navigation',
        keywords: ['inbox', 'triage'],
        shortcut: getKeys('nav-inbox'),
        icon: Inbox,
        run: () => navigate('/inbox'),
      },
      {
        id: 'nav:today',
        title: 'Go to Today',
        subtitle: 'Due today and overdue tasks',
        category: 'navigation',
        keywords: ['today', 'due'],
        shortcut: getKeys('nav-today'),
        icon: CalendarDays,
        run: () => navigate('/today'),
      },
      {
        id: 'nav:upcoming',
        title: 'Go to Upcoming',
        subtitle: '7-day & calendar schedule',
        category: 'navigation',
        keywords: ['upcoming', 'schedule', 'calendar'],
        shortcut: getKeys('nav-upcoming'),
        icon: CalendarRange,
        run: () => navigate('/upcoming'),
      },
      {
        id: 'nav:anytime',
        title: 'Go to Anytime',
        subtitle: 'All active tasks',
        category: 'navigation',
        keywords: ['anytime', 'backlog', 'all tasks'],
        shortcut: getKeys('nav-anytime'),
        icon: Layers,
        run: () => navigate('/anytime'),
      },
      {
        id: 'nav:completed',
        title: 'Go to Completed & Trash',
        subtitle: 'Completed history and deleted tasks',
        category: 'navigation',
        keywords: ['completed', 'trash', 'archive', 'done'],
        icon: CheckCircle2,
        run: () => navigate('/completed'),
      },
      {
        id: 'nav:projects',
        title: 'Go to Projects',
        subtitle: 'Browse and organize projects',
        category: 'navigation',
        keywords: ['projects', 'folders'],
        icon: FolderKanban,
        run: () => navigate('/projects'),
      },
      {
        id: 'nav:labels',
        title: 'Go to Labels',
        subtitle: 'Manage task labels',
        category: 'navigation',
        keywords: ['labels', 'tags'],
        icon: Tag,
        run: () => navigate('/labels'),
      },
      {
        id: 'nav:favorites',
        title: 'Go to Favorites',
        subtitle: 'Pinned projects and filters',
        category: 'navigation',
        keywords: ['favorites', 'starred', 'pinned'],
        icon: Star,
        run: () => navigate('/favorites'),
      },
      {
        id: 'nav:filters',
        title: 'Go to Filters',
        subtitle: 'Smart & custom views',
        category: 'navigation',
        keywords: ['filters', 'views', 'saved'],
        icon: SlidersHorizontal,
        run: () => navigate('/filters'),
      },
      {
        id: 'nav:productivity',
        title: 'Go to Productivity Analytics',
        subtitle: 'Completion trends and insights',
        category: 'navigation',
        keywords: ['analytics', 'productivity', 'stats', 'charts'],
        icon: BarChart3,
        run: () => navigate('/productivity'),
      },
      {
        id: 'nav:goals',
        title: 'Go to Productivity Goals',
        subtitle: 'Daily, weekly, and project targets',
        category: 'navigation',
        keywords: ['goals', 'targets', 'streaks'],
        icon: Target,
        run: () => navigate('/productivity/goals'),
      },
      {
        id: 'nav:activity',
        title: 'Go to Activity History',
        subtitle: 'Completion and activity log',
        category: 'navigation',
        keywords: ['activity', 'history'],
        icon: Activity,
        run: () => navigate('/productivity/activity'),
      },
      {
        id: 'nav:project-analytics',
        title: 'Go to Project Analytics',
        subtitle: 'Cross-project comparison',
        category: 'navigation',
        keywords: ['project analytics', 'comparison'],
        icon: PieChart,
        run: () => navigate('/productivity/projects'),
      },
      {
        id: 'nav:backup',
        title: 'Go to Backup & Restore',
        subtitle: 'Manage local backups and snapshots',
        category: 'navigation',
        keywords: ['backup', 'restore', 'snapshot'],
        icon: Database,
        run: () => navigate('/data-management'),
      },
      {
        id: 'nav:settings',
        title: 'Open Settings',
        subtitle: 'Theme, shortcuts, window behavior, diagnostics',
        category: 'navigation',
        keywords: ['settings', 'preferences', 'config'],
        shortcut: getKeys('nav-settings'),
        icon: Settings,
        run: () => navigate('/settings'),
      },
      {
        id: 'nav:diagnostics',
        title: 'Open System Diagnostics',
        subtitle: 'Database health, logs, and diagnostic export',
        category: 'navigation',
        keywords: ['diagnostics', 'health', 'logs', 'sqlite'],
        icon: Stethoscope,
        run: () => navigate('/settings?tab=data'),
      },
      ...projects.slice(0, 12).map((project): PaletteCommand => ({
        id: `nav:project:${project.id}`,
        title: `Open Project: ${project.name}`,
        subtitle: `${Math.max(0, project.taskCount - project.completedTaskCount)} open tasks`,
        category: 'navigation',
        keywords: ['project', project.name.toLowerCase()],
        icon: FolderKanban,
        run: () => navigate(`/projects/${project.id}`),
      })),
      ...filters.slice(0, 8).map((filter): PaletteCommand => ({
        id: `nav:filter:${filter.id}`,
        title: `Open Filter: ${filter.name}`,
        subtitle: filter.description ?? 'Custom filter view',
        category: 'navigation',
        keywords: ['filter', filter.name.toLowerCase()],
        icon: SlidersHorizontal,
        run: () => navigate(`/filters/${filter.id}`),
      })),
    ];

    const taskItems: PaletteCommand[] = [
      {
        id: 'task:quick-add',
        title: 'Create New Task (Quick Add)',
        subtitle: 'Natural language or traditional task entry',
        category: 'tasks',
        keywords: ['create', 'add', 'new task', 'quick add'],
        shortcut: getKeys('quick-add'),
        icon: Plus,
        run: () => {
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
        },
      },
    ];

    if (activeTask) {
      const isDone = activeTask.status === 'completed';
      taskItems.push(
        {
          id: 'task:toggle-complete',
          title: isDone ? `Reopen "${activeTask.title}"` : `Complete "${activeTask.title}"`,
          subtitle: 'Focused task status',
          category: 'tasks',
          keywords: ['complete', 'done', 'reopen', activeTask.title.toLowerCase()],
          shortcut: getKeys('task-toggle'),
          icon: isDone ? RotateCcw : CheckCircle2,
          run: async () => {
            if (isDone) {
              await reopenTask(activeTask.id);
              toastWithUndo(`Reopened "${activeTask.title}"`);
            } else {
              await completeTask(activeTask.id);
              toastWithUndo(`Completed "${activeTask.title}"`);
            }
          },
        },
        {
          id: 'task:edit',
          title: `Edit "${activeTask.title}"`,
          subtitle: 'Open full task editor',
          category: 'tasks',
          keywords: ['edit', 'modify', activeTask.title.toLowerCase()],
          shortcut: getKeys('task-edit'),
          icon: Edit3,
          run: () => openTaskEditor(activeTask),
        },
        {
          id: 'task:priority',
          title: `Set Priority for "${activeTask.title}"`,
          subtitle: `Currently P${activeTask.priority}`,
          category: 'tasks',
          keywords: ['priority', 'p1', 'p2', 'p3', 'p4'],
          shortcut: getKeys('task-priority'),
          icon: Flag,
          run: () => openFocusedQuickAction(activeTask.id, 'priority'),
        },
        {
          id: 'task:due-today',
          title: `Schedule "${activeTask.title}" for Today`,
          subtitle: getLocalTodayYmd(),
          category: 'tasks',
          keywords: ['today', 'schedule', 'due date'],
          icon: CalendarDays,
          run: async () => {
            const today = getLocalTodayYmd();
            await updateTask({id: activeTask.id, dueDate: today});
            toastWithUndo(`Scheduled "${activeTask.title}" for Today`);
          },
        },
        {
          id: 'task:due-tomorrow',
          title: `Schedule "${activeTask.title}" for Tomorrow`,
          subtitle: addDaysLocalYmd(1),
          category: 'tasks',
          keywords: ['tomorrow', 'schedule', 'due date'],
          shortcut: getKeys('task-due-date'),
          icon: CalendarDays,
          run: async () => {
            const tomorrow = addDaysLocalYmd(1);
            await updateTask({id: activeTask.id, dueDate: tomorrow});
            toastWithUndo(`Scheduled "${activeTask.title}" for Tomorrow`);
          },
        },
        {
          id: 'task:favorite',
          title: activeTask.isFavorite
            ? `Unfavorite "${activeTask.title}"`
            : `Favorite "${activeTask.title}"`,
          subtitle: 'Toggle star status',
          category: 'tasks',
          keywords: ['favorite', 'star', 'pin'],
          shortcut: getKeys('task-favorite'),
          icon: Star,
          run: async () => {
            await updateTask({id: activeTask.id, isFavorite: !activeTask.isFavorite});
            toastWithUndo(activeTask.isFavorite ? 'Removed from favorites' : 'Marked as favorite');
          },
        },
        {
          id: 'task:labels',
          title: `Assign Labels to "${activeTask.title}"`,
          subtitle: 'Toggle task labels',
          category: 'tasks',
          keywords: ['label', 'tag'],
          shortcut: getKeys('task-label'),
          icon: Tag,
          run: () => openFocusedQuickAction(activeTask.id, 'labels'),
        },
        {
          id: 'task:delete',
          title: `Move "${activeTask.title}" to Trash`,
          subtitle: 'Soft-delete task (undoable)',
          category: 'tasks',
          keywords: ['delete', 'trash', 'remove'],
          shortcut: getKeys('task-delete'),
          icon: Trash2,
          run: async () => {
            await deleteTask(activeTask.id);
            toastWithUndo(`Moved "${activeTask.title}" to Trash`);
          },
        },
      );
    }

    const appActions: PaletteCommand[] = [
      {
        id: 'app:global-search',
        title: 'Open Global Search',
        subtitle: 'Search tasks, projects, sections, labels & operators',
        category: 'actions',
        keywords: ['search', 'find', 'query', 'operators'],
        shortcut: getKeys('global-search'),
        icon: Search,
        run: () => openSearch(query.trim()),
      },
      {
        id: 'app:undo',
        title: nextUndoLabel ? `Undo: ${nextUndoLabel}` : 'Undo Last Action',
        subtitle:
          undoCount > 0 ? `${undoCount} reversible action(s) in history` : 'No actions to undo',
        category: 'actions',
        keywords: ['undo', 'revert'],
        shortcut: getKeys('undo'),
        icon: Undo2,
        disabled: undoCount === 0,
        run: () => performUndoWithFeedback(),
      },
      {
        id: 'app:redo',
        title: nextRedoLabel ? `Redo: ${nextRedoLabel}` : 'Redo Action',
        subtitle: redoCount > 0 ? `${redoCount} action(s) ready to redo` : 'No actions to redo',
        category: 'actions',
        keywords: ['redo'],
        shortcut: getKeys('redo'),
        icon: Redo2,
        disabled: redoCount === 0,
        run: () => performRedoWithFeedback(),
      },
      {
        id: 'app:create-project',
        title: 'Create New Project',
        subtitle: 'Organize tasks under a new project',
        category: 'actions',
        keywords: ['new project', 'create project'],
        icon: FolderInput,
        run: () => openAddProject(),
      },
      {
        id: 'app:create-filter',
        title: 'Create Custom Filter',
        subtitle: 'Build a reusable multi-condition task view',
        category: 'actions',
        keywords: ['filter', 'create filter', 'smart view'],
        shortcut: getKeys('open-filter-builder'),
        icon: SlidersHorizontal,
        run: () => openBuilder(),
      },
      {
        id: 'app:theme-toggle',
        title:
          theme === 'dark'
            ? 'Switch Theme to Light Mode'
            : theme === 'light'
              ? 'Switch Theme to System Mode'
              : 'Switch Theme to Dark Mode',
        subtitle: `Current theme: ${theme}`,
        category: 'actions',
        keywords: ['theme', 'dark', 'light', 'system', 'appearance'],
        icon: theme === 'dark' ? Sun : theme === 'light' ? Laptop : Moon,
        run: () => {
          const next = theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark';
          setTheme(next);
          toast.success(`Theme switched to ${next}`);
        },
      },
      {
        id: 'app:density-toggle',
        title:
          density === 'compact' ? 'Switch to Comfortable Density' : 'Switch to Compact Density',
        subtitle: `Current density: ${density}`,
        category: 'actions',
        keywords: ['density', 'compact', 'comfortable', 'spacing'],
        icon: Layers,
        run: () => {
          const next = density === 'compact' ? 'comfortable' : 'compact';
          setDensity(next);
          toast.success(`Workspace density set to ${next}`);
        },
      },
      {
        id: 'app:backup-now',
        title: 'Create Full Backup Now',
        subtitle: 'Snapshot local SQLite database and settings',
        category: 'actions',
        keywords: ['backup', 'snapshot', 'save'],
        icon: Database,
        run: async () => {
          const record = await backupService.createBackup({
            backupType: 'full',
            notes: 'Created from Command Palette',
          });
          toast.success(`Backup created: ${record.fileName}`);
        },
      },
      {
        id: 'app:import-data',
        title: 'Import Tasks or Projects',
        subtitle: 'JSON, CSV, Todoist CSV, or iCalendar (.ics)',
        category: 'actions',
        keywords: ['import', 'csv', 'ics', 'todoist'],
        icon: Upload,
        run: () => navigate('/data-management/import'),
      },
      {
        id: 'app:export-data',
        title: 'Export Tasks or Projects',
        subtitle: 'Export to JSON, CSV, Markdown, or Calendar (.ics)',
        category: 'actions',
        keywords: ['export', 'csv', 'markdown', 'json', 'ical'],
        icon: Download,
        run: () => navigate('/data-management/export'),
      },
      {
        id: 'app:shortcuts-help',
        title: 'View Keyboard Shortcuts',
        subtitle: 'Open help & shortcut reference',
        category: 'actions',
        keywords: ['shortcuts', 'hotkeys', 'help', 'keyboard'],
        icon: Keyboard,
        run: () => openShortcuts(),
      },
    ];

    return [...taskItems, ...navItems, ...appActions];
  }, [
    navigate,
    getKeys,
    projects,
    filters,
    activeTask,
    location.pathname,
    location.search,
    labels,
    openQuickAdd,
    openTaskEditor,
    openFocusedQuickAction,
    completeTask,
    reopenTask,
    updateTask,
    deleteTask,
    openSearch,
    query,
    nextUndoLabel,
    nextRedoLabel,
    undoCount,
    redoCount,
    openAddProject,
    openBuilder,
    theme,
    setTheme,
    density,
    setDensity,
    openShortcuts,
  ]);

  const filteredCommands = useMemo(() => {
    const clean = query.trim().toLowerCase();
    const byTab =
      categoryTab === 'all' ? commands : commands.filter((c) => c.category === categoryTab);

    if (!clean) {
      if (categoryTab !== 'all' || recentCommandIds.length === 0) {
        return byTab;
      }
      const recentSet = new Set(recentCommandIds);
      const recentList = recentCommandIds
        .map((id) => byTab.find((c) => c.id === id))
        .filter((c): c is PaletteCommand => Boolean(c));
      const rest = byTab.filter((c) => !recentSet.has(c.id));
      return [...recentList, ...rest];
    }

    const terms = clean.split(/\s+/).filter(Boolean);
    return byTab.filter((cmd) => {
      const haystack = `${cmd.title} ${cmd.subtitle ?? ''} ${cmd.keywords.join(' ')}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }, [commands, query, categoryTab, recentCommandIds]);

  const recentCount = useMemo(() => {
    if (query.trim() || categoryTab !== 'all') return 0;
    return recentCommandIds.filter((id) => commands.some((c) => c.id === id)).length;
  }, [query, categoryTab, recentCommandIds, commands]);

  useEffect(() => {
    if (activeIndex >= filteredCommands.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, filteredCommands.length]);

  useEffect(() => {
    const active = filteredCommands[activeIndex];
    if (active) {
      itemRefs.current[active.id]?.scrollIntoView({block: 'nearest'});
    }
  }, [activeIndex, filteredCommands]);

  const executeCommand = (cmd: PaletteCommand) => {
    if (cmd.disabled) return;
    recordRecentCommand(cmd.id);
    closePalette();
    void cmd.run();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      const idx = CATEGORY_TABS.findIndex((t) => t.id === categoryTab);
      const next = CATEGORY_TABS[(idx + 1) % CATEGORY_TABS.length];
      setCategoryTab(next.id);
      setActiveIndex(0);
      return;
    }

    if (event.key === 'ArrowDown') {
      if (filteredCommands.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredCommands.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      if (filteredCommands.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
      return;
    }

    if (event.key === 'Enter') {
      const selected = filteredCommands[activeIndex];
      if (selected && !selected.disabled) {
        event.preventDefault();
        executeCommand(selected);
      } else if (query.trim()) {
        event.preventDefault();
        closePalette();
        openSearch(query.trim());
      }
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) closePalette();
      }}
    >
      <DialogContent className="max-w-2xl p-0 gap-0 overflow-hidden" hideCloseButton>
        <DialogHeader className="sr-only">
          <DialogTitle>Command Palette</DialogTitle>
        </DialogHeader>

        <div className="border-b border-border-default p-3.5 space-y-2.5">
          <SearchInput
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            onClear={() => {
              setQuery('');
              setActiveIndex(0);
            }}
            placeholder="Type a command, view, project, or action..."
            rightSlot={<Kbd>Esc</Kbd>}
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1" role="tablist" aria-label="Command categories">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={categoryTab === tab.id}
                  onClick={() => {
                    setCategoryTab(tab.id);
                    setActiveIndex(0);
                  }}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                    categoryTab === tab.id
                      ? 'bg-surface-active text-accent-primary'
                      : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="hidden sm:inline text-[11px] text-content-muted">
              Tab to switch category · ↑↓ Navigate · Enter Run
            </span>
          </div>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-1">
          {filteredCommands.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-default px-4 py-8 text-center space-y-2">
              <p className="text-sm font-medium text-content-main">
                No matching commands for &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-content-secondary">
                Press Enter to search tasks, descriptions, and filters in Global Search.
              </p>
              <button
                type="button"
                onClick={() => {
                  const q = query.trim();
                  closePalette();
                  openSearch(q);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent-primary px-3 py-1.5 text-xs font-medium text-accent-primary-foreground hover:bg-accent-primary-hover cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
                Search Tasks for &ldquo;{query.trim()}&rdquo;
              </button>
            </div>
          ) : (
            filteredCommands.map((cmd, idx) => {
              const Icon = cmd.icon;
              const isHighlighted = idx === activeIndex;
              const showRecentHeader = recentCount > 0 && idx === 0;
              const showAllHeader = recentCount > 0 && idx === recentCount;

              return (
                <div key={cmd.id}>
                  {showRecentHeader && (
                    <p className="px-2.5 pt-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                      Recent Commands
                    </p>
                  )}
                  {showAllHeader && (
                    <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                      All Commands
                    </p>
                  )}
                  <button
                    ref={(node) => {
                      itemRefs.current[cmd.id] = node;
                    }}
                    type="button"
                    disabled={cmd.disabled}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => executeCommand(cmd)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors',
                      cmd.disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer',
                      isHighlighted && !cmd.disabled
                        ? 'bg-surface-hover ring-1 ring-accent-primary/40'
                        : 'hover:bg-surface-hover/70',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 text-content-secondary" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-content-main">
                          {cmd.title}
                        </p>
                        {cmd.subtitle && (
                          <p className="truncate text-xs text-content-secondary">{cmd.subtitle}</p>
                        )}
                      </div>
                    </div>

                    {cmd.shortcut && cmd.shortcut.length > 0 && (
                      <span className="inline-flex items-center gap-1 shrink-0">
                        {cmd.shortcut.map((k, kIdx) => (
                          <span
                            key={`${cmd.id}-${k}-${kIdx}`}
                            className="inline-flex items-center gap-1"
                          >
                            {kIdx > 0 && <span className="text-[11px] text-content-muted">+</span>}
                            <Kbd>{k}</Kbd>
                          </span>
                        ))}
                      </span>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
