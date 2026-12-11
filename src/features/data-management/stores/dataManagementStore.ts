import {create} from 'zustand';
import {backupService} from '@/features/data-management/services/backupService';
import {importService} from '@/features/data-management/services/importService';
import type {
  BackupDiagnosticsInfo,
  BackupInspection,
  BackupProgressEvent,
  BackupRecord,
  BackupSettings,
  CleanupBackupsResult,
  CreateBackupInput,
  RestoreBackupInput,
  RestoreResult,
  UpdateBackupSettingsInput,
} from '@/features/data-management/types/backup';
import type {ImportHistoryItem} from '@/features/data-management/types/import';

interface DataManagementState {
  backups: BackupRecord[];
  backupSettings: BackupSettings | null;
  diagnostics: BackupDiagnosticsInfo | null;
  importHistory: ImportHistoryItem[];
  progress: BackupProgressEvent | null;
  isLoadingBackups: boolean;
  isCreatingBackup: boolean;
  isRestoring: boolean;
  error: string | null;

  loadAll: () => Promise<void>;
  loadBackups: () => Promise<BackupRecord[]>;
  loadBackupSettings: () => Promise<BackupSettings>;
  loadDiagnostics: () => Promise<BackupDiagnosticsInfo>;
  loadImportHistory: () => Promise<ImportHistoryItem[]>;
  createBackup: (input: CreateBackupInput) => Promise<BackupRecord>;
  inspectBackup: (
    filePath: string,
    password?: string | null,
    archiveBytes?: Uint8Array,
  ) => Promise<BackupInspection>;
  verifyBackup: (
    backupId: string | null,
    filePath: string,
    password?: string | null,
  ) => Promise<BackupInspection>;
  deleteBackup: (backupId: string, deleteFileOnDisk?: boolean) => Promise<void>;
  updateBackupSettings: (input: UpdateBackupSettingsInput) => Promise<BackupSettings>;
  runScheduledBackupNow: () => Promise<boolean>;
  cleanupOldBackups: () => Promise<CleanupBackupsResult>;
  restoreBackup: (input: RestoreBackupInput) => Promise<RestoreResult>;
  setProgress: (ev: BackupProgressEvent | null) => void;
}

export const useDataManagementStore = create<DataManagementState>((set, get) => ({
  backups: [],
  backupSettings: null,
  diagnostics: null,
  importHistory: [],
  progress: null,
  isLoadingBackups: false,
  isCreatingBackup: false,
  isRestoring: false,
  error: null,

  setProgress: (progress) => set({progress}),

  loadAll: async () => {
    set({isLoadingBackups: true, error: null});
    try {
      const [backups, backupSettings, diagnostics, importHistory] = await Promise.all([
        backupService.listBackups(),
        backupService.getBackupSettings(),
        backupService.getBackupDiagnostics(),
        importService.listImportHistory(),
      ]);
      set({
        backups,
        backupSettings,
        diagnostics,
        importHistory,
        isLoadingBackups: false,
      });
    } catch (err) {
      set({
        isLoadingBackups: false,
        error: err instanceof Error ? err.message : 'Failed to load data management state.',
      });
    }
  },

  loadBackups: async () => {
    const backups = await backupService.listBackups();
    set({backups});
    return backups;
  },

  loadBackupSettings: async () => {
    const backupSettings = await backupService.getBackupSettings();
    set({backupSettings});
    return backupSettings;
  },

  loadDiagnostics: async () => {
    const diagnostics = await backupService.getBackupDiagnostics();
    set({diagnostics});
    return diagnostics;
  },

  loadImportHistory: async () => {
    const importHistory = await importService.listImportHistory();
    set({importHistory});
    return importHistory;
  },

  createBackup: async (input) => {
    set({isCreatingBackup: true, error: null, progress: null});
    const unlisten = await backupService.subscribeProgress((ev) => {
      if (ev.operation === 'backup') {
        set({progress: ev});
      }
    });
    try {
      const record = await backupService.createBackup(input, (ev) => set({progress: ev}));
      await get().loadAll();
      set({isCreatingBackup: false});
      return record;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create backup.';
      set({isCreatingBackup: false, error: msg});
      throw err;
    } finally {
      unlisten?.();
    }
  },

  inspectBackup: async (filePath, password, archiveBytes) => {
    return backupService.inspectBackup(filePath, password, archiveBytes);
  },

  verifyBackup: async (backupId, filePath, password) => {
    const res = await backupService.verifyBackup(backupId, filePath, password);
    await get().loadBackups();
    return res;
  },

  deleteBackup: async (backupId, deleteFileOnDisk = true) => {
    await backupService.deleteBackup(backupId, deleteFileOnDisk);
    await get().loadAll();
  },

  updateBackupSettings: async (input) => {
    const backupSettings = await backupService.updateBackupSettings(input);
    set({backupSettings});
    return backupSettings;
  },

  runScheduledBackupNow: async () => {
    const ran = await backupService.runScheduledBackupNow();
    await get().loadAll();
    return ran;
  },

  cleanupOldBackups: async () => {
    const res = await backupService.cleanupOldBackups();
    await get().loadAll();
    return res;
  },

  restoreBackup: async (input) => {
    set({isRestoring: true, error: null, progress: null});
    const unlisten = await backupService.subscribeProgress((ev) => {
      if (ev.operation === 'restore') {
        set({progress: ev});
      }
    });
    try {
      const result = await backupService.restoreBackup(input, (ev) => set({progress: ev}));
      await get().loadAll();
      set({isRestoring: false});
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Restore failed.';
      set({isRestoring: false, error: msg});
      throw err;
    } finally {
      unlisten?.();
    }
  },
}));
