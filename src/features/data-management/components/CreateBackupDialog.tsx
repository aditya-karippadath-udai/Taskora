import {useState} from 'react';
import {toast} from 'sonner';
import {FolderOpen, Lock, ShieldAlert} from 'lucide-react';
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
import type {
  BackupRecord,
  BackupType,
  CreateBackupInput,
} from '@/features/data-management/types/backup';

interface CreateBackupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDir?: string | null;
  onCreate: (input: CreateBackupInput) => Promise<BackupRecord>;
}

export function CreateBackupDialog({
  open,
  onOpenChange,
  defaultDir,
  onCreate,
}: CreateBackupDialogProps) {
  const [backupType, setBackupType] = useState<BackupType>('full');
  const [customName, setCustomName] = useState('');
  const [destinationPath, setDestinationPath] = useState(defaultDir ?? '');
  const [notes, setNotes] = useState('');
  const [encryptEnabled, setEncryptEnabled] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBrowseFolder = async () => {
    const picked = await backupService.pickBackupDirectory();
    if (picked) {
      setDestinationPath(picked);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (encryptEnabled) {
      if (password.trim().length < 6) {
        setError('Encryption password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Encryption passwords do not match.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const record = await onCreate({
        backupType,
        customName: customName.trim() || null,
        destinationPath: destinationPath.trim() || null,
        password: encryptEnabled ? password : null,
        notes: notes.trim() || null,
      });
      if (!isTauriRuntime()) {
        backupService.downloadWebBackupArchive(record);
      }
      toast.success(`Backup "${record.fileName}" created and verified.`);
      setCustomName('');
      setNotes('');
      setPassword('');
      setConfirmPassword('');
      setEncryptEnabled(false);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create backup.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Create Taskora Backup</DialogTitle>
          <DialogDescription>
            Creates a portable, integrity-checked .taskora-backup archive compatible across Ubuntu
            Linux and Windows.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                {
                  id: 'full',
                  title: 'Full Backup',
                  desc: 'SQLite data, projects, schedules, goals & preferences',
                },
                {
                  id: 'database',
                  title: 'Database Only',
                  desc: 'Consistent SQLite snapshot + manifest checksums',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBackupType(opt.id)}
                className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                  backupType === opt.id
                    ? 'border-accent-primary bg-surface-active'
                    : 'border-border-default bg-surface-secondary/40 hover:bg-surface-hover'
                }`}
              >
                <p className="text-sm font-medium text-content-main">{opt.title}</p>
                <p className="mt-1 text-xs text-content-secondary">{opt.desc}</p>
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-content-secondary" htmlFor="bk-name">
              Backup Name (Optional)
            </label>
            <Input
              id="bk-name"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g. pre-semester-migration"
            />
          </div>

          {isTauriRuntime() && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-content-secondary" htmlFor="bk-dir">
                Save Directory
              </label>
              <div className="flex gap-2">
                <Input
                  id="bk-dir"
                  value={destinationPath}
                  onChange={(e) => setDestinationPath(e.target.value)}
                  placeholder="Default OS backup directory"
                  className="font-mono text-xs"
                />
                <Button type="button" variant="secondary" onClick={() => void handleBrowseFolder()}>
                  <FolderOpen className="h-4 w-4" />
                  Browse
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-content-secondary" htmlFor="bk-notes">
              Notes (Optional)
            </label>
            <Input
              id="bk-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional description for this snapshot"
            />
          </div>

          <div className="rounded-lg border border-border-default bg-surface-secondary/30 p-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-accent-primary" />
                <div>
                  <p className="text-sm font-medium text-content-main">Encrypt with Password</p>
                  <p className="text-xs text-content-secondary">
                    Protects archived data using AES-256-GCM authenticated encryption.
                  </p>
                </div>
              </div>
              <Switch
                checked={encryptEnabled}
                onCheckedChange={setEncryptEnabled}
                aria-label="Encrypt Backup with Password"
              />
            </div>

            {encryptEnabled && (
              <div className="space-y-3 border-t border-border-subtle pt-3">
                <div className="flex items-start gap-2 rounded-md border border-status-warning/30 bg-status-warning-subtle p-2.5 text-xs text-content-main">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-status-warning mt-0.5" />
                  <span>
                    Warning: Forgotten passwords cannot be recovered. Store your password safely.
                  </span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password (min 6 chars)"
                    aria-label="Backup Password"
                  />
                  <Input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    aria-label="Confirm Backup Password"
                  />
                </div>
              </div>
            )}
          </div>

          {error && <p className="text-xs text-status-danger">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Creating Backup...' : 'Create Backup'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
