import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {beforeEach, describe, expect, it} from 'vitest';
import {
  clearInMemoryArchives,
  cleanupWebBackups,
  createWebBackup,
  deleteWebBackup,
  getArchiveBytes,
  getWebBackupDiagnostics,
  inspectWebBackup,
  listWebBackups,
  readWebBackupSettings,
  restoreWebBackup,
  runWebScheduledBackupIfDue,
  sha256Hex,
  updateWebBackupSettings,
  validateArchiveEntryName,
} from '@/features/data-management/services/webBackupStorage';
import {
  exportWebAllData,
  exportWebCalendar,
  exportWebProjects,
  exportWebTasks,
  getWebExportPreview,
} from '@/features/data-management/services/webExportService';
import {
  detectWebImportFormat,
  executeWebImport,
  listWebImportHistory,
  previewWebImport,
} from '@/features/data-management/services/webImportService';
import {webFilterStorage} from '@/features/filters/services/webFilterStorage';
import {webLabelStorage} from '@/features/labels/services/webLabelStorage';
import {webProjectStorage} from '@/features/projects/services/webProjectStorage';
import {
  readLabels,
  readProjects,
  readSections,
  readTasks,
  writeTasks,
} from '@/services/webStorageCore';
import type {Task, TaskPriority} from '@/features/tasks/types/task';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

function makeTask(overrides: Partial<Task> & {id: string; title: string}): Task {
  const now = '2026-12-10T10:00:00.000Z';
  return {
    description: null,
    priority: 3 as TaskPriority,
    status: 'todo',
    dueDate: '2026-12-15',
    dueTime: null,
    deadline: null,
    estimatedDuration: null,
    actualDuration: 0,
    parentTaskId: null,
    projectId: null,
    sectionId: null,
    position: 0,
    isFavorite: false,
    isArchived: false,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    deletedAt: null,
    subtaskCount: 0,
    completedSubtaskCount: 0,
    labels: [],
    ...overrides,
  };
}

describe('Taskora Phase 10 Backup, Restore, Import & Export', () => {
  beforeEach(() => {
    clearInMemoryArchives();
    const memoryStorage = new MemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: memoryStorage,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {localStorage: memoryStorage},
      writable: true,
      configurable: true,
    });
  });

  it('creates portable .taskora-backup archives with manifest, checksums, and app settings', async () => {
    const proj = webProjectStorage.createProject({name: 'Backend API', color: '#3B82F6'});
    const lbl = webLabelStorage.createLabel({name: 'urgent', color: '#EF4444'});
    writeTasks([
      makeTask({
        id: 'task-1',
        title: 'Harden backup checksums',
        projectId: proj.id,
        priority: 1,
        dueDate: '2026-12-18',
      }),
    ]);
    webLabelStorage.assignLabelToTask('task-1', lbl.id);
    localStorage.setItem('taskora-theme-preferences', JSON.stringify({mode: 'dark'}));

    const stages: string[] = [];
    const fullBackup = await createWebBackup(
      {
        backupType: 'full',
        customName: 'Release Checkpoint',
        notes: 'Full workspace backup',
      },
      (ev) => stages.push(ev.stage),
    );

    expect(fullBackup.fileName).toBe('Release Checkpoint.taskora-backup');
    expect(fullBackup.status).toBe('validated');
    expect(fullBackup.isEncrypted).toBe(false);
    expect(stages).toContain('snapshot');
    expect(stages).toContain('archiving');
    expect(stages).toContain('complete');

    const bytes = getArchiveBytes(fullBackup.filePath);
    expect(bytes).not.toBeNull();
    const entries = unzipSync(bytes!);
    expect(Object.keys(entries)).toContain('manifest.json');
    expect(Object.keys(entries)).toContain('checksums.json');
    expect(Object.keys(entries)).toContain('database.sqlite');
    expect(Object.keys(entries)).toContain('metadata/app-settings.json');

    const inspection = await inspectWebBackup(fullBackup.filePath);
    expect(inspection.isValid).toBe(true);
    expect(inspection.appSettingsIncluded).toBe(true);
    expect(inspection.counts?.totalTasks).toBe(1);
    expect(inspection.counts?.projects).toBe(1);
    expect(inspection.counts?.labels).toBe(1);

    const dbOnly = await createWebBackup({
      backupType: 'database',
      customName: 'db-only',
    });
    const dbOnlyInsp = await inspectWebBackup(dbOnly.filePath);
    expect(dbOnlyInsp.isValid).toBe(true);
    expect(dbOnlyInsp.appSettingsIncluded).toBe(false);

    const diag = getWebBackupDiagnostics();
    expect(diag.schemaVersion).toBe(9);
    expect(diag.lastIntegrityCheckOk).toBe(true);
  });

  it('encrypts backups, enforces password verification, and rejects tampering, path traversal, and future schemas', async () => {
    writeTasks([makeTask({id: 't-sec', title: 'Confidential roadmap'})]);

    const encRecord = await createWebBackup({
      backupType: 'full',
      customName: 'Encrypted Vault',
      password: 'CorrectHorseBattery99',
    });
    expect(encRecord.isEncrypted).toBe(true);

    const lockedInsp = await inspectWebBackup(encRecord.filePath);
    expect(lockedInsp.needsPassword).toBe(true);
    expect(lockedInsp.passwordValid).toBeNull();

    const wrongPassInsp = await inspectWebBackup(encRecord.filePath, 'WrongPassword123');
    expect(wrongPassInsp.isValid).toBe(false);
    expect(wrongPassInsp.passwordValid).toBe(false);

    const rightPassInsp = await inspectWebBackup(encRecord.filePath, 'CorrectHorseBattery99');
    expect(rightPassInsp.isValid).toBe(true);
    expect(rightPassInsp.passwordValid).toBe(true);
    expect(rightPassInsp.counts?.totalTasks).toBe(1);

    // Path traversal validation
    expect(() => validateArchiveEntryName('../outside.txt')).toThrow();
    expect(() => validateArchiveEntryName('/etc/shadow')).toThrow();
    expect(() => validateArchiveEntryName('C:\\Windows\\system.ini')).toThrow();
    expect(() => validateArchiveEntryName('metadata/app-settings.json')).not.toThrow();

    const traversalZip = zipSync({'../escape.txt': strToU8('malicious')});
    const traversalInsp = await inspectWebBackup('traversal.taskora-backup', null, traversalZip);
    expect(traversalInsp.isValid).toBe(false);
    expect(traversalInsp.compatibility).toBe('corrupted');

    // Tampered database payload triggers SHA-256 mismatch
    const plainRec = await createWebBackup({backupType: 'database', customName: 'tamper-check'});
    const rawZip = getArchiveBytes(plainRec.filePath)!;
    const unzipped = unzipSync(rawZip);
    unzipped['database.sqlite'] = strToU8('{"tampered":true}');
    const tamperedZip = zipSync(unzipped);
    const tamperedInsp = await inspectWebBackup(plainRec.filePath, null, tamperedZip);
    expect(tamperedInsp.isValid).toBe(false);
    expect(tamperedInsp.errors.some((e) => e.includes('Checksum mismatch'))).toBe(true);

    // Future schema version rejected cleanly
    const futureEntries = unzipSync(rawZip);
    const manifestObj = JSON.parse(strFromU8(futureEntries['manifest.json']));
    manifestObj.schemaVersion = 999;
    futureEntries['manifest.json'] = strToU8(JSON.stringify(manifestObj));
    const futureZip = zipSync(futureEntries);
    const futureInsp = await inspectWebBackup(plainRec.filePath, null, futureZip);
    expect(futureInsp.isValid).toBe(false);
    expect(futureInsp.compatibility).toBe('incompatible_future_version');
    await expect(
      restoreWebBackup({
        filePath: plainRec.filePath,
        archiveBytes: futureZip,
      }),
    ).rejects.toThrow(/newer schema v999/i);
  });

  it('restores backups atomically with safety backup and rolls back cleanly on mid-restore failure', async () => {
    const p1 = webProjectStorage.createProject({name: 'Original Project', color: '#10B981'});
    writeTasks([
      makeTask({id: 'orig-1', title: 'Keep me safe', projectId: p1.id, priority: 1}),
      makeTask({id: 'orig-2', title: 'Second task', projectId: p1.id, priority: 2}),
    ]);
    localStorage.setItem('taskora-theme-preferences', JSON.stringify({mode: 'light'}));

    const checkpoint = await createWebBackup({
      backupType: 'full',
      customName: 'clean-checkpoint',
    });

    // Mutate state heavily after backup
    writeTasks([makeTask({id: 'mutated-1', title: 'Accidental deletion state'})]);
    localStorage.setItem('taskora-theme-preferences', JSON.stringify({mode: 'dark'}));

    // Corrupt app-settings.json inside a cloned archive to force a failure during restore phase -> rollback must restore mutated-1!
    const brokenEntries = unzipSync(getArchiveBytes(checkpoint.filePath)!);
    brokenEntries['metadata/app-settings.json'] = strToU8('{invalid json');
    const brokenSettingsHash = await sha256Hex(brokenEntries['metadata/app-settings.json']);
    const brokenManifest = JSON.parse(strFromU8(brokenEntries['manifest.json']));
    brokenManifest.checksums['metadata/app-settings.json'] = brokenSettingsHash;
    brokenManifest.fileSizes['metadata/app-settings.json'] =
      brokenEntries['metadata/app-settings.json'].byteLength;
    brokenEntries['manifest.json'] = strToU8(JSON.stringify(brokenManifest));
    brokenEntries['checksums.json'] = strToU8(JSON.stringify(brokenManifest.checksums));
    const brokenArchive = zipSync(brokenEntries);

    await expect(
      restoreWebBackup({
        filePath: 'broken.taskora-backup',
        archiveBytes: brokenArchive,
        createSafetyBackup: false,
        restoreAppSettings: true,
      }),
    ).rejects.toThrow(/rolled back cleanly/i);
    expect(readTasks().map((t) => t.id)).toEqual(['mutated-1']);

    // Now perform valid restore -> should create safety backup & restore both original tasks + light theme
    const restoreRes = await restoreWebBackup({
      filePath: checkpoint.filePath,
      createSafetyBackup: true,
      restoreAppSettings: true,
    });
    expect(restoreRes.success).toBe(true);
    expect(restoreRes.safetyBackupId).not.toBeNull();
    expect(restoreRes.restoredCounts.totalTasks).toBe(2);
    expect(readTasks().map((t) => t.title)).toEqual(['Keep me safe', 'Second task']);
    expect(JSON.parse(localStorage.getItem('taskora-theme-preferences')!).mode).toBe('light');
  });

  it('enforces retention policy while never deleting last valid backup and runs due scheduled backups', async () => {
    updateWebBackupSettings({
      autoBackupEnabled: true,
      frequency: 'daily',
      retentionPolicy: 'keep_5',
    });

    for (let i = 0; i < 7; i++) {
      await createWebBackup({
        backupType: 'database',
        customName: `auto-${i}`,
      });
    }
    expect(listWebBackups()).toHaveLength(7);

    const cleanup = cleanupWebBackups();
    expect(cleanup.deletedCount).toBe(2);
    expect(cleanup.keptCount).toBe(5);
    expect(listWebBackups()).toHaveLength(5);

    // Delete individual backup cleanly
    const first = listWebBackups()[0];
    deleteWebBackup(first.id, true);
    expect(listWebBackups()).toHaveLength(4);
    expect(getArchiveBytes(first.filePath)).toBeNull();

    // Simulate missed scheduled backup (nextScheduledBackupAt in the past)
    const cur = readWebBackupSettings();
    updateWebBackupSettings({autoBackupEnabled: true});
    localStorage.setItem(
      'taskora-web-backup-settings-v1',
      JSON.stringify({
        ...cur,
        autoBackupEnabled: true,
        nextScheduledBackupAt: new Date(Date.now() - 60_000).toISOString(),
      }),
    );
    const ran = await runWebScheduledBackupIfDue();
    expect(ran).toBe(true);
    expect(listWebBackups()[0].backupType).toBe('automatic');
  });

  it('exports tasks, projects, custom filters, full workspace JSON, RFC 4180 CSV, and iCalendar .ics', () => {
    const work = webProjectStorage.createProject({name: 'Work & Ops', color: '#3B82F6'});
    const sec = webProjectStorage.createSection({projectId: work.id, name: 'Q4'});
    const lbl = webLabelStorage.createLabel({name: 'priority-one', color: '#EF4444'});

    writeTasks([
      makeTask({
        id: 'e1',
        title: 'Finalize "Q4", budget & review',
        description: 'Line 1\nLine 2',
        priority: 1,
        dueDate: '2026-12-20',
        dueTime: '14:30',
        estimatedDuration: 60,
        projectId: work.id,
        sectionId: sec.id,
        isFavorite: true,
      }),
      makeTask({
        id: 'e2',
        title: 'Unscheduled backlog item',
        priority: 3,
        dueDate: null,
        projectId: work.id,
      }),
      makeTask({
        id: 'e3',
        title: 'Already done',
        status: 'completed',
        completedAt: '2026-12-09T18:00:00.000Z',
        dueDate: '2026-12-09',
        projectId: work.id,
      }),
    ]);
    webLabelStorage.assignLabelToTask('e1', lbl.id);

    const filter = webFilterStorage.createCustomFilter({
      name: 'High Priority Work',
      queryDefinition: {
        version: 1,
        logic: 'all',
        conditions: [{kind: 'condition', id: 'c1', field: 'priority', operator: 'is', value: 1}],
      },
    });

    // CSV export with RFC 4180 quoting and human-readable project/label names
    const csvRes = exportWebTasks({
      format: 'csv',
      scope: 'all_tasks',
      includeCompleted: true,
      fields: ['title', 'description', 'priority', 'projectName', 'sectionName', 'labels'],
    });
    expect(csvRes.recordCount).toBe(3);
    expect(csvRes.content).toContain('"Finalize ""Q4"", budget & review"');
    expect(csvRes.content).toContain('"Line 1\nLine 2"');
    expect(csvRes.content).toContain('Work & Ops');
    expect(csvRes.content).toContain('priority-one');

    // Filtered export via Custom Filter
    const filterJson = exportWebTasks({
      format: 'json',
      scope: 'custom_filter',
      filterId: filter.id,
      includeCompleted: false,
    });
    expect(filterJson.recordCount).toBe(1);
    const parsedJson = JSON.parse(filterJson.content!);
    expect(parsedJson.tasks[0].title).toContain('Finalize');

    // iCalendar export omits missing-due-date task with clear warning
    const previewIcs = getWebExportPreview({
      format: 'ical',
      scope: 'active_tasks',
    });
    expect(previewIcs.warnings.length).toBeGreaterThan(0);

    const icsRes = exportWebCalendar({
      scope: 'active_tasks',
      includeTasksWithoutDueDate: false,
    });
    expect(icsRes.recordCount).toBe(1);
    expect(icsRes.content).toContain('BEGIN:VCALENDAR');
    expect(icsRes.content).toContain('UID:taskora-e1@taskora.local');
    expect(icsRes.content).toContain('DTSTART:20261220T143000');
    expect(icsRes.content).toContain('DTEND:20261220T153000');
    expect(icsRes.content).toContain('CATEGORIES:priority-one,Work & Ops');
    expect(icsRes.warnings).toHaveLength(1);

    // Project bundle & full logical workspace export
    const projExport = exportWebProjects({
      format: 'json',
      projectIds: [work.id],
      includeCompleted: true,
      includeSections: true,
    });
    expect(projExport.recordCount).toBe(3);
    const allExport = exportWebAllData();
    expect(allExport.recordCount).toBe(3);
    expect(JSON.parse(allExport.content!).format).toBe('taskora-logical-export-v1');
  });

  it('imports Taskora JSON, mapped CSV, Todoist CSV, and .ics with duplicate resolution & atomic rollback', () => {
    // 1. Todoist CSV (priority 4->P1, INDENT hierarchy, sections, @labels, recurring warning)
    const todoistCsv = [
      'TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE,LABELS,SECTION',
      'section,Architecture,,,,,,,,,,',
      'task,Design offline sync @core,High level spec,4,1,,,2026-12-21,en,UTC,backend,Architecture',
      'task,Write SQLite migrations,Step 1,3,2,,,2026-12-20,en,UTC,,Architecture',
      'task,Weekly review,Every week check,2,1,,,every Friday,en,UTC,,Architecture',
    ].join('\n');

    expect(detectWebImportFormat('Roadmap_v2.csv', todoistCsv)).toBe('todoist_csv');
    const todoistPreview = previewWebImport({
      fileName: 'Roadmap_v2.csv',
      content: todoistCsv,
    });
    expect(todoistPreview.totalRows).toBe(3);
    expect(todoistPreview.rows[0].priority).toBe(1);
    expect(todoistPreview.rows[0].labels).toEqual(['backend', 'core']);
    expect(todoistPreview.rows[1].parentRowIndex).toBe(0);
    expect(todoistPreview.warnings.some((w) => w.includes('recurring'))).toBe(true);

    const todoistRes = executeWebImport({
      fileName: 'Roadmap_v2.csv',
      content: todoistCsv,
      duplicateStrategy: 'skip',
    });
    expect(todoistRes.importedCount).toBe(3);
    expect(todoistRes.createdProjects).toEqual(['Roadmap v2']);
    expect(todoistRes.createdSections).toEqual(['Architecture']);
    expect(readProjects().some((p) => p.name === 'Roadmap v2')).toBe(true);
    expect(readSections().length).toBeGreaterThanOrEqual(1);
    expect(readLabels().map((l) => l.name)).toContain('core');

    const importedTasks = readTasks();
    const parentTask = importedTasks.find((t) => t.title === 'Design offline sync');
    const childTask = importedTasks.find((t) => t.title === 'Write SQLite migrations');
    expect(parentTask).toBeDefined();
    expect(childTask?.parentTaskId).toBe(parentTask?.id);

    // 2. Duplicate detection & strategies: skip, ask_each override (update_existing), merge, import_as_new
    const dupPreview = previewWebImport({
      fileName: 'Roadmap_v2.csv',
      content: todoistCsv,
    });
    expect(dupPreview.duplicateRows).toBe(3);

    const customAskRes = executeWebImport({
      fileName: 'Roadmap_v2.csv',
      content: todoistCsv,
      duplicateStrategy: 'ask_each',
      perRowOverrides: [
        {rowIndex: 0, action: 'merge'},
        {rowIndex: 1, action: 'skip'},
        {rowIndex: 2, action: 'import_as_new'},
      ],
    });
    expect(customAskRes.updatedCount).toBe(1);
    expect(customAskRes.skippedCount).toBe(1);
    expect(customAskRes.importedCount).toBe(1);

    // 3. Generic CSV with custom column mapping + atomic failure when skipInvalidRows is false
    const genericCsv = [
      'Subject,Details,Importance,Target',
      'Draft release notes,Summarize phases,high,2026-12-22',
      ',Missing title row,low,2026-12-23',
    ].join('\n');

    expect(() =>
      executeWebImport({
        fileName: 'custom.csv',
        content: genericCsv,
        duplicateStrategy: 'skip',
        skipInvalidRows: false,
        columnMapping: [
          {sourceColumn: 'Subject', targetField: 'title'},
          {sourceColumn: 'Details', targetField: 'description'},
          {sourceColumn: 'Importance', targetField: 'priority'},
          {sourceColumn: 'Target', targetField: 'due_date'},
        ],
      }),
    ).toThrow(/aborted/i);

    const countBefore = readTasks().length;
    const validOnlyRes = executeWebImport({
      fileName: 'custom.csv',
      content: genericCsv,
      duplicateStrategy: 'skip',
      skipInvalidRows: true,
      columnMapping: [
        {sourceColumn: 'Subject', targetField: 'title'},
        {sourceColumn: 'Details', targetField: 'description'},
        {sourceColumn: 'Importance', targetField: 'priority'},
        {sourceColumn: 'Target', targetField: 'due_date'},
      ],
    });
    expect(validOnlyRes.importedCount).toBe(1);
    expect(validOnlyRes.failedCount).toBe(1);
    expect(readTasks().length).toBe(countBefore + 1);

    // 4. iCalendar .ics import (with folded lines, escaped commas, RRULE warning)
    const icsInput = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:cal-101@example.com',
      'DTSTART:20261224T093000',
      'SUMMARY:Year-end\\, planning',
      'DESCRIPTION:Review milestones',
      ' Line two folded',
      'CATEGORIES:planning,ops',
      'RRULE:FREQ=WEEKLY;BYDAY=MO',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const icsPreview = previewWebImport({fileName: 'events.ics', content: icsInput});
    expect(icsPreview.detectedFormat).toBe('ical');
    expect(icsPreview.rows[0].title).toBe('Year-end, planning');
    expect(icsPreview.rows[0].description).toBe('Review milestonesLine two folded');
    expect(icsPreview.rows[0].dueDate).toBe('2026-12-24');
    expect(icsPreview.rows[0].dueTime).toBe('09:30');
    expect(icsPreview.warnings.some((w) => w.includes('RRULE'))).toBe(true);

    const icsImport = executeWebImport({
      fileName: 'events.ics',
      content: icsInput,
      duplicateStrategy: 'skip',
    });
    expect(icsImport.importedCount).toBe(1);

    // 5. Taskora JSON export -> clean round-trip import into a fresh workspace
    const exportedAll = exportWebAllData().content!;
    localStorage.clear();
    const jsonImport = executeWebImport({
      fileName: 'taskora-export.json',
      content: exportedAll,
      duplicateStrategy: 'import_as_new',
    });
    expect(jsonImport.importedCount).toBeGreaterThanOrEqual(5);
    expect(listWebImportHistory().length).toBe(1);
  });

  it('handles 10,000 and 50,000 task export and backup operations smoothly', async () => {
    const proj = webProjectStorage.createProject({name: 'Scale Benchmark', color: '#6366F1'});
    const batch10k: Task[] = [];
    for (let i = 0; i < 10_000; i++) {
      batch10k.push(
        makeTask({
          id: `scale-${i}`,
          title: `Benchmark task #${i}`,
          priority: ((i % 4) + 1) as TaskPriority,
          projectId: proj.id,
          position: i,
        }),
      );
    }
    writeTasks(batch10k);

    const t0 = performance.now();
    const csv10k = exportWebTasks({
      format: 'csv',
      scope: 'all_tasks',
      includeCompleted: true,
    });
    const csvElapsedMs = performance.now() - t0;
    expect(csv10k.recordCount).toBe(10_000);
    expect(csvElapsedMs).toBeLessThan(3000);

    const bk10k = await createWebBackup({backupType: 'database', customName: 'scale-10k'});
    expect(bk10k.sizeBytes).toBeGreaterThan(0);

    // 50,000 task logical export benchmark
    const batch50k: Task[] = [...batch10k];
    for (let i = 10_000; i < 50_000; i++) {
      batch50k.push(
        makeTask({
          id: `scale-${i}`,
          title: `Benchmark task #${i}`,
          priority: ((i % 4) + 1) as TaskPriority,
          projectId: proj.id,
          position: i,
        }),
      );
    }
    writeTasks(batch50k);
    const t50 = performance.now();
    const json50k = exportWebAllData();
    const json50ElapsedMs = performance.now() - t50;
    expect(json50k.recordCount).toBe(50_000);
    expect(json50ElapsedMs).toBeLessThan(5000);
  });
});
