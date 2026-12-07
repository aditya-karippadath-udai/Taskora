import type {
  CompletedDateGroup,
  PriorityFilter,
  SavedFilterCriteria,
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

export function parseLocalYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysLocalYmd(days: number, from: Date = new Date()): string {
  const copy = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return getLocalTodayYmd(copy);
}

export function addDaysToYmdString(ymd: string, days: number): string {
  const base = parseLocalYmd(ymd);
  return addDaysLocalYmd(days, base);
}

export function getStartOfWeekYmd(anchorYmd: string): string {
  const date = parseLocalYmd(anchorYmd);
  const dayOfWeek = date.getDay(); // 0 = Sun
  const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek; // Monday start
  return addDaysLocalYmd(diff, date);
}

export function getWeekDaysYmd(anchorYmd: string): string[] {
  const monday = getStartOfWeekYmd(anchorYmd);
  return Array.from({length: 7}, (_, idx) => addDaysToYmdString(monday, idx));
}

export interface CalendarMonthCell {
  ymd: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function getMonthGridDays(year: number, monthIndexZeroBased: number): CalendarMonthCell[] {
  const firstOfMonth = new Date(year, monthIndexZeroBased, 1);
  const firstDayOfWeek = firstOfMonth.getDay(); // 0 = Sun, 1 = Mon...
  const leadingOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1; // Monday-first grid
  const startDate = new Date(year, monthIndexZeroBased, 1 - leadingOffset);

  const cells: CalendarMonthCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const cellDate = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() + i,
    );
    cells.push({
      ymd: getLocalTodayYmd(cellDate),
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndexZeroBased,
    });
  }
  return cells;
}

export function formatLongLocalDate(ymd: string): string {
  const date = parseLocalYmd(ymd);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(date);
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

  const tomorrowYmd = addDaysToYmdString(todayYmd, 1);
  const yesterdayYmd = addDaysToYmdString(todayYmd, -1);

  let datePart = dueDate;
  if (dueDate === todayYmd) {
    datePart = 'Today';
  } else if (dueDate === tomorrowYmd) {
    datePart = 'Tomorrow';
  } else if (dueDate === yesterdayYmd) {
    datePart = 'Yesterday';
  } else {
    const localDate = parseLocalYmd(dueDate);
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
  const thirtyDaysAgoYmd = addDaysLocalYmd(-30, now);
  if (completedYmd >= thirtyDaysAgoYmd) {
    return 'previous_30_days';
  }
  return 'older';
}

export interface SortTaskOptions {
  projectNamesById?: Record<string, string>;
}

export function sortTasks(
  tasks: Task[],
  sortBy: TaskSortField,
  direction: SortDirection,
  options: SortTaskOptions = {},
): Task[] {
  const factor = direction === 'asc' ? 1 : -1;
  const projectNames = options.projectNamesById ?? {};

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
        const dateCmp = a.dueDate.localeCompare(b.dueDate);
        if (dateCmp !== 0) {
          return dateCmp * factor;
        }
        const timeA = a.dueTime ?? '99:99';
        const timeB = b.dueTime ?? '99:99';
        const timeCmp = timeA.localeCompare(timeB);
        return timeCmp !== 0 ? timeCmp * factor : a.position - b.position;
      }
      case 'title': {
        const cmp = a.title.localeCompare(b.title);
        return cmp !== 0 ? cmp * factor : a.position - b.position;
      }
      case 'created_at':
        return a.createdAt.localeCompare(b.createdAt) * factor;
      case 'updated_at':
        return a.updatedAt.localeCompare(b.updatedAt) * factor;
      case 'project': {
        const projA = a.projectId ? (projectNames[a.projectId] ?? 'Project') : 'Inbox';
        const projB = b.projectId ? (projectNames[b.projectId] ?? 'Project') : 'Inbox';
        if (!a.projectId && b.projectId) {
          return 1;
        }
        if (a.projectId && !b.projectId) {
          return -1;
        }
        const cmp = projA.localeCompare(projB);
        return cmp !== 0 ? cmp * factor : a.position - b.position;
      }
      case 'status': {
        const rankA = a.status === 'todo' ? 0 : 1;
        const rankB = b.status === 'todo' ? 0 : 1;
        if (rankA !== rankB) {
          return (rankA - rankB) * factor;
        }
        return a.position - b.position;
      }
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

export function applySavedFilterCriteria(
  tasks: Task[],
  criteria: SavedFilterCriteria,
  todayYmd: string = getLocalTodayYmd(),
): Task[] {
  const searchTerm = criteria.search?.trim().toLowerCase() ?? '';
  return tasks.filter((task) => {
    if (criteria.status && criteria.status !== 'all' && task.status !== criteria.status) {
      return false;
    }
    if (criteria.priority && task.priority !== criteria.priority) {
      return false;
    }
    if (criteria.projectId === '__inbox__' && task.projectId !== null) {
      return false;
    }
    if (
      criteria.projectId &&
      criteria.projectId !== '__inbox__' &&
      task.projectId !== criteria.projectId
    ) {
      return false;
    }
    if (criteria.labelId && !task.labels.some((l) => l.id === criteria.labelId)) {
      return false;
    }
    if (criteria.dueRange && criteria.dueRange !== 'all') {
      if (criteria.dueRange === 'no_date' && task.dueDate !== null) {
        return false;
      }
      if (
        criteria.dueRange === 'overdue' &&
        !(task.status === 'todo' && task.dueDate && task.dueDate < todayYmd)
      ) {
        return false;
      }
      if (criteria.dueRange === 'today' && task.dueDate !== todayYmd) {
        return false;
      }
      if (criteria.dueRange === 'upcoming' && !(task.dueDate && task.dueDate >= todayYmd)) {
        return false;
      }
    }
    if (searchTerm) {
      const hay = `${task.title} ${task.description ?? ''}`.toLowerCase();
      if (!hay.includes(searchTerm)) {
        return false;
      }
    }
    return true;
  });
}

export interface TaskGroup {
  key: string;
  label: string;
  color?: string;
  tasks: Task[];
}

export interface GroupTaskOptions {
  todayYmd?: string;
  projectNamesById?: Record<string, string>;
  projectColorsById?: Record<string, string>;
  sectionNamesById?: Record<string, string>;
}

export function groupTasks(
  tasks: Task[],
  groupBy: TaskGroupBy,
  todayOrOptions: string | GroupTaskOptions = getLocalTodayYmd(),
): TaskGroup[] {
  const opts: GroupTaskOptions =
    typeof todayOrOptions === 'string' ? {todayYmd: todayOrOptions} : todayOrOptions;
  const todayYmd = opts.todayYmd ?? getLocalTodayYmd();
  const projectNames = opts.projectNamesById ?? {};
  const projectColors = opts.projectColorsById ?? {};
  const sectionNames = opts.sectionNamesById ?? {};

  if (groupBy === 'none') {
    return [{key: 'all', label: 'All Tasks', tasks}];
  }

  if (groupBy === 'priority') {
    const priorities: TaskPriority[] = [1, 2, 3, 4];
    return priorities
      .map((priority) => ({
        key: `p${priority}`,
        label: `P${priority} · ${PRIORITY_META[priority].label}`,
        color: PRIORITY_META[priority].colorHex,
        tasks: tasks.filter((task) => task.priority === priority),
      }))
      .filter((group) => group.tasks.length > 0);
  }

  if (groupBy === 'status') {
    const groups: TaskGroup[] = [
      {
        key: 'todo',
        label: 'To Do',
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

  if (groupBy === 'project') {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      const key = task.projectId ?? '__inbox__';
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(task);
      } else {
        map.set(key, [task]);
      }
    }
    const groups: TaskGroup[] = [];
    for (const [key, list] of map.entries()) {
      groups.push({
        key,
        label: key === '__inbox__' ? 'Inbox' : (projectNames[key] ?? 'Project'),
        color: key === '__inbox__' ? undefined : projectColors[key],
        tasks: list,
      });
    }
    return groups.sort((a, b) => {
      if (a.key === '__inbox__') return 1;
      if (b.key === '__inbox__') return -1;
      return a.label.localeCompare(b.label);
    });
  }

  if (groupBy === 'section') {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      const key = task.sectionId ?? '__no_section__';
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(task);
      } else {
        map.set(key, [task]);
      }
    }
    const groups: TaskGroup[] = [];
    for (const [key, list] of map.entries()) {
      groups.push({
        key,
        label: key === '__no_section__' ? 'No Section' : (sectionNames[key] ?? 'Section'),
        tasks: list,
      });
    }
    return groups.sort((a, b) => {
      if (a.key === '__no_section__') return -1;
      if (b.key === '__no_section__') return 1;
      return a.label.localeCompare(b.label);
    });
  }

  if (groupBy === 'label') {
    const map = new Map<string, {label: string; color?: string; tasks: Task[]}>();
    const unlabeled: Task[] = [];
    for (const task of tasks) {
      if (task.labels.length === 0) {
        unlabeled.push(task);
        continue;
      }
      for (const lbl of task.labels) {
        const existing = map.get(lbl.id);
        if (existing) {
          existing.tasks.push(task);
        } else {
          map.set(lbl.id, {label: lbl.name, color: lbl.color, tasks: [task]});
        }
      }
    }
    const groups: TaskGroup[] = Array.from(map.entries())
      .map(([id, data]) => ({
        key: `label:${id}`,
        label: data.label,
        color: data.color,
        tasks: data.tasks,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
    if (unlabeled.length > 0) {
      groups.push({key: 'label:__none__', label: 'No Label', tasks: unlabeled});
    }
    return groups;
  }

  if (groupBy === 'created_at') {
    const todayList: Task[] = [];
    const thisWeekList: Task[] = [];
    const olderList: Task[] = [];
    const sevenDaysAgo = addDaysToYmdString(todayYmd, -7);

    for (const task of tasks) {
      const createdDate = new Date(task.createdAt);
      const createdYmd = Number.isNaN(createdDate.getTime()) ? '' : getLocalTodayYmd(createdDate);
      if (createdYmd === todayYmd) {
        todayList.push(task);
      } else if (createdYmd >= sevenDaysAgo) {
        thisWeekList.push(task);
      } else {
        olderList.push(task);
      }
    }
    return [
      {key: 'created_today', label: 'Created Today', tasks: todayList},
      {key: 'created_7d', label: 'Created Last 7 Days', tasks: thisWeekList},
      {key: 'created_older', label: 'Older', tasks: olderList},
    ].filter((g) => g.tasks.length > 0);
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
    {key: 'overdue', label: 'Overdue', color: '#EF4444', tasks: overdue},
    {key: 'today', label: 'Today', color: '#16A34A', tasks: today},
    {key: 'upcoming', label: 'Upcoming', color: '#3B82F6', tasks: upcoming},
    {key: 'no_date', label: 'No Due Date', tasks: noDate},
  ];
  return result.filter((group) => group.tasks.length > 0);
}
