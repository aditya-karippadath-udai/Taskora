export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  appName: string;
  version: string;
  platform: string;
  sqliteInitialized: boolean;
  databasePath: string;
  schemaVersion: number;
  message: string;
}

export interface AppRuntimeInfo {
  isTauri: boolean;
  platformLabel: string;
  dataDirectory: string;
  databasePath: string;
  sqliteConnected: boolean;
  appVersion: string;
}
