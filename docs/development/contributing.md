# Contributing

Thank you for your interest in contributing to Taskora! Whether you are reporting a bug, improving documentation, or submitting a code change, the guidelines below help keep the codebase consistent and reliable.

## Licensing Notice

::: info No LICENSE File Committed Yet
The repository does not currently contain a `LICENSE` file. Please keep this in mind before redistributing code or assets, and contact the repository maintainer if you need licensing clarification before opening a major contribution.
:::

## How to Contribute

1. **Fork the repository** on GitHub (`aditya-karippadath-udai/Taskora`).
2. **Create a feature or fix branch** from `main`:

   ```bash
   git checkout -b fix/short-descriptive-name
   ```

3. **Set up your environment** following [Development Setup](/development/setup).
4. **Make focused, minimal changes** that respect existing architecture and offline-first principles.
5. **Run the relevant verification checks** before committing.
6. **Push your branch and open a Pull Request** targeting `main`.

## Coding Standards

- **TypeScript / React (`src/`)**:
  - Keep strict TypeScript types passing (`npm run lint`).
  - Format with Prettier (`npm run format:check` / `npm run format:write`).
  - Keep business logic modular inside `src/features/<domain>/` and global UI state in `src/stores/`.
  - Avoid adding external network calls, cloud sync, or telemetry — Taskora is offline-first.
- **Rust (`src-tauri/`)**:
  - Format with `cargo fmt`.
  - Keep `commands/` thin and place domain logic inside `services/`.
  - Use parameterized SQLite queries via `rusqlite::params!` and structured errors via `thiserror`.
  - Preserve schema backward compatibility by adding a new migration step instead of rewriting shipped migrations (`v1`–`v10`).
- **Documentation (`docs/`)**:
  - Only document features that are actually implemented and verified in the codebase.
  - Use clean internal links (no `.md` extensions, e.g., `/features/tasks`).
  - Verify with `npm run docs:build` (`ignoreDeadLinks: false` enforces link integrity).

## Before Opening a Pull Request

```bash
# Frontend & docs checks
npm run lint
npm run format:check
npm test
npm run build
npm run docs:build

# Rust backend checks (if modifying src-tauri/)
cd src-tauri
cargo fmt --check
cargo check --all-targets
cargo test
```

Include in your PR description:

- What problem you solved or feature you added
- How you tested it (platform, commands run)
- Screenshots only if you made visual UI changes

## Reporting Bugs & Requesting Features

Open an issue on [GitHub Issues](https://github.com/aditya-karippadath-udai/Taskora/issues) with:

- Operating system and version (e.g., Ubuntu 24.04 or Windows 11)
- Taskora version (currently `0.1.0`)
- Clear steps to reproduce
- Expected vs. actual behavior
- Redacted diagnostic bundle if relevant (exported via **Settings → Diagnostics**)

## Related Pages

- [Development Setup](/development/setup)
- [Testing & CI/CD](/development/testing)
- [Architecture](/development/architecture)
