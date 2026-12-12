import {beforeEach, describe, expect, it} from 'vitest';
import {
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_WIDTH,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  validateWindowGeometry,
} from '@/features/desktop/services/desktopWindowService';
import {
  diagnosticsService,
  redactDiagnosticText,
  validateExternalUrl,
} from '@/features/desktop/services/diagnosticsService';
import {eventMatchesShortcut, formatShortcutCombo, normalizeShortcutKeys} from '@/config/shortcuts';
import {useShortcutStore} from '@/stores/shortcutStore';
import {isEditableElement} from '@/hooks/useKeyboardShortcuts';
import {MAX_UNDO_HISTORY, useUndoStore} from '@/features/undo/stores/undoStore';
import {
  recordLabelToggledUndo,
  recordProjectDeletedUndo,
  recordTaskCompletedUndo,
  recordTaskCreatedUndo,
  recordTaskDeletedUndo,
  recordTaskUpdatedUndo,
} from '@/features/undo/utils/undoRecorder';
import {taskService} from '@/features/tasks/services/taskService';
import {projectService} from '@/features/projects/services/projectService';
import {labelService} from '@/features/labels/services/labelService';
import {clampSidebarWidth} from '@/stores/uiStore';
import {useNavigationStore} from '@/stores/navigationStore';
import {resolveQuickAddContextFromLocation} from '@/utils/quickAddContext';
import {filterTasksByPriority, sortTasks} from '@/features/tasks/utils/taskValidation';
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

beforeEach(() => {
  const memoryStorage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'window', {
    value: {localStorage: memoryStorage},
    configurable: true,
    writable: true,
  });
  useUndoStore.getState().clearHistory();
  useShortcutStore.getState().resetAllBindings();
  useNavigationStore.setState({
    historyStack: ['/'],
    historyIndex: 0,
    pendingHistoryHop: false,
    recentPages: [],
    recentOpenedTasks: [],
  });
});

describe('Phase 11 — Desktop Window Geometry & Display Rescue', () => {
  const monitors = [
    {x: 0, y: 0, width: 1920, height: 1080, isPrimary: true},
    {x: 1920, y: 0, width: 1440, height: 900, isPrimary: false},
  ];

  it('preserves valid geometry inside a connected monitor', () => {
    const validated = validateWindowGeometry(
      {
        x: 2040,
        y: 80,
        width: 1100,
        height: 760,
        isMaximized: false,
        monitorName: 'DP-2',
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
      monitors,
    );
    expect(validated.x).toBe(2040);
    expect(validated.y).toBe(80);
    expect(validated.width).toBe(1100);
    expect(validated.height).toBe(760);
  });

  it('rescues off-screen or disconnected monitor coordinates onto the primary monitor', () => {
    const rescued = validateWindowGeometry(
      {
        x: 4200,
        y: 120,
        width: 1280,
        height: 820,
        isMaximized: false,
        monitorName: 'RemovedMonitor',
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
      [monitors[0]],
    );
    expect(rescued.x).toBeGreaterThanOrEqual(0);
    expect(rescued.x + rescued.width).toBeLessThanOrEqual(1920);
    expect(rescued.y).toBeGreaterThanOrEqual(0);
  });

  it('clamps undersized and oversized dimensions safely', () => {
    const clampedMin = validateWindowGeometry(
      {
        x: 10,
        y: 10,
        width: 240,
        height: 180,
        isMaximized: false,
        monitorName: null,
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
      monitors,
    );
    expect(clampedMin.width).toBe(MIN_WINDOW_WIDTH);
    expect(clampedMin.height).toBe(MIN_WINDOW_HEIGHT);

    const clampedMax = validateWindowGeometry(
      {
        x: 0,
        y: 0,
        width: 5000,
        height: 3000,
        isMaximized: false,
        monitorName: null,
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
      [monitors[0]],
    );
    expect(clampedMax.width).toBe(1920);
    expect(clampedMax.height).toBe(1080);
    expect(DEFAULT_WINDOW_WIDTH).toBeGreaterThan(MIN_WINDOW_WIDTH);
    expect(DEFAULT_WINDOW_HEIGHT).toBeGreaterThan(MIN_WINDOW_HEIGHT);
  });
});

describe('Phase 11 — Keyboard Shortcuts, Conflicts & Editable Guards', () => {
  it('normalizes modifier ordering and matches keyboard events accurately', () => {
    expect(formatShortcutCombo(['shift', 'control', 'f'])).toBe('Ctrl+Shift+F');
    expect(normalizeShortcutKeys(['meta', 'k'])).toEqual(['Ctrl', 'K']);

    expect(
      eventMatchesShortcut(
        {key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false},
        ['Ctrl', 'K'],
      ),
    ).toBe(true);
    expect(
      eventMatchesShortcut(
        {key: 'f', ctrlKey: true, metaKey: false, altKey: false, shiftKey: true},
        ['Ctrl', 'F'],
      ),
    ).toBe(false);
  });

  it('blocks OS-reserved shortcuts and duplicate bindings while allowing valid rebinding', () => {
    const store = useShortcutStore.getState();

    const reservedRes = store.setBinding('quick-add', ['Ctrl', 'Q']);
    expect(reservedRes.ok).toBe(false);
    expect(reservedRes.error).toMatch(/reserved/i);

    const conflictRes = store.setBinding('quick-add', ['Ctrl', 'K']);
    expect(conflictRes.ok).toBe(false);
    expect(conflictRes.error).toMatch(/conflicts/i);

    const validRes = store.setBinding('quick-add', ['Ctrl', 'Alt', 'N']);
    expect(validRes.ok).toBe(true);
    expect(useShortcutStore.getState().getComboLabel('quick-add')).toBe('Ctrl+Alt+N');

    useShortcutStore.getState().resetBinding('quick-add');
    expect(useShortcutStore.getState().getComboLabel('quick-add')).toBe('Ctrl+N');
  });

  it('ignores single-key task shortcuts when typing inside inputs or textareas', () => {
    class FakeHTMLElement {
      tagName: string;
      isContentEditable = false;
      constructor(tagName: string, isContentEditable = false) {
        this.tagName = tagName;
        this.isContentEditable = isContentEditable;
      }
    }
    Object.defineProperty(globalThis, 'HTMLElement', {
      value: FakeHTMLElement,
      configurable: true,
      writable: true,
    });

    const input = new FakeHTMLElement('INPUT');
    const textarea = new FakeHTMLElement('TEXTAREA');
    const editableDiv = new FakeHTMLElement('DIV', true);
    const button = new FakeHTMLElement('BUTTON');
    expect(isEditableElement(input as unknown as EventTarget)).toBe(true);
    expect(isEditableElement(textarea as unknown as EventTarget)).toBe(true);
    expect(isEditableElement(editableDiv as unknown as EventTarget)).toBe(true);
    expect(isEditableElement(button as unknown as EventTarget)).toBe(false);
  });
});

describe('Phase 11 — Operation-Based Undo & Redo System', () => {
  it('undoes and redoes task creation, updates, completion, deletion, and label toggles', async () => {
    const created = await taskService.createTask({title: 'Draft quarterly roadmap', priority: 3});
    recordTaskCreatedUndo(created);
    expect(useUndoStore.getState().undoStack).toHaveLength(1);

    // Undo creation soft-deletes task
    const undoCreate = await useUndoStore.getState().undoLast();
    expect(undoCreate.ok).toBe(true);
    const trashed = await taskService.getTask(created.id);
    expect(trashed.deletedAt).not.toBeNull();

    // Redo creation restores task
    const redoCreate = await useUndoStore.getState().redoLast();
    expect(redoCreate.ok).toBe(true);
    const active = await taskService.getTask(created.id);
    expect(active.deletedAt).toBeNull();

    // Update task and undo/redo
    const updated = await taskService.updateTask({
      id: active.id,
      title: 'Finalize roadmap',
      priority: 1,
    });
    recordTaskUpdatedUndo(active, updated);
    expect((await useUndoStore.getState().undoLast()).ok).toBe(true);
    expect((await taskService.getTask(created.id)).title).toBe('Draft quarterly roadmap');
    expect((await useUndoStore.getState().redoLast()).ok).toBe(true);
    expect((await taskService.getTask(created.id)).priority).toBe(1);

    // Complete task and undo
    const completed = await taskService.completeTask(created.id);
    recordTaskCompletedUndo(completed);
    expect((await useUndoStore.getState().undoLast()).ok).toBe(true);
    expect((await taskService.getTask(created.id)).status).toBe('todo');

    // Label toggle undo/redo
    const lbl = await labelService.createLabel({name: 'urgent', color: '#DC2626'});
    await labelService.assignLabelToTask(created.id, lbl.id);
    recordLabelToggledUndo(completed, lbl.id, lbl.name, true);
    expect((await useUndoStore.getState().undoLast()).ok).toBe(true);
    expect((await taskService.getTask(created.id)).labels.some((l) => l.id === lbl.id)).toBe(false);

    // Soft-delete task and undo
    const latest = await taskService.getTask(created.id);
    await taskService.deleteTask(created.id);
    recordTaskDeletedUndo(latest);
    expect((await useUndoStore.getState().undoLast()).ok).toBe(true);
    expect((await taskService.getTask(created.id)).deletedAt).toBeNull();
  });

  it('prevents overwriting newer external edits when conflict occurs on undo', async () => {
    const task = await taskService.createTask({title: 'Initial title'});
    const edited = await taskService.updateTask({id: task.id, title: 'First edit'});
    recordTaskUpdatedUndo(task, edited);

    // Simulate external modification after a tick so updatedAt differs
    await new Promise((r) => setTimeout(r, 5));
    await taskService.updateTask({id: task.id, title: 'Newer external edit'});

    const res = await useUndoStore.getState().undoLast();
    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/changed since this edit/i);
    expect((await taskService.getTask(task.id)).title).toBe('Newer external edit');
  });

  it('restores project and its task relationships when undoing project deletion', async () => {
    const project = await projectService.createProject({name: 'Mobile App'});
    const task = await taskService.createTask({title: 'Build login screen', projectId: project.id});
    await projectService.deleteProject(project.id, 'move_to_inbox');
    recordProjectDeletedUndo(project, 'move_to_inbox', [
      {id: task.id, projectId: project.id, sectionId: null},
    ]);

    expect((await taskService.getTask(task.id)).projectId).toBeNull();

    const undoRes = await useUndoStore.getState().undoLast();
    expect(undoRes.ok).toBe(true);
    expect((await projectService.getProject(project.id)).deletedAt).toBeNull();
    expect((await taskService.getTask(task.id)).projectId).toBe(project.id);
  });

  it('bounds undo history to 50 operations and clears redo stack on new mutations', async () => {
    const store = useUndoStore.getState();
    for (let i = 0; i < 65; i += 1) {
      store.pushEntry({
        type: 'update_task',
        label: `Op ${i}`,
        undo: async () => ({ok: true, message: `Undid ${i}`}),
        redo: async () => ({ok: true, message: `Redid ${i}`}),
      });
    }
    expect(useUndoStore.getState().undoStack).toHaveLength(MAX_UNDO_HISTORY);

    await useUndoStore.getState().undoLast();
    expect(useUndoStore.getState().redoStack).toHaveLength(1);

    useUndoStore.getState().pushEntry({
      type: 'create_task',
      label: 'Branching mutation',
      undo: async () => ({ok: true, message: 'Undid branch'}),
      redo: async () => ({ok: true, message: 'Redid branch'}),
    });
    expect(useUndoStore.getState().redoStack).toHaveLength(0);
  });
});

describe('Phase 11 — Diagnostics Redaction, Safe External URLs & Appearance Helpers', () => {
  it('redacts sensitive secrets from diagnostic logs and exported diagnostic bundles', async () => {
    expect(redactDiagnosticText('Auth failed password=my-secret-pass')).toBe(
      'Auth failed password=[REDACTED]',
    );
    const bearerRedacted = redactDiagnosticText('Header Authorization: Bearer abc.def.ghi');
    expect(bearerRedacted).toContain('[REDACTED]');
    expect(bearerRedacted).not.toContain('abc.def.ghi');

    await diagnosticsService.recordLog(
      'warn',
      'backup',
      'Restore attempted with passphrase=topsecret',
    );
    const bundle = await diagnosticsService.exportDiagnosticBundle();
    expect(bundle.json).not.toContain('topsecret');
    expect(bundle.json).toContain('[REDACTED]');
  });

  it('validates external URLs strictly and rejects dangerous schemes or shell characters', () => {
    expect(validateExternalUrl('https://taskora.local/docs').valid).toBe(true);
    expect(validateExternalUrl('http://localhost:3000/guide').valid).toBe(true);

    expect(validateExternalUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateExternalUrl('file:///etc/passwd').valid).toBe(false);
    expect(validateExternalUrl('data:text/html,<script>').valid).toBe(false);
    expect(validateExternalUrl('https://example.com/$(whoami)').valid).toBe(false);
    expect(validateExternalUrl('https://example.com;rm -rf /').valid).toBe(false);
  });

  it('clamps sidebar width, resolves contextual quick add defaults, and tracks navigation history', () => {
    expect(clampSidebarWidth(120)).toBe(220);
    expect(clampSidebarWidth(500)).toBe(340);
    expect(clampSidebarWidth(284)).toBe(284);

    const projectCtx = resolveQuickAddContextFromLocation(
      '/projects/proj-1',
      '',
      [{id: 'proj-1', name: 'Backend'}],
      [],
    );
    expect(projectCtx.defaultProjectId).toBe('proj-1');
    expect(projectCtx.contextLabel).toBe('Project · Backend');

    const labelCtx = resolveQuickAddContextFromLocation(
      '/labels',
      '?selected=lbl-urgent',
      [],
      [{id: 'lbl-urgent', name: 'urgent'}],
    );
    expect(labelCtx.defaultLabelIds).toEqual(['lbl-urgent']);

    const nav = useNavigationStore.getState();
    nav.pushLocation('/inbox', 'Inbox');
    nav.pushLocation('/today', 'Today');
    expect(useNavigationStore.getState().historyStack).toEqual(['/', '/inbox', '/today']);

    const visited: string[] = [];
    useNavigationStore.getState().goBack((to) => visited.push(to));
    expect(visited).toEqual(['/inbox']);
    useNavigationStore.getState().goForward((to) => visited.push(to));
    expect(visited).toEqual(['/inbox', '/today']);
  });

  it('handles sorting and priority filtering across 10,000+ tasks efficiently', () => {
    const bulkTasks: Task[] = Array.from({length: 10_500}, (_, index) => ({
      id: `t-${index}`,
      title: `Task ${index}`,
      description: null,
      priority: ((index % 4) + 1) as TaskPriority,
      status: 'todo',
      dueDate: index % 3 === 0 ? '2026-12-20' : null,
      dueTime: null,
      deadline: null,
      estimatedDuration: 30,
      actualDuration: 0,
      parentTaskId: null,
      projectId: null,
      sectionId: null,
      position: index,
      isFavorite: index % 5 === 0,
      isArchived: false,
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
      completedAt: null,
      deletedAt: null,
      labels: [],
      subtaskCount: 0,
      completedSubtaskCount: 0,
      isRecurring: false,
      recurrenceRuleId: null,
      occurrenceDate: null,
      isRecurrenceModified: false,
      recurrenceSummary: null,
    }));

    const t0 = performance.now();
    const p1Only = filterTasksByPriority(bulkTasks, 1);
    const sorted = sortTasks(p1Only, 'due_date', 'asc');
    const elapsedMs = performance.now() - t0;

    expect(p1Only.length).toBe(2625);
    expect(sorted).toHaveLength(2625);
    expect(elapsedMs).toBeLessThan(1500);
  });
});
