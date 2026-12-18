# Installation

Taskora provides native installers built automatically via GitHub Actions for **Ubuntu Linux (`.deb`)** and **Windows 10/11 (`.exe`)**.

Official release artifacts are published at:

- [GitHub Releases — `aditya-karippadath-udai/Taskora`](https://github.com/aditya-karippadath-udai/Taskora/releases)

## Ubuntu Linux (`.deb`)

1. Download the latest Linux Debian package from GitHub Releases (for example, `Taskora_0.1.0_amd64.deb`).
2. Open a terminal in the folder where the file was downloaded.
3. Install using `apt` so runtime shared libraries are resolved automatically:

```bash
sudo apt install ./Taskora_0.1.0_amd64.deb
```

4. Launch Taskora from your desktop application menu or by running:

```bash
taskora
```

### Upgrading on Linux

Download the newer `.deb` installer and re-run `sudo apt install ./Taskora_<version>_amd64.deb`. Your SQLite database under `~/.local/share/com.taskora.desktop/taskora.db` is preserved and automatically migrated on launch (with a pre-migration safety snapshot saved inside `backups/`).

### Uninstalling on Linux

```bash
sudo apt remove taskora
```

::: tip Data Preservation
`sudo apt remove taskora` removes the application binary only. Your local tasks and backups remain untouched in `~/.local/share/com.taskora.desktop/` unless you remove that folder manually.
:::

## Windows 10 / 11 (`.exe` NSIS Installer)

1. Download the latest NSIS installer from GitHub Releases (for example, `Taskora_0.1.0_x64-setup.exe`).
2. Double-click the `.exe` file to launch the setup wizard.
3. Follow the installer prompts to complete installation.
4. Launch **Taskora** from the Start Menu or desktop shortcut.

::: warning Unsigned Windows Builds
CI-generated Windows installers are currently unsigned until a code-signing certificate is configured. If Windows SmartScreen displays an unrecognized app prompt, choose **More info → Run anyway** after verifying you downloaded the installer from the official GitHub Releases page.
:::

## Building from Source

If no release tag matches your platform or you want to test the latest branch:

- **Ubuntu Linux:** `npm ci && npm run tauri build -- --bundles deb`
- **Windows (PowerShell):** `npm ci; npm run tauri build -- --bundles nsis`

See [Development Setup](/development/setup) for prerequisite packages and toolchains.

## First Launch Behavior

On startup, Taskora:

1. Resolves the OS application data directory (`com.taskora.desktop`) and opens `taskora.db` in WAL mode.
2. Runs any pending SQLite schema migrations (`v1`–`v10`).
3. Runs an idempotent recurrence generation pass for active recurring rules (30-day rolling horizon).
4. Restores saved window geometry (rescuing off-screen bounds if a monitor was disconnected).
5. Starts the 30-second centralized reminder scheduler and backup scheduler.

## Related Pages

- [System Requirements](/getting-started/system-requirements)
- [First Steps](/getting-started/first-steps)
- [Troubleshooting Installation](/troubleshooting/installation)
