import {invoke} from '@tauri-apps/api/core';
import {listen, type UnlistenFn} from '@tauri-apps/api/event';
import {isTauriRuntime} from '@/services/tauri';
import {useThemeStore} from '@/stores/themeStore';
import {useSidebarStore} from '@/stores/sidebarStore';
import {useUIStore} from '@/stores/uiStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useFilterStore} from '@/features/filters/stores/filterStore';
import {useProductivityStore} from '@/features/productivity/stores/productivityStore';
import {
  applyWebAppSettingsSnapshot,
  cleanupWebBackups,
  collectWebAppSettingsSnapshot,
  createWebBackup,
  deleteWebBackup,
  getArchiveBytes,
  getWebBackupDiagnostics,
  inspectWebBackup,
  listWebBackups,
  readWebBackupSettings,
  restoreWebBackup,
  runWebScheduledBackupIfDue,
  setArchiveBytes,
  updateWebBackupSettings,
} from '@/features/data-management/services/webBackupStorage';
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

export function downloadBytesAsFile(bytes: Uint8Array, fileName: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  const blob = new Blob([new Uint8Array(bytes)], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function syncWorkspacePreferencesToBackend(): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  const snapshot = collectWebAppSettingsSnapshot();
  for (const [key, value] of Object.entries(snapshot)) {
    try {
      await invoke('sync_app_preferences', {
        key,
        valueJson: JSON.stringify(value),
      });
    } catch {
      // Non-fatal preference sync
    }
  }
}

export function applyRestoredPreferencesFromJson(appSettingsJson: string | null): void {
  if (!appSettingsJson) {
    return;
  }
  try {
    const parsed = JSON.parse(appSettingsJson) as Record<string, unknown>;
    applyWebAppSettingsSnapshot(parsed);

    const themePref = parsed['taskora-theme-preferences'] as
      {state?: {theme?: 'light' | 'dark' | 'system'}} | undefined;
    if (themePref?.state?.theme) {
      useThemeStore.getState().setTheme(themePref.state.theme);
    }

    const sidebarPref = parsed['taskora-sidebar-preferences'] as
      {state?: {isCollapsed?: boolean}} | undefined;
    if (typeof sidebarPref?.state?.isCollapsed === 'boolean') {
      useSidebarStore.getState().setCollapsed(sidebarPref.state.isCollapsed);
    }

    const uiPref = parsed['taskora-ui-preferences'] as
      {state?: {compactMode?: boolean}} | undefined;
    if (typeof uiPref?.state?.compactMode === 'boolean') {
      useUIStore.getState().setCompactMode(uiPref.state.compactMode);
    }
  } catch {
    // Ignore malformed preferences JSON
  }
}

export async function refreshAllWorkspaceStores(): Promise<void> {
  await Promise.allSettled([
    useProjectStore.getState().refreshProjects(),
    useLabelStore.getState().refreshLabels(),
    useFilterStore.getState().fetchFilters(),
    useTaskStore.getState().refreshAllViews(),
  ]);
  useProductivityStore.getState().bumpDataVersion();
}

export const backupService = {
  async subscribeProgress(handler: (ev: BackupProgressEvent) => void): Promise<UnlistenFn | null> {
    if (!isTauriRuntime()) {
      return null;
    }
    return listen<BackupProgressEvent>('taskora://backup-progress', (event) => {
      handler(event.payload);
    });
  },

  async createBackup(
    input: CreateBackupInput,
    onProgress?: (ev: BackupProgressEvent) => void,
  ): Promise<BackupRecord> {
    if (!isTauriRuntime()) {
      return createWebBackup(input, onProgress);
    }
    await syncWorkspacePreferencesToBackend();
    return invoke<BackupRecord>('create_backup', {input});
  },

  async listBackups(): Promise<BackupRecord[]> {
    if (!isTauriRuntime()) {
      return listWebBackups();
    }
    return invoke<BackupRecord[]>('list_backups');
  },

  async inspectBackup(
    filePath: string,
    password?: string | null,
    archiveBytes?: Uint8Array,
  ): Promise<BackupInspection> {
    if (!isTauriRuntime()) {
      if (archiveBytes) {
        setArchiveBytes(filePath, archiveBytes);
      }
      return inspectWebBackup(filePath, password, archiveBytes);
    }
    return invoke<BackupInspection>('inspect_backup', {
      filePath,
      password: password ?? null,
    });
  },

  async verifyBackup(
    backupId: string | null,
    filePath: string,
    password?: string | null,
  ): Promise<BackupInspection> {
    if (!isTauriRuntime()) {
      return inspectWebBackup(filePath, password);
    }
    return invoke<BackupInspection>('verify_backup', {
      backupId,
      filePath,
      password: password ?? null,
    });
  },

  async deleteBackup(backupId: string, deleteFileOnDisk = true): Promise<void> {
    if (!isTauriRuntime()) {
      deleteWebBackup(backupId, deleteFileOnDisk);
      return;
    }
    await invoke('delete_backup', {backupId, deleteFileOnDisk});
  },

  async getBackupSettings(): Promise<BackupSettings> {
    if (!isTauriRuntime()) {
      return readWebBackupSettings();
    }
    return invoke<BackupSettings>('get_backup_settings');
  },

  async updateBackupSettings(input: UpdateBackupSettingsInput): Promise<BackupSettings> {
    if (!isTauriRuntime()) {
      return updateWebBackupSettings(input);
    }
    return invoke<BackupSettings>('update_backup_settings', {input});
  },

  async runScheduledBackupNow(): Promise<boolean> {
    if (!isTauriRuntime()) {
      return runWebScheduledBackupIfDue();
    }
    await syncWorkspacePreferencesToBackend();
    return invoke<boolean>('run_scheduled_backup_now');
  },

  async cleanupOldBackups(): Promise<CleanupBackupsResult> {
    if (!isTauriRuntime()) {
      return cleanupWebBackups();
    }
    return invoke<CleanupBackupsResult>('cleanup_old_backups');
  },

  async getBackupDiagnostics(): Promise<BackupDiagnosticsInfo> {
    if (!isTauriRuntime()) {
      return getWebBackupDiagnostics();
    }
    return invoke<BackupDiagnosticsInfo>('get_backup_diagnostics');
  },

  async validateRestoreBackup(
    filePath: string,
    password?: string | null,
    archiveBytes?: Uint8Array,
  ): Promise<BackupInspection> {
    if (!isTauriRuntime()) {
      const inspection = await inspectWebBackup(filePath, password, archiveBytes);
      if (!inspection.isValid) {
        throw new Error(inspection.errors[0] || inspection.compatibilityNote);
      }
      return inspection;
    }
    return invoke<BackupInspection>('validate_restore_backup', {
      filePath,
      password: password ?? null,
    });
  },

  async restoreBackup(
    input: RestoreBackupInput,
    onProgress?: (ev: BackupProgressEvent) => void,
  ): Promise<RestoreResult> {
    let result: RestoreResult;
    if (!isTauriRuntime()) {
      result = await restoreWebBackup(input, onProgress);
    } else {
      result = await invoke<RestoreResult>('restore_backup', {
        input: {
          filePath: input.filePath,
          password: input.password ?? null,
          createSafetyBackup: input.createSafetyBackup ?? true,
          restoreAppSettings: input.restoreAppSettings ?? true,
        },
      });
    }

    if (input.restoreAppSettings ?? true) {
      applyRestoredPreferencesFromJson(result.appSettingsJson);
    }
    await refreshAllWorkspaceStores();
    return result;
  },

  async pickBackupFile(): Promise<string | null> {
    if (!isTauriRuntime()) {
      return null;
    }
    return invoke<string | null>('pick_backup_file');
  },

  async pickBackupDirectory(): Promise<string | null> {
    if (!isTauriRuntime()) {
      return null;
    }
    return invoke<string | null>('pick_backup_directory');
  },

  async openBackupFolder(folderPath: string): Promise<void> {
    if (!isTauriRuntime()) {
      return;
    }
    await invoke('open_backup_folder', {folderPath});
  },

  downloadWebBackupArchive(record: BackupRecord): boolean {
    const bytes = getArchiveBytes(record.filePath);
    if (!bytes) {
      return false;
    }
    downloadBytesAsFile(bytes, record.fileName, 'application/zip');
    return true;
  },
};
