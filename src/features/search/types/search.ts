import type {Label} from '@/features/labels/types/label';
import type {Project, Section} from '@/features/projects/types/project';
import type {Task} from '@/features/tasks/types/task';

export type DateCondition =
  | {type: 'today'}
  | {type: 'tomorrow'}
  | {type: 'yesterday'}
  | {type: 'overdue'}
  | {type: 'overdue_more_than_days'; days: number}
  | {type: 'this_week'}
  | {type: 'next_week'}
  | {type: 'this_month'}
  | {type: 'next_month'}
  | {type: 'next_days'; days: number}
  | {type: 'none'}
  | {type: 'exact'; date: string}
  | {type: 'before'; date: string}
  | {type: 'after'; date: string}
  | {type: 'range'; start: string; end: string};

export type DurationOperator = 'eq' | 'gt' | 'gte' | 'lt' | 'lte';

export interface DurationCondition {
  op: DurationOperator;
  minutes: number;
}

export type SearchCondition =
  | {kind: 'text'; value: string}
  | {kind: 'phrase'; value: string}
  | {kind: 'exclude_text'; value: string}
  | {kind: 'priority'; value: number}
  | {kind: 'status'; value: 'active' | 'completed' | 'overdue' | 'archived'}
  | {kind: 'due_date'; value: DateCondition}
  | {kind: 'project'; value: string}
  | {kind: 'section'; value: string}
  | {kind: 'label'; value: string}
  | {kind: 'recurring'; value: boolean}
  | {kind: 'has_reminder'; value: boolean}
  | {kind: 'favorite'; value: boolean}
  | {kind: 'duration'; value: DurationCondition}
  | {kind: 'created'; value: DateCondition}
  | {kind: 'completed'; value: DateCondition}
  | {kind: 'and'; value: SearchCondition[]}
  | {kind: 'or'; value: SearchCondition[]}
  | {kind: 'not'; value: SearchCondition};

export interface ParsedSearchQuery {
  rawQuery: string;
  normalizedQuery: string;
  isValid: boolean;
  error: string | null;
  warnings: string[];
  highlightTerms: string[];
  operatorsDetected: string[];
  ast: SearchCondition | null;
}

export type SearchScope = 'all' | 'tasks' | 'projects' | 'sections' | 'labels';

export interface SearchRequest {
  query: string;
  scope?: SearchScope;
  limit?: number;
  offset?: number;
  includeCompleted?: boolean;
  searchInDescriptions?: boolean;
  useAdvancedSyntax?: boolean;
  todayDate?: string;
  saveHistory?: boolean;
}

export interface SearchTaskHit {
  task: Task;
  projectName: string | null;
  projectColor: string | null;
  sectionName: string | null;
  hasActiveReminder: boolean;
  activeReminderCount: number;
  matchedFields: string[];
}

export interface SearchProjectHit {
  project: Project;
  matchedFields: string[];
}

export interface SearchSectionHit {
  section: Section;
  projectName: string;
  projectColor: string;
}

export interface SearchLabelHit {
  label: Label;
}

export interface SearchAllResponse {
  query: string;
  parsed: ParsedSearchQuery;
  tasks: SearchTaskHit[];
  totalTasks: number;
  hasMoreTasks: boolean;
  projects: SearchProjectHit[];
  sections: SearchSectionHit[];
  labels: SearchLabelHit[];
  highlightTerms: string[];
  durationMs: number;
}

export interface SearchTasksPage {
  items: SearchTaskHit[];
  totalCount: number;
  hasMore: boolean;
  parsed: ParsedSearchQuery;
  highlightTerms: string[];
}

export interface SearchSuggestionItem {
  kind:
    'history' | 'preset' | 'operator' | 'operator_value' | 'project' | 'section' | 'label' | 'task';
  label: string;
  detail: string;
  insertText: string;
  replacementStart: number;
  replacementEnd: number;
  color: string | null;
}

export interface SearchHistoryEntry {
  id: string;
  query: string;
  searchedAt: string;
  resultCount: number;
  isSavedAsFilter: boolean;
}

export interface SearchSettings {
  id: string;
  enableSearchHistory: boolean;
  defaultSearchScope: SearchScope;
  defaultResultLimit: number;
  searchInDescriptions: boolean;
  includeCompletedInSearch: boolean;
  showSearchSuggestions: boolean;
  enableAdvancedQuerySyntax: boolean;
  updatedAt: string;
}

export interface UpdateSearchSettingsInput {
  enableSearchHistory?: boolean;
  defaultSearchScope?: SearchScope;
  defaultResultLimit?: number;
  searchInDescriptions?: boolean;
  includeCompletedInSearch?: boolean;
  showSearchSuggestions?: boolean;
  enableAdvancedQuerySyntax?: boolean;
}
