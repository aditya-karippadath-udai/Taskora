# Taskora — Phase 1: Project Foundation & Design System

Taskora is a standalone, cross-platform desktop productivity and task management workspace built for **Ubuntu Linux**, **Windows 10**, and **Windows 11**.

> **Phase 1 Scope**: This milestone establishes the project architecture, design tokens, dual-theme system (dark/light/system), three-section desktop layout, reusable UI library, keyboard shortcuts, global search interface, persisted UI state, and Tauri v2 + Rust + SQLite backend foundation. Task CRUD, project persistence, reminders, and analytics are intentionally deferred to subsequent phases.

---

## Technology Stack

### Frontend
- **React 19** + **TypeScript (strict mode)**
- **Vite**
- **Tailwind CSS v4** with centralized CSS design tokens (`src/styles/tokens.css`)
- **shadcn/ui** component patterns built on Radix UI primitives
- **Lucide React** icons
- **Zustand** (modular stores with local persistence)
- **React Router** (`react-router-dom`)
- **Sonner** toast notifications

### Desktop & Local Storage
- **Tauri v2** (`src-tauri/`)
- **Rust** modular command, service, model, and path-resolution layers
- **SQLite** via `rusqlite` (`bundled`) with OS-agnostic app data directories (`app_data_dir()`) and WAL mode
- **Window state persistence** via `tauri-plugin-window-state`

---

## Project Structure

```text
taskora/
├── src/
│   ├── app/                  # Root App, Providers, and React Router configuration
│   ├── components/
│   │   ├── common/           # EmptyState, PageHeader, SectionHeader, Kbd, Logo
│   │   ├── layout/           # AppShell, Sidebar, TopBar, DetailsPanel
│   │   ├── navigation/       # GlobalSearchModal, QuickAddModal, AddProjectModal, HelpModal
│   │   └── ui/               # Reusable shadcn/Radix UI primitives
│   ├── features/             # Dashboard, Inbox, Today, Upcoming, Anytime, Completed, Projects, Favorites, Filters, Settings
│   ├── hooks/                # useKeyboardShortcuts, useSystemThemeSync, useBackendHealth
│   ├── services/             # Tauri IPC bridge (tauri.ts) & isolated Phase 1 demo data (demoData.ts)
│   ├── stores/               # Separate Zustand stores (theme, sidebar, navigation, ui, search, detailsPanel)
│   ├── styles/               # Centralized CSS custom properties (light & dark themes)
│   ├── types/                # Strict TypeScript definitions
│   ├── utils/                # Date helpers, cn utility, constants
│   ├── index.css             # Tailwind v4 entrypoint & @theme mappings
│   └── main.tsx
├── src-tauri/
│   ├── src/
│   │   ├── commands/         # Tauri IPC commands (health_check, get_app_info)
│   │   ├── database/         # SQLite connection & _foundation_meta table setup
│   │   ├── models/           # Serializable Rust structs for IPC
│   │   ├── services/         # System diagnostics & OS platform detection
│   │   ├── utils/            # OS-agnostic application data directory resolution
│   │   ├── lib.rs
│   │   └── main.rs
│   ├── capabilities/         # Least-privilege Tauri v2 capability manifest
│   ├── icons/                # Desktop application icons
│   ├── Cargo.toml
│   └── tauri.conf.json
├── eslint.config.js
├── .prettierrc
├── tsconfig.json
└── package.json
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + K` | Open global search modal |
| `Ctrl + N` | Open Quick Add placeholder |
| `Ctrl + 1` | Navigate to Inbox |
| `Ctrl + 2` | Navigate to Today |
| `Ctrl + 3` | Navigate to Upcoming |
| `Ctrl + ,` | Open Settings |
| `Escape` | Close active modal or details panel |

Shortcuts automatically yield when focus is inside text inputs (`<input>`, `<textarea>`, `<select>`, or `contenteditable`).

---

## Development & Build Commands

### Web / Frontend Verification
```bash
npm install
npm run dev          # Start Vite dev server on http://localhost:3000
npm run lint         # TypeScript strict check (tsc --noEmit)
npm run lint:eslint  # ESLint check
npm run format:check # Prettier formatting check
npm run build        # Production Vite build
```

### Tauri v2 Desktop Development (Ubuntu Linux & Windows 10/11)

Ensure the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/) (Rust toolchain, plus `libwebkit2gtk-4.1-dev` / `build-essential` on Ubuntu or WebView2 + MSVC Build Tools on Windows) are installed, then run:

```bash
# Run desktop app in development mode
npx @tauri-apps/cli dev

# Build production desktop installers (.deb / .AppImage / .msi / .exe)
npx @tauri-apps/cli build
```

When launched via Tauri, SQLite automatically initializes `taskora.db` inside the OS-specific application data directory (XDG data directory on Linux, `%APPDATA%` on Windows) without hardcoded paths.
