export type ImportFormat = 'taskora_json' | 'csv' | 'todoist_csv' | 'ical';

export type DuplicateStrategy = 'skip' | 'import_as_new' | 'update_existing' | 'merge' | 'ask_each';

export type DuplicateAction = 'skip' | 'import_as_new' | 'update_existing' | 'merge';

export type ImportFieldTarget =
  | 'title'
  | 'description'
  | 'priority'
  | 'due_date'
  | 'due_time'
  | 'deadline'
  | 'project'
  | 'section'
  | 'labels'
  | 'status'
  | 'completed_at'
  | 'parent_task'
  | 'estimated_duration'
  | 'is_favorite'
  | 'external_id'
  | 'ignore';

export interface CsvColumnMapping {
  sourceColumn: string;
  targetField: ImportFieldTarget;
}

export interface ImportPreviewRow {
  rowIndex: number;
  externalId: string | null;
  title: string;
  description: string | null;
  priority: number;
  status: 'todo' | 'completed';
  dueDate: string | null;
  dueTime: string | null;
  deadline: string | null;
  projectName: string | null;
  sectionName: string | null;
  labels: string[];
  parentRowIndex: number | null;
  estimatedDuration: number | null;
  isFavorite: boolean;
  completedAt: string | null;
  isValid: boolean;
  validationError: string | null;
  warnings: string[];
  duplicateOfTaskId: string | null;
  duplicateOfTitle: string | null;
  duplicateReason: string | null;
}

export interface ImportPreviewResponse {
  detectedFormat: ImportFormat;
  sourceFilename: string;
  headers: string[];
  suggestedMapping: CsvColumnMapping[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  projectsToCreate: string[];
  labelsToCreate: string[];
  rows: ImportPreviewRow[];
  warnings: string[];
}

export interface ParseImportFileInput {
  filePath?: string | null;
  content?: string | null;
  fileName: string;
  formatOverride?: ImportFormat | null;
  columnMapping?: CsvColumnMapping[] | null;
}

export interface DuplicateOverride {
  rowIndex: number;
  action: DuplicateAction;
}

export interface ExecuteImportInput {
  filePath?: string | null;
  content?: string | null;
  fileName: string;
  formatOverride?: ImportFormat | null;
  columnMapping?: CsvColumnMapping[] | null;
  duplicateStrategy: DuplicateStrategy;
  perRowOverrides?: DuplicateOverride[];
  defaultProjectId?: string | null;
  skipInvalidRows?: boolean;
}

export interface ImportResult {
  historyId: string;
  format: ImportFormat;
  totalRecords: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  createdProjects: string[];
  createdSections: string[];
  createdLabels: string[];
  warnings: string[];
  errors: string[];
}

export interface ImportHistoryItem {
  id: string;
  sourceFormat: ImportFormat;
  sourceFilename: string;
  totalRecords: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  duplicateStrategy: string;
  warnings: string[];
  createdAt: string;
}

export const IMPORT_FIELD_TARGET_OPTIONS: {value: ImportFieldTarget; label: string}[] = [
  {value: 'title', label: 'Title (Required)'},
  {value: 'description', label: 'Description'},
  {value: 'priority', label: 'Priority (P1-P4)'},
  {value: 'due_date', label: 'Due Date'},
  {value: 'due_time', label: 'Due Time'},
  {value: 'deadline', label: 'Deadline'},
  {value: 'project', label: 'Project'},
  {value: 'section', label: 'Section'},
  {value: 'labels', label: 'Labels'},
  {value: 'status', label: 'Status / Completed'},
  {value: 'completed_at', label: 'Completed Date'},
  {value: 'parent_task', label: 'Parent Task'},
  {value: 'estimated_duration', label: 'Estimated Duration'},
  {value: 'is_favorite', label: 'Favorite'},
  {value: 'external_id', label: 'External ID'},
  {value: 'ignore', label: 'Ignore Column'},
];
