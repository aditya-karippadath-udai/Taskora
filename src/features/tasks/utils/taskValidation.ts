import type {
  CompletedDateGroup,
  PriorityFilter,
  SortDirection,
  Task,
  TaskGroupBy,
  TaskPriority,
  TaskSortField,
} from '@/features/tasks/types/task';

export const PRIORITY_META: Record<
  TaskPriority,
  {
    value: TaskPriority;
    label: string;
    shortLabel: string;
    colorHex: string;
    textClass: string;
    bgSubtleClass: string;
    borderClass: string;
  }
> = {
  1: {
    value: 1,
    label: 'Urgent',
    shortLabel: 'P1',
    colorHex: '#EF4444',
    textClass: 'text-status-danger',
    bgSubtleClass: 'bg-status-danger-subtle',
    borderClass: 'border-status-danger/40',
  },
  2: {
    value: 2,
    label: 'High',
    shortLabel: 'P2',
    colorHex: '#F59E0B',
    textClass: 'text-status-warning',
    bgSubtleClass: 'bg-status-warning-subtle',
    borderClass: 'border-status-warning/40',
  },
  3: {
    value: 3,
    label: 'Medium',
    shortLabel: 'P3',
    colorHex: '#3B82F6',
    textClass: 'text-accent-primary',
    bgSubtleClass: 'bg-accent-primary-subtle',
    borderClass: 'border-accent-primary/40',
  },
  4: {
    value: 4,
    label: 'Low',
    shortLabel: 'P4',
    colorHex: '#64748B',
    textClass: 'text-content-muted',
    bgSubtleClass: 'bg-surface-secondary',
    borderClass: 'border-border-default',
  },
};

export function getLocalTodayYmd(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysLocalYmd(days: number, from: Date = new Date()): string {
  const copy = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return getLocalTodayYmd(copy);
}

export function validateTaskTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Task title cannot be empty.');
  }
  if (trimmed.length > 500) {
    throw new Error('Task title cannot exceed 500 characters.');
  }
  return trimmed;
}

export function validatePriority(priority: number): TaskPriority {
  if (priority !== 1 && priority !== 2 && priority !== 3 && priority !== 4) {
    throw new Error('Priority must be between 1 (Urgent) and 4 (Low).');
  }
  return priority;
}

export function isValidYmdDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [yStr, mStr, dStr] = value.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function validateDateString(raw: string | null | undefined, label: string): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (!isValidYmdDate(trimmed)) {
    throw new Error(`${label} must be a valid YYYY-MM-DD date.`);
  }
  return trimmed;
}

export function validateTimeString(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) {
    throw new Error('Due time must be in 24-hour HH:MM format.');
  }
  return trimmed;
}

export function validateDuration(raw: number | null | undefined): number | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (!Number.isInteger(raw) || raw <= 0 || raw > 10080) {
    throw new Error('Estimated duration must be between 1 and 10,080 minutes.');
  }
  return raw;
}

export function isTaskOverdue(task: Task, todayYmd: string = getLocalTodayYmd()): boolean {
  if (task.status === 'completed' || !task.dueDate) {
    return false;
  }
  return task.dueDate < todayYmd;
}

export function isTaskDueToday(task: Task, todayYmd: string = getLocalTodayYmd()): boolean {
  if (!task.dueDate) {
    return false;
  }
  return task.dueDate === todayYmd;
}

export function formatDueDateLabel(
  dueDate: string | null,
  dueTime: string | null,
  todayYmd: string = getLocalTodayYmd(),
): string | null {
  if (!dueDate) {
    return null;
  }

  const tomorrowYmd = addDaysLocalYmd(1);
  const yesterdayYmd = addDaysLocalYmd(-1);

  let datePart = dueDate;
  if (dueDate === todayYmd) {
    datePart = 'Today';
  } else if (dueDate === tomorrowYmd) {
    datePart = 'Tomorrow';
  } else if (dueDate === yesterdayYmd) {
    datePart = 'Yesterday';
  } else {
    const [y, m, d] = dueDate.split('-').map(Number);
    const localDate = new Date(y, m - 1, d);
    datePart = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: localDate.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    }).format(localDate);
  }

  return dueTime ? `${datePart} · ${dueTime}` : datePart;
}

export function formatDurationLabel(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) {
    return null;
  }
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

export function formatTimestamp(iso: string | null): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function getCompletedDateGroup(
  completedAt: string | null,
  now: Date = new Date(),
): CompletedDateGroup {
  if (!completedAt) {
    return 'older';
  }
  const completedDate = new Date(completedAt);
  if (Number.isNaN(completedDate.getTime())) {
    return 'older';
  }

  const completedYmd = getLocalTodayYmd(completedDate);
  const todayYmd = getLocalTodayYmd(now);
  if (completedYmd === todayYmd) {
    return 'today';
  }
  const yesterdayYmd = addDaysLocalYmd(-1, now);
  if (completedYmd === yesterdayYmd) {
    return 'yesterday';
  }
  const sevenDaysAgoYmd = addDaysLocalYmd(-7, now);
  if (completedYmd >= sevenDaysAgoYmd) {
    return 'previous_7_days';
  }
  return 'older';
}

export function sortTasks(tasks: Task[], sortBy: TaskSortField, direction: SortDirection): Task[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...tasks].sort((a, b) => {
    switch (sortBy) {
      case 'manual':
        return (a.position - b.position) * factor;
      case 'priority':
        if (a.priority !== b.priority) {
          return (a.priority - b.priority) * factor;
        }
        return a.position - b.position;
      case 'due_date': {
        if (!a.dueDate && !b.dueDate) {
          return a.position - b.position;
        }
        if (!a.dueDate) {
          return 1;
        }
        if (!b.dueDate) {
          return -1;
        }
        const cmp = a.dueDate.localeCompare(b.dueDate);
        return cmp !== 0 ? cmp * factor : a.position - b.position;
      }
      case 'title':
        return a.title.localeCompare(b.title) * factor;
      case 'created_at':
        return a.createdAt.localeCompare(b.createdAt) * factor;
      case 'updated_at':
        return a.updatedAt.localeCompare(b.updatedAt) * factor;
      default:
        return a.position - b.position;
    }
  });
}

export function filterTasksByPriority(tasks: Task[], filter: PriorityFilter): Task[] {
  if (filter === 'all') {
    return tasks;
  }
  return tasks.filter((task) => task.priority === filter);
}

export interface TaskGroup {
  key: string;
  label: string;
  tasks: Task[];
}

export function groupTasks(
  tasks: Task[],
  groupBy: TaskGroupBy,
  todayYmd: string = getLocalTodayYmd(),
): TaskGroup[] {
  if (groupBy === 'none') {
    return [{key: 'all', label: 'All Tasks', tasks}];
  }

  if (groupBy === 'priority') {
    const priorities: TaskPriority[] = [1, 2, 3, 4];
    return priorities
      .map((priority) => ({
        key: `p${priority}`,
        label: `P${priority} · ${PRIORITY_META[priority].label}`,
        tasks: tasks.filter((task) => task.priority === priority),
      }))
      .filter((group) => group.tasks.length > 0);
  }

  if (groupBy === 'status') {
    const groups: TaskGroup[] = [
      {
        key: 'todo',
        label: 'Active',
        tasks: tasks.filter((task) => task.status === 'todo'),
      },
      {
        key: 'completed',
        label: 'Completed',
        tasks: tasks.filter((task) => task.status === 'completed'),
      },
    ];
    return groups.filter((group) => group.tasks.length > 0);
  }

  // groupBy === 'due_date'
  const overdue: Task[] = [];
  const today: Task[] = [];
  const upcoming: Task[] = [];
  const noDate: Task[] = [];

  for (const task of tasks) {
    if (!task.dueDate) {
      noDate.push(task);
    } else if (task.dueDate < todayYmd && task.status === 'todo') {
      overdue.push(task);
    } else if (task.dueDate === todayYmd) {
      today.push(task);
    } else {
      upcoming.push(task);
    }
  }

  const result: TaskGroup[] = [
    {key: 'overdue', label: 'Overdue', tasks: overdue},
    {key: 'today', label: 'Today', tasks: today},
    {key: 'upcoming', label: 'Upcoming', tasks: upcoming},
    {key: 'no_date', label: 'No Due Date', tasks: noDate},
  ];
  return result.filter((group) => group.tasks.length > 0);
}
