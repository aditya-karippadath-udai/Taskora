# System Requirements

Taskora is a lightweight native desktop application built with Tauri v2. This page documents the actual operating system, runtime, and development requirements from the repository.

::: info Hardware Requirements
The repository does not define artificial minimum CPU, RAM, or disk thresholds. Any modern x64 desktop environment capable of running WebKitGTK 4.1 (Linux) or WebView2 (Windows) comfortably supports Taskora.
:::

## Runtime Requirements (End Users)

### Ubuntu Linux / Compatible Debian Distros

- **Architecture:** `x86_64` (`amd64`)
- **Tested CI Target:** Ubuntu `22.04` (compatible with Ubuntu `24.04+` and Debian-based distros with matching shared libraries)
- **Package Format:** `.deb` (`Taskora_0.1.0_amd64.deb`)
- **Key Runtime Libraries:** WebKitGTK `4.1`, GTK 3, `libayatana-appindicator3` (system tray), `libnotify` (desktop notifications)

::: tip GNOME System Tray Icon
Modern GNOME desktops hide legacy AppIndicator tray icons by default. Enable the **AppIndicator and KStatusNotifierItem Support** extension (`gnome-shell-extension-appindicator`) if you want Taskora's tray icon visible in the top bar.
:::

### Windows 10 / 11

- **Architecture:** `x64`
- **Package Format:** NSIS `.exe` (`Taskora_0.1.0_x64-setup.exe`)
- **WebView Runtime:** Microsoft Edge **WebView2 Runtime** (preinstalled on Windows 11 and updated Windows 10; available via the Evergreen Bootstrapper if absent)

## Development Requirements (Contributors)

To build Taskora from source, install:

| Tool | Requirement | Purpose |
| :--- | :--- | :--- |
| **Node.js** | `22.x` (used in CI) | Frontend build, tests, Tauri CLI, and VitePress docs |
| **npm** | Bundled with Node.js | Dependency management via `npm ci` (`package-lock.json`) |
| **Rust** | Stable toolchain (`rustup`) | Backend compilation, `cargo check`, `cargo test`, Tauri bundling |
| **Linux System Deps** | WebKitGTK `4.1`, GTK 3, OpenSSL, `libxdo`, `patchelf`, `librsvg2`, `libayatana-appindicator3` | Native Linux compilation and `.deb` packaging |
| **Windows Build Tools** | Visual Studio Build Tools with **Desktop development with C++** (MSVC x64) | Native Windows Rust/SQLite compilation and NSIS `.exe` packaging |

See [Development Setup](/development/setup) for exact installation commands.

## Related Pages

- [Installation](/getting-started/installation)
- [First Steps](/getting-started/first-steps)
- [Troubleshooting Installation](/troubleshooting/installation)
