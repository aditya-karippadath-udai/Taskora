# Installation Issues

Solutions for common problems when installing or building Taskora on Ubuntu Linux and Windows 10 / 11.

## Ubuntu Linux

### Missing `webkit2gtk-4.1` or `ayatana-appindicator3` During Build

Tauri v2 targets **`libwebkit2gtk-4.1-dev`** (not `4.0`). Re-run the full dependency installation command:

```bash
sudo apt-get update
sudo apt-get install -y --no-install-recommends \
  build-essential curl wget file pkg-config \
  libssl-dev libgtk-3-dev libayatana-appindicator3-dev \
  librsvg2-dev patchelf libwebkit2gtk-4.1-dev libxdo-dev
```

### Installing the `.deb` Fails with Missing Dependencies

If `dpkg -i` complains about missing runtime libraries, use **`apt install`** with the `./` prefix so APT resolves dependencies automatically:

```bash
sudo apt install ./Taskora_*_amd64.deb
```

### Dependency Errors When Running `npm install`

Always install JavaScript dependencies with **`npm ci`** rather than `npm install --legacy-peer-deps`. Skipping peer dependency resolution can omit packages such as `react-is` (required by `recharts`).

## Windows 10 / 11

### Windows SmartScreen Shows "Windows protected your PC"

Current CI builds of `Taskora_0.1.0_x64-setup.exe` are unsigned until a code-signing certificate is configured. For personal or local testing of builds downloaded from the official repository, click **More info → Run anyway**.

### Missing WebView2 Runtime

Windows 11 and modern Windows 10 installations include WebView2. If Taskora cannot open its window on an older Windows 10 machine, install the [Microsoft Edge WebView2 Evergreen Bootstrapper](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).

### `link.exe` Not Found or SQLite C Compile Error When Building from Source

Taskora bundles SQLite via `rusqlite` (`bundled`), which compiles C code using MSVC on Windows:

1. Open **Visual Studio Installer**.
2. Ensure **Desktop development with C++** (MSVC x64 build tools + Windows 10/11 SDK) is installed.
3. Open a fresh terminal (or **x64 Native Tools Command Prompt for VS**) and re-run `npm run tauri build -- --bundles nsis`.

### Single-Instance Focus Behavior

Taskora uses `tauri-plugin-single-instance`. Launching Taskora again while it is already running (even minimized to the system tray) restores the existing window instead of opening a second copy.

## Related Pages

- [Installation](/getting-started/installation)
- [Development Setup](/development/setup)
- [Common Issues](/troubleshooting/common-issues)
