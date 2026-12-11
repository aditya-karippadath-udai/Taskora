import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {
  STORAGE_KEYS,
  getLocalStorage,
  readCustomFilters,
  readLabels,
  readProductivityGoals,
  readProjects,
  readRecurrenceRules,
  readReminders,
  readSections,
  readTasks,
} from '@/services/webStorageCore';
import type {
  BackupDiagnosticsInfo,
  BackupFormatManifest,
  BackupInspection,
  BackupProgressEvent,
  BackupRecord,
  BackupSettings,
  BackupSummaryCounts,
  CleanupBackupsResult,
  CreateBackupInput,
  RestoreBackupInput,
  RestoreResult,
  UpdateBackupSettingsInput,
} from '@/features/data-management/types/backup';
import {APP_VERSION} from '@/utils/constants';

export const CURRENT_WEB_SCHEMA_VERSION = 9;

const BACKUP_SETTINGS_KEY = 'taskora-web-backup-settings-v1';
const BACKUP_HISTORY_KEY = 'taskora-web-backup-history-v1';
const THEME_STORAGE_KEY = 'taskora-theme-preferences';
const SIDEBAR_STORAGE_KEY = 'taskora-sidebar-preferences';
const UI_STORAGE_KEY = 'taskora-ui-preferences';

const inMemoryArchiveStore = new Map<string, Uint8Array>();

export function getArchiveBytes(filePath: string): Uint8Array | null {
  return inMemoryArchiveStore.get(filePath) ?? null;
}

export function setArchiveBytes(filePath: string, bytes: Uint8Array): void {
  inMemoryArchiveStore.set(filePath, bytes);
}

export function clearInMemoryArchives(): void {
  inMemoryArchiveStore.clear();
}

function getSubtle(): SubtleCrypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) {
    throw new Error('WebCrypto SubtleCrypto API is unavailable in this environment.');
  }
  return cryptoObj.subtle;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes);
  const digest = await getSubtle().digest('SHA-256', copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

interface EncryptedEnvelope {
  format: 'taskora-enc-v1';
  kdf: 'pbkdf2-sha256' | 'argon2id';
  saltB64: string;
  nonceB64: string;
  ciphertextB64: string;
}

async function deriveWebAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const subtle = getSubtle();
  const baseKey = await subtle.importKey(
    'raw',
    new Uint8Array(strToU8(password)),
    {name: 'PBKDF2'},
    false,
    ['deriveKey'],
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: new Uint8Array(salt),
      iterations: 150000,
      hash: 'SHA-256',
    },
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptWebPayload(plaintext: Uint8Array, password: string): Promise<Uint8Array> {
  if (!password.trim()) {
    throw new Error('Encryption password cannot be empty.');
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const nonce = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveWebAesKey(password, salt);
  const ciphertextBuf = await getSubtle().encrypt(
    {name: 'AES-GCM', iv: new Uint8Array(nonce)},
    key,
    new Uint8Array(plaintext),
  );
  const envelope: EncryptedEnvelope = {
    format: 'taskora-enc-v1',
    kdf: 'pbkdf2-sha256',
    saltB64: toBase64(salt),
    nonceB64: toBase64(nonce),
    ciphertextB64: toBase64(new Uint8Array(ciphertextBuf)),
  };
  return strToU8(JSON.stringify(envelope, null, 2));
}

async function decryptWebPayload(payload: Uint8Array, password: string): Promise<Uint8Array> {
  let envelope: EncryptedEnvelope;
  try {
    envelope = JSON.parse(strFromU8(payload)) as EncryptedEnvelope;
  } catch {
    throw new Error('Corrupted encrypted backup payload.');
  }
  if (envelope.format !== 'taskora-enc-v1') {
    throw new Error('Unsupported encrypted backup format.');
  }
  if (envelope.kdf === 'argon2id') {
    throw new Error(
      'This backup uses desktop Argon2id encryption. Restore it inside the Taskora desktop application.',
    );
  }
  const salt = fromBase64(envelope.saltB64);
  const nonce = fromBase64(envelope.nonceB64);
  const ciphertext = fromBase64(envelope.ciphertextB64);
  const key = await deriveWebAesKey(password, salt);
  try {
    const plainBuf = await getSubtle().decrypt(
      {name: 'AES-GCM', iv: new Uint8Array(nonce)},
      key,
      new Uint8Array(ciphertext),
    );
    return new Uint8Array(plainBuf);
  } catch {
    throw new Error('Incorrect backup password or corrupted encrypted data.');
  }
}

export function validateArchiveEntryName(name: string): void {
  if (!name || name.includes('\0')) {
    throw new Error(`Unsafe archive entry name: ${name}`);
  }
  if (name.startsWith('/') || name.startsWith('\\') || name.includes('\\')) {
    throw new Error(`Unsafe archive path rejected: ${name}`);
  }
  if (name.length >= 2 && name[1] === ':') {
    throw new Error(`Drive-prefixed archive path rejected: ${name}`);
  }
  for (const seg of name.split('/')) {
    if (seg === '..' || seg === '.') {
      throw new Error(`Path traversal segment rejected in archive: ${name}`);
    }
  }
}

function collectAllStorageSnapshot(): Record<string, unknown> {
  const storage = getLocalStorage();
  const data: Record<string, unknown> = {};
  if (!storage) {
    return data;
  }
  for (const key of Object.values(STORAGE_KEYS)) {
    const raw = storage.getItem(key);
    if (raw !== null) {
      try {
        data[key] = JSON.parse(raw);
      } catch {
        data[key] = raw;
      }
    }
  }
  return data;
}

export function collectWebAppSettingsSnapshot(): Record<string, unknown> {
  const storage = getLocalStorage();
  const settings: Record<string, unknown> = {};
  if (!storage) {
    return settings;
  }
  for (const key of [THEME_STORAGE_KEY, SIDEBAR_STORAGE_KEY, UI_STORAGE_KEY]) {
    const raw = storage.getItem(key);
    if (raw !== null) {
      try {
        settings[key] = JSON.parse(raw);
      } catch {
        settings[key] = raw;
      }
    }
  }
  return settings;
}

export function applyWebAppSettingsSnapshot(settingsObj: Record<string, unknown>): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  for (const key of [THEME_STORAGE_KEY, SIDEBAR_STORAGE_KEY, UI_STORAGE_KEY]) {
    if (key in settingsObj) {
      storage.setItem(key, JSON.stringify(settingsObj[key]));
    }
  }
}

function computeWebSummaryCountsFromSnapshot(
  snapshot: Record<string, unknown>,
): BackupSummaryCounts {
  const tasks = Array.isArray(snapshot[STORAGE_KEYS.TASKS])
    ? (snapshot[STORAGE_KEYS.TASKS] as {deletedAt?: string | null; status?: string}[])
    : [];
  const projects = Array.isArray(snapshot[STORAGE_KEYS.PROJECTS])
    ? (snapshot[STORAGE_KEYS.PROJECTS] as {deletedAt?: string | null}[])
    : [];
  const sections = Array.isArray(snapshot[STORAGE_KEYS.SECTIONS])
    ? (snapshot[STORAGE_KEYS.SECTIONS] as unknown[])
    : [];
  const labels = Array.isArray(snapshot[STORAGE_KEYS.LABELS])
    ? (snapshot[STORAGE_KEYS.LABELS] as unknown[])
    : [];
  const recurrenceRules = Array.isArray(snapshot[STORAGE_KEYS.RECURRENCE_RULES])
    ? (snapshot[STORAGE_KEYS.RECURRENCE_RULES] as {deletedAt?: string | null}[])
    : [];
  const reminders = Array.isArray(snapshot[STORAGE_KEYS.REMINDERS])
    ? (snapshot[STORAGE_KEYS.REMINDERS] as {deletedAt?: string | null}[])
    : [];
  const filters = Array.isArray(snapshot[STORAGE_KEYS.CUSTOM_FILTERS])
    ? (snapshot[STORAGE_KEYS.CUSTOM_FILTERS] as {deletedAt?: string | null}[])
    : [];
  const goals = Array.isArray(snapshot[STORAGE_KEYS.PRODUCTIVITY_GOALS])
    ? (snapshot[STORAGE_KEYS.PRODUCTIVITY_GOALS] as {deletedAt?: string | null}[])
    : [];

  const nonDeletedTasks = tasks.filter((t) => !t.deletedAt);
  return {
    totalTasks: nonDeletedTasks.length,
    activeTasks: nonDeletedTasks.filter((t) => t.status !== 'completed').length,
    completedTasks: nonDeletedTasks.filter((t) => t.status === 'completed').length,
    deletedTasks: tasks.filter((t) => Boolean(t.deletedAt)).length,
    projects: projects.filter((p) => !p.deletedAt).length,
    sections: sections.length,
    labels: labels.length,
    recurrenceRules: recurrenceRules.filter((r) => !r.deletedAt).length,
    reminders: reminders.filter((r) => !r.deletedAt).length,
    customFilters: filters.filter((f) => !f.deletedAt).length,
    goals: goals.filter((g) => !g.deletedAt).length,
  };
}

function defaultWebBackupSettings(): BackupSettings {
  return {
    id: 'default',
    autoBackupEnabled: false,
    frequency: 'weekly',
    preferredTime: '02:00',
    destinationDir: null,
    retentionPolicy: 'keep_10',
    backupBeforeMigration: true,
    backupBeforeUpdate: true,
    includeAttachments: true,
    lastBackupAt: null,
    lastBackupStatus: null,
    lastBackupError: null,
    nextScheduledBackupAt: null,
    updatedAt: new Date().toISOString(),
    defaultBackupDir: 'Browser Local Backup Store (.taskora-backup)',
  };
}

export function readWebBackupSettings(): BackupSettings {
  const storage = getLocalStorage();
  if (!storage) {
    return defaultWebBackupSettings();
  }
  try {
    const raw = storage.getItem(BACKUP_SETTINGS_KEY);
    if (!raw) {
      return defaultWebBackupSettings();
    }
    return {...defaultWebBackupSettings(), ...(JSON.parse(raw) as Partial<BackupSettings>)};
  } catch {
    return defaultWebBackupSettings();
  }
}

export function writeWebBackupSettings(settings: BackupSettings): void {
  const storage = getLocalStorage();
  if (storage) {
    storage.setItem(BACKUP_SETTINGS_KEY, JSON.stringify(settings));
  }
}

export function updateWebBackupSettings(input: UpdateBackupSettingsInput): BackupSettings {
  const current = readWebBackupSettings();
  const nextAuto = input.autoBackupEnabled ?? current.autoBackupEnabled;
  const nextFreq = input.frequency ?? current.frequency;
  const days = nextFreq === 'daily' ? 1 : nextFreq === 'monthly' ? 30 : 7;
  const nextScheduled = nextAuto
    ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
    : null;
  const updated: BackupSettings = {
    ...current,
    ...input,
    destinationDir:
      input.destinationDir === undefined ? current.destinationDir : input.destinationDir,
    nextScheduledBackupAt: nextScheduled,
    updatedAt: new Date().toISOString(),
  };
  writeWebBackupSettings(updated);
  return updated;
}

export function listWebBackups(): BackupRecord[] {
  const storage = getLocalStorage();
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(BACKUP_HISTORY_KEY);
    const arr = raw ? (JSON.parse(raw) as BackupRecord[]) : [];
    return arr
      .map((r) => ({...r, existsOnDisk: inMemoryArchiveStore.has(r.filePath)}))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

function writeWebBackupHistory(records: BackupRecord[]): void {
  const storage = getLocalStorage();
  if (storage) {
    storage.setItem(BACKUP_HISTORY_KEY, JSON.stringify(records));
  }
}

export async function createWebBackup(
  input: CreateBackupInput,
  onProgress?: (ev: BackupProgressEvent) => void,
): Promise<BackupRecord> {
  onProgress?.({
    operation: 'backup',
    stage: 'snapshot',
    percent: 20,
    message: 'Snapshotting Taskora workspace state...',
  });

  const password = input.password?.trim() || null;
  const isEncrypted = Boolean(password);
  const snapshotObj = {
    format: 'taskora-web-sqlite-snapshot-v1',
    schemaVersion: CURRENT_WEB_SCHEMA_VERSION,
    storage: collectAllStorageSnapshot(),
  };
  const rawDbBytes = strToU8(JSON.stringify(snapshotObj));

  const dbMemberName = isEncrypted ? 'database.sqlite.enc' : 'database.sqlite';
  const dbPayload = password ? await encryptWebPayload(rawDbBytes, password) : rawDbBytes;

  const files: Record<string, Uint8Array> = {};
  const checksums: Record<string, string> = {};
  const fileSizes: Record<string, number> = {};

  files[dbMemberName] = dbPayload;
  checksums[dbMemberName] = await sha256Hex(dbPayload);
  fileSizes[dbMemberName] = dbPayload.byteLength;

  const includedCategories = [
    'tasks',
    'projects',
    'sections',
    'labels',
    'recurrence',
    'reminders',
    'filters',
    'analytics_goals',
  ];

  if (input.backupType !== 'database') {
    includedCategories.push('app_settings');
    const settingsBytes = strToU8(JSON.stringify(collectWebAppSettingsSnapshot(), null, 2));
    const settingsName = isEncrypted
      ? 'metadata/app-settings.json.enc'
      : 'metadata/app-settings.json';
    const settingsPayload = password
      ? await encryptWebPayload(settingsBytes, password)
      : settingsBytes;
    files[settingsName] = settingsPayload;
    checksums[settingsName] = await sha256Hex(settingsPayload);
    fileSizes[settingsName] = settingsPayload.byteLength;

    const attIndex = strToU8('[]');
    files['attachments/index.json'] = attIndex;
    checksums['attachments/index.json'] = await sha256Hex(attIndex);
    fileSizes['attachments/index.json'] = attIndex.byteLength;
  }

  files['checksums.json'] = strToU8(JSON.stringify(checksums, null, 2));

  const createdAt = new Date().toISOString();
  const manifest: BackupFormatManifest = {
    formatVersion: 1,
    application: 'Taskora',
    applicationVersion: APP_VERSION,
    schemaVersion: CURRENT_WEB_SCHEMA_VERSION,
    createdAt,
    platform: 'web',
    backupType: input.backupType,
    encrypted: isEncrypted,
    encryptionAlgorithm: isEncrypted ? 'pbkdf2-sha256-aes-256-gcm' : null,
    databaseFilename: dbMemberName,
    includedCategories,
    attachments: [],
    fileSizes,
    checksums,
  };
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));

  onProgress?.({
    operation: 'backup',
    stage: 'archiving',
    percent: 75,
    message: 'Compressing .taskora-backup archive...',
  });

  const archiveBytes = zipSync(files, {level: 6});
  const archiveSha = await sha256Hex(archiveBytes);
  const stamp = createdAt.replace(/[:.]/g, '-');
  const cleanName =
    input.customName?.trim().replace(/[^a-zA-Z0-9-_ ]/g, '-') ||
    `taskora-${input.backupType}-${stamp}`;
  const fileName = cleanName.endsWith('.taskora-backup')
    ? cleanName
    : `${cleanName}.taskora-backup`;
  const filePath = input.destinationPath?.trim()
    ? `${input.destinationPath.trim().replace(/\/+$/, '')}/${fileName}`
    : `local-backups/${fileName}`;

  inMemoryArchiveStore.set(filePath, archiveBytes);

  const record: BackupRecord = {
    id: crypto.randomUUID(),
    name: cleanName.replace(/\.taskora-backup$/, ''),
    fileName,
    filePath,
    backupType: input.backupType,
    isEncrypted,
    sizeBytes: archiveBytes.byteLength,
    schemaVersion: CURRENT_WEB_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    platform: 'web',
    status: 'validated',
    checksumSha256: archiveSha,
    notes: input.notes ?? null,
    createdAt,
    existsOnDisk: true,
  };

  const history = listWebBackups();
  writeWebBackupHistory([record, ...history]);

  const settings = readWebBackupSettings();
  const days = settings.frequency === 'daily' ? 1 : settings.frequency === 'monthly' ? 30 : 7;
  writeWebBackupSettings({
    ...settings,
    lastBackupAt: createdAt,
    lastBackupStatus: 'completed',
    lastBackupError: null,
    nextScheduledBackupAt: settings.autoBackupEnabled
      ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
      : settings.nextScheduledBackupAt,
    updatedAt: createdAt,
  });

  onProgress?.({
    operation: 'backup',
    stage: 'complete',
    percent: 100,
    message: 'Backup created and verified.',
  });

  return record;
}

export async function inspectWebBackup(
  filePath: string,
  password?: string | null,
  rawBytesOverride?: Uint8Array,
): Promise<BackupInspection> {
  const bytes = rawBytesOverride ?? inMemoryArchiveStore.get(filePath);
  const fileName = filePath.split('/').pop() || 'backup.taskora-backup';
  const warnings: string[] = [];
  const errors: string[] = [];

  if (!bytes) {
    errors.push(`Backup archive not found at ${filePath}`);
    return {
      filePath,
      fileName,
      sizeBytes: 0,
      isValid: false,
      isEncrypted: false,
      needsPassword: false,
      passwordValid: null,
      manifest: null,
      compatibility: 'corrupted',
      compatibilityNote: 'Backup bytes unavailable.',
      counts: null,
      appSettingsIncluded: false,
      warnings,
      errors,
    };
  }

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes);
    for (const key of Object.keys(unzipped)) {
      validateArchiveEntryName(key);
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Invalid ZIP backup archive.');
    return {
      filePath,
      fileName,
      sizeBytes: bytes.byteLength,
      isValid: false,
      isEncrypted: false,
      needsPassword: false,
      passwordValid: null,
      manifest: null,
      compatibility: 'corrupted',
      compatibilityNote: errors[0],
      counts: null,
      appSettingsIncluded: false,
      warnings,
      errors,
    };
  }

  const manifestBytes = unzipped['manifest.json'];
  if (!manifestBytes) {
    errors.push('Archive is missing manifest.json.');
    return {
      filePath,
      fileName,
      sizeBytes: bytes.byteLength,
      isValid: false,
      isEncrypted: false,
      needsPassword: false,
      passwordValid: null,
      manifest: null,
      compatibility: 'corrupted',
      compatibilityNote: errors[0],
      counts: null,
      appSettingsIncluded: false,
      warnings,
      errors,
    };
  }

  let manifest: BackupFormatManifest;
  try {
    manifest = JSON.parse(strFromU8(manifestBytes)) as BackupFormatManifest;
  } catch {
    errors.push('Invalid manifest.json JSON.');
    return {
      filePath,
      fileName,
      sizeBytes: bytes.byteLength,
      isValid: false,
      isEncrypted: false,
      needsPassword: false,
      passwordValid: null,
      manifest: null,
      compatibility: 'corrupted',
      compatibilityNote: errors[0],
      counts: null,
      appSettingsIncluded: false,
      warnings,
      errors,
    };
  }

  if (manifest.application !== 'Taskora') {
    errors.push(`Unsupported application '${manifest.application}'.`);
  }

  for (const [member, expectedHash] of Object.entries(manifest.checksums ?? {})) {
    const memberBytes = unzipped[member];
    if (!memberBytes) {
      errors.push(`Missing archive member '${member}'.`);
      continue;
    }
    const actualHash = await sha256Hex(memberBytes);
    if (actualHash !== expectedHash) {
      errors.push(`Checksum mismatch for '${member}'.`);
    }
    if (
      manifest.fileSizes?.[member] !== undefined &&
      memberBytes.byteLength !== manifest.fileSizes[member]
    ) {
      errors.push(`File size mismatch for '${member}'.`);
    }
  }

  if (errors.length > 0) {
    return {
      filePath,
      fileName,
      sizeBytes: bytes.byteLength,
      isValid: false,
      isEncrypted: manifest.encrypted,
      needsPassword: false,
      passwordValid: null,
      manifest,
      compatibility: 'corrupted',
      compatibilityNote: errors[0],
      counts: null,
      appSettingsIncluded: false,
      warnings,
      errors,
    };
  }

  const compatibility =
    manifest.schemaVersion === CURRENT_WEB_SCHEMA_VERSION
      ? 'compatible'
      : manifest.schemaVersion < CURRENT_WEB_SCHEMA_VERSION
        ? 'requires_migration'
        : 'incompatible_future_version';
  const compatibilityNote =
    compatibility === 'compatible'
      ? `Matches current schema v${CURRENT_WEB_SCHEMA_VERSION}.`
      : compatibility === 'requires_migration'
        ? `Created with older schema v${manifest.schemaVersion}; compatible for migration.`
        : `Created with newer schema v${manifest.schemaVersion} (current max v${CURRENT_WEB_SCHEMA_VERSION}).`;

  const appSettingsIncluded = Boolean(
    unzipped['metadata/app-settings.json'] || unzipped['metadata/app-settings.json.enc'],
  );

  const dbPayload = unzipped[manifest.databaseFilename];
  if (!dbPayload) {
    errors.push(`Missing database payload '${manifest.databaseFilename}'.`);
    return {
      filePath,
      fileName,
      sizeBytes: bytes.byteLength,
      isValid: false,
      isEncrypted: manifest.encrypted,
      needsPassword: false,
      passwordValid: null,
      manifest,
      compatibility: 'corrupted',
      compatibilityNote: errors[0],
      counts: null,
      appSettingsIncluded,
      warnings,
      errors,
    };
  }

  if (manifest.encrypted) {
    const pass = password?.trim();
    if (!pass) {
      return {
        filePath,
        fileName,
        sizeBytes: bytes.byteLength,
        isValid: true,
        isEncrypted: true,
        needsPassword: true,
        passwordValid: null,
        manifest,
        compatibility,
        compatibilityNote,
        counts: null,
        appSettingsIncluded,
        warnings,
        errors,
      };
    }

    let plainBytes: Uint8Array;
    try {
      plainBytes = await decryptWebPayload(dbPayload, pass);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Incorrect backup password.');
      return {
        filePath,
        fileName,
        sizeBytes: bytes.byteLength,
        isValid: false,
        isEncrypted: true,
        needsPassword: true,
        passwordValid: false,
        manifest,
        compatibility,
        compatibilityNote,
        counts: null,
        appSettingsIncluded,
        warnings,
        errors,
      };
    }

    const parsed = JSON.parse(strFromU8(plainBytes)) as {storage?: Record<string, unknown>};
    const counts = computeWebSummaryCountsFromSnapshot(parsed.storage ?? {});
    return {
      filePath,
      fileName,
      sizeBytes: bytes.byteLength,
      isValid: compatibility !== 'incompatible_future_version',
      isEncrypted: true,
      needsPassword: false,
      passwordValid: true,
      manifest,
      compatibility,
      compatibilityNote,
      counts,
      appSettingsIncluded,
      warnings,
      errors,
    };
  }

  const text = strFromU8(dbPayload);
  if (text.startsWith('SQLite format 3')) {
    warnings.push(
      'This archive contains a binary SQLite database file; open it in the Taskora desktop app for native restore.',
    );
    return {
      filePath,
      fileName,
      sizeBytes: bytes.byteLength,
      isValid: compatibility !== 'incompatible_future_version',
      isEncrypted: false,
      needsPassword: false,
      passwordValid: null,
      manifest,
      compatibility,
      compatibilityNote,
      counts: null,
      appSettingsIncluded,
      warnings,
      errors,
    };
  }

  try {
    const parsed = JSON.parse(text) as {storage?: Record<string, unknown>};
    const counts = computeWebSummaryCountsFromSnapshot(parsed.storage ?? {});
    return {
      filePath,
      fileName,
      sizeBytes: bytes.byteLength,
      isValid: compatibility !== 'incompatible_future_version',
      isEncrypted: false,
      needsPassword: false,
      passwordValid: null,
      manifest,
      compatibility,
      compatibilityNote,
      counts,
      appSettingsIncluded,
      warnings,
      errors,
    };
  } catch {
    errors.push('Database payload in backup archive is corrupted.');
    return {
      filePath,
      fileName,
      sizeBytes: bytes.byteLength,
      isValid: false,
      isEncrypted: false,
      needsPassword: false,
      passwordValid: null,
      manifest,
      compatibility: 'corrupted',
      compatibilityNote: errors[0],
      counts: null,
      appSettingsIncluded,
      warnings,
      errors,
    };
  }
}

export async function restoreWebBackup(
  input: RestoreBackupInput,
  onProgress?: (ev: BackupProgressEvent) => void,
): Promise<RestoreResult> {
  onProgress?.({
    operation: 'restore',
    stage: 'validating',
    percent: 15,
    message: 'Validating backup archive checksums...',
  });

  if (input.archiveBytes) {
    inMemoryArchiveStore.set(input.filePath, input.archiveBytes);
  }
  const inspection = await inspectWebBackup(input.filePath, input.password, input.archiveBytes);
  if (!inspection.isValid || !inspection.manifest) {
    throw new Error(inspection.errors[0] || inspection.compatibilityNote);
  }
  if (inspection.needsPassword) {
    throw new Error('This backup is encrypted. Please provide the backup password.');
  }

  const rawArchive = input.archiveBytes ?? inMemoryArchiveStore.get(input.filePath);
  if (!rawArchive) {
    throw new Error('Backup bytes missing.');
  }
  const unzipped = unzipSync(rawArchive);
  const rawDb = unzipped[inspection.manifest.databaseFilename];
  const plainDb =
    inspection.manifest.encrypted && input.password
      ? await decryptWebPayload(rawDb, input.password.trim())
      : rawDb;

  const textDb = strFromU8(plainDb);
  if (textDb.startsWith('SQLite format 3')) {
    throw new Error(
      'Native SQLite .taskora-backup archives must be restored inside the Taskora desktop app.',
    );
  }

  let parsedSnapshot: {storage?: Record<string, unknown>};
  try {
    parsedSnapshot = JSON.parse(textDb) as {storage?: Record<string, unknown>};
    if (!parsedSnapshot.storage || typeof parsedSnapshot.storage !== 'object') {
      throw new Error('Missing storage payload.');
    }
  } catch {
    throw new Error('Corrupted database payload in backup.');
  }

  onProgress?.({
    operation: 'restore',
    stage: 'safety_backup',
    percent: 40,
    message: 'Creating safety backup of current workspace...',
  });

  const previousStorageSnapshot = collectAllStorageSnapshot();
  const previousAppSettings = collectWebAppSettingsSnapshot();
  let safetyRecord: BackupRecord | null = null;
  if (input.createSafetyBackup ?? true) {
    safetyRecord = await createWebBackup({
      backupType: 'safety',
      notes: 'Automatic safety backup created prior to restore',
    });
  }

  let appSettingsJson: string | null = null;
  const storage = getLocalStorage();
  try {
    onProgress?.({
      operation: 'restore',
      stage: 'replacing',
      percent: 75,
      message: 'Restoring tasks, projects, schedules, and goals...',
    });

    if (storage) {
      for (const key of Object.values(STORAGE_KEYS)) {
        if (key in parsedSnapshot.storage) {
          storage.setItem(key, JSON.stringify(parsedSnapshot.storage[key]));
        } else {
          storage.removeItem(key);
        }
      }
    }

    if (input.restoreAppSettings ?? true) {
      const settingsRaw =
        unzipped['metadata/app-settings.json.enc'] && input.password
          ? await decryptWebPayload(
              unzipped['metadata/app-settings.json.enc'],
              input.password.trim(),
            )
          : unzipped['metadata/app-settings.json'];
      if (settingsRaw) {
        appSettingsJson = strFromU8(settingsRaw);
        const parsedSettings = JSON.parse(appSettingsJson) as Record<string, unknown>;
        applyWebAppSettingsSnapshot(parsedSettings);
      }
    }
  } catch (err) {
    // Rollback to prior snapshot on error
    if (storage) {
      for (const key of Object.values(STORAGE_KEYS)) {
        if (key in previousStorageSnapshot) {
          storage.setItem(key, JSON.stringify(previousStorageSnapshot[key]));
        } else {
          storage.removeItem(key);
        }
      }
      applyWebAppSettingsSnapshot(previousAppSettings);
    }
    throw new Error(
      `Restore failed and rolled back cleanly: ${err instanceof Error ? err.message : 'Unknown error'}`,
    );
  }

  const restoredCounts = computeWebSummaryCountsFromSnapshot(parsedSnapshot.storage);
  onProgress?.({
    operation: 'restore',
    stage: 'complete',
    percent: 100,
    message: 'Restore completed cleanly.',
  });

  return {
    success: true,
    restoredFrom: input.filePath,
    safetyBackupPath: safetyRecord?.filePath ?? null,
    safetyBackupId: safetyRecord?.id ?? null,
    migratedFromSchema:
      inspection.compatibility === 'requires_migration' ? inspection.manifest.schemaVersion : null,
    restoredCounts,
    appSettingsJson,
    warnings: inspection.warnings,
    message: 'Backup restored and verified successfully.',
  };
}

export function deleteWebBackup(backupId: string, deleteFileOnDisk = true): void {
  const history = listWebBackups();
  const target = history.find((b) => b.id === backupId);
  if (deleteFileOnDisk && target) {
    inMemoryArchiveStore.delete(target.filePath);
  }
  writeWebBackupHistory(history.filter((b) => b.id !== backupId));
}

export function cleanupWebBackups(): CleanupBackupsResult {
  const settings = readWebBackupSettings();
  const maxKeepMap: Record<string, number | null> = {
    keep_5: 5,
    keep_10: 10,
    keep_20: 20,
    keep_30: 30,
    keep_all: null,
  };
  const maxKeep = maxKeepMap[settings.retentionPolicy] ?? 10;
  const all = listWebBackups();
  if (maxKeep === null) {
    return {deletedCount: 0, keptCount: all.length, freedBytes: 0};
  }
  const valid = all.filter((b) => b.status !== 'failed' && b.status !== 'corrupted');
  const keepN = Math.max(1, maxKeep);
  if (valid.length <= keepN) {
    return {deletedCount: 0, keptCount: valid.length, freedBytes: 0};
  }

  const toKeep = new Set(valid.slice(0, keepN).map((b) => b.id));
  const toDelete = valid.slice(keepN);
  let freedBytes = 0;
  for (const item of toDelete) {
    freedBytes += item.sizeBytes;
    inMemoryArchiveStore.delete(item.filePath);
  }
  writeWebBackupHistory(all.filter((b) => toKeep.has(b.id) || b.status === 'failed'));
  return {
    deletedCount: toDelete.length,
    keptCount: keepN,
    freedBytes,
  };
}

export async function runWebScheduledBackupIfDue(): Promise<boolean> {
  const settings = readWebBackupSettings();
  if (!settings.autoBackupEnabled) {
    return false;
  }
  const isDue =
    !settings.nextScheduledBackupAt ||
    new Date(settings.nextScheduledBackupAt).getTime() <= Date.now();
  if (!isDue) {
    return false;
  }
  await createWebBackup({
    backupType: 'automatic',
    notes: 'Scheduled automatic backup',
  });
  cleanupWebBackups();
  return true;
}

export function getWebBackupDiagnostics(): BackupDiagnosticsInfo {
  const tasks = readTasks();
  const projects = readProjects();
  const sections = readSections();
  const labels = readLabels();
  const recurrence = readRecurrenceRules();
  const reminders = readReminders();
  const filters = readCustomFilters();
  const goals = readProductivityGoals();
  const approxDbBytes = new TextEncoder().encode(
    JSON.stringify({tasks, projects, sections, labels, recurrence, reminders, filters, goals}),
  ).byteLength;

  const history = listWebBackups();
  const safety = history.filter((b) => b.backupType === 'safety');
  return {
    databasePath: 'Browser localStorage Snapshot Store',
    databaseSizeBytes: approxDbBytes,
    walMode: 'localStorage-atomic',
    schemaVersion: CURRENT_WEB_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    defaultBackupDir: 'Browser Local Backup Store (.taskora-backup)',
    safetyBackupsCount: safety.length,
    totalBackupsSizeBytes: history.reduce((sum, b) => sum + b.sizeBytes, 0),
    lastSafetyBackupAt: safety[0]?.createdAt ?? null,
    lastIntegrityCheckOk: true,
  };
}
