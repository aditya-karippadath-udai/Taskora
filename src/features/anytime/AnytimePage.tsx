import {Layers} from 'lucide-react';
import {PhasePlaceholderPage} from '@/components/common/phase-placeholder-page';

export function AnytimePage() {
  return (
    <PhasePlaceholderPage
      title="Anytime"
      description="Browse active tasks that are ready to work on whenever you have capacity, regardless of strict due dates."
      icon={Layers}
      emptyTitle="Anytime backlog view is scaffolded"
      emptyDescription="Active tasks across all projects without an urgent deadline will appear here for flexible execution."
      plannedCapabilities={[
        'Unscheduled active tasks grouped by project',
        'Filter by priority or estimated effort',
        'Promote items directly into Today',
        'Zero-clutter list density toggle',
        'Keyboard navigation across rows',
        'SQLite indexed queries',
      ]}
    />
  );
}
