import {CalendarDays} from 'lucide-react';
import {PhasePlaceholderPage} from '@/components/common/phase-placeholder-page';

export function TodayPage() {
  return (
    <PhasePlaceholderPage
      title="Today"
      description="Your daily execution view highlighting tasks scheduled for today alongside any overdue priorities."
      icon={CalendarDays}
      emptyTitle="Today's agenda view is scaffolded"
      emptyDescription="Once task persistence is added in Phase 2, Today will aggregate due and overdue items into a focused daily checklist."
      plannedCapabilities={[
        'Overdue section with quick reschedule',
        'Daily focus list sorted by priority and time',
        'Inline due-time and project metadata',
        'Right details panel inspection on click',
        'Completion tracking with undo toast',
        'Daily progress counter',
      ]}
    />
  );
}
