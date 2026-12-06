import type {Label} from '@/features/labels/types/label';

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
  'manual' | 'created_at' | 'due_date' | 'priority' | 'title' | 'updated_at';

export type SortDirection = 'asc' | 'desc';

export type TaskGroupBy = 'none' | 'priority' | 'due_date' | 'status';

export type PriorityFilter = 'all' | TaskPriority;

export type CompletedDateGroup = 'today' | 'yesterday' | 'previous_7_days' | 'older';
