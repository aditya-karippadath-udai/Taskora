# Frontend Architecture

Taskora's frontend is a **React 19 + TypeScript** single-page application bundled with **Vite 8** and styled with **Tailwind CSS v4** (`@tailwindcss/vite`).

## Key Technologies

| Package | Version | Role |
| :--- | :--- | :--- |
| `react` / `react-dom` | `^19.0.1` | UI rendering |
| `typescript` | `~6.0.3` | Strict static typing (`npm run lint`) |
| `vite` | `^8.3.0` | Dev server & production bundler |
| `tailwindcss` / `@tailwindcss/vite` | `^4.3.3` | Utility styling & design tokens |
| `@radix-ui/*` | latest | Accessible primitives (Dialog, Select, Switch, Tabs, Tooltip, Menus) |
| `zustand` | `^5.1.0` | Lightweight client state management |
| `react-router-dom` | `^7.18.7` | Client-side routing with `React.lazy` splits |
| `@dnd-kit/core` / `sortable` / `utilities` | `^6.3.1` / `^10.0.0` | Drag-and-drop reordering & Kanban boards |
| `recharts` | `^3.11.3` | Productivity analytics charts |
| `lucide-react` | `^0.546.0` | Crisp UI icons |
| `motion` | `^12.23.24` | Smooth interface transitions |
| `sonner` | `^2.0.8` | Toast notifications |
| `fflate` | `^0.8.4` | In-browser ZIP handling for backup parity |
| `@tauri-apps/api` | `^2.13.0` | Typed Tauri v2 IPC invocation & events |
| `vitest` | `^5.1.2` | Unit & storage parity testing |

## Directory Structure

### Feature Modules (`src/features/`)

The frontend is organized into **21 domain-oriented feature directories**:

- **Core views**: `dashboard`, `inbox`, `today`, `upcoming`, `anytime`, `completed`, `calendar`
- **Organization**: `tasks`, `projects`, `labels`, `favorites`, `filters`, `workspace`
- **Advanced workflows**: `recurrence`, `reminders`, `search`, `undo`
- **Insights & portability**: `productivity`, `data-management`
- **App shell & system**: `desktop`, `settings`

### State Stores (`src/stores/`)

Global UI and navigation state is split across **10 focused Zustand stores**:

- `commandPaletteStore.ts`
- `detailsPanelStore.ts`
- `navigationStore.ts`
- `searchStore.ts`
- `selectionStore.ts`
- `shortcutStore.ts`
- `sidebarStore.ts`
- `themeStore.ts`
- `uiStore.ts`
- `viewPreferencesStore.ts`

Feature modules may also own localized stores (for example, `src/features/projects/stores/projectStore.ts`).

## Routing & Code Splitting

Routes are defined in `src/app/router.tsx` using `BrowserRouter` wrapped in `AppShell`. Frequently visited startup views (`Dashboard`, `Inbox`, `Today`, `Anytime`, `Completed`, `Projects`) load eagerly, while secondary views use `React.lazy` + `Suspense` to keep initial startup fast:

- **Workspace**: `/`, `/inbox`, `/today`, `/upcoming`, `/anytime`, `/completed`, `/projects`, `/projects/:projectId`, `/labels`, `/labels/:labelId`, `/favorites`, `/filters`, `/filters/:filterId`, `/search`, `/settings`
- **Productivity**: `/productivity`, `/productivity/goals`, `/productivity/activity`, `/productivity/projects`
- **Data Management**: `/data-management`, `/data-management/import`, `/data-management/export`

A `NavigationSync` component updates route metadata, breadcrumbs, and Back/Forward navigation history on every route change.

## Keyboard Shortcuts Configuration

Default shortcuts and OS-reserved combination checks live in `src/config/shortcuts.ts`. User overrides are persisted in SQLite (`keyboard_shortcuts` table) and synchronized with `shortcutStore.ts`.

## Web Storage Parity & Testing

When running outside Tauri (for example, in `npm run dev` browser mode or Vitest unit tests), browser-side storage helpers mirror desktop behavior so core UI flows and parity tests can run quickly without requiring a native WebView shell.

## Related Pages

- [Architecture](/development/architecture)
- [Backend (Rust)](/development/backend)
- [Tauri Commands](/development/commands)
- [Testing & CI/CD](/development/testing)
