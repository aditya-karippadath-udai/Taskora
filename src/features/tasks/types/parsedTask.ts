import type {ParsedRecurrence} from '@/features/recurrence/types/recurrence';
import type {ReminderType} from '@/features/reminders/types/reminder';
import type {TaskPriority} from '@/features/tasks/types/task';

export type DateOrder = 'auto' | 'month_first' | 'day_first';

export interface ParseContextInput {
  referenceDate?: string;
  referenceTime?: string;
  defaultProjectId?: string | null;
  defaultSectionId?: string | null;
  defaultDueDate?: string | null;
  dateOrder?: DateOrder;
}

export interface ParsedConfidence {
  title: number;
  dueDate: number | null;
  dueTime: number | null;
  deadline: number | null;
  priority: number | null;
  project: number | null;
  section: number | null;
  labels: number | null;
  duration: number | null;
  favorite: number | null;
  recurrence?: number | null;
  reminders?: number | null;
}

export interface ParsedReminder {
  reminderType: ReminderType;
  relativeOffsetMinutes: number | null;
  triggerAt: string | null;
  label: string;
  confidence: number;
}

export interface ProjectCandidate {
  id: string;
  name: string;
  color: string;
}

export interface SectionCandidate {
  id: string;
  projectId: string;
  projectName: string;
  name: string;
}

export interface LabelCandidate {
  id: string;
  name: string;
  color: string;
}

export interface ParsedTask {
  originalText: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  dueTime: string | null;
  deadline: string | null;
  priority: TaskPriority | null;
  projectId: string | null;
  sectionId: string | null;
  labelIds: string[];
  estimatedDuration: number | null;
  isFavorite: boolean;
  subtasks: string[];
  confidence: ParsedConfidence;
  warnings: string[];
  unresolvedExpressions: string[];
  projectCandidates: ProjectCandidate[];
  sectionCandidates: SectionCandidate[];
  resolvedProjectName: string | null;
  resolvedSectionName: string | null;
  resolvedLabels: LabelCandidate[];
  recurrence?: ParsedRecurrence | null;
  reminders?: ParsedReminder[];
}

export interface NaturalLanguageUpdateChange {
  field: string;
  label: string;
  previousValue: string | null;
  nextValue: string | null;
}

export interface NaturalLanguageUpdatePreview {
  taskId: string;
  originalText: string;
  proposedTitle: string | null;
  proposedDescription: string | null | undefined;
  proposedPriority: TaskPriority | null;
  proposedDueDate: string | null | undefined;
  proposedDueTime: string | null | undefined;
  proposedDeadline: string | null | undefined;
  proposedEstimatedDuration: number | null | undefined;
  proposedIsFavorite: boolean | null;
  proposedProjectId: string | null | undefined;
  proposedSectionId: string | null | undefined;
  addLabelIds: string[];
  removeLabelIds: string[];
  changes: NaturalLanguageUpdateChange[];
  warnings: string[];
  unresolvedExpressions: string[];
  projectCandidates: ProjectCandidate[];
  sectionCandidates: SectionCandidate[];
}

export interface ApplyNaturalLanguageUpdateInput {
  taskId: string;
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  dueDate?: string | null;
  dueTime?: string | null;
  deadline?: string | null;
  estimatedDuration?: number | null;
  isFavorite?: boolean;
  projectId?: string | null;
  sectionId?: string | null;
  labelIds?: string[];
}
