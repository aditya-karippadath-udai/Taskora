import type {
  CreateCustomFilterInput,
  CustomFilter,
  ExecuteCustomFilterInput,
  FilterConditionNode,
  FilterDefinition,
  FilterExecutionPage,
  FilterPreviewResult,
  FilterScopeOverride,
  FilterValidationResult,
  PreviewFilterInput,
  ReorderCustomFiltersInput,
  UpdateCustomFilterInput,
} from '@/features/filters/types/filter';
import type {Label} from '@/features/labels/types/label';
import {resolveDateBounds, validateYmdString} from '@/features/search/services/searchQueryParser';
import type {DateCondition} from '@/features/search/types/search';
import type {Task} from '@/features/tasks/types/task';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {
  readCustomFilters,
  readLabels,
  readProjects,
  readReminders,
  readTaskLabelLinks,
  readTasks,
  writeCustomFilters,
} from '@/services/webStorageCore';

interface FilterEvalContext {
  labelsByTaskId: Map<string, Label[]>;
  labelIdsByTaskId: Map<string, Set<string>>;
  activeReminderTaskIds: Set<string>;
  subtaskCountsByTaskId: Map<string, {total: number; completed: number}>;
  projectNamesById: Map<string, string>;
}

function buildFilterContext(allTasks: Task[]): FilterEvalContext {
  const labels = readLabels();
  const labelsById = new Map(labels.map((l) => [l.id, l]));
  const links = readTaskLabelLinks();

  const labelsByTaskId = new Map<string, Label[]>();
  const labelIdsByTaskId = new Map<string, Set<string>>();
  for (const link of links) {
    const lbl = labelsById.get(link.labelId);
    if (!lbl) continue;
    const arr = labelsByTaskId.get(link.taskId);
    if (arr) arr.push(lbl);
    else labelsByTaskId.set(link.taskId, [lbl]);

    const idSet = labelIdsByTaskId.get(link.taskId);
    if (idSet) idSet.add(link.labelId);
    else labelIdsByTaskId.set(link.taskId, new Set([link.labelId]));
  }

  const activeReminderTaskIds = new Set<string>();
  for (const r of readReminders()) {
    if (
      r.deletedAt === null &&
      r.isEnabled &&
      (r.status === 'scheduled' || r.status === 'snoozed')
    ) {
      activeReminderTaskIds.add(r.taskId);
    }
  }

  const subtaskCountsByTaskId = new Map<string, {total: number; completed: number}>();
  for (const t of allTasks) {
    if (t.deletedAt === null && t.parentTaskId) {
      const prev = subtaskCountsByTaskId.get(t.parentTaskId) ?? {total: 0, completed: 0};
      prev.total += 1;
      if (t.status === 'completed') prev.completed += 1;
      subtaskCountsByTaskId.set(t.parentTaskId, prev);
    }
  }

  const projectNamesById = new Map<string, string>();
  for (const p of readProjects()) {
    if (p.deletedAt === null) projectNamesById.set(p.id, p.name);
  }

  return {
    labelsByTaskId,
    labelIdsByTaskId,
    activeReminderTaskIds,
    subtaskCountsByTaskId,
    projectNamesById,
  };
}

function validateHexColor(raw?: string): string {
  const color = (raw ?? '').trim() || '#3B82F6';
  if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
    throw new Error('Filter color must be a valid 6-digit hex code.');
  }
  return color.toUpperCase();
}

export function validateFilterDefinition(def: FilterDefinition): FilterValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (def.version !== 1) {
    errors.push(`Unsupported filter definition version ${def.version} (expected 1).`);
  }
  if (def.conditions.length === 0) {
    warnings.push('Filter has no conditions and will match all tasks in scope.');
  }

  let totalNodes = 0;
  function walk(node: FilterConditionNode, depth: number) {
    if (depth > 5) {
      errors.push('Filter group nesting cannot exceed 5 levels.');
      return;
    }
    totalNodes += 1;
    if (totalNodes > 60) {
      errors.push('Filter cannot contain more than 60 conditions or groups.');
      return;
    }
    if (node.kind === 'group') {
      if (node.conditions.length === 0) {
        warnings.push('An empty condition group has no effect.');
      }
      for (const child of node.conditions) {
        walk(child, depth + 1);
      }
      return;
    }

    const {field, operator, value} = node;
    switch (field) {
      case 'keyword':
        if (!['contains', 'not_contains', 'equals'].includes(operator)) {
          errors.push(`Invalid operator '${operator}' for keyword field.`);
        } else if (typeof value !== 'string' || !value.trim()) {
          errors.push('Keyword condition requires a non-empty text value.');
        }
        break;
      case 'priority': {
        if (!['is', 'in', 'is_not', 'at_least'].includes(operator)) {
          errors.push(`Invalid operator '${operator}' for priority field.`);
        } else {
          const arr = Array.isArray(value) ? value : [value];
          const ok =
            arr.length > 0 &&
            arr.every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 4);
          if (!ok) {
            errors.push('Priority condition requires priority level(s) between 1 and 4.');
          }
        }
        break;
      }
      case 'status':
        if (!['is', 'is_not'].includes(operator)) {
          errors.push(`Invalid operator '${operator}' for status field.`);
        } else if (!['active', 'completed', 'overdue', 'archived'].includes(String(value))) {
          errors.push("Status condition requires 'active', 'completed', 'overdue', or 'archived'.");
        }
        break;
      case 'due_date':
      case 'created_date':
      case 'completed_date': {
        const allowed =
          field === 'due_date'
            ? ['is', 'before', 'after', 'between', 'is_empty', 'overdue_gt_days']
            : ['is', 'before', 'after', 'between', 'is_empty'];
        if (!allowed.includes(operator)) {
          errors.push(`Invalid operator '${operator}' for ${field} field.`);
        } else if (operator === 'overdue_gt_days') {
          if (typeof value !== 'number' || value < 0 || value > 3650) {
            errors.push('Overdue days threshold must be between 0 and 3650.');
          }
        } else if (operator === 'between') {
          const obj = value as {start?: unknown; end?: unknown} | null;
          if (!obj || typeof obj.start !== 'string' || typeof obj.end !== 'string') {
            errors.push(`${field} between operator requires start and end dates.`);
          } else {
            try {
              const s = validateYmdString(obj.start);
              const e = validateYmdString(obj.end);
              if (s > e) errors.push(`${field} range start cannot be after end.`);
            } catch {
              errors.push(`${field} range requires valid YYYY-MM-DD dates.`);
            }
          }
        } else if (operator !== 'is_empty') {
          const str = typeof value === 'string' ? value.trim() : '';
          const presets = new Set([
            'today',
            'tomorrow',
            'yesterday',
            'overdue',
            'this_week',
            'next_week',
            'this_month',
            'next_month',
            'next_7_days',
          ]);
          if (!str) {
            errors.push(`${field} condition requires a date preset or YYYY-MM-DD value.`);
          } else if (!presets.has(str)) {
            try {
              validateYmdString(str);
            } catch {
              errors.push(`Invalid date '${str}' in ${field} condition.`);
            }
          }
        }
        break;
      }
      case 'project':
      case 'section':
        if (!['is', 'is_not', 'in', 'is_empty'].includes(operator)) {
          errors.push(`Invalid operator '${operator}' for ${field} field.`);
        } else if (operator !== 'is_empty') {
          const arr = Array.isArray(value) ? value : [value];
          if (arr.length === 0 || !arr.every((v) => typeof v === 'string' && v.trim().length > 0)) {
            errors.push(`${field} condition requires a selected value.`);
          }
        }
        break;
      case 'label':
        if (!['has', 'has_any', 'has_all', 'not_has', 'is_empty'].includes(operator)) {
          errors.push(`Invalid operator '${operator}' for label field.`);
        } else if (operator !== 'is_empty') {
          const arr = Array.isArray(value) ? value : [value];
          if (arr.length === 0 || !arr.every((v) => typeof v === 'string' && v.trim().length > 0)) {
            errors.push('Label condition requires at least one label selection.');
          }
        }
        break;
      case 'recurring':
      case 'favorite':
        if (operator !== 'is' || typeof value !== 'boolean') {
          errors.push(`${field} condition requires true or false.`);
        }
        break;
      case 'reminder':
        if (!['has_active', 'none'].includes(operator)) {
          errors.push(`Invalid operator '${operator}' for reminder field.`);
        }
        break;
      case 'duration':
        if (!['gt', 'gte', 'lt', 'lte', 'eq', 'is_empty'].includes(operator)) {
          errors.push(`Invalid operator '${operator}' for duration field.`);
        } else if (
          operator !== 'is_empty' &&
          (typeof value !== 'number' || value < 0 || value > 100800)
        ) {
          errors.push('Duration condition requires a non-negative number of minutes.');
        }
        break;
    }
  }

  for (const node of def.conditions) {
    walk(node, 1);
  }

  return {valid: errors.length === 0, errors, warnings};
}

function toLocalYmdFromIso(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return getLocalTodayYmd(dt);
}

function parseFilterDateCondition(operator: string, value: unknown): DateCondition | null {
  if (operator === 'is_empty') return {type: 'none'};
  if (operator === 'overdue_gt_days') {
    return {type: 'overdue_more_than_days', days: Math.max(0, Number(value) || 0)};
  }
  if (operator === 'between') {
    const obj = value as {start?: string; end?: string} | null;
    if (obj?.start && obj?.end) {
      return {type: 'range', start: obj.start, end: obj.end};
    }
    return null;
  }
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return null;
  if (operator === 'before') return {type: 'before', date: raw};
  if (operator === 'after') return {type: 'after', date: raw};

  switch (raw) {
    case 'today':
      return {type: 'today'};
    case 'tomorrow':
      return {type: 'tomorrow'};
    case 'yesterday':
      return {type: 'yesterday'};
    case 'overdue':
      return {type: 'overdue'};
    case 'this_week':
      return {type: 'this_week'};
    case 'next_week':
      return {type: 'next_week'};
    case 'this_month':
      return {type: 'this_month'};
    case 'next_month':
      return {type: 'next_month'};
    case 'next_7_days':
      return {type: 'next_days', days: 7};
    default:
      return {type: 'exact', date: raw};
  }
}

function evalDateCond(
  dateYmd: string | null,
  cond: DateCondition,
  todayYmd: string,
  isDueField: boolean,
  status: Task['status'],
): boolean {
  const bounds = resolveDateBounds(cond, todayYmd);
  switch (bounds.kind) {
    case 'null':
      return dateYmd === null;
    case 'eq':
      return dateYmd === bounds.date;
    case 'lt':
      return dateYmd !== null && dateYmd < bounds.date;
    case 'gt':
      return dateYmd !== null && dateYmd > bounds.date;
    case 'overdue_before':
      return isDueField
        ? status === 'todo' && dateYmd !== null && dateYmd < bounds.cutoff
        : dateYmd !== null && dateYmd < bounds.cutoff;
    case 'between':
      return dateYmd !== null && dateYmd >= bounds.start && dateYmd <= bounds.end;
  }
}

function evalNode(
  task: Task,
  node: FilterConditionNode,
  todayYmd: string,
  ctx: FilterEvalContext,
): boolean {
  if (node.kind === 'group') {
    if (node.conditions.length === 0) return true;
    return node.logic === 'all'
      ? node.conditions.every((c) => evalNode(task, c, todayYmd, ctx))
      : node.conditions.some((c) => evalNode(task, c, todayYmd, ctx));
  }

  const {field, operator, value, negate} = node;
  let result = true;

  switch (field) {
    case 'keyword': {
      const needle = String(value ?? '')
        .trim()
        .toLowerCase();
      if (needle) {
        if (operator === 'equals') {
          result = task.title.toLowerCase() === needle;
        } else {
          const matches =
            task.title.toLowerCase().includes(needle) ||
            (task.description ?? '').toLowerCase().includes(needle);
          result = operator === 'not_contains' ? !matches : matches;
        }
      }
      break;
    }
    case 'priority': {
      const list = Array.isArray(value) ? value.map(Number) : [Number(value)];
      if (operator === 'at_least') {
        const minLevel = Math.min(...list);
        result = task.priority <= minLevel;
      } else if (operator === 'is_not') {
        result = !list.includes(task.priority);
      } else {
        result = list.includes(task.priority);
      }
      break;
    }
    case 'status': {
      const target = String(value ?? 'active');
      const matches =
        target === 'completed'
          ? task.status === 'completed'
          : target === 'overdue'
            ? task.status === 'todo' && task.dueDate !== null && task.dueDate < todayYmd
            : target === 'archived'
              ? task.isArchived
              : task.status === 'todo' && !task.isArchived;
      result = operator === 'is_not' ? !matches : matches;
      break;
    }
    case 'due_date': {
      const cond = parseFilterDateCondition(operator, value);
      result = cond ? evalDateCond(task.dueDate, cond, todayYmd, true, task.status) : true;
      break;
    }
    case 'project': {
      if (operator === 'is_empty') {
        result = task.projectId === null;
      } else {
        const ids = Array.isArray(value) ? value.map(String) : [String(value ?? '')];
        const matches = ids.some((id) =>
          id === 'inbox' ? task.projectId === null : task.projectId === id,
        );
        result = operator === 'is_not' ? !matches : matches;
      }
      break;
    }
    case 'section': {
      if (operator === 'is_empty') {
        result = task.sectionId === null;
      } else {
        const ids = Array.isArray(value) ? value.map(String) : [String(value ?? '')];
        const matches = task.sectionId !== null && ids.includes(task.sectionId);
        result = operator === 'is_not' ? !matches : matches;
      }
      break;
    }
    case 'label': {
      const taskLabelIds = ctx.labelIdsByTaskId.get(task.id) ?? new Set<string>();
      if (operator === 'is_empty') {
        result = taskLabelIds.size === 0;
      } else {
        const ids = Array.isArray(value) ? value.map(String) : [String(value ?? '')];
        if (operator === 'has_all') {
          result = ids.every((id) => taskLabelIds.has(id));
        } else if (operator === 'not_has') {
          result = !ids.some((id) => taskLabelIds.has(id));
        } else {
          result = ids.some((id) => taskLabelIds.has(id));
        }
      }
      break;
    }
    case 'recurring':
      result = Boolean(task.isRecurring) === Boolean(value);
      break;
    case 'reminder': {
      const hasRem = ctx.activeReminderTaskIds.has(task.id);
      result = operator === 'none' || value === false ? !hasRem : hasRem;
      break;
    }
    case 'favorite':
      result = Boolean(task.isFavorite) === Boolean(value);
      break;
    case 'duration': {
      if (operator === 'is_empty') {
        result = task.estimatedDuration === null;
      } else if (task.estimatedDuration === null) {
        result = false;
      } else {
        const mins = Number(value ?? 0);
        if (operator === 'gt') result = task.estimatedDuration > mins;
        else if (operator === 'gte') result = task.estimatedDuration >= mins;
        else if (operator === 'lt') result = task.estimatedDuration < mins;
        else if (operator === 'lte') result = task.estimatedDuration <= mins;
        else result = task.estimatedDuration === mins;
      }
      break;
    }
    case 'created_date': {
      const cond = parseFilterDateCondition(operator, value);
      result = cond
        ? evalDateCond(toLocalYmdFromIso(task.createdAt), cond, todayYmd, false, task.status)
        : true;
      break;
    }
    case 'completed_date': {
      const cond = parseFilterDateCondition(operator, value);
      if (!cond) result = true;
      else if (cond.type === 'none') result = task.completedAt === null;
      else {
        result =
          task.status === 'completed' &&
          task.completedAt !== null &&
          evalDateCond(toLocalYmdFromIso(task.completedAt), cond, todayYmd, false, task.status);
      }
      break;
    }
  }

  return negate ? !result : result;
}

function matchesScopeOverride(
  task: Task,
  scopeOverride: FilterScopeOverride | undefined,
  todayYmd: string,
  ctx: FilterEvalContext,
): boolean {
  if (!scopeOverride) return true;
  if (scopeOverride.scope === 'inbox' && task.projectId !== null) return false;
  if (scopeOverride.scope === 'today' && (!task.dueDate || task.dueDate > todayYmd)) return false;
  if (scopeOverride.scope === 'upcoming' && (!task.dueDate || task.dueDate < todayYmd))
    return false;
  if (scopeOverride.scope === 'anytime' && (task.dueDate !== null || task.status !== 'todo')) {
    return false;
  }
  if (scopeOverride.scope === 'completed' && task.status !== 'completed') return false;
  if (scopeOverride.scope === 'favorites' && !task.isFavorite) return false;
  if (scopeOverride.projectId && task.projectId !== scopeOverride.projectId) return false;
  if (scopeOverride.labelId) {
    const ids = ctx.labelIdsByTaskId.get(task.id);
    if (!ids || !ids.has(scopeOverride.labelId)) return false;
  }
  if (scopeOverride.includeCompleted === false && task.status !== 'todo') return false;
  return true;
}

function executeFilterInMemory(
  def: FilterDefinition,
  scopeOverride: FilterScopeOverride | undefined,
  todayYmd: string,
  sortBy?: string,
  sortDirection?: string,
  limit = 100,
  offset = 0,
): {items: Task[]; totalCount: number; hasMore: boolean} {
  const allTasks = readTasks();
  const ctx = buildFilterContext(allTasks);

  const matching: Task[] = [];
  for (const task of allTasks) {
    if (task.deletedAt !== null || task.parentTaskId !== null) continue;
    if (!matchesScopeOverride(task, scopeOverride, todayYmd, ctx)) continue;
    if (def.conditions.length > 0) {
      const ok =
        def.logic === 'all'
          ? def.conditions.every((n) => evalNode(task, n, todayYmd, ctx))
          : def.conditions.some((n) => evalNode(task, n, todayYmd, ctx));
      if (!ok) continue;
    }
    matching.push(task);
  }

  const dirMult = sortDirection === 'desc' ? -1 : 1;
  matching.sort((a, b) => {
    switch (sortBy) {
      case 'due_date': {
        if (a.dueDate && !b.dueDate) return -1;
        if (!a.dueDate && b.dueDate) return 1;
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate) * dirMult;
        }
        return (a.priority - b.priority) * dirMult;
      }
      case 'priority':
        return (a.priority - b.priority) * dirMult || a.position - b.position;
      case 'created_at':
        return a.createdAt.localeCompare(b.createdAt) * dirMult;
      case 'updated_at':
        return a.updatedAt.localeCompare(b.updatedAt) * dirMult;
      case 'title':
        return a.title.localeCompare(b.title) * dirMult;
      case 'project': {
        const pA = a.projectId ? (ctx.projectNamesById.get(a.projectId) ?? '') : '';
        const pB = b.projectId ? (ctx.projectNamesById.get(b.projectId) ?? '') : '';
        if (pA && !pB) return -1;
        if (!pA && pB) return 1;
        return pA.localeCompare(pB) * dirMult;
      }
      case 'status': {
        const sA = a.status === 'todo' ? 0 : 1;
        const sB = b.status === 'todo' ? 0 : 1;
        return (sA - sB) * dirMult || a.position - b.position;
      }
      default: {
        const statusDiff = (a.status === 'todo' ? 0 : 1) - (b.status === 'todo' ? 0 : 1);
        if (statusDiff !== 0) return statusDiff;
        if (a.priority !== b.priority) return a.priority - b.priority;
        if (a.dueDate && !b.dueDate) return -1;
        if (!a.dueDate && b.dueDate) return 1;
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate);
        }
        return a.position - b.position;
      }
    }
  });

  const clampedLimit = Math.max(1, Math.min(500, limit));
  const clampedOffset = Math.max(0, offset);
  const pageSlice = matching.slice(clampedOffset, clampedOffset + clampedLimit).map((t) => {
    const counts = ctx.subtaskCountsByTaskId.get(t.id) ?? {total: 0, completed: 0};
    return {
      ...t,
      labels: ctx.labelsByTaskId.get(t.id) ?? [],
      subtaskCount: counts.total,
      completedSubtaskCount: counts.completed,
    };
  });

  return {
    items: pageSlice,
    totalCount: matching.length,
    hasMore: clampedOffset + pageSlice.length < matching.length,
  };
}

export const webFilterStorage = {
  listCustomFilters(includeDeleted = false): CustomFilter[] {
    return readCustomFilters()
      .filter((f) => includeDeleted || f.deletedAt === null)
      .sort((a, b) => {
        const delDiff = (a.deletedAt === null ? 0 : 1) - (b.deletedAt === null ? 0 : 1);
        if (delDiff !== 0) return delDiff;
        if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
        return a.position - b.position || a.createdAt.localeCompare(b.createdAt);
      });
  },

  getCustomFilter(id: string): CustomFilter {
    const found = readCustomFilters().find((f) => f.id === id);
    if (!found) {
      throw new Error(`Custom filter '${id}' not found.`);
    }
    return found;
  },

  createCustomFilter(input: CreateCustomFilterInput): CustomFilter {
    const name = input.name.trim();
    if (!name || name.length > 80) {
      throw new Error('Filter name must be between 1 and 80 characters.');
    }
    const val = validateFilterDefinition(input.queryDefinition);
    if (!val.valid) {
      throw new Error(val.errors.join(' '));
    }

    const filters = readCustomFilters();
    if (filters.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('A custom filter with that name already exists.');
    }

    const active = filters.filter((f) => f.deletedAt === null);
    const maxPos = active.reduce((acc, f) => Math.max(acc, f.position), -1);
    const now = new Date().toISOString();
    const created: CustomFilter = {
      id: crypto.randomUUID(),
      name,
      description: input.description?.trim() || null,
      icon: input.icon?.trim() || 'filter',
      color: validateHexColor(input.color),
      queryDefinition: input.queryDefinition,
      queryVersion: input.queryDefinition.version,
      position: maxPos + 1,
      isFavorite: Boolean(input.isFavorite),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    writeCustomFilters([...filters, created]);
    return created;
  },

  updateCustomFilter(input: UpdateCustomFilterInput): CustomFilter {
    const filters = readCustomFilters();
    const existing = filters.find((f) => f.id === input.id);
    if (!existing) {
      throw new Error(`Custom filter '${input.id}' not found.`);
    }

    const nextName = input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName || nextName.length > 80) {
      throw new Error('Filter name must be between 1 and 80 characters.');
    }
    if (filters.some((f) => f.id !== input.id && f.name.toLowerCase() === nextName.toLowerCase())) {
      throw new Error('Another custom filter with that name already exists.');
    }

    const nextDef = input.queryDefinition ?? existing.queryDefinition;
    const val = validateFilterDefinition(nextDef);
    if (!val.valid) {
      throw new Error(val.errors.join(' '));
    }

    const updated: CustomFilter = {
      ...existing,
      name: nextName,
      description:
        input.description !== undefined ? input.description?.trim() || null : existing.description,
      icon: input.icon !== undefined ? input.icon.trim() || 'filter' : existing.icon,
      color: input.color !== undefined ? validateHexColor(input.color) : existing.color,
      queryDefinition: nextDef,
      queryVersion: nextDef.version,
      isFavorite: input.isFavorite ?? existing.isFavorite,
      updatedAt: new Date().toISOString(),
    };

    writeCustomFilters(filters.map((f) => (f.id === input.id ? updated : f)));
    return updated;
  },

  deleteCustomFilter(id: string): void {
    const now = new Date().toISOString();
    const next = readCustomFilters().map((f) =>
      f.id === id && f.deletedAt === null ? {...f, deletedAt: now, updatedAt: now} : f,
    );
    writeCustomFilters(next);
  },

  restoreCustomFilter(id: string): CustomFilter {
    const now = new Date().toISOString();
    const filters = readCustomFilters();
    let restored: CustomFilter | null = null;
    const next = filters.map((f) => {
      if (f.id === id) {
        restored = {...f, deletedAt: null, updatedAt: now};
        return restored;
      }
      return f;
    });
    if (!restored) {
      throw new Error(`Custom filter '${id}' not found.`);
    }
    writeCustomFilters(next);
    return restored;
  },

  duplicateCustomFilter(id: string): CustomFilter {
    const filters = readCustomFilters();
    const source = filters.find((f) => f.id === id);
    if (!source) {
      throw new Error(`Custom filter '${id}' not found.`);
    }
    let candidate = `${source.name} (Copy)`;
    let suffix = 2;
    while (filters.some((f) => f.name.toLowerCase() === candidate.toLowerCase())) {
      candidate = `${source.name} (Copy ${suffix})`;
      suffix += 1;
    }
    const active = filters.filter((f) => f.deletedAt === null);
    const maxPos = active.reduce((acc, f) => Math.max(acc, f.position), -1);
    const now = new Date().toISOString();
    const clone: CustomFilter = {
      ...source,
      id: crypto.randomUUID(),
      name: candidate,
      position: maxPos + 1,
      isFavorite: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    writeCustomFilters([...filters, clone]);
    return clone;
  },

  reorderCustomFilters(input: ReorderCustomFiltersInput): CustomFilter[] {
    const posMap = new Map(input.orderedIds.map((id, idx) => [id, idx]));
    const now = new Date().toISOString();
    const next = readCustomFilters().map((f) =>
      posMap.has(f.id) ? {...f, position: posMap.get(f.id)!, updatedAt: now} : f,
    );
    writeCustomFilters(next);
    return webFilterStorage.listCustomFilters(false);
  },

  previewCustomFilter(input: PreviewFilterInput): FilterPreviewResult {
    const val = validateFilterDefinition(input.queryDefinition);
    if (!val.valid) {
      return {
        valid: false,
        errors: val.errors,
        warnings: val.warnings,
        totalCount: 0,
        sampleTasks: [],
        isEmpty: true,
      };
    }

    const todayYmd = input.todayDate ?? getLocalTodayYmd();
    const res = executeFilterInMemory(
      input.queryDefinition,
      input.scopeOverride,
      todayYmd,
      undefined,
      undefined,
      input.limit ?? 15,
      0,
    );

    return {
      valid: true,
      errors: [],
      warnings: val.warnings,
      totalCount: res.totalCount,
      sampleTasks: res.items,
      isEmpty: res.totalCount === 0,
    };
  },

  executeCustomFilter(input: ExecuteCustomFilterInput): FilterExecutionPage {
    let filterMeta: CustomFilter | null = null;
    let definition: FilterDefinition;
    if (input.filterId) {
      filterMeta = webFilterStorage.getCustomFilter(input.filterId);
      definition = filterMeta.queryDefinition;
    } else if (input.queryDefinition) {
      const val = validateFilterDefinition(input.queryDefinition);
      if (!val.valid) {
        throw new Error(val.errors.join(' '));
      }
      definition = input.queryDefinition;
    } else {
      throw new Error('Either filterId or queryDefinition must be provided.');
    }

    const todayYmd = input.todayDate ?? getLocalTodayYmd();
    const res = executeFilterInMemory(
      definition,
      input.scopeOverride,
      todayYmd,
      input.sortBy,
      input.sortDirection,
      input.limit ?? 100,
      input.offset ?? 0,
    );

    return {
      filter: filterMeta,
      items: res.items,
      totalCount: res.totalCount,
      hasMore: res.hasMore,
    };
  },
};
