import type {SortDirection, Task, TaskSortField} from '@/features/tasks/types/task';

export type FilterLogic = 'all' | 'any';

export type FilterField =
  | 'keyword'
  | 'priority'
  | 'status'
  | 'due_date'
  | 'project'
  | 'section'
  | 'label'
  | 'recurring'
  | 'reminder'
  | 'favorite'
  | 'duration'
  | 'created_date'
  | 'completed_date';

export interface FilterConditionItem {
  kind: 'condition';
  id: string;
  field: FilterField;
  operator: string;
  value: unknown;
  negate?: boolean;
}

export interface FilterConditionGroup {
  kind: 'group';
  id: string;
  logic: FilterLogic;
  conditions: FilterConditionNode[];
}

export type FilterConditionNode = FilterConditionItem | FilterConditionGroup;

export interface FilterDefinition {
  version: number;
  logic: FilterLogic;
  conditions: FilterConditionNode[];
}

export interface CustomFilter {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  queryDefinition: FilterDefinition;
  queryVersion: number;
  position: number;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CreateCustomFilterInput {
  name: string;
  description?: string | null;
  icon?: string;
  color?: string;
  queryDefinition: FilterDefinition;
  isFavorite?: boolean;
}

export interface UpdateCustomFilterInput {
  id: string;
  name?: string;
  description?: string | null;
  icon?: string;
  color?: string;
  queryDefinition?: FilterDefinition;
  isFavorite?: boolean;
}

export interface FilterScopeOverride {
  scope?: 'inbox' | 'today' | 'upcoming' | 'anytime' | 'completed' | 'favorites';
  projectId?: string;
  labelId?: string;
  includeCompleted?: boolean;
}

export interface PreviewFilterInput {
  queryDefinition: FilterDefinition;
  scopeOverride?: FilterScopeOverride;
  todayDate?: string;
  limit?: number;
}

export interface ExecuteCustomFilterInput {
  filterId?: string;
  queryDefinition?: FilterDefinition;
  scopeOverride?: FilterScopeOverride;
  todayDate?: string;
  sortBy?: TaskSortField;
  sortDirection?: SortDirection;
  limit?: number;
  offset?: number;
}

export interface FilterValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface FilterPreviewResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  totalCount: number;
  sampleTasks: Task[];
  isEmpty: boolean;
}

export interface FilterExecutionPage {
  filter: CustomFilter | null;
  items: Task[];
  totalCount: number;
  hasMore: boolean;
}

export interface ReorderCustomFiltersInput {
  orderedIds: string[];
}
