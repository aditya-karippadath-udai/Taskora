import {useEffect, useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {toast} from 'sonner';
import {Bell, Database, Info, Laptop, Moon, Palette, RefreshCw, Settings2, Sun} from 'lucide-react';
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
import {useThemeStore} from '@/stores/themeStore';
import {useSidebarStore} from '@/stores/sidebarStore';
import {useUIStore} from '@/stores/uiStore';
import {useBackendHealth} from '@/hooks/useBackendHealth';
import type {ThemeMode} from '@/types/theme';
import {APP_IDENTIFIER, APP_NAME, APP_PHASE, APP_VERSION} from '@/utils/constants';
import {cn} from '@/utils/cn';

type SettingsTab = 'appearance' | 'general' | 'notifications' | 'data' | 'about';

const VALID_TABS: SettingsTab[] = ['appearance', 'general', 'notifications', 'data', 'about'];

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

  const {
    health,
    isLoading: isHealthLoading,
    error: healthError,
    refresh: refreshHealth,
  } = useBackendHealth();

  const handleTabChange = (value: string) => {
    const nextTab = value as SettingsTab;
    setActiveTab(nextTab);
    setSearchParams({tab: nextTab}, {replace: true});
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
        description="Configure appearance, workspace preferences, and desktop storage diagnostics."
        meta="Preferences marked as not implemented are scoped for subsequent development phases"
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
                statusText="Phase 1 UI preference"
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
        <TabsContent value="general">
          <Card>
            <CardHeader>
              <CardTitle>General Desktop Preferences</CardTitle>
              <CardDescription>
                Desktop startup, tray behavior, and localization controls are planned for later
                phases and are shown here as disabled placeholders.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border-subtle pt-0">
              <SettingRow
                title="Application Language"
                description="Choose the display language for Taskora menus and dates."
                statusText="Not implemented · Planned for later phase"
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
              <SettingRow
                title="Launch on System Startup"
                description="Automatically open Taskora when signing into Ubuntu or Windows."
                statusText="Not implemented · Planned for later phase"
                control={<Switch disabled checked={false} aria-label="Launch on System Startup" />}
              />
              <SettingRow
                title="Minimize to System Tray"
                description="Keep Taskora accessible from the desktop notification tray when closed."
                statusText="Not implemented · Planned for later phase"
                control={<Switch disabled checked={false} aria-label="Minimize to System Tray" />}
              />
              <SettingRow
                title="Default Startup View"
                description="Choose which section opens when Taskora launches."
                statusText="Not implemented · Planned for later phase"
                control={
                  <Select disabled defaultValue="dashboard">
                    <SelectTrigger className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dashboard">Dashboard</SelectItem>
                    </SelectContent>
                  </Select>
                }
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notifications */}
        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle>Notifications & Reminders</CardTitle>
              <CardDescription>
                Native desktop notifications and task reminder schedules will be implemented in a
                future phase.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border-subtle pt-0">
              <SettingRow
                title="Enable Desktop Notifications"
                description="Display native OS alerts for upcoming due dates and scheduled tasks."
                statusText="Not implemented · Planned for Phase 3"
                control={
                  <Switch disabled checked={false} aria-label="Enable Desktop Notifications" />
                }
              />
              <SettingRow
                title="Notification Sound"
                description="Play a subtle chime when desktop reminders trigger."
                statusText="Not implemented · Planned for Phase 3"
                control={
                  <Select disabled defaultValue="none">
                    <SelectTrigger className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Default (Chime)</SelectItem>
                    </SelectContent>
                  </Select>
                }
              />
              <SettingRow
                title="Default Reminder Lead Time"
                description="How early to notify before a scheduled due time."
                statusText="Not implemented · Planned for Phase 3"
                control={
                  <Select disabled defaultValue="15m">
                    <SelectTrigger className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15m">15 minutes before</SelectItem>
                    </SelectContent>
                  </Select>
                }
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Data & Storage */}
        <TabsContent value="data" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <CardTitle>Local SQLite Database Foundation</CardTitle>
                <CardDescription>
                  Status returned from the Rust backend health check and OS-specific data directory
                  resolver.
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

          <Card>
            <CardHeader>
              <CardTitle>Backup & Export</CardTitle>
              <CardDescription>
                Automated database snapshots and portable JSON/CSV exports arrive after task schemas
                are introduced in Phase 2.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border-subtle pt-0">
              <SettingRow
                title="Automatic Local Backups"
                description="Periodically archive SQLite snapshots inside the application data folder."
                statusText="Not implemented · Planned for Phase 2"
                control={<Switch disabled checked={false} aria-label="Automatic Local Backups" />}
              />
              <SettingRow
                title="Export Workspace Data"
                description="Generate a portable backup of tasks, projects, and labels."
                statusText="Not implemented · Planned for Phase 2"
                control={
                  <Button variant="secondary" size="sm" disabled>
                    Export (Phase 2)
                  </Button>
                }
              />
            </CardContent>
          </Card>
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
