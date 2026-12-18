import { defineConfig } from 'vitepress';

const REPO_URL = 'https://github.com/aditya-karippadath-udai/Taskora';
const SITE_URL = 'https://aditya-karippadath-udai.github.io/Taskora/';

export default defineConfig({
  lang: 'en-US',
  title: 'Taskora',
  description:
    'Plan Better. Do More. Official documentation for Taskora — a modern, offline-first desktop task and productivity workspace built with Tauri v2, Rust, React 19, and SQLite.',
  base: '/Taskora/',
  cleanUrls: true,
  lastUpdated: true,
  ignoreDeadLinks: false,

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/Taskora/logo.svg' }],
    ['meta', { name: 'theme-color', content: '#3B82F6' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: 'Taskora Documentation' }],
    [
      'meta',
      {
        property: 'og:description',
        content:
          'Official user guide, feature reference, architecture docs, and developer handbook for Taskora.',
      },
    ],
    ['meta', { property: 'og:url', content: SITE_URL }],
  ],

  sitemap: {
    hostname: SITE_URL,
  },

  themeConfig: {
    logo: { src: '/logo.svg', alt: 'Taskora' },
    siteTitle: 'Taskora',

    nav: [
      { text: 'Getting Started', link: '/getting-started/introduction', activeMatch: '^/getting-started/' },
      { text: 'Features', link: '/features/tasks', activeMatch: '^/features/' },
      { text: 'Guides', link: '/guides/task-management', activeMatch: '^/guides/' },
      { text: 'Development', link: '/development/setup', activeMatch: '^/development/' },
      {
        text: 'More',
        items: [
          { text: 'Troubleshooting', link: '/troubleshooting/common-issues' },
          { text: 'FAQ', link: '/faq' },
          { text: 'Roadmap', link: '/roadmap' },
          { text: 'Changelog', link: '/changelog' },
          { text: 'Privacy', link: '/privacy' },
          { text: 'Releases', link: `${REPO_URL}/releases` },
        ],
      },
    ],

    socialLinks: [{ icon: 'github', link: REPO_URL }],

    search: {
      provider: 'local',
      options: {
        detailedView: true,
      },
    },

    outline: {
      level: [2, 3],
      label: 'On this page',
    },

    editLink: {
      pattern: `${REPO_URL}/edit/main/docs/:path`,
      text: 'Edit this page on GitHub',
    },

    docFooter: {
      prev: 'Previous page',
      next: 'Next page',
    },

    footer: {
      message:
        'Plan Better. Do More. • Local-first & offline desktop productivity workspace. No LICENSE file is currently committed in the repository.',
      copyright: '© 2026 Taskora Contributors • aditya-karippadath-udai/Taskora',
    },

    sidebar: [
      {
        text: 'Introduction',
        collapsed: false,
        items: [
          { text: 'Overview', link: '/getting-started/introduction' },
          { text: 'Privacy & Local Storage', link: '/privacy' },
        ],
      },
      {
        text: 'Getting Started',
        collapsed: false,
        items: [
          { text: 'System Requirements', link: '/getting-started/system-requirements' },
          { text: 'Installation', link: '/getting-started/installation' },
          { text: 'First Steps', link: '/getting-started/first-steps' },
        ],
      },
      {
        text: 'Features',
        collapsed: false,
        items: [
          { text: 'Tasks', link: '/features/tasks' },
          { text: 'Subtasks', link: '/features/subtasks' },
          { text: 'Projects', link: '/features/projects' },
          { text: 'Sections', link: '/features/sections' },
          { text: 'Labels', link: '/features/labels' },
          { text: 'Views & Calendar', link: '/features/views' },
          { text: 'Natural Language Input', link: '/features/natural-language-input' },
          { text: 'Recurring Tasks', link: '/features/recurring-tasks' },
          { text: 'Reminders & Notifications', link: '/features/reminders' },
          { text: 'Search & Custom Filters', link: '/features/search-and-filters' },
          { text: 'Productivity Analytics', link: '/features/productivity-analytics' },
          { text: 'Backup & Restore', link: '/features/backup-and-restore' },
          { text: 'Keyboard Shortcuts', link: '/features/keyboard-shortcuts' },
          { text: 'Desktop Integration', link: '/features/desktop-integration' },
        ],
      },
      {
        text: 'User Guides',
        collapsed: false,
        items: [
          { text: 'Task Management', link: '/guides/task-management' },
          { text: 'Project Management', link: '/guides/project-management' },
          { text: 'Scheduling', link: '/guides/scheduling' },
          { text: 'Recurring Workflows', link: '/guides/recurring-workflows' },
          { text: 'Backups & Portability', link: '/guides/backups' },
          { text: 'Productivity Habits', link: '/guides/productivity' },
        ],
      },
      {
        text: 'Development',
        collapsed: false,
        items: [
          { text: 'Development Setup', link: '/development/setup' },
          { text: 'Architecture', link: '/development/architecture' },
          { text: 'Frontend', link: '/development/frontend' },
          { text: 'Backend (Rust)', link: '/development/backend' },
          { text: 'Database (SQLite)', link: '/development/database' },
          { text: 'Tauri Commands', link: '/development/commands' },
          { text: 'Testing & CI/CD', link: '/development/testing' },
          { text: 'Contributing', link: '/development/contributing' },
        ],
      },
      {
        text: 'Troubleshooting',
        collapsed: false,
        items: [
          { text: 'Installation Issues', link: '/troubleshooting/installation' },
          { text: 'Database Issues', link: '/troubleshooting/database' },
          { text: 'Notifications & Tray', link: '/troubleshooting/notifications' },
          { text: 'Common Issues', link: '/troubleshooting/common-issues' },
        ],
      },
      {
        text: 'Project',
        collapsed: false,
        items: [
          { text: 'FAQ', link: '/faq' },
          { text: 'Roadmap', link: '/roadmap' },
          { text: 'Changelog', link: '/changelog' },
        ],
      },
    ],
  },
});
