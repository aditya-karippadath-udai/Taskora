import {useEffect, useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {toast} from 'sonner';
import {
  BarChart3,
  Bell,
  Database,
  Info,
  Laptop,
  Minimize2,
  MonitorCog,
  Moon,
  Palette,
  RefreshCw,
  Search,
  Settings2,
  Sun,
} from 'lucide-react';
import {PageHeader} from '@/components/common/page-header';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {Switch} from '@/components/ui/switch';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {NotificationSettings} from '@/features/settings/components/NotificationSettings';
import {ReminderSettings} from '@/features/settings/components/ReminderSettings';
import {SearchFilterSettings} from '@/features/settings/components/SearchFilterSettings';
import {ProductivitySettings} from '@/features/settings/components/ProductivitySettings';
import {BackupRestorePage} from '@/features/data-management/pages/BackupRestorePage';
import {ImportPage} from '@/features/data-management/pages/ImportPage';
import {ExportPage} from '@/features/data-management/pages/ExportPage';
import {desktopService} from '@/features/reminders/services/desktopService';
import {useReminderStore} from '@/features/reminders/stores/reminderStore';
import type {NotificationCloseBehavior} from '@/features/reminders/types/notification';
import {useThemeStore} from '@/stores/themeStore';
import {useSidebarStore} from '@/stores/sidebarStore';
import {useUIStore} from '@/stores/uiStore';
import {useBackendHealth} from '@/hooks/useBackendHealth';
import type {ThemeMode} from '@/types/theme';
import {APP_IDENTIFIER, APP_NAME, APP_PHASE, APP_VERSION} from '@/utils/constants';
import {cn} from '@/utils/cn';

type SettingsTab =
  'appearance' | 'general' | 'notifications' | 'search' | 'productivity' | 'data' | 'about';

const VALID_TABS: SettingsTab[] = [
  'appearance',
  'general',
  'notifications',
  'search',
  'productivity',
  'data',
  'about',
];

function SettingRow({
  title,
  description,
  statusText,
  control,
}: {
  title: string;
  description: string;
  statusText?: string;
  control: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5 pr-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-content-main">{title}</p>
          {statusText && <span className="text-xs text-content-muted">· {statusText}</span>}
        </div>
        <p className="text-xs leading-relaxed text-content-secondary">{description}</p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<SettingsTab>(
    initialTab && VALID_TABS.includes(initialTab as SettingsTab)
      ? (initialTab as SettingsTab)
      : 'appearance',
  );

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab && VALID_TABS.includes(paramTab as SettingsTab)) {
      setActiveTab(paramTab as SettingsTab);
    }
  }, [searchParams]);

  const theme = useThemeStore((state) => state.theme);
  const resolvedTheme = useThemeStore((state) => state.resolvedTheme);
  const setTheme = useThemeStore((state) => state.setTheme);

  const isCollapsed = useSidebarStore((state) => state.isCollapsed);
  const setCollapsed = useSidebarStore((state) => state.setCollapsed);
  const isFavoritesExpanded = useSidebarStore((state) => state.isFavoritesExpanded);
  const toggleFavoritesExpanded = useSidebarStore((state) => state.toggleFavoritesExpanded);
  const isProjectsExpanded = useSidebarStore((state) => state.isProjectsExpanded);
  const toggleProjectsExpanded = useSidebarStore((state) => state.toggleProjectsExpanded);

  const compactMode = useUIStore((state) => state.compactMode);
  const setCompactMode = useUIStore((state) => state.setCompactMode);

  const reminderSettings = useReminderStore((state) => state.settings);
  const loadReminderSettings = useReminderStore((state) => state.loadSettings);
  const updateReminderSettings = useReminderStore((state) => state.updateSettings);
  const desktopCapabilities = useReminderStore((state) => state.desktopCapabilities);
  const autostartStatus = useReminderStore((state) => state.autostartStatus);
  const loadDesktopStatus = useReminderStore((state) => state.loadDesktopStatus);
  const setAutostart = useReminderStore((state) => state.setAutostart);

  const [autostartBusy, setAutostartBusy] = useState(false);

  const {
    health,
    isLoading: isHealthLoading,
    error: healthError,
    refresh: refreshHealth,
  } = useBackendHealth();

  useEffect(() => {
    if (activeTab === 'general') {
      if (!reminderSettings) {
        void loadReminderSettings();
      }
      if (!desktopCapabilities || !autostartStatus) {
        void loadDesktopStatus();
      }
    }
  }, [
    activeTab,
    reminderSettings,
    desktopCapabilities,
    autostartStatus,
    loadReminderSettings,
    loadDesktopStatus,
  ]);

  const handleTabChange = (value: string) => {
    const nextTab = value as SettingsTab;
    setActiveTab(nextTab);
    setSearchParams({tab: nextTab}, {replace: true});
  };

  const handleAutostartToggle = async (checked: boolean) => {
    setAutostartBusy(true);
    try {
      const status = await setAutostart(checked);
      toast.success(
        status.enabled ? 'Launch on system startup enabled' : 'Launch on system startup disabled',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update startup preference.');
    } finally {
      setAutostartBusy(false);
    }
  };

  const handleCloseBehaviorChange = async (value: string) => {
    try {
      await updateReminderSettings({closeBehavior: value as NotificationCloseBehavior});
      toast.success(
        value === 'minimize_to_tray'
          ? 'Window close will minimize Taskora to the system tray'
          : 'Window close will exit Taskora',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update close behavior.');
    }
  };

  const handleMinimizeToTray = async () => {
    try {
      await desktopService.minimizeToTray();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to minimize to tray.');
    }
  };

  const themeOptions: {id: ThemeMode; label: string; description: string; icon: typeof Sun}[] = [
    {
      id: 'light',
      label: 'Light',
      description: 'Crisp high-legibility daylight palette',
      icon: Sun,
    },
    {
      id: 'dark',
      label: 'Dark',
      description: 'Low-glare slate surfaces for deep focus',
      icon: Moon,
    },
    {
      id: 'system',
      label: 'System',
      description: `Follows OS preference (currently ${resolvedTheme})`,
      icon: Laptop,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Settings"
        description="Configure appearance, desktop integration, reminder schedules, and local storage diagnostics."
      />

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="flex w-full flex-wrap justify-start">
          <TabsTrigger value="appearance" className="gap-1.5">
            <Palette className="h-3.5 w-3.5" />
            Appearance
          </TabsTrigger>
          <TabsTrigger value="general" className="gap-1.5">
            <Settings2 className="h-3.5 w-3.5" />
            General
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-1.5">
            <Bell className="h-3.5 w-3.5" />
            Notifications
          </TabsTrigger>
          <TabsTrigger value="search" className="gap-1.5">
            <Search className="h-3.5 w-3.5" />
            Search & Filters
          </TabsTrigger>
          <TabsTrigger value="productivity" className="gap-1.5">
            <BarChart3 className="h-3.5 w-3.5" />
            Productivity
          </TabsTrigger>
          <TabsTrigger value="data" className="gap-1.5">
            <Database className="h-3.5 w-3.5" />
            Data & Storage
          </TabsTrigger>
          <TabsTrigger value="about" className="gap-1.5">
            <Info className="h-3.5 w-3.5" />
            About
          </TabsTrigger>
        </TabsList>

        {/* Appearance */}
        <TabsContent value="appearance" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Theme</CardTitle>
              <CardDescription>
                Select your preferred color theme. Your choice is saved locally and restored
                automatically on launch.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              {themeOptions.map((option) => {
                const Icon = option.icon;
                const isSelected = theme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      setTheme(option.id);
                      toast.success(`Theme switched to ${option.label}`);
                    }}
                    className={cn(
                      'flex flex-col items-start gap-2 rounded-lg border p-4 text-left transition-colors duration-150 cursor-pointer',
                      isSelected
                        ? 'border-accent-primary bg-surface-active'
                        : 'border-border-default bg-surface-secondary/40 hover:bg-surface-hover',
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon
                        className={cn(
                          'h-4 w-4',
                          isSelected ? 'text-accent-primary' : 'text-content-secondary',
                        )}
                      />
                      {isSelected && <Badge variant="primary">Active</Badge>}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-content-main">{option.label}</p>
                      <p className="mt-0.5 text-xs text-content-secondary">{option.description}</p>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sidebar & Workspace Density</CardTitle>
              <CardDescription>
                Control sidebar presentation and list spacing across the desktop shell.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border-subtle pt-0">
              <SettingRow
                title="Collapse Left Sidebar"
                description="Show compact navigation icons with hover tooltips to maximize workspace width."
                control={
                  <Switch
                    checked={isCollapsed}
                    onCheckedChange={(checked) => setCollapsed(checked)}
                    aria-label="Collapse Left Sidebar"
                  />
                }
              />
              <SettingRow
                title="Expand Favorites Section"
                description="Keep pinned projects and filters visible in the sidebar."
                control={
                  <Switch
                    checked={isFavoritesExpanded}
                    onCheckedChange={toggleFavoritesExpanded}
                    aria-label="Expand Favorites Section"
                  />
                }
              />
              <SettingRow
                title="Expand Projects Section"
                description="Keep the project list expanded in the sidebar navigation."
                control={
                  <Switch
                    checked={isProjectsExpanded}
                    onCheckedChange={toggleProjectsExpanded}
                    aria-label="Expand Projects Section"
                  />
                }
              />
              <SettingRow
                title="Compact Navigation Density"
                description="Reduce vertical padding on sidebar navigation items."
                control={
                  <Switch
                    checked={compactMode}
                    onCheckedChange={(checked) => setCompactMode(checked)}
                    aria-label="Compact Navigation Density"
                  />
                }
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* General */}
        <TabsContent value="general" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Desktop Startup & System Tray</CardTitle>
              <CardDescription>
                Configure background execution, tray behavior, and OS startup integration for Ubuntu
                Linux and Windows.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border-subtle pt-0">
              <SettingRow
                title="Launch on System Startup"
                description={
                  autostartStatus?.note ??
                  'Automatically start Taskora in the background when signing into Ubuntu or Windows.'
                }
                statusText={autostartStatus?.mechanism}
                control={
                  <Switch
                    checked={autostartStatus?.enabled ?? reminderSettings?.launchOnStartup ?? false}
                    disabled={autostartBusy}
                    onCheckedChange={(checked) => void handleAutostartToggle(checked)}
                    aria-label="Launch on System Startup"
                  />
                }
              />
              <SettingRow
                title="When Closing Taskora"
                description="Choose whether closing the window exits completely or keeps reminder scheduling alive in the system tray."
                control={
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={reminderSettings?.closeBehavior ?? 'minimize_to_tray'}
                      onValueChange={(value) => void handleCloseBehaviorChange(value)}
                    >
                      <SelectTrigger className="w-52" aria-label="When Closing Taskora">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="minimize_to_tray">Minimize to system tray</SelectItem>
                        <SelectItem value="exit">Exit application</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!desktopCapabilities?.traySupported}
                      onClick={() => void handleMinimizeToTray()}
                      title={
                        desktopCapabilities?.traySupported
                          ? 'Hide window to system tray'
                          : 'System tray requires the Tauri desktop runtime'
                      }
                    >
                      <Minimize2 className="h-3.5 w-3.5 mr-1" />
                      Minimize to Tray
                    </Button>
                  </div>
                }
              />
              <SettingRow
                title="Application Language"
                description="Display language for Taskora menus, shortcuts, and natural-language parsing."
                statusText="English (US) default"
                control={
                  <Select disabled defaultValue="en-US">
                    <SelectTrigger className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en-US">English (US)</SelectItem>
                    </SelectContent>
                  </Select>
                }
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MonitorCog className="h-4 w-4 text-accent-primary" />
                Platform Desktop Capabilities
              </CardTitle>
              <CardDescription>
                Runtime capability report for system tray, close-to-tray, autostart, single-instance
                focus, and OS notifications.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!desktopCapabilities ? (
                <LoadingIndicator label="Detecting desktop capabilities..." />
              ) : (
                <>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="flex items-center justify-between rounded-lg border border-border-default bg-surface-secondary/40 px-3 py-2.5 text-xs">
                      <span className="text-content-secondary">Platform</span>
                      <span className="font-medium capitalize text-content-main">
                        {desktopCapabilities.platform}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-border-default bg-surface-secondary/40 px-3 py-2.5 text-xs">
                      <span className="text-content-secondary">System Tray</span>
                      <Badge variant={desktopCapabilities.traySupported ? 'success' : 'neutral'}>
                        {desktopCapabilities.traySupported ? 'Supported' : 'Desktop Only'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-border-default bg-surface-secondary/40 px-3 py-2.5 text-xs">
                      <span className="text-content-secondary">Close to Tray</span>
                      <Badge
                        variant={desktopCapabilities.closeToTraySupported ? 'success' : 'neutral'}
                      >
                        {desktopCapabilities.closeToTraySupported ? 'Supported' : 'Desktop Only'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-border-default bg-surface-secondary/40 px-3 py-2.5 text-xs">
                      <span className="text-content-secondary">Autostart</span>
                      <Badge
                        variant={desktopCapabilities.autostartSupported ? 'success' : 'neutral'}
                      >
                        {desktopCapabilities.autostartSupported ? 'Supported' : 'Desktop Only'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-border-default bg-surface-secondary/40 px-3 py-2.5 text-xs">
                      <span className="text-content-secondary">Single Instance</span>
                      <Badge
                        variant={
                          desktopCapabilities.singleInstanceSupported ? 'success' : 'neutral'
                        }
                      >
                        {desktopCapabilities.singleInstanceSupported ? 'Active' : 'Desktop Only'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-border-default bg-surface-secondary/40 px-3 py-2.5 text-xs">
                      <span className="text-content-secondary">In-App Action Banner</span>
                      <Badge variant="success">Active</Badge>
                    </div>
                  </div>

                  {desktopCapabilities.notes.length > 0 && (
                    <ul className="space-y-1.5 rounded-lg border border-border-default bg-surface-secondary/30 p-3 text-xs leading-relaxed text-content-secondary">
                      {desktopCapabilities.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notifications */}
        <TabsContent value="notifications" className="space-y-6">
          <NotificationSettings />
          <ReminderSettings />
        </TabsContent>

        {/* Search & Filters */}
        <TabsContent value="search" className="space-y-6">
          <SearchFilterSettings />
        </TabsContent>

        {/* Productivity & Goals */}
        <TabsContent value="productivity" className="space-y-6">
          <ProductivitySettings />
        </TabsContent>

        {/* Data & Storage */}
        <TabsContent value="data" className="space-y-6">
          <Tabs defaultValue="backup">
            <TabsList>
              <TabsTrigger value="backup">Backup &amp; Restore</TabsTrigger>
              <TabsTrigger value="import">Import</TabsTrigger>
              <TabsTrigger value="export">Export</TabsTrigger>
              <TabsTrigger value="diagnostics">Diagnostics</TabsTrigger>
            </TabsList>

            <TabsContent value="backup" className="pt-4">
              <BackupRestorePage embedded />
            </TabsContent>

            <TabsContent value="import" className="pt-4">
              <ImportPage embedded />
            </TabsContent>

            <TabsContent value="export" className="pt-4">
              <ExportPage embedded />
            </TabsContent>

            <TabsContent value="diagnostics" className="pt-4 space-y-6">
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle>Local SQLite Database Foundation</CardTitle>
                    <CardDescription>
                      Status returned from the Rust backend health check and OS-specific data
                      directory resolver.
                    </CardDescription>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void refreshHealth()}
                    disabled={isHealthLoading}
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', isHealthLoading && 'animate-spin')} />
                    Refresh Diagnostics
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                  {isHealthLoading ? (
                    <LoadingIndicator label="Checking backend status..." />
                  ) : healthError ? (
                    <div className="rounded-lg border border-status-danger/30 bg-status-danger-subtle p-4 text-sm text-status-danger">
                      {healthError}
                    </div>
                  ) : (
                    health && (
                      <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-secondary/40">
                        <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                          <span className="text-content-secondary">Runtime Environment</span>
                          <span className="font-medium text-content-main">{health.platform}</span>
                        </div>
                        <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                          <span className="text-content-secondary">SQLite Connection</span>
                          <Badge variant={health.sqliteInitialized ? 'success' : 'neutral'}>
                            {health.sqliteInitialized ? 'Initialized' : 'Desktop Runtime Only'}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                          <span className="text-content-secondary">Schema Version</span>
                          <span className="font-mono text-xs text-content-main tabular-nums">
                            v{health.schemaVersion || 9}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                          <span className="text-content-secondary shrink-0">Database Location</span>
                          <span className="font-mono text-xs text-content-main break-all sm:text-right">
                            {health.databasePath}
                          </span>
                        </div>
                        <div className="px-4 py-3 text-xs leading-relaxed text-content-secondary">
                          {health.message}
                        </div>
                      </div>
                    )
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </TabsContent>

        {/* About */}
        <TabsContent value="about">
          <Card>
            <CardHeader>
              <CardTitle>About {APP_NAME}</CardTitle>
              <CardDescription>
                Cross-platform desktop productivity workspace designed for Ubuntu Linux, Windows 10,
                and Windows 11.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-secondary/40">
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <span className="text-content-secondary">Application</span>
                  <span className="font-medium text-content-main">{APP_NAME}</span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <span className="text-content-secondary">Version</span>
                  <span className="font-mono text-content-main tabular-nums">
                    {APP_VERSION} ({APP_PHASE})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <span className="text-content-secondary">Desktop Identifier</span>
                  <span className="font-mono text-xs text-content-main">{APP_IDENTIFIER}</span>
                </div>
                <div className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-content-secondary">Technology Stack</span>
                  <span className="text-xs text-content-main sm:text-right">
                    React 19 · TypeScript · Tailwind CSS · Zustand · React Router · Tauri v2 · Rust
                    · SQLite
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <span className="text-content-secondary">Source Repository</span>
                  <span className="text-xs text-content-muted">
                    Repository link placeholder (local project)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <span className="text-content-secondary">License</span>
                  <span className="text-xs text-content-secondary">
                    MIT / Apache-2.0 (Placeholder)
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
