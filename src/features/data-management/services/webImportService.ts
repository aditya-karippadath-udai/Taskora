import {
  STORAGE_KEYS,
  getLocalStorage,
  readLabels,
  readProjects,
  readSections,
  readTaskLabelLinks,
  readTasks,
  writeLabels,
  writeProjects,
  writeSections,
  writeTaskLabelLinks,
  writeTasks,
} from '@/services/webStorageCore';
import type {
  CsvColumnMapping,
  DuplicateAction,
  ExecuteImportInput,
  ImportFieldTarget,
  ImportFormat,
  ImportHistoryItem,
  ImportPreviewResponse,
  ImportPreviewRow,
  ImportResult,
  ParseImportFileInput,
} from '@/features/data-management/types/import';
import type {TaskPriority} from '@/features/tasks/types/task';

const IMPORT_HISTORY_KEY = 'taskora-web-import-history-v1';

function toTaskPriority(value: number): TaskPriority {
  const clamped = Math.min(4, Math.max(1, Math.round(value)));
  if (clamped === 1 || clamped === 2 || clamped === 3 || clamped === 4) {
    return clamped;
  }
  return 4;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ''));
}

export function detectWebImportFormat(fileName: string, content: string): ImportFormat {
  const lower = fileName.trim().toLowerCase();
  const trimmed = content.trimStart();
  if (lower.endsWith('.ics') || trimmed.startsWith('BEGIN:VCALENDAR')) {
    return 'ical';
  }
  if (lower.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return 'taskora_json';
  }
  const parsed = parseCsvRows(trimmed.split(/\r?\n/)[0] ?? '');
  const headers = (parsed[0] ?? []).map((h) => h.trim().toLowerCase());
  if (
    headers.includes('type') &&
    headers.includes('indent') &&
    (headers.includes('content') || headers.includes('title'))
  ) {
    return 'todoist_csv';
  }
  return 'csv';
}

function normalizeDateStr(raw: string): {date: string | null; time: string | null} | null {
  const t = raw.trim();
  if (!t) return {date: null, time: null};
  const isoMatch = t.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  if (isoMatch) {
    return {date: isoMatch[1], time: isoMatch[2] ?? null};
  }
  const slashMatch = t.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (slashMatch) {
    return {date: `${slashMatch[1]}-${slashMatch[2]}-${slashMatch[3]}`, time: null};
  }
  const usMatch = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (usMatch) {
    return {date: `${usMatch[3]}-${usMatch[1]}-${usMatch[2]}`, time: null};
  }
  return null;
}

function parsePriorityStr(raw: string | number | undefined): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(4, Math.max(1, Math.round(raw)));
  }
  const lower = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (['1', 'p1', 'urgent', 'critical'].includes(lower)) return 1;
  if (['2', 'p2', 'high'].includes(lower)) return 2;
  if (['3', 'p3', 'medium', 'normal'].includes(lower)) return 3;
  return 4;
}

function suggestCsvMapping(headers: string[]): CsvColumnMapping[] {
  return headers.map((header) => {
    const norm = header.trim().toLowerCase().replace(/[_-]/g, ' ');
    let targetField: ImportFieldTarget = 'ignore';
    if (['title', 'task', 'task name', 'name', 'content', 'summary', 'subject'].includes(norm)) {
      targetField = 'title';
    } else if (['description', 'notes', 'note', 'details', 'body'].includes(norm)) {
      targetField = 'description';
    } else if (['priority', 'prio', 'importance'].includes(norm)) {
      targetField = 'priority';
    } else if (['due date', 'duedate', 'due', 'date', 'start date'].includes(norm)) {
      targetField = 'due_date';
    } else if (['due time', 'duetime', 'time'].includes(norm)) {
      targetField = 'due_time';
    } else if (['deadline', 'target date'].includes(norm)) {
      targetField = 'deadline';
    } else if (['project', 'project name', 'projectname', 'list'].includes(norm)) {
      targetField = 'project';
    } else if (['section', 'section name', 'sectionname', 'group'].includes(norm)) {
      targetField = 'section';
    } else if (['labels', 'label', 'tags', 'tag', 'categories'].includes(norm)) {
      targetField = 'labels';
    } else if (['status', 'completed', 'checked', 'done', 'state'].includes(norm)) {
      targetField = 'status';
    } else if (['completed at', 'completedat', 'completion date'].includes(norm)) {
      targetField = 'completed_at';
    } else if (['parent', 'parent task', 'parenttaskid', 'parent id'].includes(norm)) {
      targetField = 'parent_task';
    } else if (['estimated duration', 'estimatedduration', 'duration', 'estimate'].includes(norm)) {
      targetField = 'estimated_duration';
    } else if (['favorite', 'is favorite', 'isfavorite', 'starred'].includes(norm)) {
      targetField = 'is_favorite';
    } else if (['id', 'external id', 'externalid', 'uid'].includes(norm)) {
      targetField = 'external_id';
    }
    return {sourceColumn: header, targetField};
  });
}

function parseTaskoraJson(content: string): {rows: ImportPreviewRow[]; warnings: string[]} {
  let root: unknown;
  try {
    root = JSON.parse(content);
  } catch (err) {
    throw new Error(`Invalid JSON file: ${err instanceof Error ? err.message : 'parse error'}`);
  }

  const projectNamesById = new Map<string, string>();
  const sectionNamesById = new Map<string, string>();
  const labelNamesById = new Map<string, string>();
  const taskLabelMap = new Map<string, string[]>();

  let rawTasks: Record<string, unknown>[] = [];
  if (Array.isArray(root)) {
    rawTasks = root as Record<string, unknown>[];
  } else if (root && typeof root === 'object') {
    const obj = root as Record<string, unknown>;
    if (Array.isArray(obj.projects)) {
      for (const item of obj.projects as Record<string, unknown>[]) {
        const proj = (item.project as Record<string, unknown> | undefined) ?? item;
        if (typeof proj.id === 'string' && typeof proj.name === 'string') {
          projectNamesById.set(proj.id, proj.name);
        }
        if (Array.isArray(item.sections)) {
          for (const sec of item.sections as Record<string, unknown>[]) {
            if (typeof sec.id === 'string' && typeof sec.name === 'string') {
              sectionNamesById.set(sec.id, sec.name);
            }
          }
        }
        if (Array.isArray(item.tasks)) {
          rawTasks.push(...(item.tasks as Record<string, unknown>[]));
        }
      }
    }
    if (Array.isArray(obj.sections)) {
      for (const sec of obj.sections as Record<string, unknown>[]) {
        if (typeof sec.id === 'string' && typeof sec.name === 'string') {
          sectionNamesById.set(sec.id, sec.name);
        }
      }
    }
    if (Array.isArray(obj.labels)) {
      for (const lbl of obj.labels as Record<string, unknown>[]) {
        if (typeof lbl.id === 'string' && typeof lbl.name === 'string') {
          labelNamesById.set(lbl.id, lbl.name);
        }
      }
    }
    if (Array.isArray(obj.taskLabels)) {
      for (const link of obj.taskLabels as Record<string, unknown>[]) {
        if (typeof link.taskId === 'string' && typeof link.labelId === 'string') {
          const lname = labelNamesById.get(link.labelId);
          if (lname) {
            const arr = taskLabelMap.get(link.taskId) ?? [];
            arr.push(lname);
            taskLabelMap.set(link.taskId, arr);
          }
        }
      }
    }
    if (Array.isArray(obj.tasks)) {
      rawTasks = obj.tasks as Record<string, unknown>[];
    }
  } else {
    throw new Error('Unrecognized JSON structure.');
  }

  const idToRow = new Map<string, number>();
  rawTasks.forEach((item, idx) => {
    if (typeof item.id === 'string') {
      idToRow.set(item.id, idx);
    }
  });

  const warnings: string[] = [];
  if (rawTasks.length === 0) {
    warnings.push('No tasks found in JSON file.');
  }

  const rows: ImportPreviewRow[] = rawTasks.map((item, idx) => {
    const externalId = typeof item.id === 'string' ? item.id : null;
    const title = String(item.title ?? item.content ?? item.name ?? '').trim();
    const rowWarnings: string[] = [];
    const validationError = title ? null : 'Task title is missing.';

    let dueDate: string | null = null;
    let inferredTime: string | null = null;
    if (typeof item.dueDate === 'string' && item.dueDate.trim()) {
      const parsed = normalizeDateStr(item.dueDate);
      if (parsed) {
        dueDate = parsed.date;
        inferredTime = parsed.time;
      } else {
        rowWarnings.push(`Unparseable dueDate '${item.dueDate}' ignored.`);
      }
    }
    const dueTime =
      typeof item.dueTime === 'string' && item.dueTime.trim() ? item.dueTime.trim() : inferredTime;

    const labels: string[] = [];
    if (Array.isArray(item.labels)) {
      for (const l of item.labels) {
        if (typeof l === 'string' && l.trim()) labels.push(l.trim());
        else if (l && typeof l === 'object' && typeof (l as {name?: string}).name === 'string') {
          labels.push((l as {name: string}).name.trim());
        }
      }
    } else if (externalId && taskLabelMap.has(externalId)) {
      labels.push(...taskLabelMap.get(externalId)!);
    }

    const parentRowIndex =
      typeof item.parentTaskId === 'string' && idToRow.has(item.parentTaskId)
        ? idToRow.get(item.parentTaskId)!
        : null;

    const statusStr = String(item.status ?? 'todo').toLowerCase();
    return {
      rowIndex: idx,
      externalId,
      title,
      description:
        typeof item.description === 'string' && item.description.trim()
          ? item.description.trim()
          : null,
      priority: parsePriorityStr(item.priority as string | number | undefined),
      status: statusStr === 'completed' || statusStr === 'done' ? 'completed' : 'todo',
      dueDate,
      dueTime,
      deadline:
        typeof item.deadline === 'string' ? (normalizeDateStr(item.deadline)?.date ?? null) : null,
      projectName:
        (typeof item.projectName === 'string' && item.projectName.trim()) ||
        (typeof item.projectId === 'string'
          ? (projectNamesById.get(item.projectId) ?? null)
          : null),
      sectionName:
        (typeof item.sectionName === 'string' && item.sectionName.trim()) ||
        (typeof item.sectionId === 'string'
          ? (sectionNamesById.get(item.sectionId) ?? null)
          : null),
      labels,
      parentRowIndex,
      estimatedDuration:
        typeof item.estimatedDuration === 'number' && item.estimatedDuration > 0
          ? item.estimatedDuration
          : null,
      isFavorite: Boolean(item.isFavorite),
      completedAt: typeof item.completedAt === 'string' ? item.completedAt : null,
      isValid: validationError === null,
      validationError,
      warnings: rowWarnings,
      duplicateOfTaskId: null,
      duplicateOfTitle: null,
      duplicateReason: null,
    };
  });

  return {rows, warnings};
}

function parseGenericCsv(content: string, mappingOverride?: CsvColumnMapping[] | null) {
  const table = parseCsvRows(content);
  if (table.length === 0) {
    throw new Error('CSV file does not contain a header row.');
  }
  const headers = table[0].map((h) => h.trim());
  const mapping =
    mappingOverride && mappingOverride.length > 0 ? mappingOverride : suggestCsvMapping(headers);
  const colTargets = new Map<number, ImportFieldTarget>();
  headers.forEach((h, i) => {
    const found = mapping.find((m) => m.sourceColumn.toLowerCase() === h.toLowerCase());
    if (found) colTargets.set(i, found.targetField);
  });

  const rows: ImportPreviewRow[] = [];
  const parentRefs: {childIdx: number; refVal: string}[] = [];
  const externalIdMap = new Map<string, number>();
  const titleMap = new Map<string, number>();

  for (let rIdx = 1; rIdx < table.length; rIdx++) {
    const record = table[rIdx];
    const idx = rIdx - 1;
    let externalId: string | null = null;
    let title = '';
    let description: string | null = null;
    let priority = 4;
    let dueDate: string | null = null;
    let dueTime: string | null = null;
    let deadline: string | null = null;
    let projectName: string | null = null;
    let sectionName: string | null = null;
    let labels: string[] = [];
    let status: 'todo' | 'completed' = 'todo';
    let completedAt: string | null = null;
    let estimatedDuration: number | null = null;
    let isFavorite = false;
    const rowWarnings: string[] = [];

    record.forEach((rawVal, colIdx) => {
      const value = rawVal.trim();
      if (!value) return;
      const target = colTargets.get(colIdx);
      switch (target) {
        case 'title':
          title = value;
          break;
        case 'description':
          description = value;
          break;
        case 'priority':
          priority = parsePriorityStr(value);
          break;
        case 'due_date': {
          const parsed = normalizeDateStr(value);
          if (parsed) {
            dueDate = parsed.date;
            if (!dueTime) dueTime = parsed.time;
          } else {
            rowWarnings.push(`Unparseable due date '${value}' skipped.`);
          }
          break;
        }
        case 'due_time':
          dueTime = value;
          break;
        case 'deadline':
          deadline = normalizeDateStr(value)?.date ?? null;
          break;
        case 'project':
          projectName = value;
          break;
        case 'section':
          sectionName = value;
          break;
        case 'labels':
          labels = value
            .split(/[,;]/)
            .map((s) => s.trim().replace(/^@/, ''))
            .filter(Boolean);
          break;
        case 'status':
          if (['completed', 'done', 'true', '1', 'yes'].includes(value.toLowerCase())) {
            status = 'completed';
          }
          break;
        case 'completed_at':
          completedAt = value;
          break;
        case 'parent_task':
          parentRefs.push({childIdx: idx, refVal: value});
          break;
        case 'estimated_duration': {
          const n = parseInt(value, 10);
          if (n > 0) estimatedDuration = n;
          break;
        }
        case 'is_favorite':
          isFavorite = ['true', '1', 'yes', 'y'].includes(value.toLowerCase());
          break;
        case 'external_id':
          externalId = value;
          break;
        default:
          break;
      }
    });

    if (externalId) externalIdMap.set(externalId, idx);
    if (title && !titleMap.has(title.toLowerCase())) titleMap.set(title.toLowerCase(), idx);

    const validationError = title ? null : 'Missing mapped Title value.';
    rows.push({
      rowIndex: idx,
      externalId,
      title,
      description,
      priority,
      status,
      dueDate,
      dueTime,
      deadline,
      projectName,
      sectionName,
      labels,
      parentRowIndex: null,
      estimatedDuration,
      isFavorite,
      completedAt,
      isValid: validationError === null,
      validationError,
      warnings: rowWarnings,
      duplicateOfTaskId: null,
      duplicateOfTitle: null,
      duplicateReason: null,
    });
  }

  for (const {childIdx, refVal} of parentRefs) {
    const parentIdx = externalIdMap.get(refVal) ?? titleMap.get(refVal.toLowerCase());
    if (parentIdx !== undefined && parentIdx !== childIdx) {
      rows[childIdx].parentRowIndex = parentIdx;
    }
  }

  return {
    headers,
    suggestedMapping: mapping,
    rows,
    warnings: rows.length === 0 ? ['CSV file contains headers only and zero task rows.'] : [],
  };
}

function parseTodoistCsv(content: string, fileName: string) {
  const table = parseCsvRows(content);
  if (table.length === 0) {
    throw new Error('Todoist CSV is empty.');
  }
  const headers = table[0].map((h) => h.trim());
  const colIndex = new Map<string, number>();
  headers.forEach((h, i) => colIndex.set(h.toUpperCase(), i));
  const getCol = (record: string[], name: string) =>
    (colIndex.has(name) ? (record[colIndex.get(name)!] ?? '') : '').trim();

  const stem = fileName
    .split(/[/\\]/)
    .pop()!
    .replace(/\.csv$/i, '')
    .trim();
  const defaultProject =
    stem && !['todoist', 'tasks', 'inbox'].includes(stem.toLowerCase())
      ? stem.replace(/[_-]/g, ' ')
      : null;

  let currentSection: string | null = null;
  const indentStack: {indent: number; rowIndex: number}[] = [];
  const rows: ImportPreviewRow[] = [];
  const warnings: string[] = [];
  let recurringWarned = false;

  for (let r = 1; r < table.length; r++) {
    const rec = table[r];
    const type = getCol(rec, 'TYPE').toLowerCase();
    const rawContent = getCol(rec, 'CONTENT') || getCol(rec, 'TITLE');

    if (type === 'section') {
      if (rawContent) currentSection = rawContent;
      continue;
    }
    if (type === 'note' || type === 'meta' || (!type && !rawContent)) {
      continue;
    }
    if (type && type !== 'task') {
      continue;
    }

    const rowIdx = rows.length;
    const indent = Math.max(1, parseInt(getCol(rec, 'INDENT') || '1', 10) || 1);
    while (indentStack.length > 0 && indentStack[indentStack.length - 1].indent >= indent) {
      indentStack.pop();
    }
    const parentRowIndex =
      indentStack.length > 0 ? indentStack[indentStack.length - 1].rowIndex : null;
    indentStack.push({indent, rowIndex: rowIdx});

    const rawPrio = getCol(rec, 'PRIORITY').toLowerCase();
    const priority =
      rawPrio === '4' || rawPrio === 'p1'
        ? 1
        : rawPrio === '3' || rawPrio === 'p2'
          ? 2
          : rawPrio === '2' || rawPrio === 'p3'
            ? 3
            : 4;

    const labels: string[] = [];
    const labelsCol = getCol(rec, 'LABELS');
    if (labelsCol) {
      for (const p of labelsCol.split(/[,;]/)) {
        const clean = p.trim().replace(/^@/, '');
        if (clean && !labels.some((l) => l.toLowerCase() === clean.toLowerCase())) {
          labels.push(clean);
        }
      }
    }

    const titleTokens: string[] = [];
    for (const tok of rawContent.split(/\s+/)) {
      if (tok.startsWith('@') && tok.length > 1) {
        const clean = tok.slice(1).replace(/[,;]$/, '');
        if (clean && !labels.some((l) => l.toLowerCase() === clean.toLowerCase())) {
          labels.push(clean);
          continue;
        }
      }
      titleTokens.push(tok);
    }
    const title = titleTokens.join(' ').trim() || rawContent;

    const rowWarnings: string[] = [];
    const dateRaw = getCol(rec, 'DATE');
    let dueDate: string | null = null;
    let dueTime: string | null = null;
    if (dateRaw) {
      if (/\b(every|ev)\b/i.test(dateRaw)) {
        if (!recurringWarned) {
          warnings.push(
            'Todoist recurring expressions were flagged for review instead of silently inventing schedules.',
          );
          recurringWarned = true;
        }
        rowWarnings.push(
          `Recurring expression '${dateRaw}' could not be imported automatically as a Taskora rule.`,
        );
      } else {
        const parsed = normalizeDateStr(dateRaw);
        if (parsed) {
          dueDate = parsed.date;
          dueTime = parsed.time;
        } else {
          rowWarnings.push(`Could not parse Todoist date '${dateRaw}'.`);
        }
      }
    }

    const checked = (getCol(rec, 'CHECKED') || getCol(rec, 'COMPLETED')).toLowerCase();
    const status: 'todo' | 'completed' = ['1', 'true', 'yes', 'completed'].includes(checked)
      ? 'completed'
      : 'todo';

    rows.push({
      rowIndex: rowIdx,
      externalId: getCol(rec, 'ID') || null,
      title,
      description: getCol(rec, 'DESCRIPTION') || null,
      priority,
      status,
      dueDate,
      dueTime,
      deadline: null,
      projectName: getCol(rec, 'PROJECT') || defaultProject,
      sectionName: getCol(rec, 'SECTION') || currentSection,
      labels,
      parentRowIndex,
      estimatedDuration: null,
      isFavorite: false,
      completedAt: null,
      isValid: title.length > 0,
      validationError: title.length > 0 ? null : 'Empty Todoist task content.',
      warnings: rowWarnings,
      duplicateOfTaskId: null,
      duplicateOfTitle: null,
      duplicateReason: null,
    });
  }

  return {
    headers,
    suggestedMapping: suggestCsvMapping(headers),
    rows,
    warnings,
  };
}

function unescapeIcalText(input: string): string {
  return input
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function parseIcal(content: string): {rows: ImportPreviewRow[]; warnings: string[]} {
  const unfolded: string[] = [];
  for (const line of content.replace(/\r\n/g, '\n').split('\n')) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }

  const rows: ImportPreviewRow[] = [];
  const warnings: string[] = [];
  let inEvent = false;
  let uid: string | null = null;
  let summary = '';
  let description: string | null = null;
  let dueDate: string | null = null;
  let dueTime: string | null = null;
  let status: 'todo' | 'completed' = 'todo';
  let priority = 4;
  let labels: string[] = [];
  let rrule = false;
  let rruleWarned = false;

  for (const rawLine of unfolded) {
    const line = rawLine.trim();
    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VEVENT' || upper === 'BEGIN:VTODO') {
      inEvent = true;
      uid = null;
      summary = '';
      description = null;
      dueDate = null;
      dueTime = null;
      status = 'todo';
      priority = 4;
      labels = [];
      rrule = false;
      continue;
    }
    if (upper === 'END:VEVENT' || upper === 'END:VTODO') {
      if (inEvent) {
        const rowWarnings: string[] = [];
        if (rrule) {
          if (!rruleWarned) {
            warnings.push(
              'One or more iCalendar events contain RRULE recurrence rules; Taskora imported each event cleanly as a standard task and flagged the RRULE.',
            );
            rruleWarned = true;
          }
          rowWarnings.push('Contains iCalendar RRULE (imported as single task).');
        }
        rows.push({
          rowIndex: rows.length,
          externalId: uid,
          title: summary.trim(),
          description,
          priority,
          status,
          dueDate,
          dueTime,
          deadline: null,
          projectName: null,
          sectionName: null,
          labels,
          parentRowIndex: null,
          estimatedDuration: null,
          isFavorite: false,
          completedAt: null,
          isValid: summary.trim().length > 0,
          validationError: summary.trim() ? null : 'Calendar event is missing SUMMARY.',
          warnings: rowWarnings,
          duplicateOfTaskId: null,
          duplicateOfTitle: null,
          duplicateReason: null,
        });
      }
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).split(';')[0].trim().toUpperCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'UID') uid = val;
    else if (key === 'SUMMARY') summary = unescapeIcalText(val);
    else if (key === 'DESCRIPTION') description = unescapeIcalText(val) || null;
    else if ((key === 'DTSTART' || key === 'DUE') && !dueDate) {
      const cleaned = val.replace(/Z$/i, '');
      const mDate = cleaned.match(/^(\d{4})(\d{2})(\d{2})$/);
      const mDt = cleaned.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);
      if (mDt) {
        dueDate = `${mDt[1]}-${mDt[2]}-${mDt[3]}`;
        dueTime = `${mDt[4]}:${mDt[5]}`;
      } else if (mDate) {
        dueDate = `${mDate[1]}-${mDate[2]}-${mDate[3]}`;
      }
    } else if (key === 'STATUS' && val.toUpperCase() === 'COMPLETED') {
      status = 'completed';
    } else if (key === 'PRIORITY') {
      const p = parseInt(val, 10);
      priority = p <= 2 ? 1 : p <= 4 ? 2 : p <= 6 ? 3 : 4;
    } else if (key === 'CATEGORIES') {
      labels = val
        .split(',')
        .map((c) => unescapeIcalText(c.trim()))
        .filter(Boolean);
    } else if (key === 'RRULE') {
      rrule = true;
    }
  }

  return {
    rows,
    warnings:
      rows.length === 0 ? ['No VEVENT or VTODO entries found in iCalendar file.'] : warnings,
  };
}

export function previewWebImport(input: ParseImportFileInput): ImportPreviewResponse {
  const content = input.content ?? '';
  if (!content.trim()) {
    throw new Error('Selected import file is empty.');
  }
  const detectedFormat = input.formatOverride ?? detectWebImportFormat(input.fileName, content);

  let headers: string[] = [];
  let suggestedMapping: CsvColumnMapping[] = [];
  let rows: ImportPreviewRow[] = [];
  let warnings: string[] = [];

  if (detectedFormat === 'taskora_json') {
    const res = parseTaskoraJson(content);
    rows = res.rows;
    warnings = res.warnings;
  } else if (detectedFormat === 'todoist_csv') {
    const res = parseTodoistCsv(content, input.fileName);
    headers = res.headers;
    suggestedMapping = res.suggestedMapping;
    rows = res.rows;
    warnings = res.warnings;
  } else if (detectedFormat === 'csv') {
    const res = parseGenericCsv(content, input.columnMapping);
    headers = res.headers;
    suggestedMapping = res.suggestedMapping;
    rows = res.rows;
    warnings = res.warnings;
  } else {
    const res = parseIcal(content);
    rows = res.rows;
    warnings = res.warnings;
  }

  const existingProjects = readProjects().filter((p) => p.deletedAt === null);
  const existingProjectNames = new Set(existingProjects.map((p) => p.name.toLowerCase()));
  const projIdToName = new Map(existingProjects.map((p) => [p.id, p.name.toLowerCase()]));
  const existingLabels = new Set(readLabels().map((l) => l.name.toLowerCase()));
  const existingTasks = readTasks().filter((t) => t.deletedAt === null);

  const byId = new Map(existingTasks.map((t) => [t.id, t]));
  const bySignature = new Map<string, (typeof existingTasks)[number]>();
  for (const t of existingTasks) {
    const projName = t.projectId ? (projIdToName.get(t.projectId) ?? '') : '';
    const sig = `${t.title.trim().toLowerCase()}|${projName}|${t.dueDate ?? ''}`;
    if (!bySignature.has(sig)) bySignature.set(sig, t);
  }

  const projectsToCreate: string[] = [];
  const projectsToCreateSet = new Set<string>();
  const labelsToCreate: string[] = [];
  const labelsToCreateSet = new Set<string>();

  for (const row of rows) {
    if (row.projectName) {
      const k = row.projectName.toLowerCase();
      if (!existingProjectNames.has(k) && !projectsToCreateSet.has(k)) {
        projectsToCreateSet.add(k);
        projectsToCreate.push(row.projectName);
      }
    }
    for (const lbl of row.labels) {
      const k = lbl.toLowerCase();
      if (!existingLabels.has(k) && !labelsToCreateSet.has(k)) {
        labelsToCreateSet.add(k);
        labelsToCreate.push(lbl);
      }
    }

    if (row.externalId && byId.has(row.externalId)) {
      const dup = byId.get(row.externalId)!;
      row.duplicateOfTaskId = dup.id;
      row.duplicateOfTitle = dup.title;
      row.duplicateReason = 'Matched existing task ID';
      continue;
    }

    const sig = `${row.title.trim().toLowerCase()}|${(row.projectName ?? '').toLowerCase()}|${row.dueDate ?? ''}`;
    if (row.title && bySignature.has(sig)) {
      const dup = bySignature.get(sig)!;
      row.duplicateOfTaskId = dup.id;
      row.duplicateOfTitle = dup.title;
      row.duplicateReason = 'Matched title, project, and due date';
    }
  }

  const validRows = rows.filter((r) => r.isValid).length;
  return {
    detectedFormat,
    sourceFilename: input.fileName,
    headers,
    suggestedMapping,
    totalRows: rows.length,
    validRows,
    invalidRows: rows.length - validRows,
    duplicateRows: rows.filter((r) => Boolean(r.duplicateOfTaskId)).length,
    projectsToCreate,
    labelsToCreate,
    rows,
    warnings,
  };
}

export function executeWebImport(input: ExecuteImportInput): ImportResult {
  const preview = previewWebImport({
    filePath: input.filePath,
    content: input.content,
    fileName: input.fileName,
    formatOverride: input.formatOverride,
    columnMapping: input.columnMapping,
  });

  if (!(input.skipInvalidRows ?? true) && preview.invalidRows > 0) {
    throw new Error(`Import aborted because ${preview.invalidRows} row(s) failed validation.`);
  }

  const prevTasks = readTasks();
  const prevProjects = readProjects();
  const prevSections = readSections();
  const prevLabels = readLabels();
  const prevLinks = readTaskLabelLinks();

  try {
    const tasks = [...prevTasks];
    const projects = [...prevProjects];
    const sections = [...prevSections];
    const labels = [...prevLabels];
    const links = [...prevLinks];

    const projectByName = new Map(
      projects.filter((p) => p.deletedAt === null).map((p) => [p.name.toLowerCase(), p.id]),
    );
    const sectionByKey = new Map(
      sections.map((s) => [`${s.projectId}|${s.name.toLowerCase()}`, s.id]),
    );
    const labelByName = new Map(labels.map((l) => [l.name.toLowerCase(), l.id]));
    const overrideMap = new Map((input.perRowOverrides ?? []).map((o) => [o.rowIndex, o.action]));

    const now = new Date().toISOString();
    const createdProjects: string[] = [];
    const createdSections: string[] = [];
    const createdLabels: string[] = [];
    const errors: string[] = [];
    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    const rowToTaskId = new Map<number, string>();

    for (const row of preview.rows) {
      if (!row.isValid) {
        failedCount++;
        if (row.validationError) errors.push(`Row ${row.rowIndex + 1}: ${row.validationError}`);
        continue;
      }

      let projectId: string | null = input.defaultProjectId ?? null;
      if (row.projectName) {
        const key = row.projectName.toLowerCase();
        if (projectByName.has(key)) {
          projectId = projectByName.get(key)!;
        } else {
          const newPid = crypto.randomUUID();
          projects.push({
            id: newPid,
            name: row.projectName,
            description: null,
            icon: 'folder',
            color: '#3B82F6',
            isFavorite: false,
            isArchived: false,
            viewType: 'list',
            position: projects.length,
            createdAt: now,
            updatedAt: now,
            completedAt: null,
            deletedAt: null,
            lastAccessedAt: null,
            taskCount: 0,
            completedTaskCount: 0,
          });
          projectByName.set(key, newPid);
          createdProjects.push(row.projectName);
          projectId = newPid;
        }
      }

      let sectionId: string | null = null;
      if (projectId && row.sectionName) {
        const secKey = `${projectId}|${row.sectionName.toLowerCase()}`;
        if (sectionByKey.has(secKey)) {
          sectionId = sectionByKey.get(secKey)!;
        } else {
          const newSid = crypto.randomUUID();
          sections.push({
            id: newSid,
            projectId,
            name: row.sectionName,
            position: sections.filter((s) => s.projectId === projectId).length,
            isCollapsed: false,
            createdAt: now,
            updatedAt: now,
            taskCount: 0,
          });
          sectionByKey.set(secKey, newSid);
          createdSections.push(row.sectionName);
          sectionId = newSid;
        }
      }

      const rowLabelIds: string[] = [];
      for (const lblName of row.labels) {
        const key = lblName.toLowerCase();
        if (labelByName.has(key)) {
          rowLabelIds.push(labelByName.get(key)!);
        } else {
          const newLid = crypto.randomUUID();
          labels.push({
            id: newLid,
            name: lblName,
            color: '#3B82F6',
            description: null,
            createdAt: now,
            updatedAt: now,
            taskCount: 0,
          });
          labelByName.set(key, newLid);
          createdLabels.push(lblName);
          rowLabelIds.push(newLid);
        }
      }

      const action: DuplicateAction = row.duplicateOfTaskId
        ? (overrideMap.get(row.rowIndex) ??
          (input.duplicateStrategy === 'ask_each' ? 'skip' : input.duplicateStrategy))
        : 'import_as_new';

      if (row.duplicateOfTaskId && action === 'skip') {
        skippedCount++;
        rowToTaskId.set(row.rowIndex, row.duplicateOfTaskId);
        continue;
      }

      if (row.duplicateOfTaskId && (action === 'update_existing' || action === 'merge')) {
        const existingIdx = tasks.findIndex((t) => t.id === row.duplicateOfTaskId);
        if (existingIdx !== -1) {
          const cur = tasks[existingIdx];
          if (action === 'update_existing') {
            tasks[existingIdx] = {
              ...cur,
              title: row.title,
              description: row.description,
              priority: toTaskPriority(row.priority),
              status: row.status,
              dueDate: row.dueDate,
              dueTime: row.dueTime,
              deadline: row.deadline,
              estimatedDuration: row.estimatedDuration,
              projectId,
              sectionId,
              isFavorite: row.isFavorite,
              completedAt:
                row.status === 'completed' ? (row.completedAt ?? cur.completedAt ?? now) : null,
              updatedAt: now,
            };
          } else {
            tasks[existingIdx] = {
              ...cur,
              description: cur.description || row.description,
              dueDate: cur.dueDate ?? row.dueDate,
              dueTime: cur.dueTime ?? row.dueTime,
              deadline: cur.deadline ?? row.deadline,
              estimatedDuration: cur.estimatedDuration ?? row.estimatedDuration,
              projectId: cur.projectId ?? projectId,
              sectionId: cur.sectionId ?? sectionId,
              priority: toTaskPriority(Math.min(cur.priority, row.priority)),
              updatedAt: now,
            };
          }
          for (const lid of rowLabelIds) {
            if (!links.some((l) => l.taskId === cur.id && l.labelId === lid)) {
              links.push({taskId: cur.id, labelId: lid, createdAt: now});
            }
          }
          updatedCount++;
          rowToTaskId.set(row.rowIndex, cur.id);
          continue;
        }
      }

      const newTaskId = crypto.randomUUID();
      tasks.push({
        id: newTaskId,
        title: row.title,
        description: row.description,
        priority: toTaskPriority(row.priority),
        status: row.status,
        dueDate: row.dueDate,
        dueTime: row.dueTime,
        deadline: row.deadline,
        estimatedDuration: row.estimatedDuration,
        actualDuration: 0,
        parentTaskId: null,
        projectId,
        sectionId,
        position: row.rowIndex,
        isFavorite: row.isFavorite,
        isArchived: false,
        createdAt: now,
        updatedAt: now,
        completedAt: row.status === 'completed' ? (row.completedAt ?? now) : null,
        deletedAt: null,
        subtaskCount: 0,
        completedSubtaskCount: 0,
        labels: [],
      });
      for (const lid of rowLabelIds) {
        links.push({taskId: newTaskId, labelId: lid, createdAt: now});
      }
      importedCount++;
      rowToTaskId.set(row.rowIndex, newTaskId);
    }

    // Second pass: resolve parentTaskId links cleanly even if child rows preceded parents
    const taskIndexById = new Map(tasks.map((t, i) => [t.id, i]));
    for (const row of preview.rows) {
      if (!row.isValid || row.parentRowIndex === null) continue;
      const childId = rowToTaskId.get(row.rowIndex);
      const parentId = rowToTaskId.get(row.parentRowIndex);
      if (childId && parentId && childId !== parentId) {
        const idx = taskIndexById.get(childId);
        if (idx !== undefined && !tasks[idx].parentTaskId) {
          tasks[idx] = {...tasks[idx], parentTaskId: parentId};
        }
      }
    }

    writeProjects(projects);
    writeSections(sections);
    writeLabels(labels);
    writeTasks(tasks);
    writeTaskLabelLinks(links);

    const historyId = crypto.randomUUID();
    const historyItem: ImportHistoryItem = {
      id: historyId,
      sourceFormat: preview.detectedFormat,
      sourceFilename: preview.sourceFilename,
      totalRecords: preview.totalRows,
      importedCount,
      updatedCount,
      skippedCount,
      failedCount,
      duplicateStrategy: input.duplicateStrategy,
      warnings: preview.warnings,
      createdAt: now,
    };
    const storage = getLocalStorage();
    if (storage) {
      const existing = listWebImportHistory();
      storage.setItem(IMPORT_HISTORY_KEY, JSON.stringify([historyItem, ...existing]));
    }

    return {
      historyId,
      format: preview.detectedFormat,
      totalRecords: preview.totalRows,
      importedCount,
      updatedCount,
      skippedCount,
      failedCount,
      createdProjects,
      createdSections,
      createdLabels,
      warnings: preview.warnings,
      errors,
    };
  } catch (err) {
    // Rollback atomically
    writeProjects(prevProjects);
    writeSections(prevSections);
    writeLabels(prevLabels);
    writeTasks(prevTasks);
    writeTaskLabelLinks(prevLinks);
    throw err;
  }
}

export function listWebImportHistory(): ImportHistoryItem[] {
  const storage = getLocalStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(IMPORT_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as ImportHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export {STORAGE_KEYS};
