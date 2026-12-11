import {useEffect} from 'react';
import {useDataManagementStore} from '@/features/data-management/stores/dataManagementStore';

export function useBackups() {
  const backups = useDataManagementStore((s) => s.backups);
  const backupSettings = useDataManagementStore((s) => s.backupSettings);
  const diagnostics = useDataManagementStore((s) => s.diagnostics);
  const progress = useDataManagementStore((s) => s.progress);
  const isLoading = useDataManagementStore((s) => s.isLoadingBackups);
  const isCreating = useDataManagementStore((s) => s.isCreatingBackup);
  const loadAll = useDataManagementStore((s) => s.loadAll);
  const createBackup = useDataManagementStore((s) => s.createBackup);
  const verifyBackup = useDataManagementStore((s) => s.verifyBackup);
  const deleteBackup = useDataManagementStore((s) => s.deleteBackup);
  const updateBackupSettings = useDataManagementStore((s) => s.updateBackupSettings);
  const runScheduledBackupNow = useDataManagementStore((s) => s.runScheduledBackupNow);
  const cleanupOldBackups = useDataManagementStore((s) => s.cleanupOldBackups);

  useEffect(() => {
    if (!backupSettings && !isLoading) {
      void loadAll();
    }
  }, [backupSettings, isLoading, loadAll]);

  return {
    backups,
    backupSettings,
    diagnostics,
    progress,
    isLoading,
    isCreating,
    loadAll,
    createBackup,
    verifyBackup,
    deleteBackup,
    updateBackupSettings,
    runScheduledBackupNow,
    cleanupOldBackups,
  };
}
