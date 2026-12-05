import {Inbox} from 'lucide-react';
import {PhasePlaceholderPage} from '@/components/common/phase-placeholder-page';

export function InboxPage() {
  return (
    <PhasePlaceholderPage
      title="Inbox"
      description="Capture unscheduled ideas, quick thoughts, and incoming tasks before assigning them to projects or dates."
      icon={Inbox}
      emptyTitle="Your Inbox workspace is ready"
      emptyDescription="In Phase 2, newly captured tasks without a project or due date will land here for rapid triage and scheduling."
      plannedCapabilities={[
        'Rapid keyboard-first task capture (Ctrl+N)',
        'One-click triage into projects and schedules',
        'Priority and label assignment',
        'Batch selection and organization',
        'Instant local SQLite persistence',
        'Drag-and-drop reordering',
      ]}
    />
  );
}
