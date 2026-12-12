export type ShortcutCategory = 'global' | 'navigation' | 'tasks';

export type ShortcutActionId =
  | 'command-palette'
  | 'global-search'
  | 'quick-add'
  | 'open-filter-builder'
  | 'undo'
  | 'redo'
  | 'nav-inbox'
  | 'nav-today'
  | 'nav-upcoming'
  | 'nav-anytime'
  | 'nav-settings'
  | 'close-overlay'
  | 'task-open'
  | 'task-toggle'
  | 'task-edit'
  | 'task-delete'
  | 'task-priority'
  | 'task-favorite'
  | 'task-move'
  | 'task-due-date'
  | 'task-label';

export interface KeyboardShortcutEntry {
  id: ShortcutActionId;
  keys: string[];
  action: string;
  category: ShortcutCategory;
  customizable?: boolean;
}

export const DEFAULT_KEYBOARD_SHORTCUTS: KeyboardShortcutEntry[] = [
  {
    id: 'command-palette',
    keys: ['Ctrl', 'K'],
    action: 'Open Command Palette',
    category: 'global',
    customizable: true,
  },
  {
    id: 'global-search',
    keys: ['Ctrl', 'F'],
    action: 'Open Global Search',
    category: 'global',
    customizable: true,
  },
  {
    id: 'quick-add',
    keys: ['Ctrl', 'N'],
    action: 'Quick Add Task (contextual)',
    category: 'global',
    customizable: true,
  },
  {
    id: 'open-filter-builder',
    keys: ['Ctrl', 'Shift', 'F'],
    action: 'Create Custom Filter',
    category: 'global',
    customizable: true,
  },
  {
    id: 'undo',
    keys: ['Ctrl', 'Z'],
    action: 'Undo last task or project action',
    category: 'global',
    customizable: true,
  },
  {
    id: 'redo',
    keys: ['Ctrl', 'Shift', 'Z'],
    action: 'Redo undone action',
    category: 'global',
    customizable: true,
  },
  {
    id: 'close-overlay',
    keys: ['Esc'],
    action: 'Close active modal or details panel',
    category: 'global',
    customizable: false,
  },
  {
    id: 'nav-inbox',
    keys: ['Ctrl', '1'],
    action: 'Navigate to Inbox',
    category: 'navigation',
    customizable: true,
  },
  {
    id: 'nav-today',
    keys: ['Ctrl', '2'],
    action: 'Navigate to Today',
    category: 'navigation',
    customizable: true,
  },
  {
    id: 'nav-upcoming',
    keys: ['Ctrl', '3'],
    action: 'Navigate to Upcoming',
    category: 'navigation',
    customizable: true,
  },
  {
    id: 'nav-anytime',
    keys: ['Ctrl', '4'],
    action: 'Navigate to Anytime',
    category: 'navigation',
    customizable: true,
  },
  {
    id: 'nav-settings',
    keys: ['Ctrl', ','],
    action: 'Open Settings',
    category: 'navigation',
    customizable: true,
  },
  {
    id: 'task-open',
    keys: ['Enter'],
    action: 'Open focused task details',
    category: 'tasks',
    customizable: false,
  },
  {
    id: 'task-toggle',
    keys: ['Space'],
    action: 'Complete or reopen focused task',
    category: 'tasks',
    customizable: false,
  },
  {
    id: 'task-edit',
    keys: ['E'],
    action: 'Edit focused task',
    category: 'tasks',
    customizable: true,
  },
  {
    id: 'task-delete',
    keys: ['Delete'],
    action: 'Move focused task to Trash',
    category: 'tasks',
    customizable: true,
  },
  {
    id: 'task-priority',
    keys: ['P'],
    action: 'Change focused task priority',
    category: 'tasks',
    customizable: true,
  },
  {
    id: 'task-favorite',
    keys: ['F'],
    action: 'Toggle focused task favorite',
    category: 'tasks',
    customizable: true,
  },
  {
    id: 'task-move',
    keys: ['M'],
    action: 'Move focused task to project',
    category: 'tasks',
    customizable: true,
  },
  {
    id: 'task-due-date',
    keys: ['D'],
    action: 'Change focused task due date',
    category: 'tasks',
    customizable: true,
  },
  {
    id: 'task-label',
    keys: ['L'],
    action: 'Assign labels to focused task',
    category: 'tasks',
    customizable: true,
  },
];

export const KEYBOARD_SHORTCUTS = DEFAULT_KEYBOARD_SHORTCUTS;

const MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift'];

export const OS_RESERVED_COMBOS = new Set<string>([
  'Ctrl+Q',
  'Ctrl+W',
  'Ctrl+T',
  'Ctrl+R',
  'Ctrl+Shift+R',
  'Ctrl+Shift+I',
  'Ctrl+Shift+Q',
  'Ctrl+Alt+Delete',
  'Alt+F4',
  'Alt+Tab',
  'F11',
  'F12',
]);

export function normalizeKeyToken(rawKey: string): string {
  const lower = rawKey.trim().toLowerCase();
  if (lower === 'control' || lower === 'ctrl' || lower === 'meta' || lower === 'cmd') {
    return 'Ctrl';
  }
  if (lower === 'alt' || lower === 'option') {
    return 'Alt';
  }
  if (lower === 'shift') {
    return 'Shift';
  }
  if (lower === 'escape' || lower === 'esc') {
    return 'Esc';
  }
  if (lower === ' ' || lower === 'space' || lower === 'spacebar') {
    return 'Space';
  }
  if (lower === 'delete' || lower === 'del') {
    return 'Delete';
  }
  if (lower === 'enter' || lower === 'return') {
    return 'Enter';
  }
  if (rawKey.length === 1) {
    return rawKey.toUpperCase();
  }
  return rawKey.charAt(0).toUpperCase() + rawKey.slice(1);
}

export function normalizeShortcutKeys(keys: string[]): string[] {
  const normalized = keys.map(normalizeKeyToken).filter(Boolean);
  const modifiers = MODIFIER_ORDER.filter((m) => normalized.includes(m));
  const primaries = normalized.filter((k) => !MODIFIER_ORDER.includes(k));
  const uniquePrimaries = Array.from(new Set(primaries));
  return [...modifiers, ...uniquePrimaries.slice(0, 1)];
}

export function formatShortcutCombo(keys: string[]): string {
  return normalizeShortcutKeys(keys).join('+');
}

export function isReservedSystemShortcut(keys: string[]): boolean {
  const combo = formatShortcutCombo(keys);
  return OS_RESERVED_COMBOS.has(combo);
}

export function keyboardEventToKeys(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}): string[] {
  const normalizedKey = normalizeKeyToken(event.key);
  if (normalizedKey === 'Ctrl' || normalizedKey === 'Alt' || normalizedKey === 'Shift') {
    return [];
  }
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(normalizedKey);
  return normalizeShortcutKeys(parts);
}

export function eventMatchesShortcut(
  event: {
    key: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
  },
  bindingKeys: string[],
): boolean {
  const norm = normalizeShortcutKeys(bindingKeys);
  if (norm.length === 0) return false;
  const wantsCtrl = norm.includes('Ctrl');
  const wantsAlt = norm.includes('Alt');
  const wantsShift = norm.includes('Shift');
  const primary = norm.find((k) => !MODIFIER_ORDER.includes(k));
  if (!primary) return false;

  const hasCtrl = event.ctrlKey || event.metaKey;
  if (hasCtrl !== wantsCtrl || event.altKey !== wantsAlt || event.shiftKey !== wantsShift) {
    return false;
  }

  return normalizeKeyToken(event.key) === primary;
}
