import {AlertTriangle, CheckCircle2, Lock, ShieldAlert} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {formatBytes} from '@/features/data-management/components/BackupHistoryTable';
import type {BackupInspection} from '@/features/data-management/types/backup';

interface RestorePreviewProps {
  inspection: BackupInspection;
}

export function RestorePreview({inspection}: RestorePreviewProps) {
  const manifest = inspection.manifest;
  const counts = inspection.counts;

  return (
    <div className="space-y-3 rounded-lg border border-border-default bg-surface-secondary/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-content-main">{inspection.fileName}</p>
          <p className="text-xs text-content-secondary font-mono tabular-nums">
            {formatBytes(inspection.sizeBytes)}
            {manifest ? ` · Created ${new Date(manifest.createdAt).toLocaleString()}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {inspection.isEncrypted && (
            <Badge variant="primary">
              <Lock className="h-3 w-3" />
              Encrypted
            </Badge>
          )}
          <Badge
            variant={
              inspection.compatibility === 'compatible'
                ? 'success'
                : inspection.compatibility === 'requires_migration'
                  ? 'warning'
                  : 'danger'
            }
          >
            {inspection.isValid ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <ShieldAlert className="h-3 w-3" />
            )}
            {inspection.compatibility.replace(/_/g, ' ')}
          </Badge>
        </div>
      </div>

      <p className="text-xs text-content-secondary">{inspection.compatibilityNote}</p>

      {manifest && (
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-md border border-border-subtle bg-surface-card px-2.5 py-2">
            <span className="text-content-muted">App Version</span>
            <p className="mt-0.5 font-mono text-content-main">{manifest.applicationVersion}</p>
          </div>
          <div className="rounded-md border border-border-subtle bg-surface-card px-2.5 py-2">
            <span className="text-content-muted">Schema Version</span>
            <p className="mt-0.5 font-mono text-content-main tabular-nums">
              v{manifest.schemaVersion}
            </p>
          </div>
          <div className="rounded-md border border-border-subtle bg-surface-card px-2.5 py-2">
            <span className="text-content-muted">Platform</span>
            <p className="mt-0.5 font-mono uppercase text-content-main">{manifest.platform}</p>
          </div>
          <div className="rounded-md border border-border-subtle bg-surface-card px-2.5 py-2">
            <span className="text-content-muted">Settings</span>
            <p className="mt-0.5 font-medium text-content-main">
              {inspection.appSettingsIncluded ? 'Included' : 'Database only'}
            </p>
          </div>
        </div>
      )}

      {counts && (
        <div className="grid grid-cols-3 gap-2 text-xs sm:grid-cols-6">
          {[
            {label: 'Tasks', value: counts.totalTasks},
            {label: 'Active', value: counts.activeTasks},
            {label: 'Completed', value: counts.completedTasks},
            {label: 'Projects', value: counts.projects},
            {label: 'Labels', value: counts.labels},
            {label: 'Goals', value: counts.goals},
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-md border border-border-subtle bg-surface-card px-2.5 py-2"
            >
              <span className="text-content-muted">{stat.label}</span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-content-main tabular-nums">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {inspection.warnings.length > 0 && (
        <div className="space-y-1 rounded-md border border-status-warning/30 bg-status-warning-subtle p-2.5 text-xs text-content-main">
          {inspection.warnings.map((w) => (
            <p key={w} className="flex items-start gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-status-warning mt-0.5" />
              <span>{w}</span>
            </p>
          ))}
        </div>
      )}

      {inspection.errors.length > 0 && (
        <div className="space-y-1 rounded-md border border-status-danger/30 bg-status-danger-subtle p-2.5 text-xs text-status-danger">
          {inspection.errors.map((err) => (
            <p key={err}>{err}</p>
          ))}
        </div>
      )}
    </div>
  );
}
