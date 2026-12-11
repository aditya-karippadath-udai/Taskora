import {toast} from 'sonner';
import {
  ArchiveRestore,
  Clock,
  Download,
  FolderOpen,
  HardDrive,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {formatBytes} from '@/features/data-management/components/BackupHistoryTable';
import {backupService} from '@/features/data-management/services/backupService';
import {isTauriRuntime} from '@/services/tauri';
import type {
  BackupDiagnosticsInfo,
  BackupFrequency,
  BackupRecord,
  BackupRetentionPolicy,
  BackupSettings,
  CleanupBackupsResult,
  UpdateBackupSettingsInput,
} from '@/features/data-management/types/backup';

interface BackupOverviewProps {
  backups: BackupRecord[];
  settings: BackupSettings | null;
  diagnostics: BackupDiagnosticsInfo | null;
  onOpenCreate: () => void;
  onOpenRestore: () => void;
  onOpenImport?: () => void;
  onOpenExport?: () => void;
  onUpdateSettings: (input: UpdateBackupSettingsInput) => Promise<BackupSettings>;
  onRunScheduledNow: () => Promise<boolean>;
  onCleanupOldBackups: () => Promise<CleanupBackupsResult>;
}

export function BackupOverview({
  backups,
  settings,
  diagnostics,
  onOpenCreate,
  onOpenRestore,
  onOpenImport,
  onOpenExport,
  onUpdateSettings,
  onRunScheduledNow,
  onCleanupOldBackups,
}: BackupOverviewProps) {
  const validCount = backups.filter(
    (b) => b.status === 'validated' || b.status === 'completed',
  ).length;

  const handleBrowseAutoDir = async () => {
    const dir = await backupService.pickBackupDirectory();
    if (dir) {
      await onUpdateSettings({destinationDir: dir});
      toast.success('Updated automatic backup folder.');
    }
  };

  const handleCleanup = async () => {
    const res = await onCleanupOldBackups();
    toast.success(
      res.deletedCount > 0
        ? `Cleaned up ${res.deletedCount} older backup(s) (${formatBytes(res.freedBytes)} freed).`
        : 'All backups are already within your retention policy.',
    );
  };

  const handleRunNow = async () => {
    const ran = await onRunScheduledNow();
    toast.success(
      ran
        ? 'Automatic scheduled backup completed and verified.'
        : 'Automatic backup is either disabled or not due yet.',
    );
  };

  return (
    <div className="space-y-5">
      {/* Quick Action Strip & KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-surface-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-content-secondary">
              <span>Verified Backups</span>
              <ShieldCheck className="h-4 w-4 text-accent-secondary" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-content-main tabular-nums">
              {validCount}
            </p>
            <p className="mt-1 text-xs text-content-muted">
              {diagnostics ? formatBytes(diagnostics.totalBackupsSizeBytes) : 'Local archive store'}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-surface-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-content-secondary">
              <span>Last Backup</span>
              <Clock className="h-4 w-4 text-accent-primary" />
            </div>
            <p className="mt-2 text-sm font-semibold text-content-main">
              {settings?.lastBackupAt
                ? new Date(settings.lastBackupAt).toLocaleString()
                : 'No backup yet'}
            </p>
            <p className="mt-1 text-xs text-content-muted capitalize">
              Status: {settings?.lastBackupStatus ?? 'pending'}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-surface-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-content-secondary">
              <span>Database Footprint</span>
              <HardDrive className="h-4 w-4 text-content-secondary" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-content-main tabular-nums">
              {diagnostics ? formatBytes(diagnostics.databaseSizeBytes) : '—'}
            </p>
            <p className="mt-1 text-xs text-content-muted font-mono">
              Schema v{diagnostics?.schemaVersion ?? 9} · {diagnostics?.walMode ?? 'WAL'}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-surface-card">
          <CardContent className="flex h-full flex-col justify-between gap-2 p-4">
            <Button type="button" onClick={onOpenCreate} className="w-full justify-center">
              <Plus className="h-4 w-4" />
              Create Backup Now
            </Button>
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenRestore}
                className="justify-center"
              >
                <ArchiveRestore className="h-3.5 w-3.5" />
                Restore
              </Button>
              {onOpenExport && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onOpenExport}
                  className="justify-center"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                </Button>
              )}
            </div>
            {onOpenImport && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onOpenImport}
                className="w-full justify-center"
              >
                <Upload className="h-3.5 w-3.5" />
                Import Tasks (JSON / CSV / Todoist / .ics)
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Automatic Scheduled Backup Policy */}
      {settings && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>Automatic Backup Schedule & Retention</CardTitle>
              <CardDescription>
                Automatic backups run while Taskora is open or minimized to the system tray, and
                missed schedules catch up automatically on launch.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleRunNow()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Check Schedule Now
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleCleanup()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Enforce Retention
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4 border-b border-border-subtle pb-4">
              <div>
                <p className="text-sm font-medium text-content-main">Enable Automatic Backups</p>
                <p className="text-xs text-content-secondary">
                  {settings.autoBackupEnabled && settings.nextScheduledBackupAt
                    ? `Next automatic snapshot: ${new Date(settings.nextScheduledBackupAt).toLocaleString()}`
                    : 'Turn on scheduled local snapshots inside your backup directory.'}
                </p>
              </div>
              <Switch
                checked={settings.autoBackupEnabled}
                onCheckedChange={(checked) =>
                  void onUpdateSettings({autoBackupEnabled: checked}).then(() =>
                    toast.success(
                      checked ? 'Automatic backups enabled' : 'Automatic backups paused',
                    ),
                  )
                }
                aria-label="Enable Automatic Backups"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">Frequency</label>
                <Select
                  value={settings.frequency}
                  onValueChange={(val) =>
                    void onUpdateSettings({frequency: val as BackupFrequency})
                  }
                >
                  <SelectTrigger aria-label="Backup Frequency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label
                  className="text-xs font-medium text-content-secondary"
                  htmlFor="bk-pref-time"
                >
                  Preferred Time
                </label>
                <Input
                  id="bk-pref-time"
                  type="time"
                  value={settings.preferredTime}
                  onChange={(e) => void onUpdateSettings({preferredTime: e.target.value})}
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">
                  Retention Policy
                </label>
                <Select
                  value={settings.retentionPolicy}
                  onValueChange={(val) =>
                    void onUpdateSettings({retentionPolicy: val as BackupRetentionPolicy})
                  }
                >
                  <SelectTrigger aria-label="Retention Policy">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="keep_5">Keep last 5 backups</SelectItem>
                    <SelectItem value="keep_10">Keep last 10 backups</SelectItem>
                    <SelectItem value="keep_20">Keep last 20 backups</SelectItem>
                    <SelectItem value="keep_30">Keep last 30 backups</SelectItem>
                    <SelectItem value="keep_all">Keep all backups</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-2 border-t border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-medium text-content-secondary">Backup Location</p>
                <p className="truncate font-mono text-xs text-content-main">
                  {settings.destinationDir ?? settings.defaultBackupDir}
                </p>
              </div>
              {isTauriRuntime() && (
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleBrowseAutoDir()}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Change Folder
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void backupService.openBackupFolder(
                        settings.destinationDir ?? settings.defaultBackupDir,
                      )
                    }
                  >
                    Open Folder
                  </Button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-border-subtle pt-3">
              <div>
                <p className="text-sm font-medium text-content-main">
                  Automatic Snapshot Before Schema Migrations
                </p>
                <p className="text-xs text-content-secondary">
                  Saves a safety SQLite snapshot automatically before applying database upgrades.
                </p>
              </div>
              <Switch
                checked={settings.backupBeforeMigration}
                onCheckedChange={(checked) =>
                  void onUpdateSettings({backupBeforeMigration: checked})
                }
                aria-label="Automatic Snapshot Before Schema Migrations"
              />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
