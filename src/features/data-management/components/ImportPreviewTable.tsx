import {AlertTriangle, CheckCircle2, Copy, XCircle} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import type {ImportPreviewResponse} from '@/features/data-management/types/import';

interface ImportPreviewTableProps {
  preview: ImportPreviewResponse;
}

export function ImportPreviewTable({preview}: ImportPreviewTableProps) {
  const displayRows = preview.rows.slice(0, 60);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
        {[
          {label: 'Total Rows', value: preview.totalRows},
          {label: 'Valid', value: preview.validRows},
          {label: 'Invalid', value: preview.invalidRows},
          {label: 'Duplicates', value: preview.duplicateRows},
          {label: 'New Projects', value: preview.projectsToCreate.length},
          {label: 'New Labels', value: preview.labelsToCreate.length},
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-lg border border-border-default bg-surface-card px-3 py-2.5"
          >
            <span className="text-xs text-content-muted">{stat.label}</span>
            <p className="mt-0.5 font-mono text-lg font-semibold text-content-main tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {preview.warnings.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-status-warning/30 bg-status-warning-subtle p-3 text-xs text-content-main">
          {preview.warnings.map((w) => (
            <p key={w} className="flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-status-warning mt-0.5" />
              <span>{w}</span>
            </p>
          ))}
        </div>
      )}

      {(preview.projectsToCreate.length > 0 || preview.labelsToCreate.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border-default bg-surface-secondary/20 px-3.5 py-2.5 text-xs">
          {preview.projectsToCreate.length > 0 && (
            <span className="text-content-secondary">
              <strong className="text-content-main">Projects to create:</strong>{' '}
              {preview.projectsToCreate.join(', ')}
            </span>
          )}
          {preview.labelsToCreate.length > 0 && (
            <span className="text-content-secondary">
              <strong className="text-content-main">Labels to create:</strong>{' '}
              {preview.labelsToCreate.join(', ')}
            </span>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-border-default bg-surface-card">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border-subtle bg-surface-secondary/40 text-content-secondary">
            <tr>
              <th className="px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Title</th>
              <th className="px-3 py-2 font-medium">Project / Section</th>
              <th className="px-3 py-2 font-medium">Priority</th>
              <th className="px-3 py-2 font-medium">Due</th>
              <th className="px-3 py-2 font-medium">Labels</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {displayRows.map((row) => (
              <tr key={row.rowIndex} className="hover:bg-surface-hover/40">
                <td className="px-3 py-2 font-mono text-content-muted tabular-nums">
                  {row.rowIndex + 1}
                </td>
                <td className="px-3 py-2">
                  <div className="font-medium text-content-main">
                    {row.parentRowIndex !== null && (
                      <span className="mr-1.5 text-content-muted">↳</span>
                    )}
                    {row.title || <span className="italic text-status-danger">Missing title</span>}
                  </div>
                  {row.validationError && (
                    <p className="mt-0.5 text-[11px] text-status-danger">{row.validationError}</p>
                  )}
                  {row.warnings.map((w) => (
                    <p key={w} className="mt-0.5 text-[11px] text-status-warning">
                      {w}
                    </p>
                  ))}
                </td>
                <td className="px-3 py-2 text-content-secondary">
                  {row.projectName ?? 'Inbox'}
                  {row.sectionName ? ` / ${row.sectionName}` : ''}
                </td>
                <td className="px-3 py-2 font-mono tabular-nums">P{row.priority}</td>
                <td className="px-3 py-2 font-mono text-content-secondary tabular-nums">
                  {row.dueDate ?? '—'}
                  {row.dueTime ? ` ${row.dueTime}` : ''}
                </td>
                <td className="px-3 py-2 text-content-secondary">
                  {row.labels.length > 0 ? row.labels.join(', ') : '—'}
                </td>
                <td className="px-3 py-2">
                  {!row.isValid ? (
                    <Badge variant="danger">
                      <XCircle className="h-3 w-3" />
                      Invalid
                    </Badge>
                  ) : row.duplicateOfTaskId ? (
                    <Badge variant="warning" title={row.duplicateReason ?? undefined}>
                      <Copy className="h-3 w-3" />
                      Duplicate
                    </Badge>
                  ) : (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      Ready
                    </Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {preview.rows.length > 60 && (
          <div className="border-t border-border-subtle px-3 py-2 text-xs text-content-muted">
            Showing first 60 of {preview.rows.length} rows.
          </div>
        )}
      </div>
    </div>
  );
}
