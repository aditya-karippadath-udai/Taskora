import {useCallback, useEffect, useState} from 'react';
import {
  CheckCircle2,
  Download,
  FolderOpen,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Trash2,
  XCircle,
} from 'lucide-react';
import {toast} from 'sonner';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {diagnosticsService} from '@/features/desktop/services/diagnosticsService';
import type {AppDiagnosticsReport} from '@/features/desktop/types/desktop';
import {isTauriRuntime} from '@/services/tauri';
import {cn} from '@/utils/cn';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DiagnosticsSection() {
  const [report, setReport] = useState<AppDiagnosticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [clearingLogs, setClearingLogs] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const next = await diagnosticsService.getReport();
      setReport(next);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to load diagnostics report.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleRunChecks = async () => {
    setLoading(true);
    try {
      await diagnosticsService.runHealthChecks();
      const refreshed = await diagnosticsService.getReport();
      setReport(refreshed);
      toast.success('Health checks completed');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Health check failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleExportBundle = async () => {
    setExporting(true);
    try {
      const result = await diagnosticsService.exportDiagnosticBundle();
      toast.success(
        result.savedPath
          ? `Diagnostic report exported (${result.savedPath})`
          : 'Diagnostic report prepared',
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to export diagnostic report.');
    } finally {
      setExporting(false);
    }
  };

  const handleClearLogs = async () => {
    setClearingLogs(true);
    try {
      await diagnosticsService.clearLogs();
      await loadReport();
      toast.success('Diagnostic logs cleared');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to clear diagnostic logs.');
    } finally {
      setClearingLogs(false);
    }
  };

  const handleOpenDataDir = async () => {
    try {
      await diagnosticsService.openDataDirectory();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to open data directory.');
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-accent-primary" />
              System &amp; Storage Diagnostics
            </CardTitle>
            <CardDescription>
              Offline runtime details, SQLite schema health, and redacted diagnostic bundle export.
              Task titles, descriptions, and secrets are never included.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() => void handleRunChecks()}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Run Health Checks
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={exporting || !report}
              onClick={() => void handleExportBundle()}
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Exporting...' : 'Export Report'}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {loading && !report ? (
            <LoadingIndicator label="Inspecting local database and runtime..." />
          ) : (
            report && (
              <>
                <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-secondary/40">
                  <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                    <span className="text-content-secondary">Version &amp; Runtime</span>
                    <span className="font-mono text-xs text-content-main tabular-nums">
                      {report.appName} v{report.appVersion} · {report.tauriVersion}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                    <span className="text-content-secondary">Operating System</span>
                    <span className="font-mono text-xs text-content-main">
                      {report.osPlatform} ({report.osArch})
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                    <span className="text-content-secondary">SQLite Schema &amp; Size</span>
                    <span className="font-mono text-xs text-content-main tabular-nums">
                      v{report.schemaVersion} · {formatBytes(report.databaseSizeBytes)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-content-secondary shrink-0">Database File</span>
                    <span className="font-mono text-xs text-content-main break-all sm:text-right">
                      {report.databasePath}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-content-secondary shrink-0">Data Directory</span>
                    <div className="flex items-center gap-2 sm:justify-end">
                      <span className="font-mono text-xs text-content-main break-all">
                        {report.dataDirectory}
                      </span>
                      {isTauriRuntime() && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleOpenDataDir()}
                          className="h-7 px-2 text-xs shrink-0"
                        >
                          <FolderOpen className="h-3 w-3" />
                          Open
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-content-secondary shrink-0">Backup Directory</span>
                    <span className="font-mono text-xs text-content-main break-all sm:text-right">
                      {report.backupDirectory}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-content-secondary">
                    <ShieldCheck className="h-3.5 w-3.5 text-accent-secondary" />
                    <span>Integrity &amp; Desktop Checks</span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {report.checks.map((check) => (
                      <div
                        key={check.name}
                        className="flex items-start gap-2.5 rounded-lg border border-border-default bg-surface-card p-3"
                      >
                        {check.passed ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-secondary" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-warning" />
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-content-main">
                              {check.name}
                            </span>
                            <Badge variant={check.passed ? 'success' : 'warning'}>
                              {check.passed ? 'Pass' : 'Notice'}
                            </Badge>
                          </div>
                          <p className="text-[11px] leading-relaxed text-content-secondary">
                            {check.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="text-base">Recent Diagnostic Logs (Redacted)</CardTitle>
            <CardDescription>
              Stores sanitized operational events locally with automatic redaction of sensitive
              tokens and keys.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={clearingLogs || !report || report.recentLogs.length === 0}
            onClick={() => void handleClearLogs()}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Logs
          </Button>
        </CardHeader>
        <CardContent>
          {!report || report.recentLogs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border-default p-4 text-center text-xs text-content-muted">
              No diagnostic events recorded yet.
            </p>
          ) : (
            <div className="max-h-64 divide-y divide-border-subtle overflow-y-auto rounded-lg border border-border-default bg-surface-secondary/35">
              {report.recentLogs.map((entry) => (
                <div key={entry.id} className="px-3.5 py-2 text-xs space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2">
                      <Badge
                        variant={
                          entry.level === 'error'
                            ? 'danger'
                            : entry.level === 'warn'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {entry.level.toUpperCase()}
                      </Badge>
                      <span className="font-mono text-[11px] text-content-secondary">
                        {entry.category}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-content-muted tabular-nums">
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-content-main break-all">
                    {entry.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
