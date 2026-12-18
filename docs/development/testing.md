# Testing & CI/CD

Taskora runs automated checks across both the **React/TypeScript frontend** and the **Rust/SQLite backend** on Ubuntu Linux and Windows runners.

## CI/CD Pipeline Overview

![Taskora GitHub Actions CI/CD Pipeline](/assets/taskora-cicd-pipeline.svg)

## Local Verification Commands

### Frontend & Docs

| Command | Purpose |
| :--- | :--- |
| `npm run lint` | Strict TypeScript check (`tsc --noEmit`) |
| `npm run lint:eslint` | Run ESLint across the repo (ignores `docs/.vitepress`) |
| `npm run format:check` | Check Prettier formatting |
| `npm run format:write` | Auto-format files with Prettier |
| `npm test` | Run Vitest frontend & storage parity tests |
| `npm run build` | Build production frontend into `dist/` |
| `npm run docs:build` | Build VitePress docs into `docs/.vitepress/dist/` (fails on dead links) |

### Rust Backend

Run inside `src-tauri/`:

```bash
cd src-tauri
cargo fmt --check
cargo check --all-targets
cargo test
```

The Rust test suite covers:

- Natural-language parsing (dates, times, priorities, projects/sections/labels, ambiguity, reminders, SQLite roundtrip)
- Recurrence date calculation, 30-day rolling horizon idempotency, skip/complete/reschedule lifecycle, and scope updates
- Reminder generation, quiet hours, snooze, and notification lifecycle
- Task CRUD, subtasks, scheduling, search/filtering, workspace operations
- Backup, encryption, restore rollback, import, and export

## GitHub Actions Workflows

### 1. Desktop Build & Release (`.github/workflows/build-release.yml`)

- **Runners**: `ubuntu-22.04` (`.deb`) and `windows-latest` (NSIS `.exe`) in parallel.
- **Triggers**:
  - `push` to any branch (builds, verifies, and uploads artifacts — does not publish a release)
  - `pull_request` targeting `main` (read-only permissions)
  - `workflow_dispatch` (manual trigger from the Actions tab)
  - `v*` tags (waits for both platforms to pass, then creates a GitHub Release with installers and auto-generated notes)
- **Caching**: `actions/setup-node@v4` (`cache: 'npm'`) and `Swatinem/rust-cache@v2` (`workspaces: src-tauri`) with OS-isolated keys (`linux-x64-v1` / `windows-x64-v1`).
- **Artifacts**: `taskora-linux-deb` and `taskora-windows-exe` (30-day retention) with SHA-256 checksums printed in the job summary.

### 2. Documentation Deployment (`.github/workflows/deploy-docs.yml`)

- **Triggers**: `push` to `main` touching `docs/**`, `package.json`, `package-lock.json`, or the workflow file itself, plus `workflow_dispatch`.
- **Steps**: Installs dependencies with `npm ci`, builds VitePress (`npm run docs:build`), uploads `docs/.vitepress/dist`, and deploys via `actions/deploy-pages@v4`.

## Publishing a Versioned Release

1. Update the version consistently in **all three** files:
   - `package.json` (`"version"`)
   - `src-tauri/tauri.conf.json` (`"version"`)
   - `src-tauri/Cargo.toml` (`version = "..."`)
2. Commit and push to `main`.
3. Tag and push:

   ```bash
   git tag -a v1.0.0 -m "Release v1.0.0"
   git push origin v1.0.0
   ```

## Related Pages

- [Development Setup](/development/setup)
- [Contributing](/development/contributing)
- [Roadmap](/roadmap)
