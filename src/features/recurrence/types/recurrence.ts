import type {ReminderTemplate} from '@/features/reminders/types/reminder';
import type {Task, TaskPriority} from '@/features/tasks/types/task';

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export type EndCondition = 'never' | 'on_date' | 'after_count';

export type MonthlyPolicy = 'clamp' | 'skip';

export type RecurrenceStatus = 'active' | 'paused' | 'stopped' | 'completed';

export type RecurrenceEditScope = 'this_occurrence' | 'this_and_future' | 'entire_series';

export interface RecurrenceRule {
  id: string;
  titleTemplate: string;
  descriptionTemplate: string | null;
  priority: TaskPriority;
  projectId: string | null;
  sectionId: string | null;
  dueTime: string | null;
  estimatedDuration: number | null;
  isFavorite: boolean;
  labelIds: string[];
  subtasks: string[];
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  maxOccurrences: number | null;
  daysOfWeek: number[];
  dayOfMonth: number | null;
  monthOfYear: number | null;
  weekOfMonth: number | null;
  weekdayOfMonth: number | null;
  monthlyPolicy: MonthlyPolicy;
  endCondition: EndCondition;
  timezone: string;
  status: RecurrenceStatus;
  ruleSummary: string;
  nextOccurrenceDate: string | null;
  lastGeneratedDate: string | null;
  generatedCount: number;
  isActive: boolean;
  defaultReminders: ReminderTemplate[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface TaskRecurrenceLink {
  taskId: string;
  recurrenceRuleId: string;
  occurrenceDate: string;
  occurrenceIndex: number;
  isTemplate: boolean;
  isSkipped: boolean;
  isIndividuallyModified: boolean;
  generatedAt: string;
}

export interface CreateRecurrenceRuleInput {
  titleTemplate: string;
  descriptionTemplate?: string | null;
  priority?: TaskPriority;
  projectId?: string | null;
  sectionId?: string | null;
  dueTime?: string | null;
  estimatedDuration?: number | null;
  isFavorite?: boolean;
  labelIds?: string[];
  subtasks?: string[];
  frequency: RecurrenceFrequency;
  interval?: number;
  startDate: string;
  endDate?: string | null;
  maxOccurrences?: number | null;
  daysOfWeek?: number[];
  dayOfMonth?: number | null;
  monthOfYear?: number | null;
  weekOfMonth?: number | null;
  weekdayOfMonth?: number | null;
  monthlyPolicy?: MonthlyPolicy;
  endCondition?: EndCondition;
  timezone?: string;
  defaultReminders?: ReminderTemplate[];
  windowDays?: number;
  todayDate?: string;
}

export interface CreateRecurrenceRuleResponse {
  rule: RecurrenceRule;
  createdTasks: Task[];
}

export interface UpdateRecurrenceRuleInput {
  id: string;
  titleTemplate?: string;
  descriptionTemplate?: string | null;
  priority?: TaskPriority;
  projectId?: string | null;
  sectionId?: string | null;
  dueTime?: string | null;
  estimatedDuration?: number | null;
  isFavorite?: boolean;
  labelIds?: string[];
  frequency?: RecurrenceFrequency;
  interval?: number;
  startDate?: string;
  endDate?: string | null;
  maxOccurrences?: number | null;
  daysOfWeek?: number[];
  dayOfMonth?: number | null;
  monthOfYear?: number | null;
  weekOfMonth?: number | null;
  weekdayOfMonth?: number | null;
  monthlyPolicy?: MonthlyPolicy;
  endCondition?: EndCondition;
  defaultReminders?: ReminderTemplate[];
  overwriteModified?: boolean;
  todayDate?: string;
  windowDays?: number;
}

export interface RecurrencePreviewRequest {
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: string;
  endDate?: string | null;
  maxOccurrences?: number | null;
  daysOfWeek?: number[];
  dayOfMonth?: number | null;
  monthOfYear?: number | null;
  weekOfMonth?: number | null;
  weekdayOfMonth?: number | null;
  monthlyPolicy?: MonthlyPolicy;
  endCondition?: EndCondition;
  count?: number;
}

export interface RecurrencePreviewResponse {
  valid: boolean;
  summary: string;
  policyNote: string | null;
  dates: string[];
  validationError: string | null;
}

export interface SeriesOccurrenceItem {
  taskId: string;
  title: string;
  status: 'todo' | 'completed' | 'skipped';
  scheduledOccurrenceDate: string;
  dueDate: string | null;
  dueTime: string | null;
  occurrenceIndex: number;
  isSkipped: boolean;
  isIndividuallyModified: boolean;
  isOverdue: boolean;
  completedAt: string | null;
  deletedAt: string | null;
}

export interface SeriesOccurrencesResponse {
  rule: RecurrenceRule;
  occurrences: SeriesOccurrenceItem[];
  totalCount: number;
  completedCount: number;
  overdueCount: number;
  futureCount: number;
  remainingCount: number | null;
  previousOccurrenceDate: string | null;
  nextOccurrenceDate: string | null;
  hasMore: boolean;
}

export interface EditOccurrenceInput {
  taskId: string;
  scope: RecurrenceEditScope;
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  dueDate?: string | null;
  dueTime?: string | null;
  estimatedDuration?: number | null;
  isFavorite?: boolean;
  projectId?: string | null;
  sectionId?: string | null;
  labelIds?: string[];
  overwriteModified?: boolean;
  todayDate?: string;
}

export interface DeleteOccurrenceInput {
  taskId: string;
  scope: RecurrenceEditScope;
}

export interface RescheduleOccurrenceInput {
  taskId: string;
  dueDate?: string;
  dueTime?: string | null;
}

export interface GenerationResult {
  rulesProcessed: number;
  occurrencesCreated: number;
  createdTaskIds: string[];
}

export interface ParsedRecurrence {
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  maxOccurrences: number | null;
  daysOfWeek: number[];
  dayOfMonth: number | null;
  monthOfYear: number | null;
  weekOfMonth: number | null;
  weekdayOfMonth: number | null;
  monthlyPolicy: MonthlyPolicy;
  endCondition: EndCondition;
  summary: string;
  confidence: number;
}
