import {useEffect, useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {toast} from 'sonner';
import {
  BarChart3,
  Bell,
  Database,
  Info,
  Keyboard,
  Laptop,
  Maximize2,
  Minimize2,
  Monitor,
  MonitorCog,
  Moon,
  Palette,
  RotateCcw,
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
import {ShortcutSettingsSection} from '@/features/settings/components/ShortcutSettingsSection';
import {DiagnosticsSection} from '@/features/settings/components/DiagnosticsSection';
import {BackupRestorePage} from '@/features/data-management/pages/BackupRestorePage';
import {ImportPage} from '@/features/data-management/pages/ImportPage';
import {ExportPage} from '@/features/data-management/pages/ExportPage';
import {desktopService} from '@/features/reminders/services/desktopService';
import {desktopWindowService} from '@/features/desktop/services/desktopWindowService';
import type {
  UpdateWindowPreferencesInput,
  WindowPreferences,
} from '@/features/desktop/types/desktop';
import {useReminderStore} from '@/features/reminders/stores/reminderStore';
import type {NotificationCloseBehavior} from '@/features/reminders/types/notification';
import {useThemeStore} from '@/stores/themeStore';
import {useSidebarStore} from '@/stores/sidebarStore';
import {
  useUIStore,
  type AppFontSize,
  type TaskRowSpacing,
  type WorkspaceDensity,
} from '@/stores/uiStore';
import type {ThemeMode} from '@/types/theme';
import {APP_IDENTIFIER, APP_NAME, APP_PHASE, APP_VERSION} from '@/utils/constants';
import {cn} from '@/utils/cn';
import {isTauriRuntime} from '@/services/tauri';

type SettingsTab =
  | 'appearance'
  | 'general'
  | 'shortcuts'
  | 'notifications'
  | 'search'
  | 'productivity'
  | 'data'
  | 'about';

const VALID_TABS: SettingsTab[] = [
  'appearance',
  'general',
  'shortcuts',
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

  const density = useUIStore((state) => state.density);
  const setDensity = useUIStore((state) => state.setDensity);
  const rowSpacing = useUIStore((state) => state.rowSpacing);
  const setRowSpacing = useUIStore((state) => state.setRowSpacing);
  const fontSize = useUIStore((state) => state.fontSize);
  const setFontSize = useUIStore((state) => state.setFontSize);
  const reducedMotion = useUIStore((state) => state.reducedMotion);
  const setReducedMotion = useUIStore((state) => state.setReducedMotion);
  const sidebarWidth = useUIStore((state) => state.sidebarWidth);
  const setSidebarWidth = useUIStore((state) => state.setSidebarWidth);

  const reminderSettings = useReminderStore((state) => state.settings);
  const loadReminderSettings = useReminderStore((state) => state.loadSettings);
  const updateReminderSettings = useReminderStore((state) => state.updateSettings);
  const desktopCapabilities = useReminderStore((state) => state.desktopCapabilities);
  const autostartStatus = useReminderStore((state) => state.autostartStatus);
  const loadDesktopStatus = useReminderStore((state) => state.loadDesktopStatus);
  const setAutostart = useReminderStore((state) => state.setAutostart);

  const [autostartBusy, setAutostartBusy] = useState(false);
  const [windowPrefs, setWindowPrefs] = useState<WindowPreferences | null>(null);
  const [windowPrefsBusy, setWindowPrefsBusy] = useState(false);

  useEffect(() => {
    if (activeTab === 'general') {
      if (!reminderSettings) {
        void loadReminderSettings();
      }
      if (!desktopCapabilities || !autostartStatus) {
        void loadDesktopStatus();
      }
      void desktopWindowService
        .getWindowPreferences()
        .then(setWindowPrefs)
        .catch(() => undefined);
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
      await Promise.all([
        updateReminderSettings({closeBehavior: value as NotificationCloseBehavior}),
        desktopWindowService
          .updateWindowPreferences({closeToTray: value === 'minimize_to_tray'})
          .then(setWindowPrefs),
      ]);
      toast.success(
        value === 'minimize_to_tray'
          ? 'Window close will minimize Taskora to the system tray'
          : 'Window close will exit Taskora',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update close behavior.');
    }
  };

  const handleUpdateWindowPref = async (input: UpdateWindowPreferencesInput) => {
    setWindowPrefsBusy(true);
    try {
      const updated = await desktopWindowService.updateWindowPreferences(input);
      setWindowPrefs(updated);
      if (input.closeToTray !== undefined) {
        await updateReminderSettings({
          closeBehavior: input.closeToTray ? 'minimize_to_tray' : 'exit',
        });
      }
      toast.success('Window behavior preference saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update window preference.');
    } finally {
      setWindowPrefsBusy(false);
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
        description="Configure appearance, window behavior, keyboard shortcuts, reminders, and system diagnostics."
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
          <TabsTrigger value="shortcuts" className="gap-1.5">
            <Keyboard className="h-3.5 w-3.5" />
            Shortcuts
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-1.5">
            <Bell className="h-3.5 w-3.5" />
            Notifications
          </TabsTrigger>
          <TabsTrigger value="search" className="gap-1.5">
            <Search className="h-3.5 w-3.5" />
            Search &amp; Filters
          </TabsTrigger>
          <TabsTrigger value="productivity" className="gap-1.5">
            <BarChart3 className="h-3.5 w-3.5" />
            Productivity
          </TabsTrigger>
          <TabsTrigger value="data" className="gap-1.5">
            <Database className="h-3.5 w-3.5" />
            Data &amp; Storage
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
                Select your preferred color theme. Applied prior to first paint so there is zero
                startup flicker.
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
              <CardTitle>Layout, Typography &amp; Accessibility</CardTitle>
              <CardDescription>
                Tailor workspace density, task row spacing, font size, sidebar width, and motion
                sensitivity.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border-subtle pt-0">
              <SettingRow
                title="Workspace Density"
                description="Choose comfortable spacing or compact high-density workspace controls."
                control={
                  <Select
                    value={density}
                    onValueChange={(value) => {
                      setDensity(value as WorkspaceDensity);
                      toast.success(`Density set to ${value}`);
                    }}
                  >
                    <SelectTrigger className="w-44" aria-label="Workspace Density">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="comfortable">Comfortable</SelectItem>
                      <SelectItem value="compact">Compact</SelectItem>
                    </SelectContent>
                  </Select>
                }
              />

              <SettingRow
                title="Task Row Spacing"
                description="Adjust vertical padding and breathing room between tasks in lists."
                control={
                  <Select
                    value={rowSpacing}
                    onValueChange={(value) => {
                      setRowSpacing(value as TaskRowSpacing);
                      toast.success(`Task row spacing set to ${value}`);
                    }}
                  >
                    <SelectTrigger className="w-44" aria-label="Task Row Spacing">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="compact">Compact</SelectItem>
                      <SelectItem value="default">Default</SelectItem>
                      <SelectItem value="relaxed">Relaxed</SelectItem>
                    </SelectContent>
                  </Select>
                }
              />

              <SettingRow
                title="Interface Font Size"
                description="Scale typography across views, menus, and task metadata for comfortable reading."
                control={
                  <Select
                    value={fontSize}
                    onValueChange={(value) => {
                      setFontSize(value as AppFontSize);
                      toast.success(`Font size set to ${value}`);
                    }}
                  >
                    <SelectTrigger className="w-44" aria-label="Interface Font Size">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="small">Small</SelectItem>
                      <SelectItem value="medium">Medium (Default)</SelectItem>
                      <SelectItem value="large">Large</SelectItem>
                    </SelectContent>
                  </Select>
                }
              />

              <SettingRow
                title="Sidebar Width"
                description="Drag the sidebar divider or adjust width between 220px and 340px."
                statusText={`${sidebarWidth}px`}
                control={
                  <div className="flex items-center gap-2.5">
                    <input
                      type="range"
                      min={220}
                      max={340}
                      step={4}
                      value={sidebarWidth}
                      aria-label="Sidebar Width"
                      onChange={(e) => setSidebarWidth(Number(e.target.value))}
                      className="w-32 accent-accent-primary cursor-pointer"
                    />
                    <span className="font-mono text-xs text-content-main tabular-nums w-11 text-right">
                      {sidebarWidth}px
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={sidebarWidth === 260}
                      onClick={() => setSidebarWidth(260)}
                      title="Reset sidebar width to 260px"
                      className="h-7 px-2"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                }
              />

              <SettingRow
                title="Reduce Motion"
                description="Disable UI transition and animation effects across dialogs, menus, and panels."
                control={
                  <Switch
                    checked={reducedMotion}
                    onCheckedChange={(checked) => {
                      setReducedMotion(checked);
                      toast.success(checked ? 'Reduced motion enabled' : 'Reduced motion disabled');
                    }}
                    aria-label="Reduce Motion"
                  />
                }
              />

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
            </CardContent>
          </Card>
        </TabsContent>

        {/* General */}
        <TabsContent value="general" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Monitor className="h-4 w-4 text-accent-primary" />
                Desktop Window Behavior
              </CardTitle>
              <CardDescription>
                Control how Taskora restores window geometry, handles minimize/close actions, and
                confirms exits on Ubuntu Linux and Windows.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border-subtle pt-0">
              <SettingRow
                title="Remember Window Position & Size"
                description="Restore your previous window bounds on launch, automatically rescuing off-screen windows if monitors change."
                control={
                  <Switch
                    checked={windowPrefs?.rememberWindowPosition ?? true}
                    disabled={windowPrefsBusy}
                    onCheckedChange={(checked) =>
                      void handleUpdateWindowPref({rememberWindowPosition: checked})
                    }
                    aria-label="Remember Window Position and Size"
                  />
                }
              />
              <SettingRow
                title="Start Maximized"
                description="Open the desktop window maximized on startup."
                control={
                  <Switch
                    checked={windowPrefs?.startMaximized ?? false}
                    disabled={windowPrefsBusy}
                    onCheckedChange={(checked) =>
                      void handleUpdateWindowPref({startMaximized: checked})
                    }
                    aria-label="Start Maximized"
                  />
                }
              />
              <SettingRow
                title="Start Minimized to Tray"
                description="Launch silently in the background system tray without flashing the main window."
                control={
                  <Switch
                    checked={windowPrefs?.startMinimized ?? false}
                    disabled={windowPrefsBusy}
                    onCheckedChange={(checked) =>
                      void handleUpdateWindowPref({startMinimized: checked})
                    }
                    aria-label="Start Minimized to Tray"
                  />
                }
              />
              <SettingRow
                title="Minimize to System Tray"
                description="Hide the window to the tray when minimizing instead of keeping it in the taskbar."
                control={
                  <Switch
                    checked={windowPrefs?.minimizeToTray ?? false}
                    disabled={windowPrefsBusy}
                    onCheckedChange={(checked) =>
                      void handleUpdateWindowPref({minimizeToTray: checked})
                    }
                    aria-label="Minimize to System Tray"
                  />
                }
              />
              <SettingRow
                title="Confirm Before Exit"
                description="Show a confirmation dialog before exiting when closing the application window."
                control={
                  <Switch
                    checked={windowPrefs?.confirmBeforeExit ?? false}
                    disabled={windowPrefsBusy}
                    onCheckedChange={(checked) =>
                      void handleUpdateWindowPref({confirmBeforeExit: checked})
                    }
                    aria-label="Confirm Before Exit"
                  />
                }
              />
              <SettingRow
                title="Window Controls"
                description="Test desktop window minimize or maximize behavior directly."
                control={
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!isTauriRuntime()}
                      onClick={() => void desktopWindowService.minimizeWindow()}
                    >
                      <Minimize2 className="h-3.5 w-3.5" />
                      Minimize
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!isTauriRuntime()}
                      onClick={() => void desktopWindowService.toggleMaximizeWindow()}
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      Toggle Maximize
                    </Button>
                  </div>
                }
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Desktop Startup &amp; System Tray</CardTitle>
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
                      value={
                        windowPrefs
                          ? windowPrefs.closeToTray
                            ? 'minimize_to_tray'
                            : 'exit'
                          : (reminderSettings?.closeBehavior ?? 'minimize_to_tray')
                      }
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

        {/* Keyboard Shortcuts */}
        <TabsContent value="shortcuts" className="space-y-6">
          <ShortcutSettingsSection />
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
              <DiagnosticsSection />
            </TabsContent>
          </Tabs>
        </TabsContent>

        {/* About */}
        <TabsContent value="about">
          <Card>
            <CardHeader>
              <CardTitle>About {APP_NAME}</CardTitle>
              <CardDescription>
                Cross-platform local-first desktop productivity workspace for Ubuntu Linux, Windows
                10, and Windows 11.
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
                  <span className="text-content-secondary">Privacy Architecture</span>
                  <span className="text-xs text-content-main">
                    100% offline local SQLite storage · Zero cloud accounts or telemetry
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <span className="text-content-secondary">Supported Desktop Platforms</span>
                  <span className="text-xs text-content-main">
                    Ubuntu Linux 24.04+ · Windows 10 · Windows 11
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
