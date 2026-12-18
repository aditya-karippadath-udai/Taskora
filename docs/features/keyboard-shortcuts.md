# Keyboard Shortcuts

Taskora includes keyboard-first navigation, a global Command Palette, and customizable bindings persisted locally in SQLite (`keyboard_shortcuts`). Single-key task shortcuts are automatically ignored while typing inside inputs or textareas.

All defaults below are verified directly against `src/config/shortcuts.ts`.

## Global Shortcuts

| Default Keys | Action | Customizable |
| :--- | :--- | :---: |
| `Ctrl+K` | Open Command Palette | Yes |
| `Ctrl+F` | Open Global Search | Yes |
| `Ctrl+N` | Quick Add Task (contextual) | Yes |
| `Ctrl+Shift+F` | Create Custom Filter | Yes |
| `Ctrl+Z` | Undo last task or project action (50-step stack) | Yes |
| `Ctrl+Shift+Z` | Redo undone action | Yes |
| `Esc` | Close active modal or details panel | No |

## Navigation Shortcuts

| Default Keys | Action | Customizable |
| :--- | :--- | :---: |
| `Ctrl+1` | Navigate to Inbox | Yes |
| `Ctrl+2` | Navigate to Today | Yes |
| `Ctrl+3` | Navigate to Upcoming | Yes |
| `Ctrl+4` | Navigate to Anytime | Yes |
| `Ctrl+,` | Open Settings | Yes |

## Focused Task Shortcuts

| Default Keys | Action | Customizable |
| :--- | :--- | :---: |
| `Enter` | Open focused task details | No |
| `Space` | Complete or reopen focused task | No |
| `E` | Edit focused task | Yes |
| `Delete` | Move focused task to Trash | Yes |
| `P` | Change focused task priority | Yes |
| `F` | Toggle focused task favorite | Yes |
| `M` | Move focused task to project | Yes |
| `D` | Change focused task due date | Yes |
| `L` | Assign labels to focused task | Yes |

## Rebinding & Conflict Guards

When customizing shortcuts in **Settings**:

- Modifier ordering is normalized automatically (`Ctrl+Alt+Shift+<Key>`).
- Duplicate bindings across actions are blocked.
- OS-reserved combinations are blocked (`Ctrl+Q`, `Ctrl+W`, `Ctrl+T`, `Ctrl+R`, `Ctrl+Shift+R`, `Ctrl+Shift+I`, `Ctrl+Shift+Q`, `Ctrl+Alt+Delete`, `Alt+F4`, `Alt+Tab`, `F11`, `F12`).

## Related Pages

- [Desktop Integration](/features/desktop-integration)
- [First Steps](/getting-started/first-steps)
