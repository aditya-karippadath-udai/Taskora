import type {Label} from '@/features/labels/types/label';
import type {Project} from '@/features/projects/types/project';
import type {ReminderTemplate} from '@/features/reminders/types/reminder';

export type TaskPriority = 1 | 2 | 3 | 4;

export type TaskStatus = 'todo' | 'completed';

export interface Task {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
  dueTime: string | null;
  deadline: string | null;
  estimatedDuration: number | null;
  actualDuration: number;
  parentTaskId: string | null;
  projectId: string | null;
  sectionId: string | null;
  position: number;
  isFavorite: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  deletedAt: string | null;
  subtaskCount: number;
  completedSubtaskCount: number;
  labels: Label[];
  recurrenceRuleId?: string | null;
  occurrenceDate?: string | null;
  isRecurring?: boolean;
  recurrenceSummary?: string | null;
  isRecurrenceModified?: boolean;
}

export interface TaskActivity {
  id: string;
  taskId: string;
  eventType: string;
  eventDescription: string;
  timestamp: string;
}

export interface CreateTaskInput {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  dueDate?: string | null;
  dueTime?: string | null;
  deadline?: string | null;
  estimatedDuration?: number | null;
  isFavorite?: boolean;
  parentTaskId?: string | null;
  projectId?: string | null;
  sectionId?: string | null;
  subtasks?: string[];
  labelIds?: string[];
  reminders?: ReminderTemplate[];
}

export interface UpdateTaskInput {
  id: string;
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  dueDate?: string | null;
  dueTime?: string | null;
  deadline?: string | null;
  estimatedDuration?: number | null;
  isFavorite?: boolean;
  parentTaskId?: string | null;
  projectId?: string | null;
  sectionId?: string | null;
  labelIds?: string[];
}

export interface CreateSubtaskInput {
  parentTaskId: string;
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  dueDate?: string | null;
  dueTime?: string | null;
}

export interface UpdateSubtaskInput {
  id: string;
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  dueDate?: string | null;
  dueTime?: string | null;
  isFavorite?: boolean;
}

export interface ReorderTasksInput {
  taskIds: string[];
  parentTaskId?: string | null;
}

export interface TodayTasksResponse {
  overdue: Task[];
  dueToday: Task[];
  completedToday: Task[];
}

export interface SearchTasksResponse {
  todo: Task[];
  completed: Task[];
}

export type TaskSortField =
  'manual' | 'created_at' | 'due_date' | 'priority' | 'title' | 'updated_at' | 'project' | 'status';

export type SortDirection = 'asc' | 'desc';

export type TaskGroupBy =
  'none' | 'priority' | 'due_date' | 'status' | 'project' | 'section' | 'label' | 'created_at';

export type PriorityFilter = 'all' | TaskPriority;

export type CompletedDateGroup =
  'today' | 'yesterday' | 'previous_7_days' | 'previous_30_days' | 'older';

export type ViewMode = 'list' | 'board' | 'table';

export type ViewDensity = 'comfortable' | 'compact';

export type BoardGroupMode = 'status' | 'priority' | 'due_date' | 'project';

export type TableColumnKey =
  'task' | 'priority' | 'status' | 'dueDate' | 'project' | 'section' | 'labels' | 'createdAt';

export interface ViewPreferences {
  scopeKey: string;
  viewMode: ViewMode;
  sortBy: TaskSortField;
  sortDirection: SortDirection;
  groupBy: TaskGroupBy;
  showCompleted: boolean;
  showDescriptions: boolean;
  density: ViewDensity;
  showLabels: boolean;
  showDueTimes: boolean;
  visibleColumns: TableColumnKey[];
  columnWidths: Record<string, number>;
  updatedAt: string;
}

export interface TaskViewQuery {
  scope?: string;
  projectId?: string;
  labelId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  search?: string;
  includeCompleted?: boolean;
  todayDate?: string;
  limit?: number;
  offset?: number;
  sortBy?: TaskSortField;
  sortDirection?: SortDirection;
}

export interface TaskViewPageResult {
  items: Task[];
  totalCount: number;
  hasMore: boolean;
}

export interface BulkUpdateTasksInput {
  taskIds: string[];
  priority?: TaskPriority;
  dueDate?: string | null;
  projectId?: string | null;
  sectionId?: string | null;
  addLabelIds?: string[];
  removeLabelIds?: string[];
  isArchived?: boolean;
}

export interface DailyCompletionStat {
  date: string;
  label: string;
  count: number;
}

export interface DashboardSummary {
  dueTodayCount: number;
  completedTodayCount: number;
  overdueCount: number;
  upcomingCount: number;
  completedThisWeekCount: number;
  completedPreviousWeekCount: number;
  dailyCompletions: DailyCompletionStat[];
}

export interface RecentSearchItem {
  id: string;
  query: string;
  searchedAt: string;
}

export interface SavedFilterCriteria {
  priority?: TaskPriority | null;
  projectId?: string | null;
  labelId?: string | null;
  status?: TaskStatus | 'all';
  dueRange?: 'all' | 'overdue' | 'today' | 'upcoming' | 'no_date';
  search?: string;
}

export interface SavedFilter {
  id: string;
  name: string;
  description: string | null;
  filterJson: string;
  color: string;
  isFavorite: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSavedFilterInput {
  name: string;
  description?: string | null;
  filterJson: string;
  color?: string;
  isFavorite?: boolean;
}

export interface UpdateSavedFilterInput {
  id: string;
  name?: string;
  description?: string | null;
  filterJson?: string;
  color?: string;
  isFavorite?: boolean;
}

export interface FavoriteItemsResponse {
  projects: Project[];
  tasks: Task[];
  filters: SavedFilter[];
}
