import {useState} from 'react';
import {useDataManagementStore} from '@/features/data-management/stores/dataManagementStore';
import type {
  BackupInspection,
  RestoreBackupInput,
  RestoreResult,
} from '@/features/data-management/types/backup';

export function useRestore() {
  const inspectBackup = useDataManagementStore((s) => s.inspectBackup);
  const restoreBackup = useDataManagementStore((s) => s.restoreBackup);
  const isRestoring = useDataManagementStore((s) => s.isRestoring);
  const progress = useDataManagementStore((s) => s.progress);

  const [inspection, setInspection] = useState<BackupInspection | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);

  const inspect = async (filePath: string, password?: string | null, archiveBytes?: Uint8Array) => {
    setIsInspecting(true);
    try {
      const res = await inspectBackup(filePath, password, archiveBytes);
      setInspection(res);
      return res;
    } finally {
      setIsInspecting(false);
    }
  };

  const execute = async (input: RestoreBackupInput): Promise<RestoreResult> => {
    return restoreBackup(input);
  };

  return {
    inspection,
    setInspection,
    isInspecting,
    isRestoring,
    progress,
    inspect,
    execute,
  };
}
