import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {APP_NAME, APP_VERSION} from '@/utils/constants';
import type {
  AppDiagnosticsReport,
  DiagnosticCheckItem,
  DiagnosticLogEntry,
} from '@/features/desktop/types/desktop';

const WEB_DIAGNOSTIC_LOGS_KEY = 'taskora-diagnostic-logs';
const MAX_WEB_LOGS = 100;

const SENSITIVE_MARKERS = [
  'password=',
  'passphrase=',
  'secret=',
  'token=',
  'key=',
  'authorization:',
  'bearer ',
];

export function redactDiagnosticText(raw: string): string {
  let clean = raw.replace(/[\r\n]+/g, ' ').trim();
  const lower = clean.toLowerCase();
  for (const marker of SENSITIVE_MARKERS) {
    const idx = lower.indexOf(marker);
    if (idx !== -1) {
      clean = `${clean.slice(0, idx + marker.length)}[REDACTED]`;
      break;
    }
  }
  if (clean.length > 500) {
    clean = `${clean.slice(0, 500)}...`;
  }
  return clean;
}

export function validateExternalUrl(rawUrl: string): {
  valid: boolean;
  url?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {valid: false, error: 'URL cannot be empty.'};
  }
  if (/[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    return {valid: false, error: 'URL contains whitespace or control characters.'};
  }
  const lower = trimmed.toLowerCase();
  if (!lower.startsWith('https://') && !lower.startsWith('http://')) {
    return {valid: false, error: 'Only http:// and https:// URLs are permitted.'};
  }
  const afterScheme = lower.startsWith('https://') ? trimmed.slice(8) : trimmed.slice(7);
  const authority = afterScheme.split('/')[0] ?? '';
  if (!authority || authority.startsWith('.') || authority.includes('@')) {
    return {valid: false, error: 'URL host is missing or invalid.'};
  }
  if (/[`$|;<>"]/.test(trimmed)) {
    return {valid: false, error: 'URL contains disallowed characters.'};
  }
  return {valid: true, url: trimmed};
}

function readWebLogs(): DiagnosticLogEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(WEB_DIAGNOSTIC_LOGS_KEY);
    return raw ? (JSON.parse(raw) as DiagnosticLogEntry[]) : [];
  } catch {
    return [];
  }
}

function writeWebLogs(logs: DiagnosticLogEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(WEB_DIAGNOSTIC_LOGS_KEY, JSON.stringify(logs.slice(0, MAX_WEB_LOGS)));
  } catch {
    // ignore storage quota errors
  }
}

export const diagnosticsService = {
  async getReport(): Promise<AppDiagnosticsReport> {
    if (!isTauriRuntime()) {
      const checks = await this.runHealthChecks();
      return {
        appName: APP_NAME,
        appVersion: APP_VERSION,
        tauriVersion: 'Web Preview',
        osPlatform: typeof navigator !== 'undefined' ? navigator.platform || 'Browser' : 'Browser',
        osArch: 'web',
        schemaVersion: 10,
        databasePath: 'Browser localStorage fallback (SQLite active in desktop build)',
        databaseSizeBytes: 0,
        dataDirectory: 'Browser storage',
        backupDirectory: 'Managed on desktop runtime',
        traySupported: false,
        autostartEnabled: false,
        notificationsPaused: false,
        enabledFeatures: [
          'local_persistence',
          'natural_language_parser',
          'recurrence_engine',
          'advanced_search_filters',
          'productivity_analytics',
          'command_palette_and_undo',
        ],
        recentLogs: readWebLogs(),
        checks,
        generatedAt: new Date().toISOString(),
      };
    }
    return invoke<AppDiagnosticsReport>('get_app_diagnostics');
  },

  async runHealthChecks(): Promise<DiagnosticCheckItem[]> {
    if (!isTauriRuntime()) {
      let storageOk = true;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('taskora-health-probe', '1');
          localStorage.removeItem('taskora-health-probe');
        }
      } catch {
        storageOk = false;
      }
      return [
        {
          name: 'Local Storage Persistence',
          passed: storageOk,
          detail: storageOk
            ? 'Browser localStorage read/write verification succeeded.'
            : 'Browser localStorage is unavailable or full.',
        },
        {
          name: 'Desktop Runtime',
          passed: false,
          detail: 'Running in browser preview. Native tray and SQLite checks run in Tauri desktop.',
        },
      ];
    }
    return invoke<DiagnosticCheckItem[]>('run_diagnostic_checks');
  },

  async recordLog(
    level: 'info' | 'warn' | 'error',
    category: string,
    message: string,
  ): Promise<DiagnosticLogEntry | null> {
    const cleanCategory = redactDiagnosticText(category) || 'app';
    const cleanMessage = redactDiagnosticText(message);
    if (!cleanMessage) return null;

    if (!isTauriRuntime()) {
      const entry: DiagnosticLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        level,
        category: cleanCategory,
        message: cleanMessage,
        createdAt: new Date().toISOString(),
      };
      const existing = readWebLogs();
      writeWebLogs([entry, ...existing]);
      return entry;
    }

    return invoke<DiagnosticLogEntry>('record_diagnostic_log', {
      level,
      category: cleanCategory,
      message: cleanMessage,
    });
  },

  async clearLogs(): Promise<void> {
    if (!isTauriRuntime()) {
      writeWebLogs([]);
      return;
    }
    return invoke<void>('clear_diagnostic_logs');
  },

  async exportDiagnosticBundle(): Promise<{savedPath: string | null; json: string}> {
    const report = await this.getReport();
    const redactedReport: AppDiagnosticsReport = {
      ...report,
      recentLogs: report.recentLogs.map((entry) => ({
        ...entry,
        message: redactDiagnosticText(entry.message),
      })),
    };
    const json = JSON.stringify(redactedReport, null, 2);

    if (!isTauriRuntime()) {
      if (typeof document !== 'undefined') {
        const blob = new Blob([json], {type: 'application/json'});
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'taskora-diagnostics.json';
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      }
      return {savedPath: 'taskora-diagnostics.json', json};
    }

    const savedPath = await invoke<string | null>('export_diagnostic_bundle');
    return {savedPath, json};
  },

  async openExternalUrl(rawUrl: string): Promise<void> {
    const check = validateExternalUrl(rawUrl);
    if (!check.valid || !check.url) {
      throw new Error(check.error ?? 'Invalid external URL.');
    }
    if (!isTauriRuntime()) {
      return;
    }
    return invoke<void>('open_external_url', {url: check.url});
  },

  async openDataDirectory(): Promise<void> {
    if (!isTauriRuntime()) return;
    return invoke<void>('open_data_directory');
  },
};
