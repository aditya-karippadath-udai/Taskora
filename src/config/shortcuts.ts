export interface KeyboardShortcutEntry {
  id: string;
  keys: string[];
  action: string;
  category: 'navigation' | 'tasks' | 'global';
}

export const KEYBOARD_SHORTCUTS: KeyboardShortcutEntry[] = [
  {id: 'global-search', keys: ['Ctrl', 'K'], action: 'Open global search', category: 'global'},
  {
    id: 'search-full-page',
    keys: ['Ctrl', 'Enter'],
    action: 'Open full search results page from search modal',
    category: 'global',
  },
  {
    id: 'save-search-filter',
    keys: ['Ctrl', 'S'],
    action: 'Save current search query as a custom filter',
    category: 'global',
  },
  {
    id: 'open-filter-builder',
    keys: ['Ctrl', 'Shift', 'F'],
    action: 'Open Custom Filter Builder',
    category: 'global',
  },
  {id: 'quick-add', keys: ['Ctrl', 'N'], action: 'Create new task', category: 'tasks'},
  {id: 'nav-inbox', keys: ['Ctrl', '1'], action: 'Navigate to Inbox', category: 'navigation'},
  {id: 'nav-today', keys: ['Ctrl', '2'], action: 'Navigate to Today', category: 'navigation'},
  {id: 'nav-upcoming', keys: ['Ctrl', '3'], action: 'Navigate to Upcoming', category: 'navigation'},
  {id: 'nav-anytime', keys: ['Ctrl', '4'], action: 'Navigate to Anytime', category: 'navigation'},
  {id: 'nav-settings', keys: ['Ctrl', ','], action: 'Open Settings', category: 'navigation'},
  {
    id: 'task-open',
    keys: ['Enter'],
    action: 'Open focused task details',
    category: 'tasks',
  },
  {
    id: 'task-toggle',
    keys: ['Space'],
    action: 'Complete or reopen focused task',
    category: 'tasks',
  },
  {
    id: 'close-overlay',
    keys: ['Esc'],
    action: 'Close active modal or details panel',
    category: 'global',
  },
];
