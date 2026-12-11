export type BackupType = 'full' | 'database' | 'safety' | 'automatic';

export type BackupRetentionPolicy = 'keep_5' | 'keep_10' | 'keep_20' | 'keep_30' | 'keep_all';

export type BackupFrequency = 'daily' | 'weekly' | 'monthly';

export type BackupStatus = 'completed' | 'failed' | 'validated' | 'corrupted';

export type BackupCompatibility =
  'compatible' | 'requires_migration' | 'incompatible_future_version' | 'corrupted';

export interface BackupFormatManifest {
  formatVersion: number;
  application: string;
  applicationVersion: string;
  schemaVersion: number;
  createdAt: string;
  platform: string;
  backupType: BackupType;
  encrypted: boolean;
  encryptionAlgorithm: string | null;
  databaseFilename: string;
  includedCategories: string[];
  attachments: string[];
  fileSizes: Record<string, number>;
  checksums: Record<string, string>;
}

export interface BackupRecord {
  id: string;
  name: string;
  fileName: string;
  filePath: string;
  backupType: BackupType;
  isEncrypted: boolean;
  sizeBytes: number;
  schemaVersion: number;
  appVersion: string;
  platform: string;
  status: BackupStatus;
  checksumSha256: string;
  notes: string | null;
  createdAt: string;
  existsOnDisk: boolean;
}

export interface BackupSettings {
  id: string;
  autoBackupEnabled: boolean;
  frequency: BackupFrequency;
  preferredTime: string;
  destinationDir: string | null;
  retentionPolicy: BackupRetentionPolicy;
  backupBeforeMigration: boolean;
  backupBeforeUpdate: boolean;
  includeAttachments: boolean;
  lastBackupAt: string | null;
  lastBackupStatus: string | null;
  lastBackupError: string | null;
  nextScheduledBackupAt: string | null;
  updatedAt: string;
  defaultBackupDir: string;
}

export interface UpdateBackupSettingsInput {
  autoBackupEnabled?: boolean;
  frequency?: BackupFrequency;
  preferredTime?: string;
  destinationDir?: string | null;
  retentionPolicy?: BackupRetentionPolicy;
  backupBeforeMigration?: boolean;
  backupBeforeUpdate?: boolean;
  includeAttachments?: boolean;
}

export interface CreateBackupInput {
  backupType: BackupType;
  destinationPath?: string | null;
  customName?: string | null;
  password?: string | null;
  notes?: string | null;
}

export interface BackupProgressEvent {
  operation: 'backup' | 'restore';
  stage: string;
  percent: number;
  message: string;
}

export interface BackupSummaryCounts {
  totalTasks: number;
  activeTasks: number;
  completedTasks: number;
  deletedTasks: number;
  projects: number;
  sections: number;
  labels: number;
  recurrenceRules: number;
  reminders: number;
  customFilters: number;
  goals: number;
}

export interface BackupInspection {
  filePath: string;
  fileName: string;
  sizeBytes: number;
  isValid: boolean;
  isEncrypted: boolean;
  needsPassword: boolean;
  passwordValid: boolean | null;
  manifest: BackupFormatManifest | null;
  compatibility: BackupCompatibility;
  compatibilityNote: string;
  counts: BackupSummaryCounts | null;
  appSettingsIncluded: boolean;
  warnings: string[];
  errors: string[];
}

export interface RestoreBackupInput {
  filePath: string;
  password?: string | null;
  createSafetyBackup?: boolean;
  restoreAppSettings?: boolean;
  archiveBytes?: Uint8Array;
}

export interface RestoreResult {
  success: boolean;
  restoredFrom: string;
  safetyBackupPath: string | null;
  safetyBackupId: string | null;
  migratedFromSchema: number | null;
  restoredCounts: BackupSummaryCounts;
  appSettingsJson: string | null;
  warnings: string[];
  message: string;
}

export interface BackupDiagnosticsInfo {
  databasePath: string;
  databaseSizeBytes: number;
  walMode: string;
  schemaVersion: number;
  appVersion: string;
  defaultBackupDir: string;
  safetyBackupsCount: number;
  totalBackupsSizeBytes: number;
  lastSafetyBackupAt: string | null;
  lastIntegrityCheckOk: boolean;
}

export interface CleanupBackupsResult {
  deletedCount: number;
  keptCount: number;
  freedBytes: number;
}
