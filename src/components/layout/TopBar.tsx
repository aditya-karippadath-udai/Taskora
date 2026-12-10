import {Fragment} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  Bell,
  ChevronRight,
  Keyboard,
  Laptop,
  Moon,
  PanelRight,
  Plus,
  Search,
  Settings,
  Sun,
  User,
} from 'lucide-react';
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
import {useSearchStore} from '@/stores/searchStore';
import {useUIStore} from '@/stores/uiStore';
import {useThemeStore} from '@/stores/themeStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';

export function TopBar() {
  const navigate = useNavigate();
  const pageTitle = useNavigationStore((state) => state.pageTitle);
  const breadcrumbs = useNavigationStore((state) => state.breadcrumbs);

  const openSearch = useSearchStore((state) => state.openSearch);
  const openQuickAdd = useUIStore((state) => state.openQuickAdd);
  const openShortcuts = useUIStore((state) => state.openShortcuts);

  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);

  const isDetailsOpen = useDetailsPanelStore((state) => state.isOpen);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);
  const openDetailsPanel = useDetailsPanelStore((state) => state.openPanel);
  const closeDetailsPanel = useDetailsPanelStore((state) => state.closePanel);
  const allTasks = useTaskStore((state) => state.allTasks);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border-default bg-surface-sidebar/80 px-5 backdrop-blur-xs">
      {/* Left: Page Title & Breadcrumbs */}
      <div className="flex min-w-0 items-center gap-3">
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
      <div className="flex items-center gap-2 shrink-0">
        {/* Global Search Trigger */}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => openSearch()}
          className="gap-2.5 text-content-secondary hover:text-content-main"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Search</span>
          <Kbd className="hidden sm:inline-flex">Ctrl+K</Kbd>
        </Button>

        {/* Quick Add Button */}
        <Button variant="primary" size="sm" onClick={() => openQuickAdd(null)}>
          <Plus className="h-3.5 w-3.5" />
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

        {/* Notifications Placeholder Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton label="Notifications" variant="ghost">
              <Bell className="h-4 w-4" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuLabel>Notifications</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <div className="px-2.5 py-3 text-xs leading-relaxed text-content-secondary">
              Desktop reminders and due-date notifications are planned for a later phase. No
              background alerts are active in Phase 1.
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate('/settings?tab=notifications')}>
              View Notification Settings
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User / Profile Placeholder Dropdown */}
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
