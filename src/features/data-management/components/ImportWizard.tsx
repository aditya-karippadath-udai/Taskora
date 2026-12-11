import {useRef, useState} from 'react';
import {toast} from 'sonner';
import {CheckCircle2, FileUp, FolderOpen, History, Upload} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {isTauriRuntime} from '@/services/tauri';
import {importService} from '@/features/data-management/services/importService';
import {useImport} from '@/features/data-management/hooks/useImport';
import {ImportFieldMapper} from '@/features/data-management/components/ImportFieldMapper';
import {ImportPreviewTable} from '@/features/data-management/components/ImportPreviewTable';
import {DuplicateResolutionDialog} from '@/features/data-management/components/DuplicateResolutionDialog';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import type {
  CsvColumnMapping,
  DuplicateOverride,
  DuplicateStrategy,
  ImportFormat,
} from '@/features/data-management/types/import';

export function ImportWizard() {
  const {
    importHistory,
    preview,
    setPreview,
    result,
    setResult,
    isParsing,
    isExecuting,
    parseAndPreview,
    executeImport,
  } = useImport();
  const projects = useProjectStore((s) => s.projects);

  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [formatOverride, setFormatOverride] = useState<ImportFormat | 'auto'>('auto');
  const [columnMapping, setColumnMapping] = useState<CsvColumnMapping[] | null>(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState<DuplicateStrategy>('skip');
  const [overrides, setOverrides] = useState<DuplicateOverride[]>([]);
  const [defaultProjectId, setDefaultProjectId] = useState<string>('inbox');
  const [skipInvalidRows, setSkipInvalidRows] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const runPreview = async (
    nextName: string,
    nextPath: string | null,
    nextContent: string | null,
    nextFormat: ImportFormat | 'auto',
    nextMapping: CsvColumnMapping[] | null,
  ) => {
    setError(null);
    setResult(null);
    try {
      const res = await parseAndPreview({
        fileName: nextName,
        filePath: nextPath,
        content: nextContent,
        formatOverride: nextFormat === 'auto' ? null : nextFormat,
        columnMapping: nextMapping,
      });
      if (!nextMapping && res.suggestedMapping.length > 0) {
        setColumnMapping(res.suggestedMapping);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse import file.');
    }
  };

  const handleDesktopSelect = async () => {
    const picked = await importService.pickImportFile();
    if (!picked) return;
    const baseName = picked.split(/[/\\]/).pop() || picked;
    setFilePath(picked);
    setFileContent(null);
    setFileName(baseName);
    setColumnMapping(null);
    setOverrides([]);
    await runPreview(baseName, picked, null, formatOverride, null);
  };

  const handleWebSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setFilePath(null);
    setFileContent(text);
    setFileName(file.name);
    setColumnMapping(null);
    setOverrides([]);
    await runPreview(file.name, null, text, formatOverride, null);
  };

  const handleExecuteImport = async () => {
    if (!preview) return;
    setError(null);
    try {
      const res = await executeImport({
        fileName,
        filePath,
        content: fileContent,
        formatOverride: formatOverride === 'auto' ? preview.detectedFormat : formatOverride,
        columnMapping,
        duplicateStrategy,
        perRowOverrides: overrides,
        defaultProjectId: defaultProjectId === 'inbox' ? null : defaultProjectId,
        skipInvalidRows,
      });
      toast.success(
        `Imported ${res.importedCount} task(s)${res.updatedCount > 0 ? ` and updated ${res.updatedCount}` : ''}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    }
  };

  const duplicateRows = preview?.rows.filter((r) => Boolean(r.duplicateOfTaskId)) ?? [];

  return (
    <div className="space-y-6">
      {/* Step 1: Source File Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileUp className="h-4 w-4 text-accent-primary" />
            Step 1 · Select Source File
          </CardTitle>
          <CardDescription>
            Supports Taskora JSON, generic CSV, Todoist CSV exports, and iCalendar (.ics) files.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            {isTauriRuntime() ? (
              <Button type="button" onClick={() => void handleDesktopSelect()} disabled={isParsing}>
                <FolderOpen className="h-4 w-4" />
                Choose Import File
              </Button>
            ) : (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.csv,.ics"
                  className="hidden"
                  onChange={(e) => void handleWebSelect(e)}
                />
                <Button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isParsing}
                >
                  <Upload className="h-4 w-4" />
                  Select File (.json, .csv, .ics)
                </Button>
              </>
            )}

            <Select
              value={formatOverride}
              onValueChange={(val) => {
                const nextFmt = val as ImportFormat | 'auto';
                setFormatOverride(nextFmt);
                if (fileName) {
                  void runPreview(fileName, filePath, fileContent, nextFmt, null);
                }
              }}
            >
              <SelectTrigger className="w-52" aria-label="Import Format">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto-detect format</SelectItem>
                <SelectItem value="taskora_json">Taskora JSON</SelectItem>
                <SelectItem value="todoist_csv">Todoist CSV</SelectItem>
                <SelectItem value="csv">Generic CSV (Custom Map)</SelectItem>
                <SelectItem value="ical">iCalendar (.ics)</SelectItem>
              </SelectContent>
            </Select>

            {fileName && (
              <div className="flex items-center gap-2 text-xs text-content-secondary">
                <span className="font-mono text-content-main">{fileName}</span>
                {preview && <Badge variant="primary">{preview.detectedFormat}</Badge>}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-status-danger/30 bg-status-danger-subtle p-3 text-xs text-status-danger">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Step 2: Field Mapping & Preview */}
      {preview && (
        <Card>
          <CardHeader>
            <CardTitle>Step 2 · Preview & Field Mapping</CardTitle>
            <CardDescription>
              Review parsed tasks, validation results, new projects/labels, and column mappings
              before importing.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {preview.detectedFormat === 'csv' && columnMapping && (
              <ImportFieldMapper
                mapping={columnMapping}
                onChange={(nextMap) => {
                  setColumnMapping(nextMap);
                  void runPreview(fileName, filePath, fileContent, formatOverride, nextMap);
                }}
              />
            )}

            <ImportPreviewTable preview={preview} />
          </CardContent>
        </Card>
      )}

      {/* Step 3: Conflict Resolution & Execute */}
      {preview && (
        <Card>
          <CardHeader>
            <CardTitle>Step 3 · Target & Duplicate Resolution</CardTitle>
            <CardDescription>
              Choose where unmatched tasks go and how duplicate items should be handled. All valid
              rows are imported in a single atomic transaction.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">
                  Fallback Destination (when row has no project)
                </label>
                <Select value={defaultProjectId} onValueChange={setDefaultProjectId}>
                  <SelectTrigger aria-label="Fallback Destination Project">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="inbox">Inbox (No Project)</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-xs text-content-main cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipInvalidRows}
                    onChange={(e) => setSkipInvalidRows(e.target.checked)}
                    className="h-4 w-4 rounded border-border-default accent-accent-primary"
                  />
                  <span>Skip invalid rows and import all valid records</span>
                </label>
              </div>
            </div>

            {duplicateRows.length > 0 && (
              <DuplicateResolutionDialog
                duplicateRows={duplicateRows}
                strategy={duplicateStrategy}
                onStrategyChange={setDuplicateStrategy}
                overrides={overrides}
                onOverridesChange={setOverrides}
              />
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setPreview(null);
                  setResult(null);
                  setFileName('');
                }}
              >
                Reset
              </Button>
              <Button
                type="button"
                disabled={isExecuting || preview.validRows === 0}
                onClick={() => void handleExecuteImport()}
              >
                {isExecuting
                  ? 'Importing Tasks...'
                  : `Import ${preview.validRows} Valid Task${preview.validRows === 1 ? '' : 's'}`}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Result Summary */}
      {result && (
        <Card className="border-accent-secondary/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-accent-secondary">
              <CheckCircle2 className="h-4 w-4" />
              Import Complete
            </CardTitle>
            <CardDescription>
              Summary logged to local import history ({result.format}).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-md border border-border-subtle p-3">
              <span className="text-content-muted">Imported</span>
              <p className="mt-1 font-mono text-lg font-bold text-content-main tabular-nums">
                {result.importedCount}
              </p>
            </div>
            <div className="rounded-md border border-border-subtle p-3">
              <span className="text-content-muted">Updated</span>
              <p className="mt-1 font-mono text-lg font-bold text-content-main tabular-nums">
                {result.updatedCount}
              </p>
            </div>
            <div className="rounded-md border border-border-subtle p-3">
              <span className="text-content-muted">Skipped</span>
              <p className="mt-1 font-mono text-lg font-bold text-content-main tabular-nums">
                {result.skippedCount}
              </p>
            </div>
            <div className="rounded-md border border-border-subtle p-3">
              <span className="text-content-muted">Failed / Invalid</span>
              <p className="mt-1 font-mono text-lg font-bold text-content-main tabular-nums">
                {result.failedCount}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Import History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-content-secondary" />
            Recent Import History
          </CardTitle>
          <CardDescription>
            Audit log of files imported into this Taskora workspace.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {importHistory.length === 0 ? (
            <p className="text-xs text-content-muted">No imports recorded yet.</p>
          ) : (
            <div className="divide-y divide-border-subtle rounded-lg border border-border-default">
              {importHistory.slice(0, 10).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-1 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-content-main">{item.sourceFilename}</span>
                    <Badge variant="neutral">{item.sourceFormat}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-content-secondary tabular-nums">
                    <span>+{item.importedCount} imported</span>
                    <span>{item.updatedCount} updated</span>
                    <span>{item.skippedCount} skipped</span>
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
