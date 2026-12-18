---
layout: home

hero:
  name: Taskora
  text: Take Control of Your Tasks with Taskora
  tagline: A modern, powerful, and offline-capable desktop task manager designed to help you plan better and do more.
  image:
    src: /logo.svg
    alt: Taskora Logo
  actions:
    - theme: brand
      text: Get Started
      link: /getting-started/introduction
    - theme: alt
      text: Explore Features
      link: /features/tasks
    - theme: alt
      text: View on GitHub
      link: https://github.com/aditya-karippadath-udai/Taskora

features:
  - icon: ✅
    title: Task Management
    details: Organize tasks with priorities (P1–P4), due dates, deadlines, durations, favorites, nested subtasks, bulk actions, and drag-and-drop ordering.
    link: /features/tasks
  - icon: 📁
    title: Projects & Sections
    details: Group work into color-coded projects with collapsible sections, 6 built-in workflow templates, archiving, duplication, and progress stats.
    link: /features/projects
  - icon: 🏷️
    title: Labels & Priorities
    details: Tag tasks with multiple color-coded labels, flag urgent P1–P4 priorities, and slice across projects from the Labels and Favorites workspaces.
    link: /features/labels
  - icon: ⚡
    title: Natural Language Input
    details: Create and update tasks offline using plain English for dates, times, priorities, durations, projects, sections, labels, recurrence, and reminders.
    link: /features/natural-language-input
  - icon: 🔁
    title: Recurring Tasks
    details: Schedule daily, weekly, monthly, yearly, or custom intervals with a 30-day rolling horizon, clamp/skip policies, and scoped series edits.
    link: /features/recurring-tasks
  - icon: 🔔
    title: Reminders & Notifications
    details: Centralized 30-second scheduler with native Linux and Windows notifications, quiet hours, snooze presets, and system tray integration.
    link: /features/reminders
  - icon: 🔎
    title: Advanced Search & Filters
    details: SQLite FTS5 full-text search with 12 query operators, boolean AND/OR/NOT logic, autocomplete, search history, and nested custom filters.
    link: /features/search-and-filters
  - icon: 📊
    title: Productivity Analytics
    details: Velocity trends, completion heatmaps, priority distribution, DST-safe streaks, goals with snapshot preservation, and actionable insights.
    link: /features/productivity-analytics
  - icon: 🔐
    title: Backup & Restore
    details: Portable .taskora-backup ZIP archives with optional Argon2id + AES-256-GCM encryption, scheduled auto-backups, atomic restore, and CSV/JSON/.ics import & export.
    link: /features/backup-and-restore
  - icon: 🖥️
    title: Desktop Integration
    details: Command Palette (Ctrl+K), customizable shortcuts, 50-step Undo/Redo, multi-monitor window geometry rescue, autostart, and single-instance focus.
    link: /features/desktop-integration
---

<TaskoraHomeSections />
