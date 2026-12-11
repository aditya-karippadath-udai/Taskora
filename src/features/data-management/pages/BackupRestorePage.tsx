import {useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {toast} from 'sonner';
import {Download, Upload} from 'lucide-react';
import {PageHeader} from '@/components/common/page-header';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {BackupOverview} from '@/features/data-management/components/BackupOverview';
import {BackupHistoryTable} from '@/features/data-management/components/BackupHistoryTable';
import {CreateBackupDialog} from '@/features/data-management/components/CreateBackupDialog';
import {RestoreBackupDialog} from '@/features/data-management/components/RestoreBackupDialog';
import {BackupProgressDialog} from '@/features/data-management/components/BackupProgressDialog';
import {useBackups} from '@/features/data-management/hooks/useBackups';
import {useDataManagementStore} from '@/features/data-management/stores/dataManagementStore';
import type {BackupRecord} from '@/features/data-management/types/backup';

export function BackupRestorePage({embedded = false}: {embedded?: boolean}) {
  const navigate = useNavigate();
  const {
    backups,
    backupSettings,
    diagnostics,
    progress,
    isCreating,
    createBackup,
    verifyBackup,
    deleteBackup,
    updateBackupSettings,
    runScheduledBackupNow,
    cleanupOldBackups,
  } = useBackups();
  const isRestoring = useDataManagementStore((s) => s.isRestoring);

  const [createOpen, setCreateOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<BackupRecord | null>(null);

  const handleVerify = async (record: BackupRecord) => {
    const res = await verifyBackup(record.id, record.filePath, null);
    if (res.needsPassword) {
      toast.info(
        'Archive checksums verified. Enter password in Restore dialog to unlock contents.',
      );
    } else if (res.isValid) {
      toast.success(`Verified "${record.fileName}" — checksums and SQLite integrity OK.`);
    } else {
      toast.error(res.errors[0] ?? 'Backup verification failed.');
    }
  };

  const handleDelete = async (record: BackupRecord) => {
    await deleteBackup(record.id, true);
    toast.success(`Deleted backup "${record.fileName}".`);
  };

  const content = (
    <div className="space-y-6">
      <BackupOverview
        backups={backups}
        settings={backupSettings}
        diagnostics={diagnostics}
        onOpenCreate={() => setCreateOpen(true)}
        onOpenRestore={() => {
          setRestoreTarget(null);
          setRestoreOpen(true);
        }}
        onOpenImport={embedded ? undefined : () => navigate('/data-management/import')}
        onOpenExport={embedded ? undefined : () => navigate('/data-management/export')}
        onUpdateSettings={updateBackupSettings}
        onRunScheduledNow={runScheduledBackupNow}
        onCleanupOldBackups={cleanupOldBackups}
      />

      <Card>
        <CardHeader>
          <CardTitle>Backup History</CardTitle>
          <CardDescription>
            Local .taskora-backup archives stored on this machine with SHA-256 checksums and schema
            metadata.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BackupHistoryTable
            backups={backups}
            onRestoreClick={(bk) => {
              setRestoreTarget(bk);
              setRestoreOpen(true);
            }}
            onVerifyClick={handleVerify}
            onDeleteConfirm={handleDelete}
          />
        </CardContent>
      </Card>

      <CreateBackupDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultDir={backupSettings?.destinationDir ?? backupSettings?.defaultBackupDir}
        onCreate={createBackup}
      />

      <RestoreBackupDialog
        open={restoreOpen}
        onOpenChange={setRestoreOpen}
        initialBackup={restoreTarget}
      />

      <BackupProgressDialog
        open={isCreating || isRestoring}
        progress={progress}
        operation={isRestoring ? 'restore' : 'backup'}
      />
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Backup & Restore"
        description="Create encrypted .taskora-backup snapshots, schedule automatic backups, and safely restore your workspace."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => navigate('/data-management/import')}
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => navigate('/data-management/export')}
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
          </div>
        }
      />
      {content}
    </div>
  );
}
