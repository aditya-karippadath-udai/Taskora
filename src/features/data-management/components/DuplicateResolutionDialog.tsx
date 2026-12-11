import {Copy} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  DuplicateAction,
  DuplicateOverride,
  DuplicateStrategy,
  ImportPreviewRow,
} from '@/features/data-management/types/import';

interface DuplicateResolutionDialogProps {
  duplicateRows: ImportPreviewRow[];
  strategy: DuplicateStrategy;
  onStrategyChange: (strategy: DuplicateStrategy) => void;
  overrides: DuplicateOverride[];
  onOverridesChange: (overrides: DuplicateOverride[]) => void;
}

export function DuplicateResolutionDialog({
  duplicateRows,
  strategy,
  onStrategyChange,
  overrides,
  onOverridesChange,
}: DuplicateResolutionDialogProps) {
  const getActionForRow = (rowIndex: number): DuplicateAction => {
    const found = overrides.find((o) => o.rowIndex === rowIndex);
    if (found) return found.action;
    return strategy === 'ask_each' ? 'skip' : strategy;
  };

  const setActionForRow = (rowIndex: number, action: DuplicateAction) => {
    const filtered = overrides.filter((o) => o.rowIndex !== rowIndex);
    onOverridesChange([...filtered, {rowIndex, action}]);
  };

  return (
    <div className="space-y-4 rounded-lg border border-border-default bg-surface-card p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-content-main">
            <Copy className="h-4 w-4 text-status-warning" />
            Duplicate Handling ({duplicateRows.length} detected)
          </h3>
          <p className="text-xs text-content-secondary">
            Taskora matches existing tasks by external ID or title, project, and due date.
          </p>
        </div>

        <Select
          value={strategy}
          onValueChange={(val) => onStrategyChange(val as DuplicateStrategy)}
        >
          <SelectTrigger className="w-56" aria-label="Duplicate Resolution Strategy">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="skip">Skip duplicates</SelectItem>
            <SelectItem value="import_as_new">Import as new tasks</SelectItem>
            <SelectItem value="update_existing">Update existing tasks</SelectItem>
            <SelectItem value="merge">Merge non-empty fields</SelectItem>
            <SelectItem value="ask_each">Decide per duplicate item</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {duplicateRows.length > 0 && strategy === 'ask_each' && (
        <div className="divide-y divide-border-subtle rounded-md border border-border-subtle bg-surface-secondary/20">
          {duplicateRows.map((row) => (
            <div
              key={row.rowIndex}
              className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-content-main">{row.title}</p>
                <p className="text-[11px] text-content-secondary">
                  Matches "{row.duplicateOfTitle}" · {row.duplicateReason}
                </p>
              </div>
              <Select
                value={getActionForRow(row.rowIndex)}
                onValueChange={(val) => setActionForRow(row.rowIndex, val as DuplicateAction)}
              >
                <SelectTrigger className="w-44 h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="skip">Skip</SelectItem>
                  <SelectItem value="import_as_new">Import as new</SelectItem>
                  <SelectItem value="update_existing">Update existing</SelectItem>
                  <SelectItem value="merge">Merge fields</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
