import {invoke} from '@tauri-apps/api/core';
import type {AppRuntimeInfo, HealthCheckResponse} from '@/types/system';
import {APP_NAME, APP_VERSION} from '@/utils/constants';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function checkBackendHealth(): Promise<HealthCheckResponse> {
  if (!isTauriRuntime()) {
    return {
      status: 'ok',
      appName: APP_NAME,
      version: APP_VERSION,
      platform: 'Web Preview',
      sqliteInitialized: false,
      databasePath: 'Requires Tauri desktop runtime (OS AppData / XDG data dir)',
      schemaVersion: 0,
      message:
        'Running in browser preview. SQLite initializes automatically inside the Tauri v2 desktop binary.',
    };
  }

  return invoke<HealthCheckResponse>('health_check');
}

export async function fetchAppRuntimeInfo(): Promise<AppRuntimeInfo> {
  if (!isTauriRuntime()) {
    return {
      isTauri: false,
      platformLabel: 'Browser Preview',
      dataDirectory: 'OS-managed in Tauri desktop build',
      databasePath: 'taskora.db (desktop runtime only)',
      sqliteConnected: false,
      appVersion: APP_VERSION,
    };
  }

  return invoke<AppRuntimeInfo>('get_app_info');
}
