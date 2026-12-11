import {useState} from 'react';
import {
  CheckCircle2,
  Download,
  FolderOpen,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {toast} from 'sonner';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {isTauriRuntime} from '@/services/tauri';
import {backupService} from '@/features/data-management/services/backupService';
import type {BackupRecord} from '@/features/data-management/types/backup';

interface BackupHistoryTableProps {
  backups: BackupRecord[];
  onRestoreClick: (record: BackupRecord) => void;
  onVerifyClick: (record: BackupRecord) => Promise<void>;
  onDeleteConfirm: (record: BackupRecord) => Promise<void>;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BackupHistoryTable({
  backups,
  onRestoreClick,
  onVerifyClick,
  onDeleteConfirm,
}: BackupHistoryTableProps) {
  const [deleteTarget, setDeleteTarget] = useState<BackupRecord | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const handleOpenFolder = async (record: BackupRecord) => {
    const idx = Math.max(record.filePath.lastIndexOf('/'), record.filePath.lastIndexOf('\\'));
    const folder = idx > 0 ? record.filePath.slice(0, idx) : record.filePath;
    try {
      await backupService.openBackupFolder(folder);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to open backup folder.');
    }
  };

  if (backups.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border-default bg-surface-secondary/20 px-4 py-8 text-center">
        <p className="text-sm font-medium text-content-main">No local backups recorded yet</p>
        <p className="mt-1 text-xs text-content-secondary">
          Create your first .taskora-backup archive above to protect tasks, projects, schedules, and
          goals.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-card">
        {backups.map((bk) => (
          <div
            key={bk.id}
            className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-medium text-content-main">{bk.name}</span>
                <Badge variant="neutral" className="capitalize">
                  {bk.backupType}
                </Badge>
                {bk.isEncrypted && (
                  <Badge variant="primary">
                    <Lock className="h-3 w-3" />
                    Encrypted
                  </Badge>
                )}
                <Badge
                  variant={
                    bk.status === 'validated'
                      ? 'success'
                      : bk.status === 'failed' || bk.status === 'corrupted'
                        ? 'danger'
                        : 'neutral'
                  }
                  className="capitalize"
                >
                  {bk.status === 'validated' && <CheckCircle2 className="h-3 w-3" />}
                  {bk.status}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-content-secondary font-mono tabular-nums">
                <span>{new Date(bk.createdAt).toLocaleString()}</span>
                <span>{formatBytes(bk.sizeBytes)}</span>
                <span>Schema v{bk.schemaVersion}</span>
                <span className="uppercase">{bk.platform}</span>
              </div>
              {bk.notes && <p className="text-xs text-content-muted">{bk.notes}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!bk.existsOnDisk}
                onClick={() => onRestoreClick(bk)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!bk.existsOnDisk || verifyingId === bk.id}
                onClick={async () => {
                  setVerifyingId(bk.id);
                  try {
                    await onVerifyClick(bk);
                  } finally {
                    setVerifyingId(null);
                  }
                }}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {verifyingId === bk.id ? 'Checking...' : 'Verify'}
              </Button>
              {isTauriRuntime() ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleOpenFolder(bk)}
                  title="Open backup folder"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!bk.existsOnDisk}
                  onClick={() => {
                    if (!backupService.downloadWebBackupArchive(bk)) {
                      toast.error('Backup file is not available in this session cache.');
                    }
                  }}
                  title="Download .taskora-backup archive"
                >
                  <Download className="h-3.5 w-3.5" />
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDeleteTarget(bk)}
                title="Delete backup"
                className="text-status-danger hover:text-status-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Backup File"
        description={`Delete "${deleteTarget?.fileName ?? 'this backup'}"? This removes only the backup archive and never touches your active Taskora tasks or projects.`}
        confirmLabel="Delete Backup"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) {
            void onDeleteConfirm(deleteTarget);
          }
        }}
      />
    </>
  );
}
