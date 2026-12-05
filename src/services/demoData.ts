import type {SampleProductivityMetric, SampleProject, SampleTask} from '@/types/sample';

/**
 * Phase 1 visual demonstration data only.
 * Explicitly separated from future SQLite persistence.
 */
export const DEMO_OVERVIEW_METRICS = {
  completed: 14,
  remaining: 9,
  overdue: 2,
  upcoming: 18,
} as const;

export const DEMO_PROJECTS: SampleProject[] = [
  {
    id: 'proj-product-launch',
    name: 'Q4 Product Launch',
    color: '#3B82F6',
    sampleTaskCount: 6,
    isFavorite: true,
    description: 'Release readiness checklist, documentation updates, and cross-platform QA.',
  },
  {
    id: 'proj-desktop-arch',
    name: 'Desktop Architecture',
    color: '#22C55E',
    sampleTaskCount: 4,
    isFavorite: true,
    description: 'Tauri v2 window lifecycle, capability hardening, and SQLite migrations.',
  },
  {
    id: 'proj-personal-focus',
    name: 'Personal Routines',
    color: '#F59E0B',
    sampleTaskCount: 5,
    isFavorite: false,
    description: 'Weekly planning, reading notes, and recurring household milestones.',
  },
  {
    id: 'proj-design-system',
    name: 'Design Tokens & UI',
    color: '#8B5CF6',
    sampleTaskCount: 3,
    isFavorite: false,
    description: 'Theme contrast audits, keyboard accessibility, and component documentation.',
  },
];

export const DEMO_TODAY_TASKS: SampleTask[] = [
  {
    id: 'demo-t1',
    title: 'Review Tauri v2 capability permissions for Linux and Windows',
    project: 'Desktop Architecture',
    projectColor: '#22C55E',
    dueLabel: 'Today · 10:30 AM',
    priority: 'p1',
    status: 'pending',
    description:
      'Sample preview item illustrating how task details, project context, and scheduling metadata will appear in the right details panel.',
    labels: ['Desktop', 'Security'],
  },
  {
    id: 'demo-t2',
    title: 'Finalize dark and light theme contrast tokens',
    project: 'Design Tokens & UI',
    projectColor: '#8B5CF6',
    dueLabel: 'Today · 2:00 PM',
    priority: 'p2',
    status: 'pending',
    description:
      'Sample preview item verifying WCAG AA legibility across surface cards, muted labels, and primary actions.',
    labels: ['Design', 'Accessibility'],
  },
  {
    id: 'demo-t3',
    title: 'Draft release notes for Phase 1 foundation milestone',
    project: 'Q4 Product Launch',
    projectColor: '#3B82F6',
    dueLabel: 'Yesterday',
    priority: 'p1',
    status: 'overdue',
    description:
      'Sample overdue task preview demonstrating visual hierarchy for past-due items without clutter.',
    labels: ['Documentation'],
  },
  {
    id: 'demo-t4',
    title: 'Audit keyboard shortcut focus isolation inside modal dialogs',
    project: 'Desktop Architecture',
    projectColor: '#22C55E',
    dueLabel: 'Today · 4:45 PM',
    priority: 'p3',
    status: 'pending',
    description:
      'Sample task preview showing how keyboard navigation and focus trapping integrate across search and quick-add overlays.',
    labels: ['Accessibility', 'UX'],
  },
];

export const DEMO_UPCOMING_TASKS: SampleTask[] = [
  {
    id: 'demo-u1',
    title: 'Prepare SQLite schema migration plan for Phase 2 tasks table',
    project: 'Desktop Architecture',
    projectColor: '#22C55E',
    dueLabel: 'Tomorrow · 9:00 AM',
    priority: 'p1',
    status: 'pending',
    description:
      'Sample upcoming task preview. Actual SQLite task persistence will be introduced in Phase 2.',
    labels: ['SQLite', 'Planning'],
  },
  {
    id: 'demo-u2',
    title: 'Conduct cross-platform packaging test on Ubuntu 24.04 & Windows 11',
    project: 'Q4 Product Launch',
    projectColor: '#3B82F6',
    dueLabel: 'Mon, Dec 7',
    priority: 'p2',
    status: 'pending',
    description:
      'Sample upcoming milestone demonstrating cross-platform desktop release verification.',
    labels: ['QA', 'Cross-Platform'],
  },
  {
    id: 'demo-u3',
    title: 'Organize weekly reading backlog and archive completed notes',
    project: 'Personal Routines',
    projectColor: '#F59E0B',
    dueLabel: 'Wed, Dec 9',
    priority: 'p4',
    status: 'pending',
    description:
      'Sample low-priority upcoming item showing clean visual distinction across priority levels.',
    labels: ['Routine'],
  },
];

export const DEMO_PRODUCTIVITY_WEEK: SampleProductivityMetric[] = [
  {label: 'Mon', completed: 4, planned: 5},
  {label: 'Tue', completed: 6, planned: 6},
  {label: 'Wed', completed: 3, planned: 5},
  {label: 'Thu', completed: 5, planned: 6},
  {label: 'Fri', completed: 2, planned: 4},
];

export const DEMO_FAVORITE_FILTERS = [
  {id: 'flt-priority-1', name: 'High Priority Focus', queryHint: 'priority:1 · active'},
  {id: 'flt-this-week', name: 'Scheduled This Week', queryHint: 'due:7days · all projects'},
];
