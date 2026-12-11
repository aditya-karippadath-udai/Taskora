import {useEffect, useState} from 'react';
import {toast} from 'sonner';
import {Calendar, Download, FileCode2, FileSpreadsheet} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {formatBytes} from '@/features/data-management/components/BackupHistoryTable';
import {useExport} from '@/features/data-management/hooks/useExport';
import {downloadExportText, exportService} from '@/features/data-management/services/exportService';
import {
  EXPORTABLE_TASK_FIELDS,
  type ExportFormat,
  type ExportScope,
  type ExportTasksRequest,
} from '@/features/data-management/types/export';
import {useFilterStore} from '@/features/filters/stores/filterStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {isTauriRuntime} from '@/services/tauri';

export function ExportDialog() {
  const {preview, isLoadingPreview, isExporting, loadPreview, runTasksExport, runCalendarExport} =
    useExport();
  const projects = useProjectStore((s) => s.projects);
  const labels = useLabelStore((s) => s.labels);
  const filters = useFilterStore((s) => s.filters);

  const [format, setFormat] = useState<ExportFormat>('json');
  const [scope, setScope] = useState<ExportScope>('all_tasks');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedLabelId, setSelectedLabelId] = useState<string>('');
  const [selectedFilterId, setSelectedFilterId] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [includeCompleted, setIncludeCompleted] = useState(true);
  const [includeSubtasks, setIncludeSubtasks] = useState(true);
  const [selectedFields, setSelectedFields] = useState<string[]>(
    EXPORTABLE_TASK_FIELDS.map((f) => f.id),
  );

  const buildRequest = (): ExportTasksRequest => ({
    format,
    scope,
    projectIds:
      (scope === 'project' || scope === 'projects') && selectedProjectId
        ? [selectedProjectId]
        : undefined,
    labelId: scope === 'label' && selectedLabelId ? selectedLabelId : undefined,
    filterId: scope === 'custom_filter' && selectedFilterId ? selectedFilterId : undefined,
    dateFrom: scope === 'date_range' && dateFrom ? dateFrom : undefined,
    dateTo: scope === 'date_range' && dateTo ? dateTo : undefined,
    includeCompleted,
    includeSubtasks,
    fields:
      format !== 'ical' && scope !== 'full_workspace' && selectedFields.length > 0
        ? selectedFields
        : undefined,
  });

  useEffect(() => {
    void loadPreview(buildRequest());
  }, [
    format,
    scope,
    selectedProjectId,
    selectedLabelId,
    selectedFilterId,
    dateFrom,
    dateTo,
    includeCompleted,
    includeSubtasks,
  ]);

  const toggleField = (fieldId: string) => {
    setSelectedFields((prev) =>
      prev.includes(fieldId) ? prev.filter((f) => f !== fieldId) : [...prev, fieldId],
    );
  };

  const handleExport = async () => {
    const ext = format === 'json' ? 'json' : format === 'csv' ? 'csv' : 'ics';
    const defaultName = `taskora-${scope}-${new Date().toISOString().slice(0, 10)}.${ext}`;

    try {
      const outputPath = isTauriRuntime()
        ? await exportService.pickSavePath(defaultName, ext)
        : null;
      if (isTauriRuntime() && !outputPath) {
        return;
      }

      const req = buildRequest();
      const result =
        format === 'ical'
          ? await runCalendarExport({
              scope: req.scope,
              projectIds: req.projectIds,
              labelId: req.labelId,
              dateFrom: req.dateFrom,
              dateTo: req.dateTo,
              includeCompleted: req.includeCompleted,
              includeTasksWithoutDueDate: false,
              outputPath,
            })
          : await runTasksExport({...req, outputPath});

      if (!isTauriRuntime() && result.content) {
        downloadExportText(result.content, defaultName, format);
      }

      toast.success(
        `Exported ${result.recordCount} record(s) (${formatBytes(result.sizeBytes)}) as ${format.toUpperCase()}.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Export Format & Scope</CardTitle>
          <CardDescription>
            Export tasks, projects, schedules, or your entire logical workspace into portable JSON,
            CSV, or iCalendar (.ics) files.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                {
                  id: 'json',
                  title: 'JSON',
                  desc: 'Full metadata, nested fields & full workspace export',
                  icon: FileCode2,
                },
                {
                  id: 'csv',
                  title: 'CSV Spreadsheet',
                  desc: 'RFC 4180 table with project & label names',
                  icon: FileSpreadsheet,
                },
                {
                  id: 'ical',
                  title: 'iCalendar (.ics)',
                  desc: 'Calendar events compatible with Thunderbird, GNOME & Outlook',
                  icon: Calendar,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = format === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFormat(item.id)}
                  className={`flex flex-col items-start gap-2 rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-accent-primary bg-surface-active'
                      : 'border-border-default bg-surface-secondary/30 hover:bg-surface-hover'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-accent-primary' : 'text-content-secondary'}`}
                  />
                  <div>
                    <p className="text-sm font-semibold text-content-main">{item.title}</p>
                    <p className="mt-0.5 text-xs text-content-secondary">{item.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-content-secondary">Export Scope</label>
              <Select value={scope} onValueChange={(v) => setScope(v as ExportScope)}>
                <SelectTrigger aria-label="Export Scope">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all_tasks">All Tasks</SelectItem>
                  <SelectItem value="active_tasks">Active Tasks Only</SelectItem>
                  <SelectItem value="completed_tasks">Completed Tasks Only</SelectItem>
                  <SelectItem value="overdue_tasks">Overdue Tasks</SelectItem>
                  <SelectItem value="project">Specific Project</SelectItem>
                  <SelectItem value="label">Specific Label</SelectItem>
                  <SelectItem value="custom_filter">Saved Custom Filter</SelectItem>
                  <SelectItem value="date_range">Date Range</SelectItem>
                  {format === 'json' && (
                    <SelectItem value="full_workspace">
                      Complete Logical Workspace (JSON)
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            {(scope === 'project' || scope === 'projects') && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">Project</label>
                <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                  <SelectTrigger aria-label="Select Project">
                    <SelectValue placeholder="All Projects" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {scope === 'label' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">Label</label>
                <Select value={selectedLabelId} onValueChange={setSelectedLabelId}>
                  <SelectTrigger aria-label="Select Label">
                    <SelectValue placeholder="Choose a label" />
                  </SelectTrigger>
                  <SelectContent>
                    {labels.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {scope === 'custom_filter' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">Custom Filter</label>
                <Select value={selectedFilterId} onValueChange={setSelectedFilterId}>
                  <SelectTrigger aria-label="Select Filter">
                    <SelectValue placeholder="Choose a saved filter" />
                  </SelectTrigger>
                  <SelectContent>
                    {filters.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {scope === 'date_range' && (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-content-secondary">From</label>
                  <Input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-content-secondary">To</label>
                  <Input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          {scope !== 'full_workspace' && (
            <div className="flex flex-wrap gap-6 border-t border-border-subtle pt-4">
              <div className="flex items-center gap-2.5">
                <Switch
                  checked={includeCompleted}
                  onCheckedChange={setIncludeCompleted}
                  aria-label="Include Completed Tasks"
                />
                <span className="text-xs text-content-main">Include completed tasks</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Switch
                  checked={includeSubtasks}
                  onCheckedChange={setIncludeSubtasks}
                  aria-label="Include Subtasks"
                />
                <span className="text-xs text-content-main">Include subtasks</span>
              </div>
            </div>
          )}

          {format !== 'ical' && scope !== 'full_workspace' && (
            <div className="space-y-2 border-t border-border-subtle pt-4">
              <p className="text-xs font-medium text-content-secondary">Included Fields</p>
              <div className="flex flex-wrap gap-2">
                {EXPORTABLE_TASK_FIELDS.map((field) => {
                  const checked = selectedFields.includes(field.id);
                  return (
                    <button
                      key={field.id}
                      type="button"
                      onClick={() => toggleField(field.id)}
                      className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                        checked
                          ? 'border-accent-primary bg-surface-active text-accent-primary font-medium'
                          : 'border-border-default bg-surface-secondary/30 text-content-secondary hover:bg-surface-hover'
                      }`}
                    >
                      {field.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Export Preview & Action */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Export Preview</CardTitle>
            <CardDescription>
              {isLoadingPreview
                ? 'Calculating export scope...'
                : preview
                  ? `${preview.taskCount} task(s) · ~${formatBytes(preview.estimatedSizeBytes)}`
                  : 'Ready to export'}
            </CardDescription>
          </div>
          <Button type="button" disabled={isExporting} onClick={() => void handleExport()}>
            <Download className="h-4 w-4" />
            {isExporting ? 'Exporting...' : `Export ${format.toUpperCase()}`}
          </Button>
        </CardHeader>
        {preview && preview.warnings.length > 0 && (
          <CardContent className="pt-0">
            <div className="rounded-md border border-status-warning/30 bg-status-warning-subtle p-3 text-xs text-content-main">
              {preview.warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
            </div>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
