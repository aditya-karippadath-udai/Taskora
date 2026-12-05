import {CheckCircle2} from 'lucide-react';
import {PhasePlaceholderPage} from '@/components/common/phase-placeholder-page';

export function CompletedPage() {
  return (
    <PhasePlaceholderPage
      title="Completed"
      description="Review your completed task history, verify finished milestones, and restore tasks if needed."
      icon={CheckCircle2}
      emptyTitle="Completed logbook is ready"
      emptyDescription="Finished tasks and completion timestamps will be archived here in local SQLite storage starting in Phase 2."
      plannedCapabilities={[
        'Chronological completion logbook',
        'Filter completed history by project or date',
        'Restore completed tasks back to active lists',
        'Completion timestamp audit trail',
        'Clear or archive old history',
        'Exportable completion records',
      ]}
    />
  );
}
