<script setup lang="ts">
import { withBase } from 'vitepress';

const techStack = [
  { name: 'Tauri v2', role: 'Native desktop shell & typed IPC' },
  { name: 'Rust', role: 'Backend services & SQLite engine' },
  { name: 'React 19', role: 'Component-driven UI workspace' },
  { name: 'TypeScript', role: 'Strict end-to-end type safety' },
  { name: 'Vite', role: 'Frontend dev server & bundler' },
  { name: 'Tailwind CSS v4', role: 'Utility-first styling system' },
  { name: 'Radix / shadcn/ui', role: 'Accessible UI primitives' },
  { name: 'Zustand 5', role: 'Lightweight client state stores' },
  { name: 'React Router 7', role: 'Lazy-loaded workspace routes' },
  { name: 'SQLite (rusqlite)', role: 'Bundled WAL database & FTS5' },
  { name: 'dnd-kit', role: 'Drag-and-drop tasks & boards' },
  { name: 'Recharts', role: 'Analytics & trend charts' },
  { name: 'Lucide React', role: 'Consistent vector iconography' },
  { name: 'Vitest', role: 'Frontend & storage test suite' },
  { name: 'Argon2id + AES-GCM', role: 'Encrypted .taskora-backup ZIPs' },
  { name: 'GitHub Actions', role: 'Linux .deb & Windows .exe CI/CD' },
];
</script>

<template>
  <div class="taskora-home-section">
  <div class="taskora-section-header">
    <p class="taskora-section-eyebrow">Architecture Snapshot</p>
    <h2 class="taskora-section-title">How Taskora Works Under the Hood</h2>
    <p class="taskora-section-desc">
      Every action flows locally from React 19 through typed Tauri v2 IPC commands into atomic Rust
      transactions backed by a bundled SQLite WAL database.
    </p>
  </div>
  <div class="taskora-diagram-wrap">
    <img
      :src="withBase('/assets/taskora-live-workflow.svg')"
      alt="Taskora Live Task Lifecycle and Data Flow Diagram"
    />
  </div>
</div>

<div class="taskora-home-section">
  <div class="taskora-section-header">
    <p class="taskora-section-eyebrow">Platform Support</p>
    <h2 class="taskora-section-title">Built Natively for Linux &amp; Windows</h2>
    <p class="taskora-section-desc">
      Packaged natively via GitHub Actions on Ubuntu 22.04 and Windows x64 MSVC runners with zero
      cloud runtime dependencies.
    </p>
  </div>
  <div class="taskora-grid-2">
    <div class="taskora-card">
      <h3 class="taskora-card-title">Ubuntu Linux &amp; Compatible Distros</h3>
      <p class="taskora-card-meta">x86_64 • Debian Installer (.deb) • WebKitGTK 4.1</p>
      <p class="taskora-card-body">
        Includes AppIndicator system tray integration, native <code>libnotify</code> desktop
        notifications, autostart support, and local XDG SQLite storage.
      </p>
      <code class="taskora-code-pill">sudo apt install ./Taskora_*_amd64.deb</code>
    </div>
    <div class="taskora-card">
      <h3 class="taskora-card-title">Windows 10 / 11</h3>
      <p class="taskora-card-meta">x64 MSVC • NSIS Installer (.exe) • WebView2</p>
      <p class="taskora-card-body">
        Native WinRT toast notifications, system tray minimization, single-instance focus rescue,
        and per-user storage under <code>%APPDATA%\com.taskora.desktop</code>.
      </p>
      <code class="taskora-code-pill">Taskora_0.1.0_x64-setup.exe</code>
    </div>
  </div>
</div>

<div class="taskora-home-section">
  <div class="taskora-section-header">
    <p class="taskora-section-eyebrow">Technology Stack</p>
    <h2 class="taskora-section-title">Verified Repository Stack</h2>
    <p class="taskora-section-desc">
      Every technology listed below is actively used in <code>package.json</code> and
      <code>src-tauri/Cargo.toml</code>.
    </p>
  </div>
  <div class="taskora-grid-stack">
    <div v-for="item in techStack" :key="item.name" class="taskora-stack-item">
      <p class="taskora-stack-name">{{ item.name }}</p>
      <p class="taskora-stack-role">{{ item.role }}</p>
    </div>
  </div>
</div>

<div class="taskora-home-section">
  <div class="taskora-cta-box">
    <div>
      <p class="taskora-section-eyebrow" style="margin-bottom: 0.3rem">Quick Start</p>
      <h3 class="taskora-card-title" style="font-size: 1.3rem; margin-bottom: 0.35rem">
        Ready to organize your workflow offline?
      </h3>
      <p class="taskora-section-desc" style="font-size: 0.94rem">
        Follow the installation guide for Linux or Windows, then explore tasks, natural language
        input, and recurring schedules in minutes.
      </p>
    </div>
    <div class="taskora-cta-actions">
      <a class="taskora-btn-primary" :href="withBase('/getting-started/installation')">
        Installation Guide
      </a>
      <a class="taskora-btn-secondary" :href="withBase('/getting-started/first-steps')">
        First Steps
      </a>
    </div>
  </div>
</div>
</template>
