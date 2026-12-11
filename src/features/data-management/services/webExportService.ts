import {
  readCustomFilters,
  readLabels,
  readProductivityGoals,
  readProjects,
  readRecurrenceRules,
  readReminders,
  readSections,
  readTaskLabelLinks,
  readTasks,
} from '@/services/webStorageCore';
import {webFilterStorage} from '@/features/filters/services/webFilterStorage';
import type {
  ExportCalendarRequest,
  ExportPreviewResult,
  ExportProjectsRequest,
  ExportResult,
  ExportScope,
  ExportTasksRequest,
} from '@/features/data-management/types/export';
import {APP_VERSION} from '@/utils/constants';
import {CURRENT_WEB_SCHEMA_VERSION} from '@/features/data-management/services/webBackupStorage';

interface ExportedWebTaskRecord {
  id: string;
  title: string;
  description: string | null;
  priority: number;
  status: string;
  dueDate: string | null;
  dueTime: string | null;
  deadline: string | null;
  estimatedDuration: number | null;
  isFavorite: boolean;
  projectId: string | null;
  projectName: string | null;
  sectionId: string | null;
  sectionName: string | null;
  parentTaskId: string | null;
  labels: string[];
  isRecurring: boolean;
  recurrenceSummary: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

const DEFAULT_CSV_FIELDS = [
  'id',
  'title',
  'description',
  'status',
  'priority',
  'dueDate',
  'dueTime',
  'deadline',
  'projectName',
  'sectionName',
  'labels',
  'estimatedDuration',
  'isFavorite',
  'parentTaskId',
  'createdAt',
  'completedAt',
];

function localTodayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function queryScopedWebTasks(
  scope: ExportScope,
  projectIds?: string[],
  labelId?: string,
  filterId?: string,
  dateFrom?: string,
  dateTo?: string,
  includeCompleted = false,
  includeDeleted = false,
  includeSubtasks = true,
) {
  let tasks = readTasks();

  if (scope === 'custom_filter' && filterId) {
    const result = webFilterStorage.executeCustomFilter({
      filterId,
      todayDate: localTodayStr(),
      limit: 50000,
      offset: 0,
    });
    tasks = result.items;
  }

  if (!includeDeleted) {
    tasks = tasks.filter((t) => t.deletedAt === null);
  }
  if (!includeSubtasks) {
    tasks = tasks.filter((t) => t.parentTaskId === null);
  }

  const today = localTodayStr();
  const links = readTaskLabelLinks();

  switch (scope) {
    case 'active_tasks':
      tasks = tasks.filter((t) => t.status === 'todo');
      break;
    case 'completed_tasks':
      tasks = tasks.filter((t) => t.status === 'completed');
      break;
    case 'overdue_tasks':
      tasks = tasks.filter(
        (t) => t.status === 'todo' && Boolean(t.dueDate) && (t.dueDate ?? '') < today,
      );
      break;
    case 'project':
    case 'projects': {
      if (projectIds && projectIds.length > 0) {
        const set = new Set(projectIds);
        tasks = tasks.filter((t) => t.projectId !== null && set.has(t.projectId));
      }
      if (!includeCompleted) {
        tasks = tasks.filter((t) => t.status === 'todo');
      }
      break;
    }
    case 'label': {
      if (labelId) {
        const matchingIds = new Set(
          links.filter((l) => l.labelId === labelId).map((l) => l.taskId),
        );
        tasks = tasks.filter((t) => matchingIds.has(t.id));
      }
      if (!includeCompleted) {
        tasks = tasks.filter((t) => t.status === 'todo');
      }
      break;
    }
    case 'date_range': {
      tasks = tasks.filter((t) => {
        if (!t.dueDate) return false;
        if (dateFrom && t.dueDate < dateFrom) return false;
        if (dateTo && t.dueDate > dateTo) return false;
        return true;
      });
      if (!includeCompleted) {
        tasks = tasks.filter((t) => t.status === 'todo');
      }
      break;
    }
    default:
      if (!includeCompleted) {
        tasks = tasks.filter((t) => t.status === 'todo');
      }
      break;
  }

  return tasks.sort((a, b) => {
    const da = a.dueDate ?? '9999-99-99';
    const db = b.dueDate ?? '9999-99-99';
    if (da !== db) return da.localeCompare(db);
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.position - b.position;
  });
}

function toExportedRecords(): (tasks: ReturnType<typeof readTasks>) => ExportedWebTaskRecord[] {
  const projects = new Map(readProjects().map((p) => [p.id, p.name]));
  const sections = new Map(readSections().map((s) => [s.id, s.name]));
  const labels = new Map(readLabels().map((l) => [l.id, l.name]));
  const links = readTaskLabelLinks();
  const labelsByTask = new Map<string, string[]>();
  for (const link of links) {
    const name = labels.get(link.labelId);
    if (!name) continue;
    const arr = labelsByTask.get(link.taskId) ?? [];
    arr.push(name);
    labelsByTask.set(link.taskId, arr);
  }
  const rules = new Map(readRecurrenceRules().map((r) => [r.id, r.ruleSummary]));

  return (tasks) =>
    tasks.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      priority: t.priority,
      status: t.status,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
      deadline: t.deadline,
      estimatedDuration: t.estimatedDuration,
      isFavorite: t.isFavorite,
      projectId: t.projectId,
      projectName: t.projectId ? (projects.get(t.projectId) ?? null) : null,
      sectionId: t.sectionId,
      sectionName: t.sectionId ? (sections.get(t.sectionId) ?? null) : null,
      parentTaskId: t.parentTaskId,
      labels: labelsByTask.get(t.id) ?? [],
      isRecurring: Boolean(t.isRecurring || t.recurrenceRuleId),
      recurrenceSummary: t.recurrenceRuleId
        ? (rules.get(t.recurrenceRuleId) ?? t.recurrenceSummary ?? null)
        : (t.recurrenceSummary ?? null),
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      completedAt: t.completedAt,
    }));
}

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function extractCsvField(rec: ExportedWebTaskRecord, field: string): string {
  switch (field) {
    case 'id':
      return rec.id;
    case 'title':
      return rec.title;
    case 'description':
      return rec.description ?? '';
    case 'status':
      return rec.status;
    case 'priority':
      return `P${rec.priority}`;
    case 'dueDate':
      return rec.dueDate ?? '';
    case 'dueTime':
      return rec.dueTime ?? '';
    case 'deadline':
      return rec.deadline ?? '';
    case 'projectName':
      return rec.projectName ?? '';
    case 'sectionName':
      return rec.sectionName ?? '';
    case 'labels':
      return rec.labels.join(', ');
    case 'estimatedDuration':
      return rec.estimatedDuration !== null ? String(rec.estimatedDuration) : '';
    case 'isFavorite':
      return rec.isFavorite ? 'true' : 'false';
    case 'parentTaskId':
      return rec.parentTaskId ?? '';
    case 'createdAt':
      return rec.createdAt;
    case 'completedAt':
      return rec.completedAt ?? '';
    default:
      return '';
  }
}

function renderTasksCsv(records: ExportedWebTaskRecord[], selectedFields?: string[]): string {
  const fields = selectedFields && selectedFields.length > 0 ? selectedFields : DEFAULT_CSV_FIELDS;
  const lines: string[] = [fields.map(csvEscape).join(',')];
  for (const rec of records) {
    lines.push(fields.map((f) => csvEscape(extractCsvField(rec, f))).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

function renderTasksJson(records: ExportedWebTaskRecord[], selectedFields?: string[]): string {
  const tasksPayload =
    selectedFields && selectedFields.length > 0
      ? records.map((rec) => {
          const obj: Record<string, unknown> = {};
          for (const field of selectedFields) {
            obj[field] = rec[field as keyof ExportedWebTaskRecord];
          }
          return obj;
        })
      : records;
  return JSON.stringify(
    {
      format: 'taskora-tasks-export-v1',
      exportedAt: new Date().toISOString(),
      count: tasksPayload.length,
      tasks: tasksPayload,
    },
    null,
    2,
  );
}

function escapeIcalText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n/g, '\\n')
    .replace(/\n/g, '\\n');
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}${String(dt.getUTCMonth() + 1).padStart(2, '0')}${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function renderTasksIcal(
  records: ExportedWebTaskRecord[],
  includeTasksWithoutDueDate = false,
): {content: string; count: number; warnings: string[]} {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Taskora//Taskora Desktop//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Taskora Tasks',
  ];
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  const warnings: string[] = [];
  let exportedCount = 0;
  let skippedNoDate = 0;

  for (const task of records) {
    let dateStr = task.dueDate;
    let timeStr = task.dueTime;
    if (!dateStr) {
      if (!includeTasksWithoutDueDate) {
        skippedNoDate++;
        continue;
      }
      dateStr = task.createdAt.slice(0, 10);
      timeStr = null;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      warnings.push(`Skipped task '${task.title}' due to unparseable due date '${dateStr}'.`);
      continue;
    }

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:taskora-${task.id}@taskora.local`);
    lines.push(`DTSTAMP:${stamp}`);

    const compactDate = dateStr.replace(/-/g, '');
    if (timeStr && /^\d{2}:\d{2}$/.test(timeStr)) {
      const [hh, mm] = timeStr.split(':').map(Number);
      const dur = Math.max(5, task.estimatedDuration ?? 30);
      const startTotal = hh * 60 + mm;
      const endTotal = startTotal + dur;
      const endDays = Math.floor(endTotal / 1440);
      const endRem = endTotal % 1440;
      const endDateCompact = endDays > 0 ? addDaysYmd(dateStr, endDays) : compactDate;
      const endH = String(Math.floor(endRem / 60)).padStart(2, '0');
      const endM = String(endRem % 60).padStart(2, '0');
      lines.push(
        `DTSTART:${compactDate}T${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}00`,
      );
      lines.push(`DTEND:${endDateCompact}T${endH}${endM}00`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compactDate}`);
      lines.push(`DTEND;VALUE=DATE:${addDaysYmd(dateStr, 1)}`);
    }

    lines.push(`SUMMARY:${escapeIcalText(task.title)}`);
    const descParts: string[] = [];
    if (task.description?.trim()) descParts.push(task.description.trim());
    if (task.projectName) descParts.push(`Project: ${task.projectName}`);
    if (task.sectionName) descParts.push(`Section: ${task.sectionName}`);
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcalText(descParts.join('\n'))}`);
    }

    const icalPrio =
      task.priority === 1 ? 1 : task.priority === 2 ? 3 : task.priority === 3 ? 5 : 9;
    lines.push(`PRIORITY:${icalPrio}`);
    lines.push(task.status === 'completed' ? 'STATUS:COMPLETED' : 'STATUS:CONFIRMED');

    const categories = [...task.labels];
    if (
      task.projectName &&
      !categories.some((c) => c.toLowerCase() === task.projectName?.toLowerCase())
    ) {
      categories.push(task.projectName);
    }
    if (categories.length > 0) {
      lines.push(`CATEGORIES:${categories.map(escapeIcalText).join(',')}`);
    }
    lines.push('END:VEVENT');
    exportedCount++;
  }

  if (skippedNoDate > 0) {
    warnings.push(`${skippedNoDate} task(s) without a due date were omitted from calendar export.`);
  }
  lines.push('END:VCALENDAR');
  return {content: `${lines.join('\r\n')}\r\n`, count: exportedCount, warnings};
}

export function exportWebTasks(req: ExportTasksRequest): ExportResult {
  if (req.scope === 'full_workspace') {
    return exportWebAllData();
  }

  const tasks = queryScopedWebTasks(
    req.scope,
    req.projectIds,
    req.labelId,
    req.filterId,
    req.dateFrom,
    req.dateTo,
    req.includeCompleted ?? (req.scope === 'completed_tasks' || req.scope === 'all_tasks'),
    req.includeDeleted ?? false,
    req.includeSubtasks ?? true,
  );
  const records = toExportedRecords()(tasks);

  let content = '';
  let recordCount = records.length;
  let warnings: string[] = [];

  if (req.format === 'json') {
    content = renderTasksJson(records, req.fields);
  } else if (req.format === 'csv') {
    content = renderTasksCsv(records, req.fields);
  } else {
    const ical = renderTasksIcal(records, false);
    content = ical.content;
    recordCount = ical.count;
    warnings = ical.warnings;
  }

  return {
    format: req.format,
    filePath: null,
    content,
    recordCount,
    sizeBytes: new TextEncoder().encode(content).byteLength,
    warnings,
  };
}

export function exportWebProjects(req: ExportProjectsRequest): ExportResult {
  const allProjects = readProjects().filter((p) => p.deletedAt === null);
  const targetProjects =
    req.projectIds && req.projectIds.length > 0
      ? allProjects.filter((p) => req.projectIds!.includes(p.id))
      : allProjects;
  const pids = targetProjects.map((p) => p.id);
  const allSections = (req.includeSections ?? true) ? readSections() : [];
  const tasks = queryScopedWebTasks(
    'projects',
    pids,
    undefined,
    undefined,
    undefined,
    undefined,
    req.includeCompleted ?? true,
    false,
    true,
  );
  const records = toExportedRecords()(tasks);

  if (req.format === 'json') {
    const bundle = targetProjects.map((project) => ({
      project,
      sections: allSections.filter((s) => s.projectId === project.id),
      tasks: records.filter((t) => t.projectId === project.id),
    }));
    const content = JSON.stringify(
      {
        format: 'taskora-projects-export-v1',
        exportedAt: new Date().toISOString(),
        count: bundle.length,
        projects: bundle,
      },
      null,
      2,
    );
    return {
      format: 'json',
      filePath: null,
      content,
      recordCount: records.length,
      sizeBytes: new TextEncoder().encode(content).byteLength,
      warnings: [],
    };
  }

  if (req.format === 'csv') {
    const content = renderTasksCsv(records);
    return {
      format: 'csv',
      filePath: null,
      content,
      recordCount: records.length,
      sizeBytes: new TextEncoder().encode(content).byteLength,
      warnings: [],
    };
  }

  const ical = renderTasksIcal(records, false);
  return {
    format: 'ical',
    filePath: null,
    content: ical.content,
    recordCount: ical.count,
    sizeBytes: new TextEncoder().encode(ical.content).byteLength,
    warnings: ical.warnings,
  };
}

export function exportWebAllData(): ExportResult {
  const tasks = readTasks();
  const payload = {
    format: 'taskora-logical-export-v1',
    application: 'Taskora',
    applicationVersion: APP_VERSION,
    schemaVersion: CURRENT_WEB_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    projects: readProjects(),
    sections: readSections(),
    labels: readLabels(),
    tasks,
    taskLabels: readTaskLabelLinks(),
    recurrenceRules: readRecurrenceRules(),
    reminders: readReminders(),
    customFilters: readCustomFilters(),
    productivityGoals: readProductivityGoals(),
  };
  const content = JSON.stringify(payload, null, 2);
  return {
    format: 'json',
    filePath: null,
    content,
    recordCount: tasks.filter((t) => t.deletedAt === null).length,
    sizeBytes: new TextEncoder().encode(content).byteLength,
    warnings: [],
  };
}

export function exportWebCalendar(req: ExportCalendarRequest): ExportResult {
  const tasks = queryScopedWebTasks(
    req.scope,
    req.projectIds,
    req.labelId,
    undefined,
    req.dateFrom,
    req.dateTo,
    req.includeCompleted ?? false,
    false,
    true,
  );
  const records = toExportedRecords()(tasks);
  const ical = renderTasksIcal(records, req.includeTasksWithoutDueDate ?? false);
  return {
    format: 'ical',
    filePath: null,
    content: ical.content,
    recordCount: ical.count,
    sizeBytes: new TextEncoder().encode(ical.content).byteLength,
    warnings: ical.warnings,
  };
}

export function getWebExportPreview(req: ExportTasksRequest): ExportPreviewResult {
  if (req.scope === 'full_workspace') {
    const tasks = readTasks().filter((t) => t.deletedAt === null);
    const projects = readProjects().filter((p) => p.deletedAt === null);
    const sections = readSections();
    const recs = toExportedRecords()(tasks.slice(0, 6));
    return {
      taskCount: tasks.length,
      projectCount: projects.length,
      sectionCount: sections.length,
      sampleItems: recs as unknown as Record<string, unknown>[],
      estimatedSizeBytes: tasks.length * 420 + projects.length * 260 + 1024,
      warnings: [],
    };
  }

  const tasks = queryScopedWebTasks(
    req.scope,
    req.projectIds,
    req.labelId,
    req.filterId,
    req.dateFrom,
    req.dateTo,
    req.includeCompleted ?? (req.scope === 'completed_tasks' || req.scope === 'all_tasks'),
    req.includeDeleted ?? false,
    req.includeSubtasks ?? true,
  );
  const warnings: string[] = [];
  if (req.format === 'ical') {
    const missingDue = tasks.filter((t) => !t.dueDate).length;
    if (missingDue > 0) {
      warnings.push(
        `${missingDue} task(s) have no due date and will be skipped in iCalendar export.`,
      );
    }
  }
  const recs = toExportedRecords()(tasks.slice(0, 8));
  const distinctProjects = new Set(tasks.map((t) => t.projectId).filter(Boolean));
  return {
    taskCount: tasks.length,
    projectCount: distinctProjects.size,
    sectionCount: 0,
    sampleItems: recs as unknown as Record<string, unknown>[],
    estimatedSizeBytes: tasks.length * 340 + 512,
    warnings,
  };
}
