import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  IMPORT_FIELD_TARGET_OPTIONS,
  type CsvColumnMapping,
  type ImportFieldTarget,
} from '@/features/data-management/types/import';

interface ImportFieldMapperProps {
  mapping: CsvColumnMapping[];
  onChange: (nextMapping: CsvColumnMapping[]) => void;
}

export function ImportFieldMapper({mapping, onChange}: ImportFieldMapperProps) {
  if (mapping.length === 0) {
    return null;
  }

  const handleFieldChange = (sourceColumn: string, targetField: ImportFieldTarget) => {
    onChange(
      mapping.map((item) => (item.sourceColumn === sourceColumn ? {...item, targetField} : item)),
    );
  };

  return (
    <div className="space-y-3 rounded-lg border border-border-default bg-surface-secondary/20 p-4">
      <div>
        <h3 className="text-sm font-semibold text-content-main">Column Field Mapping</h3>
        <p className="text-xs text-content-secondary">
          Verify or customize how each CSV column maps to Taskora task attributes. At least one
          column should map to Title.
        </p>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {mapping.map((item) => (
          <div
            key={item.sourceColumn}
            className="flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-card px-3 py-2"
          >
            <span
              className="truncate font-mono text-xs font-medium text-content-main"
              title={item.sourceColumn}
            >
              {item.sourceColumn}
            </span>
            <Select
              value={item.targetField}
              onValueChange={(val) =>
                handleFieldChange(item.sourceColumn, val as ImportFieldTarget)
              }
            >
              <SelectTrigger className="w-40 h-8 text-xs" aria-label={`Map ${item.sourceColumn}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {IMPORT_FIELD_TARGET_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
      </div>
    </div>
  );
}
