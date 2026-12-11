import {useEffect, useRef, useState} from 'react';
import {toast} from 'sonner';
import {AlertTriangle, FolderOpen, Lock, RotateCcw, Upload} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {isTauriRuntime} from '@/services/tauri';
import {backupService} from '@/features/data-management/services/backupService';
import {useRestore} from '@/features/data-management/hooks/useRestore';
import {RestorePreview} from '@/features/data-management/components/RestorePreview';
import type {BackupRecord} from '@/features/data-management/types/backup';

interface RestoreBackupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialBackup?: BackupRecord | null;
}

export function RestoreBackupDialog({open, onOpenChange, initialBackup}: RestoreBackupDialogProps) {
  const {inspection, setInspection, isInspecting, isRestoring, inspect, execute} = useRestore();
  const [filePath, setFilePath] = useState('');
  const [archiveBytes, setArchiveBytes] = useState<Uint8Array | undefined>(undefined);
  const [password, setPassword] = useState('');
  const [restoreSettings, setRestoreSettings] = useState(true);
  const [confirmedOverwrite, setConfirmedOverwrite] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setPassword('');
      setConfirmedOverwrite(false);
      setError(null);
      return;
    }
    if (initialBackup) {
      setFilePath(initialBackup.filePath);
      setArchiveBytes(undefined);
      void inspect(initialBackup.filePath, null);
    } else {
      setFilePath('');
      setArchiveBytes(undefined);
      setInspection(null);
    }
  }, [open, initialBackup]);

  const handleDesktopBrowse = async () => {
    const picked = await backupService.pickBackupFile();
    if (picked) {
      setFilePath(picked);
      setArchiveBytes(undefined);
      setPassword('');
      setConfirmedOverwrite(false);
      setError(null);
      await inspect(picked, null);
    }
  };

  const handleWebFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    const pseudoPath = `uploaded/${file.name}`;
    setFilePath(pseudoPath);
    setArchiveBytes(buf);
    setPassword('');
    setConfirmedOverwrite(false);
    setError(null);
    await inspect(pseudoPath, null, buf);
  };

  const handleUnlockWithPassword = async () => {
    if (!filePath) return;
    setError(null);
    const res = await inspect(filePath, password, archiveBytes);
    if (res.passwordValid === false) {
      setError('Incorrect backup password.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!filePath || !confirmedOverwrite) return;
    setError(null);
    try {
      const result = await execute({
        filePath,
        password: password.trim() || null,
        createSafetyBackup: true,
        restoreAppSettings: restoreSettings,
        archiveBytes,
      });
      toast.success(
        `Restored ${result.restoredCounts.totalTasks} tasks across ${result.restoredCounts.projects} projects. Safety backup created.`,
      );
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    }
  };

  const canRestore =
    Boolean(inspection?.isValid) &&
    !inspection?.needsPassword &&
    confirmedOverwrite &&
    !isRestoring;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-accent-primary" />
            Restore from Backup
          </DialogTitle>
          <DialogDescription>
            Inspect backup contents and checksums before restoring. Taskora automatically creates a
            safety backup of your current data prior to replacement.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={filePath}
              onChange={(e) => setFilePath(e.target.value)}
              placeholder="Select a .taskora-backup file..."
              className="flex-1 font-mono text-xs"
              readOnly={!isTauriRuntime() && Boolean(archiveBytes)}
            />
            {isTauriRuntime() ? (
              <Button type="button" variant="secondary" onClick={() => void handleDesktopBrowse()}>
                <FolderOpen className="h-4 w-4" />
                Choose File
              </Button>
            ) : (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".taskora-backup,.zip"
                  className="hidden"
                  onChange={(e) => void handleWebFileSelect(e)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4" />
                  Select Backup File
                </Button>
              </>
            )}
            {filePath && (
              <Button
                type="button"
                variant="secondary"
                disabled={isInspecting}
                onClick={() => void inspect(filePath, password || null, archiveBytes)}
              >
                {isInspecting ? 'Inspecting...' : 'Inspect'}
              </Button>
            )}
          </div>

          {inspection?.needsPassword && (
            <div className="flex flex-col gap-2 rounded-lg border border-border-default bg-surface-secondary/40 p-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 text-xs font-medium text-content-main">
                <Lock className="h-4 w-4 text-accent-primary" />
                <span>Encrypted Archive</span>
              </div>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter backup password"
                className="flex-1"
              />
              <Button
                type="button"
                size="sm"
                disabled={!password.trim() || isInspecting}
                onClick={() => void handleUnlockWithPassword()}
              >
                Decrypt & Preview
              </Button>
            </div>
          )}

          {inspection && <RestorePreview inspection={inspection} />}

          {inspection?.isValid && !inspection.needsPassword && (
            <div className="space-y-3 rounded-lg border border-status-warning/30 bg-status-warning-subtle p-3.5">
              {inspection.appSettingsIncluded && (
                <div className="flex items-center justify-between gap-3 border-b border-status-warning/20 pb-2.5">
                  <div>
                    <p className="text-xs font-medium text-content-main">
                      Restore Appearance & Layout Settings
                    </p>
                    <p className="text-xs text-content-secondary">
                      Applies theme, sidebar layout, and compact density stored inside this backup.
                    </p>
                  </div>
                  <Switch
                    checked={restoreSettings}
                    onCheckedChange={setRestoreSettings}
                    aria-label="Restore App Settings"
                  />
                </div>
              )}

              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-content-main">
                <input
                  type="checkbox"
                  checked={confirmedOverwrite}
                  onChange={(e) => setConfirmedOverwrite(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border-default accent-accent-primary"
                />
                <span>
                  <strong className="inline-flex items-center gap-1 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 text-status-warning" />
                    Confirm overwrite:
                  </strong>{' '}
                  Restoring replaces all current tasks, projects, schedules, reminders, filters, and
                  goals. A safety backup of your current workspace will be saved first.
                </span>
              </label>
            </div>
          )}

          {error && <p className="text-xs text-status-danger">{error}</p>}
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={!canRestore}
            onClick={() => void handleConfirmRestore()}
          >
            {isRestoring ? 'Restoring...' : 'Restore Workspace'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
