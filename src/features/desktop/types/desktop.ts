export interface WindowPreferences {
  id: string;
  startMaximized: boolean;
  minimizeToTray: boolean;
  closeToTray: boolean;
  rememberWindowPosition: boolean;
  startMinimized: boolean;
  confirmBeforeExit: boolean;
  updatedAt: string;
}

export interface UpdateWindowPreferencesInput {
  startMaximized?: boolean;
  minimizeToTray?: boolean;
  closeToTray?: boolean;
  rememberWindowPosition?: boolean;
  startMinimized?: boolean;
  confirmBeforeExit?: boolean;
}

export interface SavedWindowGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  isMaximized: boolean;
  monitorName: string | null;
  updatedAt: string;
}

export interface MonitorRect {
  x: number;
  y: number;
  width: number;
  height: number;
  isPrimary?: boolean;
}

export interface DiagnosticLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error';
  category: string;
  message: string;
  createdAt: string;
}

export interface DiagnosticCheckItem {
  name: string;
  passed: boolean;
  detail: string;
}

export interface AppDiagnosticsReport {
  appName: string;
  appVersion: string;
  tauriVersion: string;
  osPlatform: string;
  osArch: string;
  schemaVersion: number;
  databasePath: string;
  databaseSizeBytes: number;
  dataDirectory: string;
  backupDirectory: string;
  traySupported: boolean;
  autostartEnabled: boolean;
  notificationsPaused: boolean;
  enabledFeatures: string[];
  recentLogs: DiagnosticLogEntry[];
  checks: DiagnosticCheckItem[];
  generatedAt: string;
}
