import {Loader2} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type {BackupProgressEvent} from '@/features/data-management/types/backup';

interface BackupProgressDialogProps {
  open: boolean;
  progress: BackupProgressEvent | null;
  operation: 'backup' | 'restore';
}

export function BackupProgressDialog({open, progress, operation}: BackupProgressDialogProps) {
  const percent = progress?.percent ?? 12;
  const title = operation === 'backup' ? 'Creating Backup Archive' : 'Restoring Backup Archive';
  const message =
    progress?.message ??
    (operation === 'backup'
      ? 'Snapshotting SQLite database and packaging .taskora-backup...'
      : 'Validating checksums and swapping database safely...');

  return (
    <Dialog open={open}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-accent-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>{message}</DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          <div className="flex items-center justify-between text-xs text-content-secondary">
            <span className="capitalize">{progress?.stage ?? 'working'}</span>
            <span className="font-mono tabular-nums">{percent}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-md bg-surface-secondary">
            <div
              className="h-full bg-accent-primary transition-all duration-200"
              style={{width: `${Math.min(100, Math.max(4, percent))}%`}}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
