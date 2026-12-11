export type ExportFormat = 'json' | 'csv' | 'ical';

export type ExportScope =
  | 'all_tasks'
  | 'active_tasks'
  | 'completed_tasks'
  | 'overdue_tasks'
  | 'project'
  | 'label'
  | 'custom_filter'
  | 'date_range'
  | 'projects'
  | 'full_workspace';

export interface ExportTasksRequest {
  format: ExportFormat;
  scope: ExportScope;
  projectIds?: string[];
  labelId?: string;
  filterId?: string;
  dateFrom?: string;
  dateTo?: string;
  includeCompleted?: boolean;
  includeDeleted?: boolean;
  includeSubtasks?: boolean;
  fields?: string[];
  outputPath?: string | null;
}

export interface ExportProjectsRequest {
  format: ExportFormat;
  projectIds?: string[];
  includeCompleted?: boolean;
  includeSections?: boolean;
  outputPath?: string | null;
}

export interface ExportCalendarRequest {
  scope: ExportScope;
  projectIds?: string[];
  labelId?: string;
  dateFrom?: string;
  dateTo?: string;
  includeCompleted?: boolean;
  includeTasksWithoutDueDate?: boolean;
  outputPath?: string | null;
}

export interface ExportPreviewResult {
  taskCount: number;
  projectCount: number;
  sectionCount: number;
  sampleItems: Record<string, unknown>[];
  estimatedSizeBytes: number;
  warnings: string[];
}

export interface ExportResult {
  format: ExportFormat;
  filePath: string | null;
  content: string | null;
  recordCount: number;
  sizeBytes: number;
  warnings: string[];
}

export const EXPORTABLE_TASK_FIELDS: {id: string; label: string}[] = [
  {id: 'id', label: 'Task ID'},
  {id: 'title', label: 'Title'},
  {id: 'description', label: 'Description'},
  {id: 'status', label: 'Status'},
  {id: 'priority', label: 'Priority'},
  {id: 'dueDate', label: 'Due Date'},
  {id: 'dueTime', label: 'Due Time'},
  {id: 'deadline', label: 'Deadline'},
  {id: 'projectName', label: 'Project'},
  {id: 'sectionName', label: 'Section'},
  {id: 'labels', label: 'Labels'},
  {id: 'estimatedDuration', label: 'Estimated Duration'},
  {id: 'isFavorite', label: 'Favorite'},
  {id: 'parentTaskId', label: 'Parent Task ID'},
  {id: 'createdAt', label: 'Created At'},
  {id: 'completedAt', label: 'Completed At'},
];
