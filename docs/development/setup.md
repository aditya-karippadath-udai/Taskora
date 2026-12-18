# Development Setup

This page walks through setting up a local development environment for Taskora on **Ubuntu Linux** and **Windows 10 / 11**.

## Prerequisites

- **Git**
- **Node.js 22+ & npm** (verify with `node -v` and `npm -v`)
- **Rust stable toolchain** via [`rustup`](https://rustup.rs/)
- Native desktop build libraries for your operating system (listed below)

### Ubuntu Linux (22.04 / 24.04+)

Install the system packages required by Tauri v2, WebKitGTK 4.1, system tray indicators, and native builds:

```bash
sudo apt-get update
sudo apt-get install -y --no-install-recommends \
  build-essential \
  curl \
  wget \
  file \
  pkg-config \
  libssl-dev \
  libgtk-3-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev \
  patchelf \
  libwebkit2gtk-4.1-dev \
  libxdo-dev
```

Install Rust stable and formatting tools:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
rustup default stable
rustup target add x86_64-unknown-linux-gnu
rustup component add rustfmt
```

### Windows 10 / 11

1. **Microsoft C++ Build Tools (MSVC)** — Install Visual Studio Build Tools (or Visual Studio) with the **Desktop development with C++** workload (MSVC v143+ x64 build tools and Windows 10/11 SDK).
2. **WebView2 Runtime** — Preinstalled on Windows 11 and current Windows 10 releases. If missing, install the [Microsoft Edge WebView2 Evergreen Bootstrapper](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).
3. **Node.js 22 LTS & Rust (`x86_64-pc-windows-msvc`)** — Install Node.js and `rustup-init.exe` from [rustup.rs](https://rustup.rs/).

## Clone & Install Dependencies

```bash
git clone https://github.com/aditya-karippadath-udai/Taskora.git
cd Taskora
npm ci
```

::: tip Always use `npm ci`
Use `npm ci` rather than `npm install --legacy-peer-deps` so peer dependencies (such as `react-is` required by `recharts`) and lockfile versions match CI.
:::

## Run Taskora in Development

### Full Tauri v2 Desktop App

Starts the Vite frontend dev server and compiles/launches the native Rust desktop window:

```bash
npm run tauri dev
```

### Frontend Only (Browser Mode)

Starts only Vite on `http://localhost:3000`:

```bash
npm run dev
```

### Documentation Site Locally

To preview and edit this VitePress documentation portal with hot reload:

```bash
npm run docs:dev
```

To build the static docs site into `docs/.vitepress/dist/` and preview it:

```bash
npm run docs:build
npm run docs:preview
```

## Build Production Installers

Tauri bundles should be built natively on each target OS:

```bash
# Ubuntu Linux (.deb)
npm run tauri build -- --bundles deb
# Output: src-tauri/target/release/bundle/deb/Taskora_0.1.0_amd64.deb
```

```powershell
# Windows 10 / 11 (NSIS .exe)
npm run tauri build -- --bundles nsis
# Output: src-tauri\target\release\bundle\nsis\Taskora_0.1.0_x64-setup.exe
```

## Related Pages

- [Architecture](/development/architecture)
- [Frontend](/development/frontend)
- [Backend (Rust)](/development/backend)
- [Testing & CI/CD](/development/testing)
