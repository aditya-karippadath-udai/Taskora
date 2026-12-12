import {Fragment} from 'react';
import {useLocation, useNavigate} from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  ChevronRight,
  Command,
  Keyboard,
  Laptop,
  Moon,
  PanelRight,
  Pause,
  Play,
  Plus,
  Redo2,
  Search,
  Settings,
  Sun,
  Undo2,
  User,
} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {IconButton} from '@/components/ui/icon-button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {Kbd} from '@/components/common/kbd';
import {useNavigationStore} from '@/stores/navigationStore';
import {useCommandPaletteStore} from '@/stores/commandPaletteStore';
import {useSearchStore} from '@/stores/searchStore';
import {useShortcutStore} from '@/stores/shortcutStore';
import {useUIStore} from '@/stores/uiStore';
import {useThemeStore} from '@/stores/themeStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useReminderStore} from '@/features/reminders/stores/reminderStore';
import {useUndoStore} from '@/features/undo/stores/undoStore';
import {performRedoWithFeedback, performUndoWithFeedback} from '@/features/undo/utils/undoToast';
import {resolveQuickAddContextFromLocation} from '@/utils/quickAddContext';
import {cn} from '@/utils/cn';

function formatTriggerPreview(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function TopBar() {
  const navigate = useNavigate();
  const location = useLocation();

  const pageTitle = useNavigationStore((state) => state.pageTitle);
  const breadcrumbs = useNavigationStore((state) => state.breadcrumbs);
  const historyIndex = useNavigationStore((state) => state.historyIndex);
  const historyLength = useNavigationStore((state) => state.historyStack.length);
  const goBack = useNavigationStore((state) => state.goBack);
  const goForward = useNavigationStore((state) => state.goForward);

  const openPalette = useCommandPaletteStore((state) => state.openPalette);
  const openSearch = useSearchStore((state) => state.openSearch);
  const getComboLabel = useShortcutStore((state) => state.getComboLabel);
  const openQuickAdd = useUIStore((state) => state.openQuickAdd);
  const openShortcuts = useUIStore((state) => state.openShortcuts);

  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);

  const isDetailsOpen = useDetailsPanelStore((state) => state.isOpen);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);
  const openDetailsPanel = useDetailsPanelStore((state) => state.openPanel);
  const closeDetailsPanel = useDetailsPanelStore((state) => state.closePanel);
  const allTasks = useTaskStore((state) => state.allTasks);
  const projects = useProjectStore((state) => state.projects);
  const labels = useLabelStore((state) => state.labels);

  const undoStack = useUndoStore((state) => state.undoStack);
  const redoStack = useUndoStore((state) => state.redoStack);
  const canUndo = undoStack.length > 0;
  const canRedo = redoStack.length > 0;

  const reminderSettings = useReminderStore((state) => state.settings);
  const upcomingReminders = useReminderStore((state) => state.upcoming);
  const activeAlerts = useReminderStore((state) => state.activeAlerts);
  const pauseNotifications = useReminderStore((state) => state.pauseNotifications);
  const resumeNotifications = useReminderStore((state) => state.resumeNotifications);

  const isPaused = Boolean(reminderSettings?.notificationsPaused);
  const alertBadgeCount = activeAlerts.length + upcomingReminders.length;

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < historyLength - 1;

  const paletteShortcut = getComboLabel('command-palette');
  const searchShortcut = getComboLabel('global-search');
  const undoShortcut = getComboLabel('undo');
  const redoShortcut = getComboLabel('redo');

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

  const handleTogglePauseReminders = async () => {
    try {
      if (isPaused) {
        await resumeNotifications();
        toast.success('Notifications resumed');
      } else {
        await pauseNotifications(60);
        toast.success('Notifications paused for 1 hour');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update notification status.');
    }
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border-default bg-surface-sidebar/80 px-5 backdrop-blur-xs">
      {/* Left: History Back/Forward + Page Title & Breadcrumbs */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className="flex items-center gap-0.5 shrink-0"
          role="group"
          aria-label="Navigation history"
        >
          <IconButton
            label="Go back"
            size="sm"
            disabled={!canGoBack}
            onClick={() => goBack(navigate)}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton
            label="Go forward"
            size="sm"
            disabled={!canGoForward}
            onClick={() => goForward(navigate)}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </IconButton>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-display text-base font-semibold tracking-tight text-content-main truncate">
              {pageTitle}
            </span>
          </div>

          {breadcrumbs.length > 0 && (
            <nav
              aria-label="Breadcrumb"
              className="hidden items-center gap-1 text-xs text-content-muted sm:flex"
            >
              {breadcrumbs.map((crumb, index) => (
                <Fragment key={`${crumb.label}-${index}`}>
                  {index > 0 && <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />}
                  {crumb.path ? (
                    <button
                      type="button"
                      onClick={() => navigate(crumb.path!)}
                      className="hover:text-content-main transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span className="truncate text-content-secondary">{crumb.label}</span>
                  )}
                </Fragment>
              ))}
            </nav>
          )}
        </div>
      </div>

      {/* Right: Workspace Utilities */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Undo / Redo Buttons */}
        <div
          className="hidden lg:flex items-center gap-0.5 mr-0.5"
          role="group"
          aria-label="Undo and redo"
        >
          <IconButton
            label={
              canUndo
                ? `Undo: ${undoStack[undoStack.length - 1]?.label ?? 'last action'} (${undoShortcut})`
                : `Nothing to undo (${undoShortcut})`
            }
            size="sm"
            disabled={!canUndo}
            onClick={() => void performUndoWithFeedback()}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton
            label={
              canRedo
                ? `Redo: ${redoStack[redoStack.length - 1]?.label ?? 'action'} (${redoShortcut})`
                : `Nothing to redo (${redoShortcut})`
            }
            size="sm"
            disabled={!canRedo}
            onClick={() => void performRedoWithFeedback()}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </IconButton>
        </div>

        {/* Command Palette Trigger */}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => openPalette()}
          aria-label={`Open Command Palette (${paletteShortcut})`}
          className="gap-2 text-content-secondary hover:text-content-main whitespace-nowrap shrink-0"
        >
          <Command className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden xl:inline">Commands</span>
          <Kbd className="hidden sm:inline-flex">{paletteShortcut}</Kbd>
        </Button>

        {/* Global Search Trigger */}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => openSearch()}
          aria-label={`Open Global Search (${searchShortcut})`}
          className="gap-2 text-content-secondary hover:text-content-main whitespace-nowrap shrink-0"
        >
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden md:inline">Search</span>
          <Kbd className="hidden lg:inline-flex">{searchShortcut}</Kbd>
        </Button>

        {/* Contextual Quick Add Button */}
        <Button
          variant="primary"
          size="sm"
          onClick={handleContextualQuickAdd}
          className="whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">Quick Add</span>
        </Button>

        {/* Details Panel Toggle */}
        <IconButton
          label={isDetailsOpen ? 'Close details panel' : 'Open details panel'}
          variant={isDetailsOpen ? 'subtle' : 'ghost'}
          onClick={() => {
            if (isDetailsOpen) {
              closeDetailsPanel();
            } else if (allTasks.length > 0) {
              openTaskPanel(allTasks[0]);
            } else {
              openDetailsPanel();
            }
          }}
        >
          <PanelRight className="h-4 w-4" />
        </IconButton>

        {/* Real Notification Center Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              label={
                isPaused
                  ? 'Notifications (Paused)'
                  : alertBadgeCount > 0
                    ? `Notifications (${alertBadgeCount} active or upcoming)`
                    : 'Notifications'
              }
              variant="ghost"
              className="relative"
            >
              {isPaused ? (
                <BellOff className="h-4 w-4 text-status-warning" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
              {!isPaused && alertBadgeCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-accent-primary"
                />
              )}
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <DropdownMenuLabel className="flex items-center justify-between gap-2">
              <span>Notifications</span>
              <span
                className={cn(
                  'font-mono text-[11px] font-medium tabular-nums',
                  isPaused ? 'text-status-warning' : 'text-accent-secondary',
                )}
              >
                {isPaused ? 'Paused' : `${upcomingReminders.length} scheduled`}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />

            <div className="max-h-64 overflow-y-auto px-1.5 py-1 space-y-1">
              {activeAlerts.length === 0 && upcomingReminders.length === 0 ? (
                <p className="px-2 py-3 text-xs text-content-secondary">
                  No upcoming task reminders scheduled. Add reminders inside any task or via natural
                  language (e.g. &ldquo;remind me 15m before&rdquo;).
                </p>
              ) : (
                <>
                  {activeAlerts.map((alert) => (
                    <button
                      key={`active-${alert.reminder.id}-${alert.deliveredAt}`}
                      type="button"
                      onClick={() => {
                        const match = allTasks.find((t) => t.id === alert.taskId);
                        if (match) openTaskPanel(match);
                      }}
                      className="flex w-full flex-col gap-0.5 rounded-md border border-status-warning/30 bg-status-warning-subtle/40 px-2.5 py-2 text-left hover:bg-surface-hover transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-content-main truncate">
                        {alert.notificationTitle}
                      </span>
                      <span className="text-[11px] text-content-secondary truncate">
                        {alert.notificationBody}
                      </span>
                    </button>
                  ))}

                  {upcomingReminders.slice(0, 5).map((item) => (
                    <button
                      key={item.reminder.id}
                      type="button"
                      onClick={() => {
                        const match = allTasks.find((t) => t.id === item.reminder.taskId);
                        if (match) {
                          openTaskPanel(match);
                        } else {
                          navigate('/today');
                        }
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-surface-hover transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-medium text-content-main truncate">
                        {item.taskTitle}
                      </span>
                      <span className="font-mono text-[11px] text-content-muted tabular-nums shrink-0">
                        {formatTriggerPreview(item.reminder.triggerAt)}
                      </span>
                    </button>
                  ))}
                </>
              )}
            </div>

            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void handleTogglePauseReminders()}>
              {isPaused ? (
                <>
                  <Play className="h-3.5 w-3.5 text-accent-secondary" />
                  <span>Resume Notifications</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 text-status-warning" />
                  <span>Pause Reminders for 1 Hour</span>
                </>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate('/settings?tab=notifications')}>
              <Settings className="h-3.5 w-3.5 text-content-secondary" />
              <span>Notification Settings</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Workspace Profile & Theme Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Workspace profile menu"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border-default bg-surface-secondary text-content-secondary hover:bg-surface-hover hover:text-content-main transition-colors cursor-pointer shrink-0"
            >
              <User className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <div className="flex flex-col">
                <span className="text-sm font-medium text-content-main">Local Workspace</span>
                <span className="text-xs font-normal text-content-muted">
                  Offline-first desktop profile
                </span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setTheme('light')}>
              <Sun className="h-4 w-4 text-content-secondary" />
              <span className="flex-1">Light Theme</span>
              {theme === 'light' && <span className="text-xs text-accent-primary">Active</span>}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setTheme('dark')}>
              <Moon className="h-4 w-4 text-content-secondary" />
              <span className="flex-1">Dark Theme</span>
              {theme === 'dark' && <span className="text-xs text-accent-primary">Active</span>}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setTheme('system')}>
              <Laptop className="h-4 w-4 text-content-secondary" />
              <span className="flex-1">System Theme</span>
              {theme === 'system' && <span className="text-xs text-accent-primary">Active</span>}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={openShortcuts}>
              <Keyboard className="h-4 w-4 text-content-secondary" />
              <span>Keyboard Shortcuts</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate('/settings')}>
              <Settings className="h-4 w-4 text-content-secondary" />
              <span>Settings</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
